// Brings in a CV from a file, or from the artboards older FrameLab CVs were made of. What was read is
// shown beside the original, so people can put sections right before the CV opens in its editor.
import { t, uiLanguage } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileUp, LockKeyhole, TriangleAlert } from "lucide-react";
import { bodyText, contacts, entryDates, entryTitle, hasExtras, lineText, sectionKinds, sectionTitle, tagLine } from "./cv";
import type { Cv, Section, SectionKind } from "./cv";
import { a4, letter } from "./cvDesigns";
import { cvFromJsonResume, cvFromLines, isOldCv, linesOfPages, linesOfText, UNSORTED } from "./cvImport";
import type { Line } from "./cvImport";
import { cvLanguages, wordsOf } from "./cvLanguage";
import type { Page } from "./schema";

type Paper = { width: number; height: number };
/** What a file held. `cv` is for files that say what every part is. */
type Source = { name: string; paper: Paper; lines: Line[]; cv?: Cv; /** The original pages, as pictures. */ pictures: string[]; note?: string };
class Problem extends Error { readonly locked?: "password" | "wrong"; constructor(message: string, locked?: "password" | "wrong") { super(message); this.locked = locked; } }
const MOST = 30;

async function readPdf(file: File, password: string | undefined, name: string): Promise<Source> {
  const { drawPage, openPdf, PdfError, readLines } = await import("./pdfImport");
  let open;
  try { open = await openPdf(file, password); }
  catch (error) {
    if (error instanceof PdfError && error.kind !== "damaged") throw new Problem(t("This PDF needs a password."), error.kind);
    throw new Problem(t("This PDF is damaged, or is not a PDF."));
  }
  try {
    const lines: Line[] = [], pictures: string[] = [], count = Math.min(open.count, MOST), first = (await open.pdf.getPage(1)).getViewport({ scale: 96 / 72 });
    let scans = 0;
    for (let number = 1; number <= count; number++) {
      const page = await readLines(open, number);
      if (page.kind === "scan") scans++;
      lines.push(...page.lines);
      pictures.push(URL.createObjectURL(await drawPage(open, number, 1)));
    }
    if (!lines.length) throw new Problem(scans ? t("This PDF is a scan: a picture of paper, with no text to read. Try the file it was printed from, such as a Word file.") : t("No text was found in this PDF. Its words may be drawn as shapes. Try a Word file."));
    // North American paper is wider for its height than A4.
    return { name, lines, pictures, paper: Math.abs(first.width / first.height - letter.width / letter.height) < 0.02 ? letter : a4, note: scans ? t("Some pages are scans. Their words could not be read.") : open.count > MOST ? t("Only the first {0} pages were read.", MOST) : undefined };
  } finally { open.close(); }
}
async function readFile(file: File, password?: string): Promise<Source> {
  const name = file.name.replace(/\.[a-z]+$/i, "").slice(0, 100) || "Imported CV", kind = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase(), base = { name, paper: a4, pictures: [] };
  if (file.size > 50 * 1024 * 1024) throw new Problem(t("This file is too large. Choose one under 50 MB."));
  if (kind === "pdf" || file.type === "application/pdf") return readPdf(file, password, name);
  if (kind === "docx" || kind === "doc") {
    const { DocxError, readDocx } = await import("./docxRead");
    try {
      const lines = await readDocx(file);
      if (!lines.length) throw new Problem(t("No text was found in this Word file."));
      return { ...base, lines };
    } catch (error) {
      if (error instanceof DocxError && error.kind === "old") throw new Problem(t("This is an older Word file, or it has a password. Open it in Word, save it as .docx without a password, and choose that file."));
      throw error instanceof Problem ? error : new Problem(t("This Word file is damaged, or is not a Word file."));
    }
  }
  if (kind === "json") {
    try { return { ...base, lines: [], cv: cvFromJsonResume(JSON.parse(await file.text())) }; }
    catch { throw new Problem(t("This is not a JSON Resume file. To open a FrameLab backup, use Open a backup in My CVs.")); }
  }
  if (kind === "txt" || kind === "md" || file.type === "text/plain") {
    const lines = linesOfText(await file.text());
    if (!lines.length) throw new Problem(t("This file is empty."));
    return { ...base, lines };
  }
  throw new Problem(t("Choose a PDF, a Word file (.docx), a text file, or a JSON Resume file."));
}

function Choose({ old, working, problem, onFile, onPages }: { old: Page[]; working: boolean; problem: Problem | null; onFile: (file: File) => void; onPages: (pages: Page[]) => void }) {
  const input = useRef<HTMLInputElement>(null), [chosen, setChosen] = useState<string[]>([]), [over, setOver] = useState(false);
  return <>
    <h2>{t("Import a CV")}</h2>
    <p>{t("Bring in the CV you have. Its words go into the form, where you can change them and choose any template. The old design is not kept.")}</p>
    <div className={`import-drop${over ? " over" : ""}`} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); event.stopPropagation(); setOver(false); const file = event.dataTransfer.files[0]; if (file) onFile(file); }}>
      <button type="button" className="primary-button" disabled={working} aria-busy={working} onClick={() => input.current?.click()}><FileUp size={16} />{working ? t("Reading your CV…") : t("Choose a file")}</button>
      <small>{t("PDF, Word (.docx), plain text, or JSON Resume. The file is read on this device and is not sent anywhere.")}</small>
    </div>
    <input ref={input} type="file" className="hidden-input" aria-label={t("Choose a CV to import")} data-cv-import accept=".pdf,application/pdf,.docx,.doc,.txt,.md,text/plain,.json,application/json"
      onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ""; }} />
    <div role="alert">{problem && !problem.locked && <p className="field-error">{problem.message}</p>}</div>
    {old.length > 0 && <fieldset className="import-old"><legend>{t("Or use a CV that is already in this project")}</legend>
      <p className="link-note">{t("These were made before CVs had a form. Choose every page of one CV.")}</p>
      {old.map(({ id, name }) => <label key={id} className="check-field"><input type="checkbox" checked={chosen.includes(id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, id] : chosen.filter((item) => item !== id))} />{name}</label>)}
      <button type="button" className="outline-button" disabled={!chosen.length || working} onClick={() => onPages(old.filter(({ id }) => chosen.includes(id)))}>{chosen.length === 1 ? t("Read this page") : t("Read these pages")}</button>
    </fieldset>}
  </>;
}

function Password({ wrong, onTry }: { wrong: boolean; onTry: (password: string) => void }) {
  const [password, setPassword] = useState("");
  return <form onSubmit={(event) => { event.preventDefault(); if (password) onTry(password); }}>
    <div className="modal-icon"><LockKeyhole size={23} /></div>
    <h2>{t("This PDF needs a password")}</h2>
    <p>{t("It is only used to open the file here, and is not saved.")}</p>
    <label className="modal-field">{t("Password")}
      <input type="password" autoComplete="off" autoFocus value={password} aria-invalid={wrong} onChange={(event) => setPassword(event.target.value)} /></label>
    {wrong && <p className="field-error" role="alert">{t("This password does not open the file.")}</p>}
    <button className="primary-button modal-primary" disabled={!password}>{t("Open PDF")}</button>
  </form>;
}

const Warning = ({ children }: { children: string }) => <p className="import-check"><TriangleAlert size={14} />{children}</p>;
function SectionResult({ section, cv, unsure, onKind }: { section: Section; cv: Cv; unsure: Record<string, string>; onKind?: (kind: SectionKind) => void }) {
  const { id, kind, entries = [], text } = section, title = sectionTitle(section, cv.language), words = bodyText(text);
  return (
    <li className={unsure[id] ? "unsure" : undefined} data-section={kind}>
      <div className="import-title"><strong dir="auto">{title}</strong>
        {onKind && <select aria-label={t("What “{0}” is", title)} value={kind} onChange={(event) => onKind(event.target.value as SectionKind)}>{sectionKinds.map((item) => <option key={item} value={item}>{item === "custom" ? t("Something else") : cvLanguages[uiLanguage()].titles[item]}</option>)}</select>}</div>
      {unsure[id] && <Warning>{unsure[id]}</Warning>}
      {words && <p className="import-words" dir="auto">{words}</p>}
      {entries.map((entry) => <div key={entry.id} className="import-entry" dir="auto">
        <span>{entryTitle(entry, cv.language) || t("No title")}{entry.level ? ` · ${entry.level}` : ""}</span><small>{entryDates(entry, cv.language)}</small>
        {unsure[entry.id] && <Warning>{unsure[entry.id]}</Warning>}
        {hasExtras(entry) && <p className="import-words" dir="auto">{[tagLine(entry, cv.language), ...(entry.links ?? []).map(({ address }) => address)].filter(Boolean).join(" · ")}</p>}
        {entry.text && <p className="import-words">{bodyText(entry.text)}</p>}
      </div>)}
    </li>
  );
}

export function CvImportDialog({ pages, onCreate }: {
  pages: Page[]; onCreate: (cv: Cv, paper: Paper, name: string, /** How many parts were marked. */ unsure: number) => void;
}) {
  const [source, setSource] = useState<Source | null>(null), [file, setFile] = useState<File | null>(null), [working, setWorking] = useState(false), [problem, setProblem] = useState<Problem | null>(null);
  const [kinds, setKinds] = useState<Record<number, SectionKind>>({}), gone = useRef(false), title = useRef<HTMLHeadingElement>(null);
  const old = useMemo(() => pages.filter(isOldCv), [pages]);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => () => source?.pictures.forEach((picture) => URL.revokeObjectURL(picture)), [source]);
  useEffect(() => { if (source) title.current?.focus(); }, [source]);
  const open = async (next: File, password?: string) => {
    setFile(next);
    setWorking(true);
    setProblem(null);
    try {
      const found = await readFile(next, password);
      if (gone.current) found.pictures.forEach((picture) => URL.revokeObjectURL(picture)); else { setKinds({}); setSource(found); }
    } catch (error) { if (!gone.current) setProblem(error instanceof Problem ? error : new Problem(t("This file could not be read. Please try another one."))); }
    if (!gone.current) setWorking(false);
  };
  const read = useMemo(() => !source ? null : source.cv ? { cv: source.cv, unsure: {}, titles: {} } : cvFromLines(source.lines, undefined, kinds), [source, kinds]);
  if (problem?.locked && file) return <Password wrong={problem.locked === "wrong"} onTry={(password) => void open(file, password)} />;
  if (!source || !read) return <Choose old={old} working={working} problem={problem} onFile={(next) => void open(next)}
    onPages={(chosen) => { setKinds({}); setSource({ name: chosen[0].name, paper: chosen[0].width === letter.width ? letter : a4, lines: linesOfPages(chosen), pictures: [] }); }} />;

  const { cv, unsure, titles } = read, marks = Object.keys(unsure).length, { person } = cv, words = wordsOf(cv);
  return <>
    <h2 ref={title} tabIndex={-1}>{t("Check your CV")}</h2>
    <p>{marks ? `${marks === 1 ? t("One part needs a look.") : t("{0} parts need a look.", marks)} ` : ""}{t("Compare it with your file. If a section is of another kind, choose the right one. You can change every word in the next step.")}</p>
    {source.note && <p className="field-error">{source.note}</p>}
    <div className="import-sides">
      <section aria-label={t("Your file")} tabIndex={0} className="import-source"><h3>{t("Your file")}</h3>
        {source.pictures.length ? source.pictures.map((picture, index) => <img key={picture} src={picture} alt={t("Page {0} of your file", index + 1)} />)
          : source.lines.length ? source.lines.map((item, index) => <p key={index} dir="auto" className={item.bold || item.role === "section" || item.role === "name" ? "strong" : undefined}>{item.list ? "• " : ""}{lineText(item.spans).replaceAll("\t", "   ")}</p>)
          : <p>{t("This file says what each part is, so nothing had to be guessed.")}</p>}
      </section>
      <section aria-label={t("What was read")} tabIndex={0} className="import-result"><h3>{t("What was read")}</h3>
        <div className="import-person" dir="auto"><strong>{person.name || t("No name was found")}</strong>{person.headline && <span>{person.headline}</span>}<small>{contacts(person).map(({ text }) => text).join(" · ") || t("No contact details were found")}</small></div>
        <ul>{cv.sections.map((section) => <SectionResult key={section.id} section={section} cv={cv} unsure={unsure}
          onKind={section.title === UNSORTED || titles[section.id] === undefined ? undefined : (kind) => setKinds({ ...kinds, [titles[section.id]]: kind })} />)}</ul>
        {words.rtl && <p className="link-note">{t("This CV is in Arabic, so its page runs from right to left.")}</p>}
      </section>
    </div>
    <div className="import-actions">
      <button type="button" className="outline-button" onClick={() => { setSource(null); setKinds({}); }}>{t("Choose another file")}</button>
      <button type="button" className="primary-button" onClick={() => onCreate(cv, source.paper, person.name ? `${person.name} CV` : source.name, marks)}>{t("Use this CV")}</button>
    </div>
  </>;
}
