// The last step of the CV editor: what to look at before sending a CV, and getting it out.
import { t } from "./i18n";
import { useMemo, useState } from "react";
import { PenTool, ScanText } from "lucide-react";
import { CvDownload } from "./CvDownload";
import { CvShare } from "./CvShare";
import { atsFindings, writingFindings } from "./cvCheck";
import type { Finding } from "./cvCheck";
import type { Cv } from "./cv";
import { notices } from "./cvEdit";
import { pdfInfo } from "./cvFiles";
import { letterFindings, letterName } from "./cvLetter";
import { keyWords } from "./cvMatch";
import { hasSample, sampleCv } from "./cvSamples";
import type { PrintPage } from "./docLayout";
import { PageFields } from "./PageFields";
import { printPages } from "./print";
import { exportPdf } from "./render";
import type { CanvasJson, Page } from "./schema";

type Drawn = { json: string; spots: NonNullable<PrintPage["spots"]> };

function Findings({ items, onGo }: { items: Finding[]; onGo: (finding: Finding) => void }) {
  return <ul className="cv-notices">{items.map((item, index) => (
    <li key={index}><span>{item.text}</span>{(item.field || item.design) && <button type="button" className="text-button" aria-label={item.design ? t("Open Design: {0}", item.text) : t("Go there: {0}", item.text)} onClick={() => onGo(item)}>{item.design ? t("Open Design") : t("Go there")}</button>}</li>
  ))}</ul>;
}

/** The words of the exported file, as a tracking system finds them. */
function PlainText({ cv, page, beforeExport }: { cv: Cv; page: Page; beforeExport: () => Page }) {
  const [state, setState] = useState<{ json: string | null; text: string } | "reading" | "failed" | null>(null);
  const read = async () => {
    const latest = beforeExport(), info = pdfInfo(cv, "cv");
    setState("reading");
    try {
      const [{ pdfText }, file] = await Promise.all([import("./pdfImport"), exportPdf(await printPages(latest), 1, info.title, undefined, info)]);
      setState({ json: latest.json, text: await pdfText(file) });
    } catch { setState("failed"); }
  };
  const done = state && typeof state === "object" ? state : null, old = done && done.json !== page.json;
  return <>
    <button type="button" className="panel-export-button" disabled={state === "reading"} aria-busy={state === "reading"} onClick={() => void read()}>
      <ScanText size={14} />{state === "reading" ? t("Reading your PDF…") : done ? t("Read it again") : t("See the text a system reads")}</button>
    <div role="status">{state === "failed" && <p className="link-note">{t("The PDF could not be read. Please try again.")}</p>}
      {old && <p className="link-note">{t("Your CV has changed since this was read.")}</p>}</div>
    {done && <>
      <p className="link-note">{t("This is the text inside your PDF, in order. If something is missing or in the wrong place here, a system will see it that way too.")}</p>
      <pre className="cv-plain" tabIndex={0} role="region" aria-label={t("Text in your PDF")} dir="auto">{done.text}</pre>
    </>}
  </>;
}

function Match({ cv, advert, onAdvert }: { cv: Cv; advert: string; onAdvert: (advert: string) => void }) {
  const words = useMemo(() => advert.trim() ? keyWords(advert, cv) : [], [advert, cv]), missing = words.filter(({ found }) => !found), there = words.filter(({ found }) => found);
  const chips = (items: typeof words) => <ul className="cv-words">{items.map(({ text, count }) => <li key={text}>{text}{count > 1 && <small> ×{count}</small>}</li>)}</ul>;
  return (
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Match a job advert")}</h2></div>
      <label className="stacked-field">{t("Paste the advert here")}
        <textarea className="cv-advert" rows={5} maxLength={20_000} dir="auto" value={advert} onChange={(event) => onAdvert(event.target.value)} /></label>
      <p className="link-note">{t("It stays on this device, and is gone when you close the editor.")}</p>
      <div role="status">
        {advert.trim() && !words.length && <p className="link-note">{t("No key words were found. Paste the part that lists what the job needs.")}</p>}
        {words.length > 0 && <>
          {missing.length > 0 && <><h3 className="cv-words-title">{t("In the advert, not in your CV")}</h3>{chips(missing)}
            <p className="link-note">{t("Add a word only if it is true for you, in the job or skill where you used it. If it is not, leave it out: you may be asked about it.")}</p></>}
          {there.length > 0 && <><h3 className="cv-words-title">{t("In both")}</h3>{chips(there)}</>}
          {!missing.length && <p className="link-note">{t("Your CV already has the key words found in this advert.")}</p>}
        </>}
      </div>
    </section>
  );
}

/** How far down the page the words on it reach, from 0 to 1. */
const filled = ({ spots }: Drawn, height: number) => Math.max(0, ...spots.map(({ box }) => box.top + box.height)) / height;

export function CvFinish({ cv, page, sheets, advert, onAdvert, onlyPage, onPage, onCopy, onDelete, onExport, onCustomize, onGo, onLetter, beforeExport, save, notify }: {
  cv: Cv; page: Page; /** The drawn pages, once there are any. */ sheets: Drawn[] | null; advert: string; onAdvert: (advert: string) => void; onlyPage: boolean;
  onPage: (change: Partial<Page>, key?: string) => void; onCopy: () => void; onDelete: () => void; onExport: () => void; onCustomize: () => void;
  onGo: (finding: Finding) => void; /** Open a letter. */ onLetter: (id: string) => void;
  /** Save what was just typed, and give back the page with it. */ beforeExport: () => Page; save: (file: Blob, name: string) => void; notify: (text: string) => void;
}) {
  const missing = useMemo(() => notices(cv, cv.sample && hasSample(cv.sample) ? sampleCv(cv.sample) : undefined), [cv]);
  const systems = useMemo(() => sheets ? atsFindings(cv, sheets.flatMap(({ json }) => (JSON.parse(json) as CanvasJson).objects)) : [], [cv, sheets]);
  const writing = useMemo(() => writingFindings(cv, sheets ? { pages: sheets.length, lastPage: filled(sheets.at(-1)!, page.height) } : {}), [cv, sheets, page.height]);
  const letters = useMemo(() => (cv.letters ?? []).map((letter) => ({ letter, count: letterFindings(cv, letter).length })).filter(({ count }) => count), [cv]);
  return <>
    <CvDownload cv={cv} beforeExport={beforeExport} save={save} notify={notify} />
    <CvShare cv={cv} beforeExport={beforeExport} notify={notify} />
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Before you send it")}</h2></div>
      {missing.length ? <Findings items={missing} onGo={onGo} /> : <p className="link-note">{t("Nothing is missing. Read it once more, or ask someone else to.")}</p>}
      {letters.length > 0 && <ul className="cv-notices">{letters.map(({ letter, count }) => (
        <li key={letter.id}><span>{count === 1 ? t("Letter “{0}” has one thing to look at.", letterName(letter)) : t("Letter “{1}” has {0} things to look at.", count, letterName(letter))}</span><button type="button" className="text-button" aria-label={t("Go there: letter “{0}”", letterName(letter))} onClick={() => onLetter(letter.id)}>{t("Go there")}</button></li>))}</ul>}
      <p className="link-note">{t("To change your CV later on another computer, keep a backup too: open My CVs.")}</p>
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Online applications")}</h2></div>
      {systems.length ? <Findings items={systems} onGo={onGo} /> : <p className="link-note">{t("Applicant tracking systems should be able to read this CV: usual section titles, one column, and no pictures.")}</p>}
      <PlainText cv={cv} page={page} beforeExport={beforeExport} />
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Your writing")}</h2></div>
      {writing.length ? <Findings items={writing} onGo={onGo} /> : <p className="link-note">{t("Nothing stands out. These checks look at numbers, first words, long points, dates, and length.")}</p>}
      {writing.length > 0 && <p className="link-note">{t("These are suggestions. You know your work best.")}</p>}
    </section>
    <Match cv={cv} advert={advert} onAdvert={onAdvert} />
    <PageFields page={page} kind="CV" onlyPage={onlyPage} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport} />
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Design it freely")}</h2></div>
      <p className="link-note">{t("Make a copy you can move and restyle piece by piece. It is separate: changes you make in this form later will not reach the copy.")}</p>
      <button type="button" className="panel-export-button" onClick={onCustomize}><PenTool size={14} />{t("Copy to the design editor")}</button>
    </section>
  </>;
}
