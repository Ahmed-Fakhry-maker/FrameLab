import { useState } from "react";
import { Plus } from "lucide-react";
import { blocks } from "./blocks";

/** Ready-made CV sections that match the page they are added to. */
export function BlockPanel({ query, onAdd }: { query: string; onAdd: (id: string) => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = blocks.filter(({ name, tags }) => words.every((word) => `cv resume block ${name} ${tags}`.toLowerCase().includes(word)));
  return (
    <section className="asset-section" aria-label="CV blocks">
      <div className="section-heading"><h2>CV blocks</h2></div>
      <p className="panel-note">Each block goes under the column you selected and copies its style.</p>
      <div className="block-list">
        {found.map(({ id, name, note }) => (
          <button key={id} className="block-option" data-block={id} disabled={adding}
            onClick={async () => { setAdding(true); try { await onAdd(id); } finally { setAdding(false); } }}>
            <span>{name}<small>{note}</small></span><Plus size={15} aria-hidden="true" />
          </button>
        ))}
      </div>
      {!found.length && <p className="panel-note">No matching blocks. Try “experience” or “skills”.</p>}
    </section>
  );
}
