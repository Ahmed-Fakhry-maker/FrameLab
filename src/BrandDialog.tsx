import { useEffect, useMemo, useRef, useState } from "react";
import { Palette } from "lucide-react";
import { firstPage } from "./print";
import { applyKit, countLinks } from "./brand";
import { FontChoice } from "./FontDialog";
import { fontAvailable, loadFont, rememberFonts, suggestFont } from "./fonts";
import { serialize, thumbnail, withSurface } from "./render";
import type { BrandKit, Page } from "./schema";
import { useThumbnails } from "./store";

type Scope = "selection" | "artboard" | "project";
type Props = {
  kit: BrandKit;
  pages: Page[];
  activeId: string;
  selectedIds: string[];
  onApply: (pages: Page[], keptFonts: string[]) => void;
};
type Result = { page: Page; url: string };

export function BrandDialog({ kit, pages, activeId, selectedIds, onApply }: Props) {
  const thumbnails = useThumbnails();
  const [scope, setScope] = useState<Scope>(selectedIds.length ? "selection" : "project");
  const [includeManual, setIncludeManual] = useState(false);
  const missing = useMemo(() => [...new Set(Object.values(kit.fonts))].filter((font) => !fontAvailable(font)), [kit]);
  const [fonts, setFonts] = useState<Record<string, string>>(
    () => Object.fromEntries(missing.map((font) => [font, suggestFont(font)])));
  const [preview, setPreview] = useState<{ key: string; results: Result[] }>({ key: "", results: [] });
  const [busy, setBusy] = useState(false);

  const plan = useMemo(() => {
    const use = (font: string) => fonts[font] || font;
    const styled = { ...kit, fonts: { heading: use(kit.fonts.heading), body: use(kit.fonts.body) } };
    const objectIds = scope === "selection" ? new Set(selectedIds) : undefined;
    const changes = pages
      .filter((page) => scope === "project" || page.id === activeId)
      .map((page) => applyKit(page, styled, { objectIds, includeManual }));
    return {
      key: JSON.stringify([scope, includeManual, fonts]), fonts: Object.values(styled.fonts),
      pages: changes.filter(({ changed }) => changed).map(({ page }) => page),
      changed: changes.reduce((sum, item) => sum + item.changed, 0),
      skipped: changes.reduce((sum, item) => sum + item.skipped, 0),
    };
  }, [kit, pages, activeId, selectedIds, scope, includeManual, fonts]);

  const latest = useRef(plan.key);
  useEffect(() => {
    latest.current = plan.key;
    const render = async () => {
      await Promise.all(plan.fonts.map(loadFont));
      const results: Result[] = [];
      for (const page of plan.pages) {
        if (latest.current !== plan.key) return;
        // The saved artboard and its preview come from the same rendered canvas.
        results.push(await withSurface(page, async (canvas) => ({
          page: { ...page, json: serialize(canvas) }, url: page.type === "board" ? await withSurface(await firstPage({ ...page, json: serialize(canvas) }), thumbnail) : await thumbnail(canvas),
        })));
        if (latest.current === plan.key) setPreview({ key: plan.key, results: [...results] });
      }
    };
    void render();
    return () => { latest.current = ""; };
  }, [plan]);
  const results = preview.key === plan.key ? preview.results : [];
  const ready = results.length === plan.pages.length;
  const linked = countLinks(scope === "project" ? pages : pages.filter((page) => page.id === activeId));

  return (
    <>
      <div className="modal-icon"><Palette size={23} /></div>
      <h2>Apply {kit.name}</h2>
      <p>Check the result before anything changes. One undo brings back the previous look.</p>
      <div className="scope-options" role="radiogroup" aria-label="Apply to">
        {([["selection", "Selection"], ["artboard", "This artboard"], ["project", "Whole project"]] as const).map(([value, label]) => (
          <label key={value} className={scope === value ? "selected" : ""}>
            <input type="radio" name="brand-scope" value={value} checked={scope === value}
              disabled={value === "selection" && !selectedIds.length} onChange={() => setScope(value)} />
            {label}
          </label>
        ))}
      </div>
      {missing.length > 0 && (
        <div className="font-choices" role="group" aria-label="Missing brand fonts">
          <p className="field-hint">This device does not have {missing.length === 1 ? "this brand font" : "these brand fonts"}. Choose what to use instead.</p>
          {missing.map((font) => (
            <FontChoice key={font} font={font} value={fonts[font] ?? ""}
              onChange={(value) => setFonts({ ...fonts, [font]: value })} />
          ))}
        </div>
      )}
      <label className="check-field">
        <input type="checkbox" checked={includeManual} onChange={(event) => setIncludeManual(event.target.checked)} />
        <span>Include layers I styled by hand
          <small>{plan.skipped ? `${plan.skipped} ${plan.skipped === 1 ? "item is" : "items are"} being left alone` : "Otherwise they keep their look"}</small></span>
      </label>
      <div className="brand-preview" aria-live="polite" aria-busy={!ready}>
        {results.map(({ page, url }) => (
          <figure key={page.id} data-brand-preview={page.id}>
            <div><img src={thumbnails[page.id]?.url} alt={`${page.name} now`} /><img src={url} alt={`${page.name} with ${kit.name}`} /></div>
            <figcaption>{page.name}</figcaption>
          </figure>
        ))}
        {!plan.pages.length && (
          <p className="panel-note">{linked
            ? "Everything here already uses this brand, or keeps your own styling."
            : "Nothing here is linked to a brand role yet. Select a layer and choose a color or font role in its properties, or start from a template."}</p>
        )}
      </div>
      <button className="primary-button modal-primary" disabled={!plan.pages.length || !ready || busy}
        onClick={() => {
          setBusy(true);
          rememberFonts(fonts);
          onApply(results.map(({ page }) => page), missing.filter((font) => !fonts[font]));
        }}>
        {ready ? `Apply to ${plan.changed} ${plan.changed === 1 ? "item" : "items"}` : "Preparing preview…"}
      </button>
    </>
  );
}
