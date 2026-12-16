import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, NotebookText, Timer } from "lucide-react";
import { isArtboard } from "./schema";
import type { Page } from "./schema";
import { slideOf } from "./slides";
import { useThumbnails } from "./store";

type Props = { pages: Page[]; activeId: string; onMove: (id: string, to: number) => void; onSkip: (page: Page) => void; onOpen: (id: string) => void };
/** Every artboard in one grid, to put them in order by dragging or with buttons. */
export function SlideSorter({ pages: all, activeId, onMove, onSkip, onOpen }: Props) {
  // Whiteboards, documents, and spreadsheets are not slides, so they only keep their place in the project.
  const pages = all.filter(isArtboard), place = (index: number) => all.indexOf(pages[index]);
  const thumbnails = useThumbnails();
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  return (
    <>
      <h2>Sort slides</h2>
      <p>Drag slides into order, or use the arrows. Skipped slides stay in the project.</p>
      <ol className="slide-grid">
        {pages.map((page, index) => {
          const { skip, notes, advance } = slideOf(page);
          return (
            <li key={page.id} className={`${skip ? "skipped" : ""} ${over === page.id && dragged !== page.id ? "over" : ""}`} data-sort-slide={page.id} draggable
              onDragStart={(event) => { event.dataTransfer.setData("text/plain", page.name); event.dataTransfer.effectAllowed = "move"; setDragged(page.id); }}
              onDragEnd={() => { setDragged(null); setOver(null); }}
              onDragOver={(event) => { if (dragged) { event.preventDefault(); setOver(page.id); } }}
              onDrop={(event) => { event.preventDefault(); if (dragged) onMove(dragged, place(index)); setDragged(null); setOver(null); }}>
              <button className="slide-picture" aria-label={`Open ${page.name}, slide ${index + 1}${skip ? ", skipped" : ""}`} aria-current={page.id === activeId || undefined} onClick={() => onOpen(page.id)}>
                {thumbnails[page.id] && <img src={thumbnails[page.id].url} alt="" draggable={false} />}
              </button>
              <div className="slide-name"><span>{index + 1}. {page.name}</span>
                {advance && <Timer size={12} aria-label={`Shown for ${advance} seconds`} />}{notes && <NotebookText size={12} aria-label="Has notes" />}</div>
              <div className="slide-buttons">
                <button className="icon-button" aria-label={`Move ${page.name} earlier`} disabled={!index} onClick={() => onMove(page.id, place(index - 1))}><ArrowLeft size={15} /></button>
                <button className="icon-button" aria-label={`Move ${page.name} later`} disabled={index === pages.length - 1} onClick={() => onMove(page.id, place(index + 1))}><ArrowRight size={15} /></button>
                <button className="icon-button" aria-label={`Skip ${page.name} when presenting`} aria-pressed={!!skip} onClick={() => onSkip(page)}>{skip ? <EyeOff size={15} /> : <Eye size={15} />}</button>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
