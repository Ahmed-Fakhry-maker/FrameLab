// Changes how a CV looks: its template, and whether it fits on one page. What it says stays the same.
import { useEffect, useRef, useState } from "react";
import { Minimize2, RotateCcw } from "lucide-react";
import { newLook, readCv, writeCv } from "./cv";
import type { Cv, CvLook } from "./cv";
import { cvDesigns, families, showsPhoto } from "./cvDesigns";
import type { CvDesign } from "./cvDesigns";
import { fitCv } from "./cvLayout";
import { cvPhoto, firstPage } from "./print";
import { idle, withSurface } from "./render";
import type { Page } from "./schema";

/** Previews wait for each other, so typing and scrolling stay quick. */
let queue: Promise<unknown> = Promise.resolve();
async function drawPreview(cv: Cv, { width, height }: Page, template: string) {
  const json = writeCv({ ...cv, look: { ...cv.look, template } });
  return withSurface(await firstPage({ id: "preview", name: "", type: "cv", width, height, json }), (canvas) => canvas.toDataURL({ format: "png", multiplier: 240 / width }));
}
/** One template, showing this CV. It is drawn when it scrolls into view. */
function DesignCard({ design, page, chosen, onChoose }: { design: CvDesign; page: Page; chosen: boolean; onChoose: () => void }) {
  const card = useRef<HTMLButtonElement>(null), [near, setNear] = useState(false), [picture, setPicture] = useState<string | null>(null), [failed, setFailed] = useState(false);
  const cv = readCv(page.json);
  // The current template makes no difference to the other previews.
  const words = writeCv({ ...cv, look: { ...cv.look, template: design.id } });
  const { width, height } = page;
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: card.current!.closest(".flat-panel"), rootMargin: "240px" });
    watcher.observe(card.current!);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let current = true;
    queue = queue.then(async () => {
      if (!current) return;
      await idle();
      if (!current) return;
      try {
        const url = await drawPreview(readCv(words), { width, height } as Page, design.id);
        if (current) { setPicture(url); setFailed(false); }
      } catch { if (current) setFailed(true); }
    });
    return () => { current = false; };
  }, [near, words, width, height, design.id]);
  const note = [design.info.ats ? "ATS-friendly" : "", showsPhoto(design) ? "Photo" : ""].filter(Boolean).join(" · ");
  return (
    <button ref={card} type="button" className="cv-design" aria-pressed={chosen} onClick={onChoose}>
      <span className="cv-design-picture" style={{ aspectRatio: `${width} / ${height}` }}>
        {picture ? <img src={picture} alt="" /> : failed ? <small>No preview</small> : null}
      </span>
      <strong>{design.name}</strong>{note && <small>{note}</small>}
    </button>
  );
}

export function CvDesignPanel({ page, count, onChange, notify }: { page: Page; /** How many pages it has now. */ count: number | null; onChange: (json: string) => void; notify: (text: string) => void }) {
  const cv = readCv(page.json), { look } = cv, [fitting, setFitting] = useState(false), latest = useRef(page.json);
  useEffect(() => { latest.current = page.json; }, [page.json]);
  const change = (values: Partial<CvLook>) => onChange(writeCv({ ...cv, look: { ...look, ...values } }));
  const usual = newLook(), changed = look.size !== usual.size || look.spacing !== usual.spacing || look.margin !== usual.margin;
  const fit = async () => {
    setFitting(true);
    try {
      const fitted = await fitCv(cv, page, await cvPhoto(cv));
      // Someone may have changed the CV in the meantime.
      if (latest.current !== page.json) return;
      if (fitted) { onChange(writeCv({ ...cv, look: fitted })); notify("Your CV now fits on one page"); }
      else notify("There is too much here for one page in text people can read. Shorten or hide something first.");
    } catch { notify("The size could not be worked out. Your CV has not changed."); }
    finally { setFitting(false); }
  };
  return <>
    <section className="properties-section">
      <div className="section-heading"><h2>Length</h2></div>
      <button className="panel-export-button" onClick={() => void fit()} disabled={fitting || !count || count < 2} aria-busy={fitting}>
        <Minimize2 size={14} />{fitting ? "Fitting…" : "Fit to one page"}</button>
      {changed && <button className="panel-export-button" onClick={() => change({ size: usual.size, spacing: usual.spacing, margin: usual.margin })}><RotateCcw size={14} />Reset size and spacing</button>}
      <label className="cv-check"><input type="checkbox" checked={!look.unnumbered} onChange={(event) => change({ unnumbered: event.target.checked ? undefined : true })} />Name and page number on later pages</label>
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>Template</h2></div>
      <p className="cv-design-hint">Your words stay the same in every template.</p>
      {families.map((family) => (
        <div key={family} role="group" aria-label={family}>
          <h3 className="cv-design-family">{family}</h3>
          <div className="cv-designs">
            {cvDesigns.filter((design) => design.family === family).map((design) =>
              <DesignCard key={design.id} design={design} page={page} chosen={look.template === design.id} onChoose={() => { if (look.template !== design.id) change({ template: design.id }); }} />)}
          </div>
        </div>
      ))}
    </section>
  </>;
}
