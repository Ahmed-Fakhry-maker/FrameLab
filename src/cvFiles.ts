// Makes the files someone sends: a CV, a letter, or both, as a PDF, a Word file, or plain text.
import { readCv } from "./cv";
import type { Cv, Letter } from "./cv";
import { cvText, fileInfo, fileName, jsonResume, letterText } from "./cvExport";
import { cvTheme } from "./cvLayout";
import { cvPages } from "./print";
import { exportPdf } from "./render";
import type { Page } from "./schema";

export type CvPart = "cv" | "letter" | "both";
export type CvFormat = "pdf" | "docx" | "txt" | "json";
export type CvFile = { blob: Blob; name: string };

/** What a CV's PDF says about itself. */
export const pdfInfo = (cv: Cv, part: CvPart) => ({ ...fileInfo(cv, part), ...(cv.person.photo ? { photo: cv.language === "ar" ? `صورة ${cv.person.name}` : `Photo of ${cv.person.name || "the person this CV is about"}` } : {}) });

/** One file. With both, the letter comes first, the way they are read. */
export async function cvFile(page: Page, part: CvPart, letter: Letter | undefined, format: CvFormat): Promise<CvFile> {
  const cv = readCv(page.json), us = page.width === 816, wanted = part === "cv" ? undefined : letter, name = `${fileName(cv, part, wanted)}.${format}`;
  if (part !== "cv" && !wanted) throw new Error("There is no letter to export");
  if (format === "json") return { name, blob: new Blob([JSON.stringify(jsonResume(cv), null, 2)], { type: "application/json" }) };
  if (format === "txt") {
    const texts = [...(wanted ? [letterText(cv, wanted, us)] : []), ...(part === "letter" ? [] : [cvText(cv)])];
    // Older versions of Notepad need the mark at the start to read accents.
    return { name, blob: new Blob([`\ufeff${texts.join("\n\n").replaceAll("\n", "\r\n")}`], { type: "text/plain;charset=utf-8" }) };
  }
  if (format === "docx") {
    const { writeDocx } = await import("./docx"), { primary, accent, text, secondary } = cvTheme(cv);
    return { name, blob: writeDocx(cv, page, { primary, accent, text, line: secondary }, { cv: part !== "letter", letter: wanted }) };
  }
  const info = pdfInfo(cv, part), pages = [...(wanted ? await cvPages(page, wanted.id) : []), ...(part === "letter" ? [] : await cvPages(page))];
  return { name, blob: await exportPdf(pages, 2, info.title, undefined, info) };
}
