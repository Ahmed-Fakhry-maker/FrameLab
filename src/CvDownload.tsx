// Saves a CV, a letter, or both, in the form an employer asks for.
import { later, t } from "./i18n";
import { useState } from "react";
import { Download } from "lucide-react";
import type { Cv } from "./cv";
import { fileName } from "./cvExport";
import { cvFiles, cvOnly, isPicture } from "./cvFiles";
import type { CvFormat, CvPart } from "./cvFiles";
import { letterName } from "./cvLetter";
import type { Page } from "./schema";

const formats: { id: CvFormat; name: string; note: string }[] = [
  { id: "pdf", name: "PDF", note: later("The one to send. It looks the same everywhere, and its text can be read by any system.") },
  { id: "docx", name: "Word (.docx)", note: later("For agencies and forms that ask for Word. It has the same words in one plain column, with your colors but not your template.") },
  { id: "txt", name: later("Plain text"), note: later("For pasting into online forms. It has no design.") },
  { id: "json", name: "JSON Resume", note: later("An open format that some other CV tools can read. Your photo and design are not in it.") },
  { id: "html", name: later("Web page"), note: later("One file to put on your own site, GitHub Pages, or Netlify. It has your template's colors and fonts, real headings and links, and works offline.") },
  { id: "png", name: "PNG", note: later("A sharp picture of each page, for LinkedIn, WhatsApp, or a site that asks for an image. Send the PDF for real applications, since systems cannot read the words in a picture.") },
  { id: "jpg", name: "JPG", note: later("A smaller picture of each page, on white, for sites that only take JPG. Send the PDF for real applications, since systems cannot read the words in a picture.") },
];

export function CvDownload({ cv, beforeExport, save, notify }: {
  cv: Cv; /** Save what was just typed, and give back the page with it. */ beforeExport: () => Page; save: (file: Blob, name: string) => void; notify: (text: string) => void;
}) {
  const letters = cv.letters ?? [], [wanted, setPart] = useState<CvPart>("cv"), [letterId, setLetterId] = useState(""), [chosen, setFormat] = useState<CvFormat>("pdf"), [split, setSplit] = useState(false), [withPhoto, setWithPhoto] = useState(false), [busy, setBusy] = useState(false);
  const part = letters.length ? wanted : "cv", letter = letters.find(({ id }) => id === letterId) ?? letters.at(-1), format = part !== "cv" && cvOnly(chosen) ? "pdf" : chosen;
  const parts: CvPart[] = part === "both" && split ? ["cv", "letter"] : [part];
  const run = async () => {
    const latest = beforeExport();
    setBusy(true);
    try {
      // Every file is made before any is saved, so a problem never leaves only one of them.
      const files = [];
      for (const one of parts) files.push(...await cvFiles(latest, one, letter, format, { photo: withPhoto }));
      for (const { blob, name } of files) save(blob, name);
      notify(files.length > 2 ? t("{0} files saved.", files.length) : files.length > 1 ? t("Two files saved.") : t("Saved as {0}", files[0].name));
    } catch { notify(t("The file could not be made. Please try again.")); }
    setBusy(false);
  };
  return (
    <section className="properties-section cv-download">
      <div className="section-heading"><h2>{t("Download")}</h2></div>
      {letters.length > 0 && <label className="stacked-field">{t("What to download")}
        <select data-download="part" value={part} onChange={(event) => setPart(event.target.value as CvPart)}>
          <option value="cv">{t("CV")}</option><option value="letter">{t("Cover letter")}</option><option value="both">{t("CV and cover letter")}</option></select></label>}
      {part !== "cv" && letters.length > 1 && <label className="stacked-field">{t("Which letter")}
        <select data-download="letter" value={letter?.id} onChange={(event) => setLetterId(event.target.value)}>{letters.map((item) => <option key={item.id} value={item.id}>{letterName(item)}</option>)}</select></label>}
      <label className="stacked-field">{t("File type")}
        <select data-download="format" value={format} onChange={(event) => setFormat(event.target.value as CvFormat)}>{formats.filter(({ id }) => part === "cv" || !cvOnly(id)).map(({ id, name }) => <option key={id} value={id}>{t(name)}</option>)}</select></label>
      {part === "both" && <label className="cv-check"><input type="checkbox" checked={split} onChange={(event) => setSplit(event.target.checked)} />{t("Save as two files")}</label>}
      <p className="link-note">{t(formats.find(({ id }) => id === format)!.note)}</p>
      {format === "html" && cv.person.photo && <label className="cv-check"><input type="checkbox" data-download="photo" checked={withPhoto} onChange={(event) => setWithPhoto(event.target.checked)} />{t("Put my photo on the page")}</label>}
      {format === "html" && <p className="link-note">{t("Anyone who visits the page can read it, and search engines can find it.")}{cv.person.photo && !withPhoto ? ` ${t("Your photo is left out unless you choose it.")}` : ""}</p>}
      {isPicture(format) && <p className="link-note">{t("A CV with more than one page gives one picture for each page, numbered.")}</p>}
      <p className="link-note">{t("File name:")} <bdi>{parts.map((one) => `${fileName(cv, one, one === "cv" ? undefined : letter)}.${format}`).join(" + ")}</bdi></p>
      <button type="button" className="panel-export-button cv-save" disabled={busy} aria-busy={busy} onClick={() => void run()}><Download size={14} />{busy ? t("Making your file…") : parts.length > 1 ? t("Download two files") : t("Download")}</button>
    </section>
  );
}
