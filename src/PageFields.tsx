// Name, copy, delete, and export for pages that have their own editor.
import { Copy, Download, Trash2 } from "lucide-react";
import { t } from "./i18n";
import type { Page } from "./schema";

export function PageFields({ page, kind, onlyPage, onPage, onCopy, onDelete, onExport }: {
  page: Page; kind: "Document" | "Spreadsheet" | "CV"; onlyPage: boolean;
  onPage: (change: Partial<Page>, key?: string) => void; onCopy: () => void; onDelete: () => void; onExport: () => void;
}) {
  // Only the CV editor is translated.
  const cv = kind === "CV", say = cv ? t : (text: string) => text, lower = kind.toLowerCase();
  return (
    <section className="properties-section">
      <div className="section-heading"><h2>{say(kind)}</h2></div>
      <label className="stacked-field">{say("Name")}
        <input type="text" aria-label={cv ? t("CV name") : `${kind} name`} maxLength={100} value={page.name} onChange={(event) => onPage({ name: event.target.value }, "name")} /></label>
      <div className="flat-actions">
        <button className="panel-export-button" onClick={onCopy}><Copy size={14} />{say("Duplicate")}</button>
        <button className="panel-export-button" aria-label={cv ? t("Delete CV") : `Delete ${lower}`} disabled={onlyPage} onClick={onDelete}><Trash2 size={14} />{say("Delete")}</button>
      </div>
      <button className="panel-export-button" onClick={onExport}><Download size={14} />{cv ? t("More ways to export") : `Export ${lower}`}</button>
    </section>
  );
}
