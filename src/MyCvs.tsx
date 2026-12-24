// Everything saved in this browser, with CVs first: open, rename, copy, delete, and back up.
import { useRef, useState } from "react";
import { Copy, Download, FileText, FileUp, FolderOpen, LayoutTemplate, Plus, Trash2 } from "lucide-react";
import { backupAdvice, lastBackup } from "./backup";
import { discardPage, duplicatePage, updatePage } from "./commands";
import { readCv } from "./cv";
import type { Page } from "./schema";
import { useProject } from "./store";

const kinds: Record<Page["type"], string> = { cv: "CV", artboard: "Design", slide: "Slide", board: "Whiteboard", doc: "Document", sheet: "Spreadsheet" };

/** " · 2 letters" */
function lettersIn({ type, json }: Page) {
  const count = type === "cv" ? readCv(json).letters?.length : 0;
  return count ? ` · ${count} ${count === 1 ? "letter" : "letters"}` : "";
}

export function MyCvs({ pages, activeId, thumbnails, onOpen, onNew, onImport, onBackup, onOpenFile, onTravel, onError }: {
  pages: Page[]; activeId: string; thumbnails: Record<string, { url: string } | undefined>;
  onOpen: (id: string) => void; onNew: () => void; onImport: () => void; onBackup: () => Promise<void>; onOpenFile: () => void;
  onTravel: (direction: number) => void; onError: (message: string) => void;
}) {
  /** What was just deleted, while undo would still bring it back. */
  const [deleted, setDeleted] = useState<{ name: string; index: number } | null>(null), [backup, setBackup] = useState(lastBackup);
  const list = useRef<HTMLDivElement>(null), step = useProject(({ history }) => history.index);
  const advice = backupAdvice(pages, backup), cvs = pages.filter(({ type }) => type === "cv"), others = pages.filter(({ type }) => type !== "cv");
  const copy = async (page: Page) => {
    try { await duplicatePage(page.id); } catch (error) { onError(error instanceof Error ? error.message : "This page could not be copied. Please try again."); }
  };
  const remove = (page: Page) => {
    discardPage(page.id);
    setDeleted({ name: page.name, index: useProject.getState().history.index });
    // The button that had the keyboard's focus is gone.
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(".cvs-undo button")?.focus());
  };
  const rows = (items: Page[]) => <ul className="cvs-list">{items.map((page) => (
    <li key={page.id} aria-current={page.id === activeId ? "true" : undefined}>
      <button type="button" className="cvs-open" onClick={() => onOpen(page.id)} aria-label={`Open ${page.name}`}>
        {thumbnails[page.id] ? <img src={thumbnails[page.id]!.url} alt="" /> : <FileText size={20} />}<span>Open</span></button>
      <label><input type="text" aria-label={`Name of ${page.name || "this page"}`} maxLength={100} value={page.name} onChange={(event) => updatePage(page.id, { name: event.target.value }, "name")} />
        <small>{kinds[page.type]}{lettersIn(page)}{page.id === activeId ? " · Open now" : ""}</small></label>
      <button type="button" className="cvs-tool" title="Duplicate" aria-label={`Duplicate ${page.name}`} onClick={() => void copy(page)}><Copy size={16} /></button>
      <button type="button" className="cvs-tool" title="Delete" aria-label={`Delete ${page.name}`} onClick={() => remove(page)}><Trash2 size={16} /></button>
    </li>
  ))}</ul>;
  return <div ref={list} className="cvs">
    <h2>My CVs</h2>
    <div className={`cvs-backup${advice.needed ? " needed" : ""}`}><p>{advice.text}</p>
      <button type="button" className="small-button primary" onClick={() => void onBackup().then(() => setBackup(lastBackup()))}><Download size={14} />Download a backup</button></div>
    <div role="status">{deleted && deleted.index === step && <p className="cvs-undo">{deleted.name || "The page"} is deleted. <button type="button" className="text-button" onClick={() => { setDeleted(null); onTravel(-1); }}>Undo</button></p>}</div>
    {cvs.length ? rows(cvs) : <p className="link-note">No CVs yet. Start with an empty one, or choose a template.</p>}
    <div className="cvs-actions">
      <button type="button" className="primary-button" onClick={onNew}><Plus size={16} />New CV</button>
      <button type="button" className="outline-button" onClick={onImport}><FileUp size={16} />Import a CV</button>
      <a className="outline-button" href="/start/"><LayoutTemplate size={16} />Choose a template</a>
      <button type="button" className="outline-button" onClick={onOpenFile}><FolderOpen size={16} />Open a backup</button>
    </div>
    {others.length > 0 && <><h3>Letters and other pages</h3>{rows(others)}</>}
  </div>;
}
