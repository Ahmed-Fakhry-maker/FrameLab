import { useEffect, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { paperSizes } from "./paper";
import type { Paper } from "./paper";
import type { Page } from "./schema";
import { buildTemplate, loadCatalog, searchTemplates } from "./templates";
import type { TemplateEntry } from "./templates";

type Props = {
  query: string;
  onPick: (build: () => Promise<Page>) => Promise<void>;
  onBlank: (size?: Paper) => void;
};

export function TemplatePanel({ query, onPick, onBlank }: Props) {
  const [catalog, setCatalog] = useState<TemplateEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState("All");
  const [opening, setOpening] = useState("");
  useEffect(() => {
    let current = true;
    loadCatalog().then(
      (entries) => { if (current) { setCatalog(entries); setFailed(false); } },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [attempt]);
  const categories = ["All", ...new Set(catalog?.map((entry) => entry.category))];
  const results = searchTemplates(catalog ?? [], query, category);
  return (
    <section className="template-library" aria-label="Template library">
      <div className="section-heading">
        <h2>Templates</h2>
        <span className="quiet" aria-live="polite">{catalog ? `${results.length} layouts` : ""}</span>
      </div>
      <button className="upload-button template-blank" onClick={() => onBlank()}>
        <Plus size={16} />
        Start with a blank canvas
      </button>
      <div className="paper-options">
        {paperSizes.map((paper) => (
          <button key={paper.id} className="small-button" title={paper.note} onClick={() => onBlank(paper)}>
            <FileText size={14} />
            {paper.name} page
          </button>
        ))}
      </div>
      {catalog && (
        <label className="stacked-field">
          Category
          <select aria-label="Template category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      )}
      {failed && (
        <div className="empty-state" role="alert">
          <p>Templates could not be loaded. Check your connection.</p>
          <button className="small-button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </div>
      )}
      {!catalog && !failed && <p className="panel-note" role="status">Loading templates…</p>}
      {catalog && !results.length && (
        <p className="panel-note">No matching templates. Try “event”, “sale”, or another category.</p>
      )}
      <div className="template-grid">
        {results.map((entry) => (
          <button
            key={entry.id}
            className="template-card"
            data-template={entry.id}
            aria-label={`Use ${entry.name} template, ${entry.category}`}
            aria-busy={opening === entry.id}
            disabled={!!opening}
            onClick={async () => {
              setOpening(entry.id);
              try { await onPick(() => buildTemplate(entry)); }
              finally { setOpening(""); }
            }}
          >
            <span className="template-thumb">
              <img src={entry.preview} alt="" loading="lazy" decoding="async"
                width={entry.width} height={entry.height} />
            </span>
            <span className="template-name">{entry.name}</span>
            <span className="quiet">{entry.width} × {entry.height}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
