// How a CV looks: its template, colors, fonts, size, and paper. What it says stays the same.
import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Minimize2, RotateCcw } from "lucide-react";
import { newLook, readCv, sizeRange, spacingRange, writeCv } from "./cv";
import type { Cv, CvLook } from "./cv";
import { cvDesign, cvDesigns, families, showsPhoto } from "./cvDesigns";
import type { CvDesign } from "./cvDesigns";
import { arabicFont } from "./arabicFonts";
import { arabicPairs, colorThemes, fontPairs, readable } from "./cvEdit";
import { cvLanguageCodes, cvLanguages } from "./cvLanguage";
import type { CvLanguage } from "./cvLanguage";
import type { Edit } from "./CvForm";
import { cvTheme, fitCv } from "./cvLayout";
import { Drawing } from "./Drawing";
import { paperSizes } from "./paper";
import { cvPhoto, firstPage } from "./print";
import { idle, withSurface } from "./render";

type Paper = { width: number; height: number };

/** Previews wait for each other, so typing and scrolling stay quick. */
let queue: Promise<unknown> = Promise.resolve();
const drawPreview = async (json: string, { width, height }: Paper) =>
  withSurface(await firstPage({ id: "preview", name: "", type: "cv", width, height, json }), (canvas) => canvas.toCanvasElement(240 / width));

/** One template, showing this CV. It is drawn when it scrolls into view. */
function DesignCard({ design, cv, paper: { width, height }, chosen, onChoose }: { design: CvDesign; cv: Cv; paper: Paper; chosen: boolean; onChoose: () => void }) {
  const card = useRef<HTMLButtonElement>(null), [near, setNear] = useState(false), [picture, setPicture] = useState<HTMLCanvasElement | null>(null), [failed, setFailed] = useState(false);
  const json = writeCv({ ...cv, look: { ...cv.look, template: design.id } });
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: card.current!.closest(".cv-form-scroll"), rootMargin: "240px" });
    watcher.observe(card.current!);
    return () => watcher.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let current = true;
    queue = queue.then(async () => {
      if (current) await idle();
      if (!current) return;
      try {
        const drawn = await drawPreview(json, { width, height });
        if (current) { setPicture(drawn); setFailed(false); }
      } catch { if (current) setFailed(true); }
    });
    return () => { current = false; };
  }, [near, json, width, height]);
  const note = [design.info.ats ? t("ATS-friendly") : "", showsPhoto(design) ? t("Photo") : ""].filter(Boolean).join(" · ");
  return (
    <button ref={card} type="button" className="cv-design" aria-pressed={chosen} onClick={onChoose}>
      <span className="cv-design-picture" style={{ aspectRatio: `${width} / ${height}` }}>
        {picture ? <Drawing canvas={picture} /> : failed ? <small>{t("No preview")}</small> : null}
      </span>
      <strong lang="en">{design.name}</strong>{note && <small>{note}</small>}
    </button>
  );
}

function Slider({ label, value, range: { least, most }, onChange }: { label: string; value: number; range: { least: number; most: number }; onChange: (value: number) => void }) {
  const share = `${Math.round(value * 100)}%`;
  return (
    <label className="stacked-field cv-slider"><span>{label}<output>{share}</output></span>
      <input type="range" min={least} max={most} step={0.01} value={value} aria-label={label} aria-valuetext={share} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

/** A color of someone's own. Colors too light to read are made darker. */
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const [darkened, setDarkened] = useState<string | null>(null);
  return (
    <label className="stacked-field">{label}
      <input type="color" value={value} onChange={(event) => {
        const picked = event.target.value, color = readable(picked);
        // Setting the field back to its own color is not a new choice.
        if (picked === value) return;
        setDarkened(color === picked ? null : color);
        onChange(color);
      }} />
      {darkened === value && <span className="link-note" role="status">{t("Made darker, so it can be read.")}</span>}
    </label>
  );
}

export function CvDesignPanel({ cv, paper, count, edit, onPaper, notify }: {
  cv: Cv; paper: Paper; /** How many pages it has now. */ count: number | null; edit: Edit; onPaper: (paper: Paper) => void; notify: (text: string) => void;
}) {
  const { look } = cv, [fitting, setFitting] = useState(false), latest = useRef(cv), theme = cvTheme(cv), design = cvDesign(look.template), usual = newLook();
  useEffect(() => { latest.current = cv; }, [cv]);
  const change = (values: Partial<CvLook>, key?: string) => edit((now) => ({ ...now, look: { ...now.look, ...values } }), key && `look-${key}`);
  const resized = look.size !== usual.size || look.spacing !== usual.spacing || look.margin !== usual.margin;
  const fit = async () => {
    setFitting(true);
    try {
      const drawn = readCv(writeCv(cv)), fitted = await fitCv(drawn, paper, await cvPhoto(drawn));
      // Someone may have changed the CV in the meantime.
      if (latest.current !== cv) return;
      if (fitted) { change(fitted); notify(t("Your CV now fits on one page.")); }
      else notify(t("There is too much here for one page in text people can read. Shorten or hide something first."));
    } catch { notify(t("The size could not be worked out. Your CV has not changed.")); }
    finally { setFitting(false); }
  };
  const own = (role: "primary" | "accent") => (color: string) => change({ colors: { ...look.colors, [role]: color } }, role);
  const sameColors = (colors: Record<string, string>) => !!look.colors && Object.entries(colors).every(([role, color]) => look.colors![role as "primary"] === color);
  const arabic = cv.language === "ar", pairs = arabic ? arabicPairs : fontPairs, [heading, body] = [design.theme.heading, design.theme.body].map((font) => (arabic ? arabicFont(font) : font));
  const pair = look.fonts ? pairs.findIndex(({ heading, body }) => theme.heading === heading && theme.body === body) : -1;
  const size = paperSizes.find(({ width, height }) => width === paper.width && height === paper.height);
  return <>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Colors")}</h2></div>
      <div className="cv-themes" role="group" aria-label={t("Color themes")}>
        <button type="button" aria-pressed={!look.colors} onClick={() => change({ colors: undefined })}>
          <i style={{ "--one": design.theme.primary, "--two": design.theme.accent } as CSSProperties} />{t("Template")}</button>
        {colorThemes.map(({ name, colors }) => (
          <button type="button" key={name} aria-pressed={sameColors(colors)} onClick={() => change({ colors })}>
            <i style={{ "--one": colors.primary, "--two": colors.accent } as CSSProperties} />{t(name)}</button>
        ))}
      </div>
      <div className="flat-pair">
        <ColorField label={t("Main color")} value={theme.primary} onChange={own("primary")} />
        <ColorField label={t("Second color")} value={theme.accent} onChange={own("accent")} />
      </div>
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Text and page")}</h2></div>
      <label className="stacked-field">{t("Language of the CV")}
        <select value={cv.language ?? "en"} data-cv-language onChange={(event) => { const next = event.target.value as CvLanguage; edit((now) => ({ ...now, language: next === "en" ? undefined : next })); }}>
          {cvLanguageCodes.map((code) => <option key={code} value={code} lang={code}>{cvLanguages[code].name}</option>)}
        </select>
        <span className="link-note">{t("For section titles, dates, and which side lines start on. Your own words are not translated.")}</span>
      </label>
      <label className="stacked-field">{t("Fonts")}
        <select value={!look.fonts ? "template" : pair < 0 ? "own" : pair} onChange={(event) => change({ fonts: pairs[Number(event.target.value)] })}>
          <option value="template">{heading === body ? t("Template: {0}", heading) : t("Template: {0} and {1}", heading, body)}</option>
          {look.fonts && pair < 0 && <option value="own">{t("{0} and {1}", theme.heading, theme.body)}</option>}
          {pairs.map(({ heading, body }, index) => <option key={index} value={index}>{heading === body ? heading : t("{0} and {1}", heading, body)}</option>)}
        </select>
      </label>
      <Slider label={t("Text size")} value={look.size} range={sizeRange} onChange={(value) => change({ size: value }, "size")} />
      <Slider label={t("Spacing")} value={look.spacing} range={spacingRange} onChange={(value) => change({ spacing: value }, "spacing")} />
      <div className="flat-pair">
        <label className="stacked-field">{t("Margins")}
          <select value={look.margin} onChange={(event) => change({ margin: event.target.value as CvLook["margin"] })}>
            <option value="narrow">{t("Narrow")}</option><option value="normal">{t("Normal")}</option><option value="wide">{t("Wide")}</option>
          </select>
        </label>
        <label className="stacked-field">{t("Paper")}
          <select value={size?.name ?? ""} onChange={(event) => { const next = paperSizes.find(({ name }) => name === event.target.value); if (next) onPaper({ width: next.width, height: next.height }); }}>
            {!size && <option value="">{t("Custom")}</option>}
            {paperSizes.map(({ name }) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <button type="button" className="panel-export-button" onClick={() => void fit()} disabled={fitting || !count || count < 2} aria-busy={fitting}><Minimize2 size={14} />{fitting ? t("Fitting…") : t("Fit to one page")}</button>
      {resized && <button type="button" className="panel-export-button" onClick={() => change({ size: usual.size, spacing: usual.spacing, margin: usual.margin })}><RotateCcw size={14} />{t("Reset size and spacing")}</button>}
      <label className="cv-check"><input type="checkbox" checked={!look.unnumbered} onChange={(event) => change({ unnumbered: event.target.checked ? undefined : true })} />{t("Name and page number on later pages")}</label>
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Template")}</h2></div>
      <p className="cv-design-hint">{t("Your words stay the same in every template.")}</p>
      {families.map((family) => (
        <div key={family} role="group" aria-label={t(family)}>
          <h3 className="cv-design-family">{t(family)}</h3>
          <div className="cv-designs">
            {cvDesigns.filter((item) => item.family === family).map((item) =>
              <DesignCard key={item.id} design={item} cv={cv} paper={paper} chosen={design === item} onChoose={() => { if (design !== item) change({ template: item.id }); }} />)}
          </div>
        </div>
      ))}
    </section>
  </>;
}
