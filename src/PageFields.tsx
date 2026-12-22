// Name, copy, delete, and export for pages that have their own editor.
import { Copy, Download, Trash2 } from "lucide-react";
import type { Page } from "./schema";

export function PageFields({ page, kind, onlyPage, onPage, onCopy, onDelete, onExport }: {
  page: Page; kind: "Document" | "Spreadsheet" | "CV"; onlyPage: boolean;
  onPage: (change: Partial<Page>, key?: string) => void; onCopy: () => void; onDelete: () => void; onExport: () => void;
}) {
  const lower = kind === "CV" ? kind : kind.toLowerCase();
  return (
    <section className="properties-section">
      <div className="section-heading"><h2>{kind}</h2></div>
      <label className="stacked-field">Name
        <input type="text" aria-label={`${kind} name`} maxLength={100} value={page.name} onChange={(event) => onPage({ name: event.target.value }, "name")} /></label>
      <div className="flat-actions">
        <button className="panel-export-button" onClick={onCopy}><Copy size={14} />Duplicate</button>
        <button className="panel-export-button" aria-label={`Delete ${lower}`} disabled={onlyPage} onClick={onDelete}><Trash2 size={14} />Delete</button>
      </div>
      <button className="panel-export-button" onClick={onExport}><Download size={14} />Export {lower}</button>
    </section>
  );
}
