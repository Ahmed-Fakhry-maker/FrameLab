// The document editor. The browser shows the text and the cursor; every change goes through the
// rules in doc.ts first, so what is saved never depends on what a browser does to the page.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ClipboardEvent, DragEvent, KeyboardEvent, RefObject } from "react";
import { AlignCenter, AlignLeft, AlignRight, Bold, ChartColumn, Image, Italic, Link2, Minus, Plus, Redo2, SeparatorHorizontal, Settings2, Trash2, Underline, Undo2 } from "lucide-react";
import { addAsset, assetUrl } from "./assets";
import { CHART_SIZE } from "./chart";
import { drawChart } from "./chartLayers";
import {
  changeBlocks, hasMark, insertBlocks, insertText, isCollapsed, isText, joinBackward, joinForward, kindNames, lengthOf, linkAt, marksAt, newLook,
  outline, readDoc, removeBlock, removeRange, setMarks, splitBlock, textKinds, textOf, writeDoc,
} from "./doc";
import type { Block, Change, Doc, DocLook, ImageBlock, Marks, Point, Range, TextKind } from "./doc";
import { copyBlocks, pastedBlocks, selected } from "./docClipboard";
import { measures, paginate, PAGE_GAP, renderBlocks, styleFlow, touched } from "./docLayout";
import { bundledFonts, loadFonts, systemFonts } from "./fonts";
import { PageFields } from "./PageFields";
import { linkAddress, paperOf, paperSizes } from "./paper";
import type { Page } from "./schema";
import { readSheet } from "./sheet";
import { ToolButton } from "./ToolButton";
import { TooltipButton } from "./TooltipButton";

/** What every editor for a page without a canvas is given. */
export type FlatProps = {
  page: Page;
  pages: Page[];
  /** Holds a function that saves typing that is still on its way. */
  pendingRef: RefObject<(() => void) | null>;
  onChange: (json: string, key?: string) => void;
  onPage: (change: Partial<Page>, key?: string) => void;
  onTravel: (direction: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onCopy: () => void;
  onDelete: () => void;
  onExport: () => void;
  notify: (text: string) => void;
};
const START: Point = { block: 0, offset: 0 };
const fontNames = [...bundledFonts, ...systemFonts].sort();
/** Typing these and a space at the start of a paragraph turns it into something else. */
const shortcuts: Record<string, TextKind> = { "-": "bullet", "*": "bullet", "1.": "number", "#": "h1", "##": "h2", ">": "quote" };
const sameRange = (a: Range, b: Range) =>
  a.from.block === b.from.block && a.from.offset === b.from.offset && a.to.block === b.to.block && a.to.offset === b.to.offset;

/** Read an image file's size and store it. */
async function pictureBlock(file: Blob): Promise<ImageBlock> {
  const id = await addAsset(file), image = document.createElement("img");
  image.src = assetUrl(id);
  await image.decode();
  const width = image.naturalWidth || 600, height = image.naturalHeight || 400;
  return { id: crypto.randomUUID(), kind: "image", src: `asset:${id}`, width, height, size: Math.min(100, Math.max(25, Math.round(width / 6))) };
}
function FontField({ label, value, onChange }: { label: string; value: string; onChange: (font: string) => void }) {
  return (
    <label className="stacked-field">{label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {!fontNames.includes(value) && <option>{value}</option>}
        {fontNames.map((font) => <option key={font}>{font}</option>)}
      </select>
    </label>
  );
}

export function DocEditor({ page, pages, pendingRef, onChange, onPage, onTravel, canUndo, canRedo, onCopy, onDelete, onExport, notify }: FlatProps) {
  const scroller = useRef<HTMLDivElement>(null), flow = useRef<HTMLDivElement>(null), gaps = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Doc>(() => readDoc(page.json));
  const live = useRef(doc), saved = useRef(page.json), range = useRef<Range>({ from: START, to: START });
  /** The look chosen for the next letters, before any are typed. */
  const typing = useRef<Marks | null>(null);
  const composing = useRef<Range | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [place, setPlace] = useState<Range>({ from: START, to: START });
  const [marks, setMarksShown] = useState<Marks | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [count, setCount] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [panel, setPanel] = useState(false);
  const [linking, setLinking] = useState<{ range: Range; text: string } | null>(null);
  const picture = useRef<HTMLInputElement>(null);
  const size = measures(page, doc.look), scale = useRef(1);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const json = writeDoc(live.current);
    if (json === saved.current) return;
    saved.current = json;
    onChange(json, "typing");
  }, [onChange]);
  const flushNow = useRef(flush);
  useLayoutEffect(() => { flushNow.current = flush; });
  useEffect(() => {
    const save = () => flushNow.current();
    pendingRef.current = save;
    window.addEventListener("pagehide", save);
    return () => { save(); pendingRef.current = null; window.removeEventListener("pagehide", save); };
  }, [pendingRef]);

  // Between the page's elements and places in the document
  const readPoint = (node: Node, offset: number): Point => {
    const element = root.current!, { blocks } = live.current;
    if (node === element) {
      const index = Math.min(offset, blocks.length - 1);
      return { block: index, offset: offset > index ? lengthOf(blocks[index]) : 0 };
    }
    let child = (node instanceof Element ? node : node.parentElement)!;
    while (child.parentElement && child.parentElement !== element) child = child.parentElement;
    const index = Math.max(0, blocks.findIndex(({ id }) => id === (child as HTMLElement).dataset.block));
    if (!isText(blocks[index])) return { block: index, offset: 0 };
    const before = document.createRange();
    before.selectNodeContents(child);
    before.setEnd(node, offset);
    return { block: index, offset: Math.min(before.toString().length, lengthOf(blocks[index])) };
  };
  const readSelection = (): Range | undefined => {
    const selection = getSelection(), element = root.current;
    if (!selection?.anchorNode || !selection.focusNode || !element?.contains(selection.anchorNode) || !element.contains(selection.focusNode)) return undefined;
    return { from: readPoint(selection.anchorNode, selection.anchorOffset), to: readPoint(selection.focusNode, selection.focusOffset) };
  };
  const findPoint = ({ block, offset }: Point): [Node, number] => {
    const element = root.current!.children[block];
    if (!element) return [root.current!, 0];
    const text = textOf(live.current.blocks[block]);
    if (offset === text.length && text.endsWith("\n")) return [element, element.childNodes.length - 1];
    let left = offset;
    for (const span of element.querySelectorAll("span")) {
      const node = span.firstChild, length = node?.nodeValue?.length ?? 0;
      if (node && left <= length) return [node, left];
      left -= length;
    }
    return [element, 0];
  };
  const showSelection = (next: Range) => {
    const [from, start] = findPoint(next.from), [to, end] = findPoint(next.to), caret = document.createRange();
    getSelection()?.setBaseAndExtent(from, start, to, end);
    caret.setStart(to, end);
    const line = caret.getClientRects()[0] ?? (to instanceof Element ? to : to.parentElement!).getBoundingClientRect(), view = scroller.current!, box = view.getBoundingClientRect();
    if (line.bottom > box.bottom - 24) view.scrollTop += line.bottom - box.bottom + 60;
    else if (line.top < box.top + 24) view.scrollTop -= box.top - line.top + 60;
  };

  const arrange = useCallback(() => {
    if (!flow.current || !gaps.current || !root.current) return;
    const current = live.current, now = measures(page, current.look);
    styleFlow(flow.current, current, now);
    renderBlocks(root.current, current, now);
    setCount(paginate(gaps.current, root.current, now, scale.current));
  }, [page]);
  const apply = (next: Doc, at?: Range, key?: string) => {
    const typed = key === "typing";
    if (!typed) flush();
    live.current = next;
    setDoc(next);
    arrange();
    if (at) {
      range.current = at;
      setPlace(at);
      showSelection(at);
    }
    if (typed) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => flushNow.current(), 250);
    } else {
      saved.current = writeDoc(next);
      onChange(saved.current, key);
    }
  };
  const change = ({ blocks, at }: Change, key?: string) => {
    typing.current = null;
    setMarksShown(null);
    setPicked(null);
    apply({ ...live.current, blocks }, { from: at, to: at }, key);
  };
  const setLook = (look: Partial<DocLook>, key?: string) => apply({ ...live.current, look: { ...live.current.look, ...look } }, undefined, key);
  const setScale = useCallback((next: number) => {
    scale.current = Math.max(0.35, Math.min(2.5, Math.round(next * 100) / 100));
    setZoom(scale.current);
  }, []);

  // Undo, and edits made elsewhere, such as a chart whose numbers changed. It stops as soon as both agree.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (page.json === saved.current) return;
    if (timer.current) clearTimeout(timer.current);
    saved.current = page.json;
    live.current = readDoc(page.json);
    setDoc(live.current);
    const { blocks } = live.current, held = (point: Point): Point => {
      const block = Math.min(point.block, blocks.length - 1);
      return { block, offset: Math.min(point.offset, lengthOf(blocks[block])) };
    };
    range.current = { from: held(range.current.from), to: held(range.current.to) };
    arrange();
    if (document.activeElement === root.current) showSelection(range.current);
  });
  useLayoutEffect(arrange, [arrange, zoom]);
  const { heading, body } = doc.look;
  useEffect(() => {
    let current = true;
    void loadFonts([heading, body, "DM Sans"]).then(() => { if (current) arrange(); });
    return () => { current = false; };
  }, [heading, body, arrange]);
  useEffect(() => {
    const element = scroller.current!;
    const observer = new ResizeObserver(() => setScale(Math.min(1, (element.clientWidth - 32) / page.width)));
    observer.observe(element);
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setScale(scale.current - event.deltaY * 0.002);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); element.removeEventListener("wheel", wheel); };
  }, [page.width, setScale]);
  useEffect(() => {
    const moved = () => {
      const next = composing.current ? undefined : readSelection();
      if (!next || sameRange(next, range.current)) return;
      range.current = next;
      typing.current = null;
      setMarksShown(null);
      setPlace(next);
      setPicked(null);
    };
    document.addEventListener("selectionchange", moved);
    return () => document.removeEventListener("selectionchange", moved);
  });

  const { blocks } = doc, at = blocks[place.to.block];
  const shownMarks: Record<string, unknown> = marks ?? (isCollapsed(place) ? marksAt(at, place.to.offset)
    : { b: hasMark(blocks, place, "b"), i: hasMark(blocks, place, "i"), u: hasMark(blocks, place, "u") });
  const toggle = (key: "b" | "i" | "u") => {
    const where = range.current, { blocks: current } = live.current;
    if (isCollapsed(where)) {
      const now = typing.current ?? marksAt(current[where.to.block], where.to.offset);
      typing.current = { ...now, [key]: now[key] ? undefined : true };
      setMarksShown(typing.current);
      root.current?.focus();
    } else apply({ ...live.current, blocks: setMarks(current, where, { [key]: hasMark(current, where, key) ? undefined : true }) }, where);
  };
  const restyle = (values: Parameters<typeof changeBlocks>[2]) =>
    apply({ ...live.current, blocks: changeBlocks(live.current.blocks, range.current, values) }, range.current);
  const insert = (added: Block[]) => change(insertBlocks(live.current.blocks, range.current, added));
  const addPictures = async (files: Iterable<Blob>) => {
    for (const file of files) {
      try { insert([await pictureBlock(file)]); }
      catch { notify("This image could not be opened. Try another file."); }
    }
  };
  const openLink = () => {
    const where = range.current, found = linkAt(live.current.blocks, where.to);
    if (isCollapsed(where) && !found) notify("Select the words to link first.");
    else setLinking({ range: isCollapsed(where) ? found!.range : where, text: found?.link ?? "" });
  };
  const saveLink = (text: string) => {
    if (!linking) return;
    if (text.trim() && !linkAddress(text)) { notify("Enter a web address, email address, or phone number."); return; }
    setLinking(null);
    root.current?.focus();
    apply({ ...live.current, blocks: setMarks(live.current.blocks, linking.range, { link: text.trim() || undefined }) }, linking.range);
  };

  // Typing
  const edit = (event: InputEvent) => {
    const kind = event.inputType, where = readSelection() ?? range.current, { blocks: current } = live.current;
    const [target] = event.getTargetRanges?.() ?? [], element = root.current!;
    const reach = target && element.contains(target.startContainer) && element.contains(target.endContainer)
      ? { from: readPoint(target.startContainer, target.startOffset), to: readPoint(target.endContainer, target.endOffset) } : where;
    if (event.isComposing || kind === "insertCompositionText") { composing.current ??= reach; return; }
    // Some phones do not let a page handle their keys. The editor catches up afterwards.
    if (!event.cancelable) return;
    event.preventDefault();
    const add = (text: string, into: Range) => change(insertText(current, into, text, typing.current ?? undefined), "typing");
    if (kind === "insertText" || kind === "insertReplacementText") {
      const text = event.data ?? event.dataTransfer?.getData("text/plain") ?? "", into = kind === "insertText" ? where : reach, block = current[into.to.block];
      const short = text === " " && isCollapsed(into) && isText(block) && block.kind === "text" ? shortcuts[textOf(block).slice(0, into.to.offset)] : undefined;
      if (short) {
        const start = { ...into.to, offset: 0 }, { blocks: cleared } = removeRange(current, { from: start, to: into.to });
        change({ blocks: changeBlocks(cleared, { from: start, to: start }, { kind: short }), at: start });
      } else if (text) add(text, into);
    } else if (kind === "insertParagraph") change(splitBlock(current, where), "enter");
    else if (kind === "insertLineBreak") add("\n", where);
    else if (kind.startsWith("delete")) {
      if (!isCollapsed(where)) change(removeRange(current, where), "typing");
      else if (kind.endsWith("Backward") && !where.to.offset) change(joinBackward(current, where.to), "typing");
      else if (kind.endsWith("Forward") && where.to.offset === lengthOf(current[where.to.block])) change(joinForward(current, where.to), "typing");
      else if (!isCollapsed(reach)) change(removeRange(current, reach), "typing");
    } else if (kind === "formatBold") toggle("b");
    else if (kind === "formatItalic") toggle("i");
    else if (kind === "formatUnderline") toggle("u");
    else if (kind === "historyUndo") { flush(); onTravel(-1); }
    else if (kind === "historyRedo") { flush(); onTravel(1); }
  };
  const forget = () => { for (const element of root.current?.children ?? []) touched(element); };
  const finishComposing = (text: string) => {
    const where = composing.current;
    composing.current = null;
    if (!where) return;
    forget();
    change(insertText(live.current.blocks, where, text, typing.current ?? undefined), "typing");
  };
  /** After a change this editor could not handle itself, read the words back from the page. */
  const catchUp = () => {
    if (composing.current || !root.current) return;
    const focus = getSelection()?.focusNode ?? null, element = [...root.current.children].find((child) => child.contains(focus)) as HTMLElement | undefined;
    const index = live.current.blocks.findIndex(({ id }) => id === element?.dataset.block), block = live.current.blocks[index];
    forget();
    if (!element || !isText(block)) { arrange(); return; }
    const before = textOf(block), after = element.textContent ?? "", most = Math.min(before.length, after.length);
    let start = 0, end = 0;
    while (start < most && before[start] === after[start]) start++;
    while (end < most - start && before.at(-1 - end) === after.at(-1 - end)) end++;
    change(insertText(live.current.blocks, { from: { block: index, offset: start }, to: { block: index, offset: before.length - end } }, after.slice(start, after.length - end)), "typing");
  };
  const handlers = useRef({ edit, finishComposing, catchUp });
  useLayoutEffect(() => { handlers.current = { edit, finishComposing, catchUp }; });
  useEffect(() => {
    // React leaves out the details of these events.
    const element = root.current!;
    const before = (event: Event) => handlers.current.edit(event as InputEvent);
    const input = (event: Event) => { if (!(event as InputEvent).isComposing) handlers.current.catchUp(); };
    const end = (event: globalThis.CompositionEvent) => handlers.current.finishComposing(event.data);
    element.addEventListener("beforeinput", before);
    element.addEventListener("input", input);
    element.addEventListener("compositionend", end);
    return () => {
      element.removeEventListener("beforeinput", before);
      element.removeEventListener("input", input);
      element.removeEventListener("compositionend", end);
    };
  }, []);
  const key = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const mod = event.ctrlKey || event.metaKey, letter = event.key.toLowerCase(), index = blocks.findIndex(({ id }) => id === picked);
    if (index >= 0 && !mod && ["Backspace", "Delete", "Enter", "Escape"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Enter") change(splitBlock(blocks, { from: { block: index, offset: 0 }, to: { block: index, offset: 0 } }));
      else if (event.key === "Escape") setPicked(null);
      else change(removeBlock(blocks, index));
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && !mod) { event.preventDefault(); change(insertText(live.current.blocks, range.current, "\t"), "typing"); return; }
    const run: Record<string, () => void> = {
      z: () => { flush(); onTravel(event.shiftKey ? 1 : -1); }, y: () => { flush(); onTravel(1); },
      b: () => toggle("b"), i: () => toggle("i"), u: () => toggle("u"), k: openLink,
      s: () => { flush(); notify("All changes saved to this browser"); }, enter: () => insert([{ id: "", kind: "break" }]),
    };
    if (!mod || !Object.hasOwn(run, letter)) return;
    event.preventDefault();
    // The rest of the editor listens for some of these too.
    event.stopPropagation();
    run[letter]();
  };
  const copy = (event: ClipboardEvent, cut = false) => {
    const { blocks: current } = live.current, index = current.findIndex(({ id }) => id === picked), where = range.current;
    if (index < 0 && isCollapsed(where)) return;
    event.preventDefault();
    copyBlocks(event.clipboardData, index < 0 ? selected(current, where) : [current[index]]);
    if (cut) change(index < 0 ? removeRange(current, where) : removeBlock(current, index));
  };
  const paste = (event: ClipboardEvent) => {
    event.preventDefault();
    const found = pastedBlocks(event.clipboardData), files = [...event.clipboardData.files].filter((file) => file.type.startsWith("image/"));
    if (found.length) insert(found);
    else if (files.length) void addPictures(files);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/")), spot = document.caretRangeFromPoint?.(event.clientX, event.clientY);
    if (spot && root.current?.contains(spot.startContainer)) {
      const point = readPoint(spot.startContainer, spot.startOffset);
      range.current = { from: point, to: point };
    }
    void addPictures(files);
  };
  const pick = (id: string) => {
    const index = live.current.blocks.findIndex((block) => block.id === id), point = { block: index, offset: 0 };
    root.current!.focus({ preventScroll: true });
    range.current = { from: point, to: point };
    getSelection()?.collapse(root.current!.children[index], 0);
    setPlace(range.current);
    setPicked(id);
  };

  const chosen = blocks.find(({ id }) => id === picked);
  const charts = pages.flatMap((sheet) => sheet.type === "sheet" ? (readSheet(sheet.json).charts ?? []).map((chart) => ({ chart, sheet })) : []);
  const changePicture = (values: Partial<ImageBlock>, mergeKey: string) =>
    apply({ ...live.current, blocks: live.current.blocks.map((block) => block.id === picked && block.kind === "image" ? { ...block, ...values } : block) }, undefined, `${mergeKey}:${picked}`);
  const headings = outline(blocks), words = blocks.reduce((total, block) => total + (textOf(block).match(/\S+/g)?.length ?? 0), 0);
  const align = isText(at) ? at.align : undefined;
  return <>
    <div className="flat-toolbar" role="toolbar" aria-label="Document tools">
      <ToolButton keepFocus label="Undo (Ctrl Z)" icon={Undo2} onRun={() => { flush(); onTravel(-1); }} disabled={!canUndo} />
      <ToolButton keepFocus label="Redo (Ctrl Shift Z)" icon={Redo2} onRun={() => { flush(); onTravel(1); }} disabled={!canRedo} />
      <span className="toolbar-divider" />
      <select aria-label="Paragraph style" value={isText(at) ? at.kind : "text"} onChange={(event) => { root.current?.focus(); restyle({ kind: event.target.value as TextKind }); }}>
        {textKinds.map((kind) => <option key={kind} value={kind}>{kindNames[kind]}</option>)}
      </select>
      <ToolButton keepFocus label="Bold (Ctrl B)" icon={Bold} onRun={() => toggle("b")} active={!!shownMarks.b} />
      <ToolButton keepFocus label="Italic (Ctrl I)" icon={Italic} onRun={() => toggle("i")} active={!!shownMarks.i} />
      <ToolButton keepFocus label="Underline (Ctrl U)" icon={Underline} onRun={() => toggle("u")} active={!!shownMarks.u} />
      <ToolButton keepFocus label="Link (Ctrl K)" icon={Link2} onRun={openLink} active={!!shownMarks.link} />
      <span className="toolbar-divider" />
      <ToolButton keepFocus label="Align text left" icon={AlignLeft} onRun={() => restyle({ align: undefined })} active={!align} />
      <ToolButton keepFocus label="Align text center" icon={AlignCenter} onRun={() => restyle({ align: "center" })} active={align === "center"} />
      <ToolButton keepFocus label="Align text right" icon={AlignRight} onRun={() => restyle({ align: "right" })} active={align === "right"} />
      <span className="toolbar-divider" />
      <ToolButton keepFocus label="Add a picture" icon={Image} onRun={() => picture.current?.click()} />
      <ToolButton keepFocus label="Add a page break (Ctrl Enter)" icon={SeparatorHorizontal} onRun={() => insert([{ id: "", kind: "break" }])} />
      {!!charts.length && <label className="flat-menu"><ChartColumn size={17} aria-hidden="true" />
        <select aria-label="Add a chart" value="" onChange={(event) => {
          const { chart, sheet } = charts[Number(event.target.value)];
          insert([{ id: "", kind: "chart", sheet: sheet.id, chart: chart.id, ...CHART_SIZE, shapes: drawChart(readSheet(sheet.json), chart) }]);
        }}>
          <option value="" disabled>Chart</option>
          {charts.map(({ chart, sheet }, index) => <option key={chart.id} value={index}>{sheet.name}: {chart.title || "Chart"}</option>)}
        </select></label>}
      <span className="flat-space" />
      <ToolButton keepFocus label="Document settings" icon={Settings2} onRun={() => setPanel(!panel)} active={panel} />
    </div>
    {linking && <form className="flat-link" onSubmit={(event) => { event.preventDefault(); saveLink(linking.text); }}>
      <input autoFocus aria-label="Link address" placeholder="example.com or me@example.com" value={linking.text} maxLength={2000} spellCheck={false} autoCapitalize="none"
        onChange={(event) => setLinking({ ...linking, text: event.target.value })}
        onKeyDown={(event) => { if (event.key === "Escape") { setLinking(null); root.current?.focus(); } }} />
      <button className="small-button primary">Save link</button>
      <button type="button" className="small-button" onClick={() => saveLink("")}>Remove</button>
    </form>}
    <div className="flat-body">
      <div className="doc-scroll" ref={scroller} onDragOver={(event) => event.preventDefault()} onDrop={drop}>
        <div className="doc-pages" style={{ width: page.width * zoom, height: (count * size.stride - PAGE_GAP) * zoom }}>
          <div className="doc-stage" style={{ width: page.width, transform: `scale(${zoom})` }}>
            {Array.from({ length: count }, (_, index) => <div key={index} className="doc-sheet" style={{ top: index * size.stride, width: page.width, height: page.height }}>
              {doc.look.numbers && <span style={{ bottom: size.margin / 2 - 8, fontFamily: `"${body}"`, color: doc.look.ink }}>{index + 1}</span>}
            </div>)}
            <div className="doc-flow" ref={flow} style={{ left: size.margin, top: size.margin }}>
              <div ref={gaps} aria-hidden="true" />
              <div ref={root} className="doc-text" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Document text" spellCheck
                onKeyDown={key} onCopy={(event) => copy(event)} onCut={(event) => copy(event, true)} onPaste={paste} onBlur={flush}
                onMouseDown={(event) => {
                  const block = (event.target as HTMLElement).closest<HTMLElement>(".doc-image, .doc-chart, .doc-break");
                  if (!block) return;
                  event.preventDefault();
                  pick(block.dataset.block!);
                }} />
            </div>
            {picked && <style>{`[data-block="${CSS.escape(picked)}"] { outline: 2px solid var(--focus); outline-offset: 3px; }`}</style>}
          </div>
        </div>
      </div>
      <aside className={`flat-panel ${panel ? "open" : ""}`} aria-label="Document settings">
        {chosen && <section className="properties-section">
          <div className="section-heading"><h2>{chosen.kind === "image" ? "Picture" : chosen.kind === "chart" ? "Chart" : "Page break"}</h2></div>
          {chosen.kind === "image" && <>
            <label className="stacked-field">Width: {chosen.size}%
              <input type="range" aria-label="Picture width" min="10" max="100" value={chosen.size} onChange={(event) => changePicture({ size: Number(event.target.value) }, "width")} /></label>
            <label className="stacked-field">Description
              <input type="text" maxLength={500} placeholder="What the picture shows" value={chosen.alt ?? ""} onChange={(event) => changePicture({ alt: event.target.value || undefined }, "alt")} /></label>
          </>}
          {chosen.kind === "chart" && <p className="panel-note">{pages.some(({ id }) => id === chosen.sheet)
            ? "Follows its spreadsheet. Change the numbers there." : "Its spreadsheet is gone, so this chart no longer changes."}</p>}
          <button className="panel-export-button" onClick={() => change(removeBlock(live.current.blocks, blocks.indexOf(chosen)))}><Trash2 size={14} />Remove</button>
        </section>}
        <section className="properties-section">
          <div className="section-heading"><h2>Style</h2></div>
          <FontField label="Heading font" value={heading} onChange={(font) => setLook({ heading: font })} />
          <FontField label="Text font" value={body} onChange={(font) => setLook({ body: font })} />
          <div className="flat-pair">
            <label className="stacked-field">Text size
              <select value={doc.look.size} onChange={(event) => setLook({ size: Number(event.target.value) })}>
                {[...new Set([11, 12, 13, 14, 15, 16, 18, 20, 24, doc.look.size])].sort((a, b) => a - b).map((value) => <option key={value}>{value}</option>)}
              </select></label>
            <label className="stacked-field">Color
              <input type="color" value={doc.look.ink} onChange={(event) => setLook({ ink: event.target.value }, "ink")} /></label>
          </div>
          <button className="text-button" onClick={() => setLook({ ...newLook(), numbers: doc.look.numbers })}>Reset style</button>
        </section>
        <section className="properties-section">
          <div className="section-heading"><h2>Page</h2></div>
          <div className="flat-pair">
            <label className="stacked-field">Paper
              <select value={`${page.width}x${page.height}`} onChange={(event) => { const [width, height] = event.target.value.split("x").map(Number); flush(); onPage({ width, height }); }}>
                {!paperOf(page) && <option value={`${page.width}x${page.height}`}>Custom</option>}
                {paperSizes.flatMap(({ id, name, width, height }) => [
                  <option key={id} value={`${width}x${height}`}>{name}</option>, <option key={`${id}-wide`} value={`${height}x${width}`}>{name}, wide</option>])}
              </select></label>
            <label className="stacked-field">Margins
              <select value={doc.look.margin} onChange={(event) => setLook({ margin: event.target.value as DocLook["margin"] })}>
                <option value="narrow">Narrow</option><option value="normal">Normal</option><option value="wide">Wide</option>
              </select></label>
          </div>
          <label className="check-field"><input type="checkbox" checked={!!doc.look.numbers} onChange={(event) => setLook({ numbers: event.target.checked || undefined })} />Page numbers</label>
        </section>
        {!!headings.length && <section className="properties-section">
          <div className="section-heading"><h2>Outline</h2></div>
          <nav className="doc-outline" aria-label="Outline">
            {headings.map(({ index, kind, text }) => <button key={blocks[index].id} className={kind} onClick={() => {
              const point = { block: index, offset: lengthOf(blocks[index]) };
              root.current?.focus({ preventScroll: true });
              range.current = { from: point, to: point };
              setPlace(range.current);
              showSelection(range.current);
            }}>{text}</button>)}
          </nav>
        </section>}
        <PageFields page={page} kind="Document" onlyPage={pages.length < 2} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport} />
      </aside>
    </div>
    <div className="flat-status">
      <span role="status">{count} {count === 1 ? "page" : "pages"} · {words.toLocaleString("en")} {words === 1 ? "word" : "words"}</span>
      <span className="flat-space" />
      <ToolButton keepFocus label="Zoom out" icon={Minus} onRun={() => setScale(zoom - 0.1)} />
      <TooltipButton className="zoom-value" title="Reset to 100%" onClick={() => setScale(1)}>{Math.round(zoom * 100)}%</TooltipButton>
      <ToolButton keepFocus label="Zoom in" icon={Plus} onRun={() => setScale(zoom + 0.1)} />
    </div>
    <input ref={picture} type="file" className="hidden-input" accept="image/*" multiple aria-label="Choose pictures" onChange={(event) => {
      void addPictures([...event.target.files ?? []]);
      event.target.value = "";
    }} />
  </>;
}
