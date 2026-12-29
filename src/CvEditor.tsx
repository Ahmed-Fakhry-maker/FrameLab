// The CV editor: a form in three steps beside the pages it makes.
import { followCvLanguage, later, setUiLanguage, t, uiLanguage, watchUiLanguage } from "./i18n";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { ChevronDown, ChevronUp, Download, FileText, Languages, Minus, PencilLine, Plus, Redo2, Undo2 } from "lucide-react";
import { readCv, writeCv } from "./cv";
import type { Cv } from "./cv";
import { CvDesignPanel } from "./CvDesignPanel";
import { CvForm } from "./CvForm";
import type { Edit, Target } from "./CvForm";
import { CvFinish } from "./CvFinish";
import { FormDivider } from "./CvDivider";
import { savedFormWidth, turnPage, usePageAt, usePanZoom, useSwipe } from "./cvGestures";
import { wordsOf } from "./cvLanguage";
import type { Anchor, ZoomControl } from "./cvGestures";
import { CvLetters } from "./CvLetters";
import type { FlatProps } from "./DocEditor";
import { Drawing } from "./Drawing";
import type { PrintPage } from "./docLayout";
import { cvPages } from "./print";
import { withSurface } from "./render";
import { ToolButton } from "./ToolButton";
import { TooltipButton } from "./TooltipButton";

const steps = [{ id: "content", name: later("Content") }, { id: "design", name: later("Design") }, { id: "letters", name: later("Letters") }, { id: "finish", name: later("Finish") }] as const;
const next = { content: later("Next: Design"), design: later("Next: Letters"), letters: later("Next: Check and download") };
type Step = (typeof steps)[number]["id"];
type Sheet = { id: string; json: string; picture: HTMLCanvasElement; spots: NonNullable<PrintPage["spots"]> };
/** How big the pages are: as wide as there is room for, or a share of their printed size. */
type Zoom = "fit" | number;
const ZOOMS = [50, 75, 100, 125, 150, 175, 200];
/** Pinching goes between these, or down to the width that fits when that is smaller. */
const LARGEST = ZOOMS.at(-1)!;
/** On a phone, where the form and the page take turns. */
const TAKING_TURNS = "(max-width: 599px)";
/** Pixels drawn for each pixel of the page: enough for the screen at this size, and never so many that memory runs out. */
const sharpness = (zoom: Zoom, ratio: number) => Math.min(4, Math.max(1.5, Math.ceil((zoom === "fit" ? 1 : zoom / 100) * ratio * 2) / 2));

/** The pages, as they export. Clicking words goes to where they are typed. */
function Pages({ sheets, failed, width, height, zoom, rtl, onPick }: { sheets: Sheet[] | null; failed: boolean; width: number; height: number; zoom: Zoom; rtl: boolean; onPick: (field: string) => void }) {
  /** The smallest part under the pointer. */
  const spotAt = (event: MouseEvent<HTMLElement>, { spots }: Sheet) => {
    const frame = event.currentTarget.getBoundingClientRect(), scale = width / frame.width, x = (event.clientX - frame.left) * scale, y = (event.clientY - frame.top) * scale;
    return spots.filter(({ box }) => x >= box.left - 6 && x <= box.left + box.width + 6 && y >= box.top - 3 && y <= box.top + box.height + 3).sort((a, b) => a.box.height - b.box.height)[0];
  };
  const [over, setOver] = useState<{ sheet: string; spot: Sheet["spots"][number] } | null>(null);
  if (failed) return <p role="alert">{t("This page could not be drawn.")}</p>;
  if (!sheets) return <p role="status">{t("Drawing the page…")}</p>;
  // The form reaches every part with a keyboard, so the pictures are only a shortcut.
  return sheets.map((sheet, index) => (
    <div key={sheet.id} className={`cv-sheet ${over?.sheet === sheet.id ? "over" : ""}`} data-dir={rtl ? "rtl" : "ltr"} style={{ "--page-width": `${width}px`, ...(zoom === "fit" ? {} : { "--zoom-width": `${Math.round(width * zoom / 100)}px` }) } as CSSProperties} onMouseMove={(event) => { const spot = spotAt(event, sheet); if (spot !== over?.spot) setOver(spot ? { sheet: sheet.id, spot } : null); }}
      onMouseLeave={() => setOver(null)} onClick={(event) => { const spot = spotAt(event, sheet); if (spot) onPick(spot.field); }}>
      <Drawing canvas={sheet.picture} label={t("Page {0} of {1}", index + 1, sheets.length)} />
      {over?.sheet === sheet.id && <i aria-hidden="true" style={{
        left: `${(over.spot.box.left - 6) / width * 100}%`, top: `${(over.spot.box.top - 3) / height * 100}%`, width: `${(over.spot.box.width + 12) / width * 100}%`, height: `${(over.spot.box.height + 6) / height * 100}%`,
      }} />}
    </div>
  ));
}

export function CvEditor({ page, pages, pendingRef, onChange, onPage, onTravel, canUndo, canRedo, onCopy, onDelete, onExport, onCustomize, save, notify }: FlatProps & { onCustomize: () => void; save: (file: Blob, name: string) => void }) {
  const { json, width, height } = page;
  const [cv, setCv] = useState<Cv>(() => readCv(json));
  const live = useRef(cv), saved = useRef(json), waiting = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const language = useSyncExternalStore(watchUiLanguage, uiLanguage);
  // Before it is painted, so an English CV never shows an Arabic form first.
  useLayoutEffect(() => followCvLanguage(cv.language ?? "en"), [cv.language]);
  const [step, setStep] = useState<Step>("content"), [showPage, setShowPage] = useState(false), [target, setTarget] = useState<Target | null>(null);
  /** The letter being written. The pages show it in place of the CV. */
  const [letterId, setLetterId] = useState<string | null>(null), letter = step === "letters" ? cv.letters?.find(({ id }) => id === letterId) : undefined, shownLetter = letter?.id;
  const [drawn, setDrawn] = useState<{ letter?: string; sheets: Sheet[] } | null>(null), [failed, setFailed] = useState(false), [advert, setAdvert] = useState("");
  const pane = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<Zoom>("fit"), [ratio, setRatio] = useState(() => window.devicePixelRatio || 1), sharp = sharpness(zoom, ratio);
  // The browser's own zoom changes how many screen pixels a page pixel takes, and the pages are drawn again to match.
  useEffect(() => {
    const changed = () => setRatio(window.devicePixelRatio || 1);
    window.addEventListener("resize", changed);
    return () => window.removeEventListener("resize", changed);
  }, []);
  /** The point at the middle of the view stays there when the pages grow or shrink. */
  /** The point under the fingers or the pointer stays there too. */
  const middle = useRef<{ x: number; y: number; at: Anchor } | null>(null);
  const zoomTo = (next: Zoom, anchor?: Anchor) => {
    const box = view.current;
    if (box) {
      const at = anchor ?? { x: box.clientWidth / 2, y: box.clientHeight / 2 };
      // Several zooms in one frame keep the first point, since the scroll has not moved yet.
      middle.current ??= { x: (box.scrollLeft + at.x) / box.scrollWidth, y: (box.scrollTop + at.y) / box.scrollHeight, at };
    }
    setZoom(next);
  };
  useLayoutEffect(() => {
    const box = view.current, to = middle.current;
    middle.current = null;
    if (box && to) box.scrollTo({ left: to.x * box.scrollWidth - to.at.x, top: to.y * box.scrollHeight - to.at.y });
  }, [zoom]);
  /** How big the pages are now, when they fit. */
  const shown = () => zoom !== "fit" ? zoom : Math.round((view.current?.querySelector(".cv-sheet")?.getBoundingClientRect().width ?? width) / width * 100);
  /** The size at which the pages fit the view. */
  const fitted = () => { const box = view.current; return box ? Math.round((box.clientWidth - 32) / width * 100) : 100; };
  const zoomBy = (by: 1 | -1, anchor?: Anchor) => {
    const now = shown(), next = by > 0 ? ZOOMS.find((value) => value > now) : ZOOMS.findLast((value) => value < now);
    if (next) zoomTo(next, anchor);
  };
  const gestures = useRef<ZoomControl>(null!);
  // Gestures read the latest values when they happen.
  useLayoutEffect(() => { gestures.current = {
    shown,
    zoomTo: (next, anchor) => {
      const value = Math.round(Math.min(LARGEST, Math.max(Math.min(ZOOMS[0], fitted()), next)));
      if (value !== shown()) zoomTo(value, anchor);
    },
    step: zoomBy,
    // A pinch that ends at or below the width that fits goes back to Fit.
    settle: () => { if (zoom !== "fit" && zoom <= fitted()) zoomTo("fit"); },
  }; });
  usePanZoom(view, gestures);
  const body = useRef<HTMLDivElement>(null), pageShown = useRef(showPage);
  useLayoutEffect(() => { pageShown.current = showPage; }, [showPage]);
  const turns = useRef({ active: () => matchMedia(TAKING_TURNS).matches, showPage: () => pageShown.current, show: setShowPage });
  useSwipe(body, turns);
  /** The form's width, when someone dragged the line beside it. */
  const [formWidth, setFormWidth] = useState(savedFormWidth);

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
      const sheets: Sheet[] = [];
      for (const sheet of await cvPages({ id: "cv", name: "CV", type: "cv", json: words, width, height }, shownLetter)) {
        if (!current) return;
        sheets.push({ id: sheet.id, json: sheet.json ?? "", spots: sheet.spots ?? [], picture: await withSurface(sheet, (surface) => surface.toCanvasElement(sharp)) });
      }
      if (current) { setDrawn({ letter: shownLetter, sheets }); setFailed(false); }
    };
    const timer = setTimeout(() => { draw().catch(() => { if (current) setFailed(true); }); }, first.current ? 0 : 200);
    first.current = false;
    return () => { current = false; clearTimeout(timer); };
  }, [words, width, height, shownLetter, sharp]);
  /** The CV's own pages, unless a letter is still showing. */
  const sheets = drawn?.sheets ?? null, own = drawn && !drawn.letter ? drawn.sheets : null;
  /** The page in view, found again whenever the pages are drawn, resized or shown. */
  const layout = useMemo(() => ({ sheets, zoom, showPage }), [sheets, zoom, showPage]), at = usePageAt(view, layout);

  /** Back to the top of the step. On short screens the whole editor scrolls instead of the form, so bring the steps into view. */
  const toTop = () => {
    const box = pane.current;
    box?.scrollTo({ top: 0 });
    const form = box?.parentElement;
    if (form && form.getBoundingClientRect().top < 0) form.scrollIntoView({ block: "start" });
  };
  const open = (next: Step) => { setStep(next); setShowPage(false); toTop(); };
  const goTo = (field: string) => { setStep(field.startsWith("letter/") ? "letters" : "content"); setShowPage(false); setTarget((before) => ({ field, turn: (before?.turn ?? 0) + 1 })); };
  /** Undo works on the whole CV from any field, so it never stops at the edge of one. */
  const keys = (event: KeyboardEvent) => {
    const letter = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (letter !== "z" && letter !== "y")) return;
    event.preventDefault();
    event.stopPropagation();
    onTravel(letter === "y" || event.shiftKey ? 1 : -1);
  };
  const choose = (event: KeyboardEvent, index: number) => {
    const ahead = language === "ar" ? -1 : 1, to = { ArrowRight: index + ahead, ArrowLeft: index - ahead, Home: 0, End: steps.length - 1 }[event.key];
    if (to === undefined || !steps[to]) return;
    event.preventDefault();
    open(steps[to].id);
    document.getElementById(`cv-tab-${steps[to].id}`)?.focus();
  };
  const count = sheets?.length ?? null, side = { lang: language, dir: language === "ar" ? "rtl" : "ltr" }, other = language === "ar" ? "en" : "ar";
  return <>
    {/* Outside the form, which phones hide while the page is shown. */}
    <h1 className="visually-hidden" {...side}>{t("CV editor")}</h1>
    <div className="flat-toolbar" {...side} role="toolbar" aria-label={t("CV tools")}>
      <ToolButton label={t("Undo (Ctrl Z)")} icon={Undo2} onRun={() => onTravel(-1)} disabled={!canUndo} />
      <ToolButton label={t("Redo (Ctrl Shift Z)")} icon={Redo2} onRun={() => onTravel(1)} disabled={!canRedo} />
      <span className="flat-space" />
      <button type="button" className="cv-ui-language" lang={other} onClick={() => setUiLanguage(other)}><Languages size={15} />{other === "ar" ? "العربية" : "English"}</button>
      <button type="button" className="cv-switch" aria-pressed={showPage} onClick={() => setShowPage(!showPage)}>{showPage ? <PencilLine size={15} /> : <FileText size={15} />}{showPage ? t("Back to the form") : t("See the page")}</button>
    </div>
    <div ref={body} className={`flat-body cv-editor ${showPage ? "show-page" : ""}`} style={formWidth ? { "--cv-form-width": `${formWidth}px` } as CSSProperties : undefined}>
      <div className="cv-form" {...side} onKeyDown={keys}>
        <div className="cv-steps" role="tablist" aria-label={t("Steps")}>
          {steps.map(({ id, name }, index) => (
            <button key={id} id={`cv-tab-${id}`} type="button" role="tab" aria-selected={step === id} aria-controls="cv-step" tabIndex={step === id ? 0 : -1} onClick={() => open(id)} onKeyDown={(event) => choose(event, index)}>{t(name)}</button>
          ))}
        </div>
        <div ref={pane} key={language} id="cv-step" className="cv-form-scroll" role="tabpanel" aria-labelledby={`cv-tab-${step}`}>
          {step === "content" ? <CvForm cv={cv} edit={edit} target={target} notify={notify} />
            : step === "design" ? <CvDesignPanel cv={cv} paper={{ width, height }} count={own?.length ?? null} edit={edit} onPaper={(paper) => { flush(); onPage(paper); }} notify={notify} />
            : step === "letters" ? <CvLetters cv={cv} us={width === 816} open={letterId} onOpen={(id) => { setLetterId(id); toTop(); }} edit={edit} target={target} notify={notify} />
            : <CvFinish cv={cv} page={page} sheets={own} advert={advert} onAdvert={setAdvert} onlyPage={pages.length < 2} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport}
              onCustomize={onCustomize} onGo={({ field, design }) => { if (design) open("design"); else if (field) goTo(field); }} onLetter={(id) => { setLetterId(id); open("letters"); }}
              beforeExport={() => { flush(); return { ...page, json: saved.current }; }} save={save} notify={notify} />}
          {step !== "finish" && <button type="button" className="panel-export-button cv-next" onClick={() => open(steps[steps.findIndex(({ id }) => id === step) + 1].id)}>
            {step === "letters" && <Download size={14} />}{t(next[step])}</button>}
        </div>
      </div>
      <FormDivider onWidth={setFormWidth} />
      <div ref={view} className={`doc-scroll cv-sheets ${zoom === "fit" ? "" : "zoomed"}`} tabIndex={0} role="region" aria-label={letter ? t("Letter pages") : t("CV pages")}>
        <Pages sheets={sheets} failed={failed} width={width} height={height} zoom={zoom} rtl={!!wordsOf(cv).rtl} onPick={goTo} />
      </div>
    </div>
    <div className="flat-status" {...side}>
      <span role="status" className="cv-count">{count ? count === 1 ? t("1 page") : t("{0} pages", count) : ""}</span>
      {/* Straight to the start of a page, however far in a zoomed page someone has scrolled. */}
      {count ? <div className="cv-turn" role="group" aria-label={t("Pages")}>
        <TooltipButton className="icon-button" title={t("Previous page")} aria-disabled={at.start} onClick={() => { if (!at.start) turnPage(view.current, at, -1); }}><ChevronUp size={16} /></TooltipButton>
        <span>{t("Page {0} of {1}", Math.min(at.index, count - 1) + 1, count)}</span>
        <TooltipButton className="icon-button" title={t("Next page")} aria-disabled={at.index >= count - 1} onClick={() => { if (at.index < count - 1) turnPage(view.current, at, 1); }}><ChevronDown size={16} /></TooltipButton>
      </div> : null}
      <span className="flat-space" />
      {/* Phones show these with the page, which can also be pinched. */}
      <div className="cv-zoom" role="group" aria-label={t("Page size")}>
        <TooltipButton className="icon-button" title={t("Smaller")} aria-disabled={zoom !== "fit" && zoom <= ZOOMS[0]} onClick={() => zoomBy(-1)}><Minus size={16} /></TooltipButton>
        <select aria-label={t("Page size")} value={String(zoom)} onChange={(event) => zoomTo(event.target.value === "fit" ? "fit" : Number(event.target.value))}>
          <option value="fit">{t("Fit")}</option>
          {(zoom === "fit" || ZOOMS.includes(zoom) ? ZOOMS : [...ZOOMS, zoom].sort((a, b) => a - b)).map((value) => <option key={value} value={value}>{t("{0}%", value)}</option>)}
        </select>
        <TooltipButton className="icon-button" title={t("Larger")} aria-disabled={zoom !== "fit" && zoom >= LARGEST} onClick={() => zoomBy(1)}><Plus size={16} /></TooltipButton>
      </div>
    </div>
  </>;
}
