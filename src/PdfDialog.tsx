// Shows what will happen to a PDF before any of it enters the project.
import { useEffect, useRef, useState } from "react";
import { Download, FileText, FolderOpen, LockKeyhole } from "lucide-react";
import { FontChoice } from "./FontDialog";
import { rememberFonts } from "./fonts";
import { drawPage, importPage, inspectPage, openPdf, PdfError, replacementFor } from "./pdfImport";
import type { OpenPdf, PageKind, PageReport } from "./pdfImport";
import { pageRange } from "./pdfRead";
import type { Page } from "./schema";
import { zip } from "./zip";

const kinds: Record<PageKind, string> = { text: "Editable", scan: "Scan", picture: "Picture", protected: "Picture", empty: "Empty" };
const count = (number: number, one: string, many = `${one}s`) => `${number.toLocaleString("en")} ${number === 1 ? one : many}`;
function describe({ kind, texts, pictures, fixedText, background }: PageReport) {
  if (kind === "scan") return "Scanned paper. It stays a picture, so its words cannot be edited.";
  if (kind === "protected") return "The file does not allow copying, so this page stays a picture.";
  if (kind === "picture") return "Only drawings, or too many small parts. It stays a picture.";
  if (kind === "empty") return "Nothing on this page.";
  const parts = [texts && count(texts, "text box", "text boxes"), pictures && count(pictures, "picture")].filter(Boolean).join(", ");
  return `${parts}.${background || fixedText ? ` ${[background && "Lines and drawings", fixedText && `${count(fixedText, "piece")} of text`].filter(Boolean).join(" and ")} stay in a locked background.` : ""}`;
}

export function PdfDialog({ file, room, onImport, save, notify }: {
  file: File; /** How many more pages fit in the project. */ room: number;
  onImport: (pages: Page[], kept: string[]) => void; save: (blob: Blob, name: string) => void; notify: (text: string) => void;
}) {
  const [open, setOpen] = useState<OpenPdf | null>(null), [problem, setProblem] = useState<PdfError["kind"] | null>(null);
  const [password, setPassword] = useState(""), [tried, setTried] = useState<string | undefined>(undefined);
  const [range, setRange] = useState(""), [reports, setReports] = useState<Record<number, PageReport>>({});
  const [fonts, setFonts] = useState<Record<string, string>>({}), [work, setWork] = useState("");
  const stopped = useRef(false);
  const name = file.name.replace(/\.pdf$/i, "") || "PDF";
  useEffect(() => {
    let current: OpenPdf | undefined, gone = false;
    openPdf(file, tried).then((found) => {
      if (gone) { found.close(); return; }
      current = found;
      setProblem(null);
      setOpen(found);
      setRange(found.count === 1 ? "1" : `1-${Math.min(found.count, Math.max(1, room))}`);
    }, (error: unknown) => { if (!gone) setProblem(error instanceof PdfError ? error.kind : "damaged"); });
    return () => { gone = true; current?.close(); };
  // The room left does not change while this dialog is open.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [file, tried]);
  useEffect(() => { stopped.current = false; return () => { stopped.current = true; }; }, []);
  const pages = open ? pageRange(range, open.count) : undefined, wanted = pages?.join();
  const reading = !!pages?.some((page) => !reports[page]);
  useEffect(() => {
    if (!open || !wanted) return;
    let gone = false;
    const run = async () => {
      for (const page of wanted.split(",").map(Number)) {
        if (gone) return;
        try {
          const report = await inspectPage(open, page);
          if (!gone) setReports((all) => all[page] ? all : { ...all, [page]: report });
        } catch { if (!gone) setProblem("damaged"); return; }
      }
    };
    // Wait until someone has finished typing a range.
    const timer = setTimeout(() => void run(), 250);
    return () => { gone = true; clearTimeout(timer); };
  }, [open, wanted]);

  if (problem === "password" || problem === "wrong") return <form onSubmit={(event) => { event.preventDefault(); if (password) setTried(password); }}>
    <div className="modal-icon"><LockKeyhole size={23} /></div>
    <h2>This PDF needs a password</h2>
    <p>It is only used to open “{file.name}” here, and is not saved.</p>
    <label className="modal-field">Password
      <input type="password" autoComplete="off" autoFocus value={password} aria-invalid={problem === "wrong"} onChange={(event) => setPassword(event.target.value)} /></label>
    {problem === "wrong" && <p className="field-error" role="alert">This password does not open the file.</p>}
    <button className="primary-button modal-primary" disabled={!password}>Open PDF</button>
  </form>;
  if (problem) return <>
    <div className="modal-icon"><FileText size={23} /></div>
    <h2>This PDF could not be read</h2>
    <p role="alert">“{file.name}” is damaged, or is not a PDF. Nothing in your project has changed.</p>
  </>;
  if (!open) return <>
    <div className="modal-icon"><FileText size={23} /></div>
    <h2>Opening “{file.name}”</h2>
    <p role="status">Nothing leaves this device.</p>
  </>;

  const shown = (pages ?? []).flatMap((page) => reports[page] ?? []), found = new Map<string, { bold: boolean; missing: boolean }>();
  for (const report of shown) for (const [font, use] of report.fonts) found.set(font, use);
  const replaced = [...found.keys()].filter((font) => replacementFor(font) !== font).sort(), choices = Object.fromEntries([...found.keys()].map((font) => [font, fonts[font] ?? replacementFor(font)]));
  const scans = shown.filter(({ kind }) => kind === "scan").length, tooMany = !!pages && pages.length > room, busy = !!work;
  const titled = (page: number) => open.count === 1 ? name : `${name.slice(0, 90)} ${page}`;
  const run = async <T,>(label: string, each: (page: number) => Promise<T>) => {
    const made: T[] = [];
    try {
      for (const [index, page] of pages!.entries()) {
        if (stopped.current) return undefined;
        setWork(`${label} page ${index + 1} of ${pages!.length}…`);
        made.push(await each(page));
      }
      return stopped.current ? undefined : made;
    } catch {
      if (!stopped.current) notify(`Page ${pages![made.length]} could not be read. Try the pages around it.`);
      return undefined;
    } finally { setWork(""); }
  };
  const start = async () => {
    const made = await run("Importing", (page) => importPage(open, page, titled(page), choices));
    if (!made) return;
    rememberFonts(Object.fromEntries(replaced.map((font) => [font, choices[font]])));
    onImport(made, replaced.filter((font) => !choices[font]));
  };
  const download = async () => {
    const made = await run("Drawing", async (page) => ({ name: `${titled(page)}.png`, blob: await drawPage(open, page, 2) }));
    if (!made) return;
    if (made.length === 1) save(made[0].blob, made[0].name);
    else save(zip(await Promise.all(made.map(async (item) => ({ name: item.name, data: new Uint8Array(await item.blob.arrayBuffer()) })))), `${name} pages.zip`);
    notify(`${count(made.length, "page")} downloaded as PNG`);
  };
  return <>
    <div className="modal-icon"><FileText size={23} /></div>
    <h2>Import “{file.name}”</h2>
    <p>{count(open.count, "page")}. Text and pictures become layers you can change. Everything else stays behind them as a locked picture.</p>
    {open.count > 1 && <label className="modal-field">Pages
      <input type="text" aria-label="Pages to import" value={range} spellCheck={false} aria-invalid={!pages} disabled={busy} onChange={(event) => setRange(event.target.value)} /></label>}
    {!pages && <p className="field-error" role="alert">Write pages like 1-3, 7. This file has {count(open.count, "page")}.</p>}
    {tooMany && <p className="field-error" role="alert">{room ? `Only ${count(room, "more page")} can be added to this project. Choose fewer, or download them as pictures.` : "This project is full. Remove some pages first, or download these as pictures."}</p>}
    <ul className="pdf-pages" aria-label="What will be imported" aria-busy={reading}>
      {(pages ?? []).map((page) => { const report = reports[page]; return <li key={page}>
        <strong>{page}</strong><span className={`pdf-kind ${report?.kind ?? ""}`}>{report ? kinds[report.kind] : "Reading"}</span>
        <span>{report && <>{describe(report)} <small>{report.width} × {report.height} px</small></>}</span>
      </li>; })}
    </ul>
    {!!scans && <p className="pdf-note"><strong>{count(scans, "page is", "pages are")} scanned.</strong> Words on scanned paper are part of the picture. FrameLab does not read them.</p>}
    {!!replaced.length && <section className="font-choices" aria-label="Fonts to replace">
      <h3>These fonts will be replaced</h3>
      <p>The PDF uses them, but they are not part of FrameLab. Lines may change length a little.</p>
      {replaced.map((font) => <FontChoice key={font} font={font} value={choices[font]} onChange={(value) => setFonts({ ...fonts, [font]: value })} />)}
    </section>}
    <button className="primary-button modal-primary" disabled={!pages || tooMany || reading || busy} onClick={() => void start()}><FolderOpen size={16} />{work || (reading ? "Reading the pages…" : `Import ${pages ? count(pages.length, "page") : ""}`)}</button>
    <button className="panel-export-button" disabled={!pages || busy} onClick={() => void download()}><Download size={14} />Download these pages as PNG</button>
  </>;
}
