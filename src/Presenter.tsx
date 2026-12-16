import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize, Minimize, NotebookText, Pause, Play, Volume2, X } from "lucide-react";
import type { Page } from "./schema";
import { clock, slideOf } from "./slides";
import { SlideShow } from "./slideShow";
import type { ShowState } from "./slideShow";
import { useThumbnails } from "./store";

const notesStyle = `
  body { margin: 0; padding: 20px; font: 16px/1.6 system-ui, sans-serif; background: #17201c; color: #f1f4f0; }
  .head { display: flex; gap: 16px; align-items: center; justify-content: space-between; font-variant-numeric: tabular-nums; }
  .head strong { font-size: 28px; }
  .pictures { display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin: 16px 0; }
  .pictures figure { margin: 0; } .pictures img { width: 100%; max-height: 40vh; object-fit: contain; background: #000; border-radius: 6px; }
  figcaption { font-size: 13px; opacity: 0.75; }
  .notes { white-space: pre-wrap; font-size: 20px; }
  button { font: inherit; min-height: 44px; padding: 0 18px; border: 1px solid #5d6c64; border-radius: 8px; background: #26332d; color: inherit; cursor: pointer; }
  button:focus-visible { outline: 3px solid #8fd9b6; }`;

function BarButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>{children}</button>;
}

type Props = { pages: Page[]; from: number; onClose: () => void };
/** Plays artboards as slides on a screen of their own. It only reads the project. */
export function Presenter({ pages, from, onClose }: Props) {
  // The deck stays as it was when the presentation started.
  const [slides] = useState(pages);
  const root = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), show = useRef<SlideShow | null>(null);
  const [state, setState] = useState<ShowState>({ index: from, paused: false, ended: false, ready: false, blocked: false });
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true);
  const [notes, setNotes] = useState(false);
  const [notesWindow, setNotesWindow] = useState<Window | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const sleep = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Whether leaving fullscreen should end the show. The button that leaves it clears this first. */
  const wasFull = useRef(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const thumbnails = useThumbnails();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, app = document.getElementById("root")!;
    app.inert = true;
    root.current!.focus();
    const player = new SlideShow(host.current!, slides, matchMedia("(prefers-reduced-motion: reduce)").matches, setState);
    show.current = player;
    void player.go(from);
    const timer = setInterval(() => { if (!player.state.paused && !player.state.ended) setElapsed((seconds) => seconds + 1); }, 1000);
    const screenChanged = () => {
      const now = !!document.fullscreenElement;
      setFull(now);
      // Escape leaves fullscreen without telling the page, and people expect it to end the show.
      if (wasFull.current && !now) close.current();
      wasFull.current = now;
    };
    document.addEventListener("fullscreenchange", screenChanged);
    root.current!.requestFullscreen?.().catch(() => { /* It also plays inside the window. */ });
    return () => {
      player.close();
      clearInterval(timer);
      document.removeEventListener("fullscreenchange", screenChanged);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      app.inert = false;
      before?.focus();
    };
  }, [slides, from]);
  useEffect(() => () => notesWindow?.close(), [notesWindow]);

  const next = () => { if (state.ended) onClose(); else show.current?.next(); };
  const back = () => show.current?.back();
  const toggle = () => show.current?.toggle();
  const stir = () => {
    setAwake(true);
    clearTimeout(sleep.current);
    sleep.current = setTimeout(() => setAwake(false), 2600);
  };
  const keys = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === "Tab") { stir(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null, onButton = target?.tagName === "BUTTON";
    // Long notes scroll with the keyboard while they have focus.
    if (target?.className === "presenter-notes" && /^(Arrow(Up|Down)|Page(Up|Down))$/.test(event.key)) return;
    const action: Record<string, (() => void) | undefined> = {
      ArrowRight: next, ArrowDown: next, PageDown: next, ArrowLeft: back, ArrowUp: back, PageUp: back, Backspace: back,
      // A focused button keeps its own Space and Enter.
      " ": onButton ? undefined : next, Enter: onButton ? undefined : next,
      Home: () => void show.current?.go(0), End: () => void show.current?.go(slides.length - 1),
      p: toggle, n: () => setNotes((open) => !open), Escape: onClose,
    };
    const run = action[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!run) return;
    event.preventDefault();
    run();
  };
  const latestKeys = useRef(keys);
  useEffect(() => { latestKeys.current = keys; });
  useEffect(() => {
    // Caught before the editor sees them, wherever the focus is, so no shortcut can change the design.
    const pressed = (event: KeyboardEvent) => latestKeys.current(event);
    window.addEventListener("keydown", pressed, true);
    return () => window.removeEventListener("keydown", pressed, true);
  }, []);
  useEffect(() => () => clearTimeout(sleep.current), []);
  const openNotes = () => {
    // Browsers can leave fullscreen when a window opens, which must not end the show.
    wasFull.current = false;
    const popup = window.open("", "framelab-notes", "width=900,height=700");
    // Browsers can refuse a second window. The notes then open under the slide.
    if (!popup) { setNotes(true); return; }
    popup.document.title = "Speaker notes";
    popup.document.body.replaceChildren();
    popup.addEventListener("pagehide", () => setNotesWindow(null));
    popup.addEventListener("keydown", (event) => latestKeys.current(event));
    setNotesWindow(popup);
    setNotes(false);
  };
  const toggleFull = () => {
    if (document.fullscreenElement) { wasFull.current = false; void document.exitFullscreen(); }
    else void root.current?.requestFullscreen?.().catch(() => {});
  };
  const page = slides[state.index], following = slides[state.index + 1];
  const words = slideOf(page).notes || "No notes for this slide.";
  const place = `${state.index + 1} / ${slides.length}`;
  return createPortal(
    <div ref={root} className={`presenter ${awake || state.paused || state.ended ? "awake" : ""}`} role="dialog" aria-modal="true" aria-label="Presentation" tabIndex={-1}
      data-slide={state.index} data-ready={state.ready} onPointerMove={stir}>
      <div className="presenter-stage" onPointerDown={(event: PointerEvent) => { touch.current = { x: event.clientX, y: event.clientY }; }}
        onPointerCancel={() => { touch.current = null; }}
        onPointerUp={(event: PointerEvent) => {
          const start = touch.current;
          touch.current = null;
          if (!start || event.button) return;
          const across = event.clientX - start.x, down = event.clientY - start.y;
          if (Math.abs(across) > 50 && Math.abs(across) > Math.abs(down)) { if (across > 0) back(); else next(); }
          else if (Math.hypot(across, down) < 12) next();
        }}>
        <div ref={host} className="presenter-host" />
        {!state.ready && !state.ended && <p className="presenter-message" role="status">Getting the slide ready…</p>}
        {state.ended && <p className="presenter-message" role="status">End of the presentation</p>}
      </div>
      {notes && <section className="presenter-notes" aria-label="Speaker notes" tabIndex={0}>{words}</section>}
      <p className="visually-hidden" aria-live="polite">{state.ended ? "End of the presentation" : `Slide ${state.index + 1} of ${slides.length}${state.paused ? ", paused" : ""}`}</p>
      {/* A click must not take focus, or Space would press that button again instead of moving on. */}
      <div className="presenter-bar" role="toolbar" aria-label="Presentation controls" onMouseDown={(event) => event.preventDefault()}>
        <BarButton label="Previous" onClick={back}><ChevronLeft /></BarButton>
        <BarButton label={state.paused ? "Resume" : "Pause"} onClick={toggle}>{state.paused ? <Play /> : <Pause />}</BarButton>
        <BarButton label="Next" onClick={next}><ChevronRight /></BarButton>
        <span className="presenter-place">{place}</span>
        <span className="presenter-time" role="timer" aria-label="Time so far">{clock(elapsed)}</span>
        {state.blocked && <BarButton label="Turn on sound" onClick={() => { show.current?.pause(); show.current?.resume(); }}><Volume2 /></BarButton>}
        <BarButton label="Notes under the slide" pressed={notes} onClick={() => setNotes(!notes)}><NotebookText /></BarButton>
        <button className="presenter-wide" onClick={openNotes}>Notes in a window</button>
        {document.fullscreenEnabled && <BarButton label={full ? "Leave fullscreen" : "Fullscreen"} onClick={toggleFull}>{full ? <Minimize /> : <Maximize />}</BarButton>}
        <BarButton label="End presentation" onClick={onClose}><X /></BarButton>
      </div>
      {notesWindow && createPortal(<>
        <style>{notesStyle}</style>
        <div className="head"><strong>{clock(elapsed)}</strong><span>Slide {place}{state.paused ? " · Paused" : ""}</span>
          <span><button onClick={back}>Previous</button> <button onClick={toggle}>{state.paused ? "Resume" : "Pause"}</button> <button onClick={next}>Next</button></span></div>
        <div className="pictures">
          <figure><img src={thumbnails[page.id]?.url} alt="" /><figcaption>Now: {page.name}</figcaption></figure>
          <figure>{following && <img src={thumbnails[following.id]?.url} alt="" />}<figcaption>{following ? `Next: ${following.name}` : "This is the last slide"}</figcaption></figure>
        </div>
        <div className="notes">{words}</div>
      </>, notesWindow.document.body)}
    </div>, document.body);
}
