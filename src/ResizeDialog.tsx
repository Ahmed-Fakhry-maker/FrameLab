import { useState } from "react";
import { Copy, Scaling } from "lucide-react";
import { resizePage, sizePresets } from "./resize";
import type { Page } from "./schema";
import { PAGE_LIMIT } from "./commands";

type Props = { page: Page; pageCount: number; onDone: (pages: Page[]) => void };

export function ResizeDialog({ page, pageCount, onDone }: Props) {
  const presets = sizePresets.filter(({ width, height }) => width !== page.width || height !== page.height);
  const [chosen, setChosen] = useState<string[]>([]);
  const [custom, setCustom] = useState(false);
  const [width, setWidth] = useState(String(page.width));
  const [height, setHeight] = useState(String(page.height));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = [width, height].every((value) => Number(value) >= 16 && Number(value) <= 8000);
  const count = chosen.length + (custom ? 1 : 0);
  const room = PAGE_LIMIT - pageCount;
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const sizes = [
        ...presets.filter(({ id }) => chosen.includes(id)),
        ...(custom ? [{ name: `${Number(width)} × ${Number(height)}`, width: Number(width), height: Number(height) }] : []),
      ];
      const pages: Page[] = [];
      for (const size of sizes) pages.push(await resizePage(page, size));
      onDone(pages);
    } catch {
      setError("These copies could not be created. Your design has not changed. Please try again.");
      setBusy(false);
    }
  };
  return (
    <>
      <div className="modal-icon"><Scaling size={23} /></div>
      <h2>Resize and copy</h2>
      <p>Make new sizes of “{page.name}”. The original stays as it is.</p>
      <fieldset className="size-list" disabled={busy}>
        <legend className="visually-hidden">New sizes</legend>
        {presets.map((preset) => (
          <label key={preset.id} className="size-option">
            <input type="checkbox" checked={chosen.includes(preset.id)}
              onChange={(event) => setChosen(event.target.checked
                ? [...chosen, preset.id] : chosen.filter((id) => id !== preset.id))} />
            <span className="size-shape" aria-hidden="true">
              <i style={{ aspectRatio: `${preset.width} / ${preset.height}`,
                [preset.width > preset.height ? "width" : "height"]: "100%" }} />
            </span>
            <span><strong>{preset.name}</strong><small>{preset.width} × {preset.height} · {preset.note}</small></span>
          </label>
        ))}
        <div className={`size-option size-custom ${custom ? "open" : ""}`}>
          <label>
            <input type="checkbox" checked={custom} onChange={(event) => setCustom(event.target.checked)} />
            <span><strong>Custom size</strong><small>Up to 8000 px per side</small></span>
          </label>
          {custom && (
            <div className="custom-size">
              <label>Width<input type="number" inputMode="numeric" min={16} max={8000} value={width}
                onChange={(event) => setWidth(event.target.value)} /></label>
              <label>Height<input type="number" inputMode="numeric" min={16} max={8000} value={height}
                onChange={(event) => setHeight(event.target.value)} /></label>
            </div>
          )}
        </div>
      </fieldset>
      {custom && !valid && <p className="field-error" role="alert">Use a width and height between 16 and 8000 px.</p>}
      {count > room && <p className="field-error" role="alert">This project has room for {room} more artboard{room === 1 ? "" : "s"}.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="primary-button modal-primary" disabled={!count || busy || (custom && !valid) || count > room}
        onClick={() => void create()}>
        <Copy size={16} />
        {busy ? "Creating copies…" : count > 1 ? `Create ${count} copies` : "Create copy"}
      </button>
    </>
  );
}
