// The CV editor: a form in three steps beside the pages it makes.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { Download, FileText, PencilLine, PenTool, Redo2, Undo2 } from "lucide-react";
import { readCv, writeCv } from "./cv";
import type { Cv } from "./cv";
import { cvDesign } from "./cvDesigns";
import { CvDesignPanel } from "./CvDesignPanel";
import { notices } from "./cvEdit";
import { CvForm } from "./CvForm";
import type { Edit, Target } from "./CvForm";
import { sampleCv, sampleIds } from "./cvSamples";
import type { FlatProps } from "./DocEditor";
import { Drawing } from "./Drawing";
import type { PrintPage } from "./docLayout";
import { PageFields } from "./PageFields";
import { printPages } from "./print";
import { withSurface } from "./render";
import { ToolButton } from "./ToolButton";

const steps = [{ id: "content", name: "Content" }, { id: "design", name: "Design" }, { id: "finish", name: "Check and download" }] as const;
type Step = (typeof steps)[number]["id"];
type Sheet = { id: string; picture: HTMLCanvasElement; spots: NonNullable<PrintPage["spots"]> };

/** The pages, as they export. Clicking words goes to where they are typed. */
function Pages({ sheets, failed, width, height, onPick }: { sheets: Sheet[] | null; failed: boolean; width: number; height: number; onPick: (field: string) => void }) {
  /** The smallest part under the pointer. */
  const spotAt = (event: MouseEvent<HTMLElement>, { spots }: Sheet) => {
    const frame = event.currentTarget.getBoundingClientRect(), scale = width / frame.width, x = (event.clientX - frame.left) * scale, y = (event.clientY - frame.top) * scale;
    return spots.filter(({ box }) => x >= box.left - 6 && x <= box.left + box.width + 6 && y >= box.top - 3 && y <= box.top + box.height + 3).sort((a, b) => a.box.height - b.box.height)[0];
  };
  const [over, setOver] = useState<{ sheet: string; spot: Sheet["spots"][number] } | null>(null);
  if (failed) return <p role="alert">This CV could not be drawn.</p>;
  if (!sheets) return <p role="status">Drawing your CV…</p>;
  // The form reaches every part with a keyboard, so the pictures are only a shortcut.
  return sheets.map((sheet, index) => (
    <div key={sheet.id} className={`cv-sheet ${over?.sheet === sheet.id ? "over" : ""}`} style={{ maxWidth: width }} onMouseMove={(event) => { const spot = spotAt(event, sheet); if (spot !== over?.spot) setOver(spot ? { sheet: sheet.id, spot } : null); }}
      onMouseLeave={() => setOver(null)} onClick={(event) => { const spot = spotAt(event, sheet); if (spot) onPick(spot.field); }}>
      <Drawing canvas={sheet.picture} label={`Page ${index + 1} of ${sheets.length}`} />
      {over?.sheet === sheet.id && <i aria-hidden="true" style={{
        left: `${(over.spot.box.left - 6) / width * 100}%`, top: `${(over.spot.box.top - 3) / height * 100}%`, width: `${(over.spot.box.width + 12) / width * 100}%`, height: `${(over.spot.box.height + 6) / height * 100}%`,
      }} />}
    </div>
  ));
}

export function CvEditor({ page, pages, pendingRef, onChange, onPage, onTravel, canUndo, canRedo, onCopy, onDelete, onExport, onCustomize, notify }: FlatProps & { onCustomize: () => void }) {
  const { json, width, height } = page;
  const [cv, setCv] = useState<Cv>(() => readCv(json));
  const live = useRef(cv), saved = useRef(json), waiting = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [step, setStep] = useState<Step>("content"), [showPage, setShowPage] = useState(false), [target, setTarget] = useState<Target | null>(null);
  const [sheets, setSheets] = useState<Sheet[] | null>(null), [failed, setFailed] = useState(false);
  const pane = useRef<HTMLDivElement>(null);

  // Undo, another tab, or a file can change the CV from outside. What was typed here comes back unchanged.
  useLayoutEffect(() => {
    if (json === saved.current) return;
    saved.current = json;
    live.current = readCv(json);
    setCv(live.current);
  }, [json]);

  const flush = useCallback(() => {
    const key = waiting.current?.key;
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = null;
    const next = writeCv(live.current);
    if (next === saved.current) return;
    saved.current = next;
    onChange(next, key);
  }, [onChange]);
  const flushNow = useRef(flush);
  useLayoutEffect(() => { flushNow.current = flush; });
  useEffect(() => {
    const save = () => flushNow.current();
    pendingRef.current = save;
    window.addEventListener("pagehide", save);
    return () => { save(); pendingRef.current = null; window.removeEventListener("pagehide", save); };
  }, [pendingRef]);
  const edit: Edit = (change, key) => {
    // Another field, or a button, starts a new step to undo.
    if (waiting.current && waiting.current.key !== key) flush();
    live.current = change(live.current);
    setCv(live.current);
    if (!key) { flush(); return; }
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = { key, timer: setTimeout(() => flushNow.current(), 400) };
  };

  // The pages follow the form after a short pause.
  const words = writeCv(cv), first = useRef(true);
  useEffect(() => {
    let current = true;
    const draw = async () => {
      const drawn: Sheet[] = [];
      for (const sheet of await printPages({ id: "cv", name: "CV", type: "cv", json: words, width, height })) {
        if (!current) return;
        drawn.push({ id: sheet.id, spots: sheet.spots ?? [], picture: await withSurface(sheet, (surface) => surface.toCanvasElement(1.5)) });
      }
      if (current) { setSheets(drawn); setFailed(false); }
    };
    const timer = setTimeout(() => { draw().catch(() => { if (current) setFailed(true); }); }, first.current ? 0 : 200);
    first.current = false;
    return () => { current = false; clearTimeout(timer); };
  }, [words, width, height]);

  const open = (next: Step) => { setStep(next); setShowPage(false); pane.current?.scrollTo({ top: 0 }); };
  const goTo = (field: string) => { setStep("content"); setShowPage(false); setTarget((before) => ({ field, turn: (before?.turn ?? 0) + 1 })); };
  /** Undo works on the whole CV from any field, so it never stops at the edge of one. */
  const keys = (event: KeyboardEvent) => {
    const letter = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (letter !== "z" && letter !== "y")) return;
    event.preventDefault();
    event.stopPropagation();
    onTravel(letter === "y" || event.shiftKey ? 1 : -1);
  };
  const choose = (event: KeyboardEvent, index: number) => {
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: steps.length - 1 }[event.key];
    if (to === undefined || !steps[to]) return;
    event.preventDefault();
    open(steps[to].id);
    document.getElementById(`cv-tab-${steps[to].id}`)?.focus();
  };
  const found = step === "finish" ? notices(cv, cv.sample && sampleIds.includes(cv.sample) ? sampleCv(cv.sample) : undefined) : [];
  const design = cvDesign(cv.look.template), count = sheets?.length ?? null;
  return <>
    <div className="flat-toolbar" role="toolbar" aria-label="CV tools">
      <ToolButton label="Undo (Ctrl Z)" icon={Undo2} onRun={() => onTravel(-1)} disabled={!canUndo} />
      <ToolButton label="Redo (Ctrl Shift Z)" icon={Redo2} onRun={() => onTravel(1)} disabled={!canRedo} />
      <span className="flat-space" />
      <button type="button" className="cv-switch" aria-pressed={showPage} onClick={() => setShowPage(!showPage)}>{showPage ? <PencilLine size={15} /> : <FileText size={15} />}{showPage ? "Back to the form" : "See the page"}</button>
    </div>
    <div className={`flat-body cv-editor ${showPage ? "show-page" : ""}`}>
      <div className="cv-form" onKeyDown={keys}>
        <div className="cv-steps" role="tablist" aria-label="Steps">
          {steps.map(({ id, name }, index) => (
            <button key={id} id={`cv-tab-${id}`} type="button" role="tab" aria-selected={step === id} aria-controls="cv-step" tabIndex={step === id ? 0 : -1} onClick={() => open(id)} onKeyDown={(event) => choose(event, index)}>{name}</button>
          ))}
        </div>
        <div ref={pane} id="cv-step" className="cv-form-scroll" role="tabpanel" aria-labelledby={`cv-tab-${step}`}>
          {step === "content" ? <CvForm cv={cv} edit={edit} target={target} notify={notify} />
            : step === "design" ? <CvDesignPanel cv={cv} paper={{ width, height }} count={count} edit={edit} onPaper={(paper) => { flush(); onPage(paper); }} notify={notify} />
            : <>
              <section className="properties-section">
                <div className="section-heading"><h2>Before you send it</h2></div>
                {found.length ? <ul className="cv-notices">{found.map(({ text, field }, index) => (
                  <li key={index}><span>{text}</span>{field && <button type="button" className="text-button" onClick={() => goTo(field)}>Go there</button>}</li>
                ))}</ul> : <p className="link-note">Nothing is missing. Read it once more, or ask someone else to.</p>}
                <p className="link-note">Employers need the PDF. To change your CV later on another computer, keep a backup too: open <strong>My CVs</strong>.</p>
                <p className="link-note">{design.info.ats ? "This template suits online applications: one column, and no pictures." : "This template is made for people to read. For online applications, choose one marked ATS-friendly."}</p>
              </section>
              <PageFields page={page} kind="CV" onlyPage={pages.length < 2} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport} />
              <section className="properties-section">
                <div className="section-heading"><h2>Design it freely</h2></div>
                <p className="link-note">Make a copy you can move and restyle piece by piece. It is separate: changes you make in this form later will not reach the copy.</p>
                <button type="button" className="panel-export-button" onClick={onCustomize}><PenTool size={14} />Copy to the design editor</button>
              </section>
            </>}
          {step !== "finish" && <button type="button" className="panel-export-button cv-next" onClick={() => open(step === "content" ? "design" : "finish")}>
            {step === "content" ? "Next: Design" : <><Download size={14} />Next: Check and download</>}</button>}
        </div>
      </div>
      <div className="doc-scroll cv-sheets" tabIndex={0} role="region" aria-label="CV pages">
        <Pages sheets={sheets} failed={failed} width={width} height={height} onPick={goTo} />
      </div>
    </div>
    <div className="flat-status">
      <span role="status">{count ? `${count} ${count === 1 ? "page" : "pages"}` : ""}</span>
    </div>
  </>;
}
