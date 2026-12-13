import { Check, TriangleAlert } from "lucide-react";
import type { Page } from "./schema";

type Props = { page: Page; layerName: (id: string) => string; onSelect: (id: string) => void; onResolve: (id: string) => void };

/** Layers that automatic resizing could not settle without a person looking. */
export function ReviewList({ page, layerName, onSelect, onResolve }: Props) {
  const flags = page.meta?.review ?? [];
  if (!flags.length) return null;
  return (
    <section className="properties-section review-list" aria-label="Review after resizing">
      <div className="section-heading"><h2>Needs a quick look</h2><TriangleAlert size={15} /></div>
      <ul>
        {flags.map((flag) => (
          <li key={flag.objectId}>
            <button className="review-item" onClick={() => onSelect(flag.objectId)}>
              <strong>{layerName(flag.objectId)}</strong><span>{flag.message}</span>
            </button>
            <button className="icon-button" aria-label={`Mark ${layerName(flag.objectId)} as reviewed`}
              onClick={() => onResolve(flag.objectId)}><Check size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
