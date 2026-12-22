import { useEffect, useState } from "react";
import { FileText, Mail, Plus } from "lucide-react";
import { cvCategories, industries, levels } from "./cvInfo";
import { paperOf, paperSizes } from "./paper";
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
  // FrameLab is for CVs first, so the library opens on them.
  const [category, setCategory] = useState("CVs");
  const [industry, setIndustry] = useState("");
  const [level, setLevel] = useState("");
  const [ats, setAts] = useState(false);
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
  const forCvs = cvCategories.includes(category);
  const results = searchTemplates(catalog ?? [], query, category, forCvs ? { industry, level, ats } : {});
  const byId = new Map(catalog?.map((entry) => [entry.id, entry]));
  const open = async (entry: TemplateEntry, key = entry.id) => {
    setOpening(key);
    try { await onPick(() => buildTemplate(entry)); }
    finally { setOpening(""); }
  };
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
      {catalog && forCvs && (
        <div className="cv-filters">
          <label className="stacked-field">
            Industry
            <select aria-label="Industry" value={industry} onChange={(event) => setIndustry(event.target.value)}>
              <option value="">All industries</option>
              {industries.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label className="stacked-field">
            Career stage
            <select aria-label="Career stage" value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="">All career stages</option>
              {levels.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label className="check-field">
            <input type="checkbox" checked={ats} onChange={(event) => setAts(event.target.checked)} />
            <span>ATS-friendly only
              <small>One column, no pictures, and standard headings, so applicant tracking systems can read them</small></span>
          </label>
        </div>
      )}
      {failed && (
        <div className="empty-state" role="alert">
          <p>Templates could not be loaded. Check your connection.</p>
          <button className="small-button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </div>
      )}
      {!catalog && !failed && <p className="panel-note" role="status">Loading templates…</p>}
      {catalog && !results.length && (
        <p className="panel-note">{forCvs
          ? "No matching templates. Try another industry or career stage."
          : "No matching templates. Try “event”, “sale”, or another category."}</p>
      )}
      <div className="template-grid">
        {results.map((entry) => {
          const pair = entry.cv && byId.get(entry.cv.pair);
          const size = paperOf(entry)?.name ?? `${entry.width} × ${entry.height}`;
          return (
            <div key={entry.id} className="template-item">
              <button
                className="template-card"
                data-template={entry.id}
                aria-label={`Use ${entry.name} template, ${entry.category}${entry.cv?.ats ? ", ATS-friendly" : ""}`}
                aria-busy={opening === entry.id}
                disabled={!!opening}
                onClick={() => void open(entry)}
              >
                <span className="template-thumb">
                  <img src={entry.preview} alt="" loading="lazy" decoding="async"
                    width={entry.width} height={entry.height} />
                  {entry.cv?.ats && <span className="template-badge">ATS</span>}
                </span>
                <span className="template-name">{entry.name}</span>
                <span className="quiet">{entry.cv ? `${size} · ${entry.cv.level}` : `${entry.width} × ${entry.height}`}</span>
              </button>
              {pair && (
                <button
                  className="text-button template-pair"
                  data-pair={pair.id}
                  aria-label={`Add the matching ${pair.category === "CVs" ? "CV" : "cover letter"} for ${entry.name}`}
                  aria-busy={opening === `${entry.id}-pair`}
                  disabled={!!opening}
                  onClick={() => void open(pair, `${entry.id}-pair`)}
                >
                  {pair.category === "CVs" ? <FileText size={13} /> : <Mail size={13} />}
                  {pair.category === "CVs" ? "Matching CV" : "Matching letter"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
