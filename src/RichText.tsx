// A small text box for the words in a CV: paragraphs or a list, with bold, italic, and links.
// The browser edits it, and every change is read back as plain data.
import { later, t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent, KeyboardEvent } from "react";
import { AlignLeft, Bold, Italic, Link2, List, ListOrdered } from "lucide-react";
import { LINE_LIMIT } from "./cv";
import type { Body } from "./cv";
import { joinSpans } from "./doc";
import type { Span } from "./doc";
import { linkAddress } from "./paper";
import type { ListKind } from "./schema";
import { ToolButton } from "./ToolButton";

type Marks = Omit<Span, "text">;
const shapes = [
  { list: undefined, label: later("Paragraphs"), icon: AlignLeft }, { list: "bullet", label: later("Bullet points"), icon: List }, { list: "number", label: later("Numbered list"), icon: ListOrdered },
] as const;

/** Read the lines someone sees in the box. */
function readLines(root: HTMLElement): Span[][] {
  const lines: Span[][] = [];
  /** The line being read, if there is one, and whether a break came after its words. */
  const state: { line: Span[] | null; broken: boolean } = { line: null, broken: false };
  const start = () => { lines.push(state.line = []); state.broken = false; return state.line; };
  const walk = (node: Node, marks: Marks) => {
    if (node instanceof Text) {
      const text = node.data.replace(/\u00a0/g, " ").replace(/[\r\n]+/g, " ");
      if (text) (!state.line || state.broken ? start() : state.line).push({ text, ...marks });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const { tagName: tag, style } = node;
    // A break at the end of a line only keeps an empty line open.
    if (tag === "BR") { if (!state.line || state.broken) start(); state.broken = true; return; }
    const block = /^(DIV|P|LI|UL|OL|H\d)$/.test(tag);
    if (block) state.line = null;
    const own: Marks = {
      ...marks,
      ...(/^(B|STRONG)$/.test(tag) || Number(style.fontWeight) >= 600 || style.fontWeight === "bold" ? { b: true } : {}),
      ...(/^(I|EM)$/.test(tag) || style.fontStyle === "italic" ? { i: true } : {}), ...(tag === "U" ? { u: true } : {}),
      ...(tag === "A" && node.getAttribute("href") ? { link: node.getAttribute("href")! } : {}),
    };
    node.childNodes.forEach((child) => walk(child, own));
    if (block) state.line = null;
  };
  root.childNodes.forEach((node) => walk(node, {}));
  return lines.slice(0, LINE_LIMIT).map(joinSpans);
}
/** Show lines in the box. Nothing is ever read as HTML. */
function showLines(root: HTMLElement, lines: Span[][]) {
  root.replaceChildren(...(lines.length ? lines : [[]]).map((line) => {
    const row = document.createElement("div");
    for (const { text, b, i, u, link } of line) {
      let node: Node = document.createTextNode(text);
      for (const [on, tag] of [[u, "u"], [i, "i"], [b, "b"], [link, "a"]] as const) {
        if (!on) continue;
        const outer = document.createElement(tag);
        if (link && tag === "a") outer.setAttribute("href", link);
        outer.append(node);
        node = outer;
      }
      row.append(node);
    }
    if (!row.firstChild) row.append(document.createElement("br"));
    return row;
  }));
}
const marker = /^\s*(?:[•●▪◦‣·*–-]|\d{1,2}[.)])\s+/;

export function RichText({ label, value, usual, field, describedBy, onChange, notify }: {
  label: string; value: Body | undefined; /** The shape an empty box starts in. */ usual?: ListKind; field?: string; describedBy?: string;
  onChange: (body: Body) => void; notify: (text: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null), given = useRef<string | null>(null), kept = useRef<Range | null>(null);
  const [linking, setLinking] = useState<string | null>(null), [marks, setMarks] = useState({ bold: false, italic: false, link: false });
  const list = value ? value.list : usual, shown = JSON.stringify(value?.lines ?? []);
  useEffect(() => {
    // Only a change from outside, such as undo, replaces what is in the box.
    if (given.current === shown || !root.current) return;
    given.current = shown;
    showLines(root.current, JSON.parse(shown) as Span[][]);
  }, [shown]);
  const give = (lines: Span[][], shape: ListKind | undefined) => {
    given.current = JSON.stringify(lines);
    onChange({ ...(shape ? { list: shape } : {}), lines });
  };
  const linkHere = () => {
    const node = getSelection()?.anchorNode, element = node instanceof Element ? node : node?.parentElement;
    return element && root.current?.contains(element) ? element.closest("a") : null;
  };
  const look = () => setMarks({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), link: !!linkHere() });
  const read = () => {
    const element = root.current!;
    // After everything is deleted, some browsers leave no line to type in.
    if (!element.querySelector("div, p") && document.activeElement === element) document.execCommand("formatBlock", false, "div");
    give(readLines(element), list);
    look();
  };
  const run = (command: "bold" | "italic") => {
    if (document.activeElement !== root.current) root.current!.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command);
    read();
  };
  const openLink = () => {
    const selection = getSelection(), link = linkHere();
    if (!selection?.rangeCount || !root.current!.contains(selection.anchorNode) || (selection.isCollapsed && !link)) { notify(t("Select the words to link first.")); return; }
    if (link) selection.selectAllChildren(link);
    kept.current = selection.getRangeAt(0).cloneRange();
    setLinking(link?.getAttribute("href") ?? "");
  };
  const closeLink = () => {
    setLinking(null);
    root.current!.focus();
    if (!kept.current) return;
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(kept.current);
  };
  const saveLink = (event: FormEvent) => {
    event.preventDefault();
    const address = linking!.trim();
    if (address && !linkAddress(address)) { notify(t("Enter a web address, email address, or phone number.")); return; }
    closeLink();
    if (address) document.execCommand("createLink", false, address);
    else document.execCommand("unlink");
    read();
  };
  const key = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const letter = event.key.toLowerCase();
    if (letter === "b" || letter === "i") { event.preventDefault(); run(letter === "b" ? "bold" : "italic"); }
    else if (letter === "k") { event.preventDefault(); openLink(); }
  };
  const paste = (event: ClipboardEvent) => {
    event.preventDefault();
    const lines = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n").split("\n");
    // Markers typed by hand would show twice in a list.
    const text = (list ? lines.filter((line) => line.trim()).map((line) => line.replace(marker, "")) : lines).join("\n");
    document.execCommand("insertText", false, text);
  };
  return (
    <div className="rich">
      <span className="rich-label" aria-hidden="true">{label}</span>
      <div className="rich-tools" role="toolbar" aria-label={t("{0}: style", label)}>
        <ToolButton keepFocus label={t("Bold (Ctrl B)")} icon={Bold} active={marks.bold} onRun={() => run("bold")} />
        <ToolButton keepFocus label={t("Italic (Ctrl I)")} icon={Italic} active={marks.italic} onRun={() => run("italic")} />
        <ToolButton keepFocus label={t("Link (Ctrl K)")} icon={Link2} active={marks.link} onRun={openLink} />
        <span className="flat-space" />
        {shapes.map(({ list: shape, label: name, icon }) =>
          <ToolButton key={name} keepFocus label={t(name)} icon={icon} active={list === shape} onRun={() => give(readLines(root.current!), shape)} />)}
      </div>
      {linking !== null && (
        <form className="rich-link" onSubmit={saveLink} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); closeLink(); } }}>
          <input type="text" inputMode="url" autoFocus autoCapitalize="none" spellCheck={false} aria-label={t("Link address")} placeholder="example.com" value={linking}
            onChange={(event) => setLinking(event.target.value)} />
          <button type="submit">{t("Save")}</button><button type="button" onClick={closeLink}>{t("Cancel")}</button>
        </form>
      )}
      <div ref={root} dir="auto" className="rich-text" data-list={list ?? "none"} data-field={field} contentEditable suppressContentEditableWarning
        role="textbox" aria-multiline="true" aria-label={label} aria-describedby={describedBy}
        onInput={read} onKeyDown={key} onKeyUp={look} onMouseUp={look} onPaste={paste} onDrop={(event) => event.preventDefault()} />
    </div>
  );
}
