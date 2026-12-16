import { useRef } from "react";
import type { ComponentProps } from "react";
import { FabricImage, Textbox } from "fabric";
import { Image, Link2, Scaling } from "lucide-react";
import { roleLabels } from "./brand";
import type { DesignObject } from "./editor";
import { LinkField } from "./Fields";
import { PhotoSettings } from "./PhotoSettings";
import { fontRoles, paletteRoles } from "./schema";
import type { BrandLink, FontRole, HorizontalAnchor, LayoutHints, PaletteRole, VerticalAnchor } from "./schema";

type PhotoProps = ComponentProps<typeof PhotoSettings>;
type Props = {
  objects: DesignObject[];
  /** Change the selected objects, then save them as one undoable step. */
  onChange: (change: (object: DesignObject) => void, key: string) => void;
  onReplaceImage: (file: File) => void;
  onAdjust: PhotoProps["onAdjust"];
  onCrop: PhotoProps["onCrop"];
  onTool: PhotoProps["onTool"];
  onRestore: PhotoProps["onRestore"];
};
const focusPoints = [0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => ({ x, y })));
const focusName = ({ x, y }: { x: number; y: number }) =>
  `${["top", "middle", "bottom"][y * 2]} ${["left", "center", "right"][x * 2]}`;
const tidy = <T extends object>(value: T) => {
  const entries = Object.entries(value).filter(([, item]) => item !== undefined && item !== "");
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
};

export function LayerSettings({ objects, onChange, onReplaceImage, onAdjust, onCrop, onTool, onRestore }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [first] = objects;
  const brand = first.brand ?? {}, layout = first.layout ?? {};
  const isImage = objects.length === 1 && first instanceof FabricImage;
  const isText = objects.every((object) => object instanceof Textbox);
  const setBrand = (change: Partial<BrandLink>, property: "color" | "font" | "logo") => onChange((object) => {
    const manual = object.brand?.manual?.filter((item) => item !== property);
    object.brand = tidy({ ...object.brand, ...change, manual: manual?.length ? manual : undefined });
  }, `brand-${property}`);
  const setLayout = (change: Partial<LayoutHints>, key: string) => onChange((object) => {
    object.layout = tidy({ ...object.layout, ...change });
  }, `layout-${key}`);
  const focal = layout.focal;
  return (
    <>
      {isImage && !brand.logo && !objects[0].video && <PhotoSettings image={first} onAdjust={onAdjust} onCrop={onCrop} onTool={onTool} onRestore={onRestore} />}
      {isImage && (
        <section className="properties-section" aria-label="Picture">
          <div className="section-heading"><h2>Picture</h2><Image size={14} /></div>
          <button className="panel-export-button" onClick={() => picker.current?.click()}>Replace image</button>
          <input ref={picker} type="file" accept="image/*" className="hidden-input" data-replace-image
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onReplaceImage(file);
              event.target.value = "";
            }} />
          {!brand.logo && (
            <div className="focus-field" role="group" aria-label="Focal point">
              <span>Focal point<small>Stays in view when the picture is cropped</small></span>
              <div className="focus-grid">
                {focusPoints.map((point) => (
                  <button key={focusName(point)} aria-label={`Focus ${focusName(point)}`}
                    aria-pressed={focal ? Math.abs(focal.x - point.x) < 0.17 && Math.abs(focal.y - point.y) < 0.17 : point.x === 0.5 && point.y === 0.5}
                    onClick={() => setLayout({ focal: point }, "focal")} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      {objects.length === 1 && (
        <LinkField key={(first as DesignObject).id} value={(first as DesignObject).link}
          onChange={(link) => onChange((object) => { object.link = link; }, "link")} />
      )}
      <section className="properties-section" aria-label="Brand links">
        <div className="section-heading"><h2>Brand</h2><Link2 size={14} /></div>
        {isImage ? (
          <label className="check-field">
            <input type="checkbox" checked={!!brand.logo}
              onChange={(event) => setBrand({ logo: event.target.checked || undefined, box: undefined }, "logo")} />
            <span>Use as brand logo</span>
          </label>
        ) : (
          <label className="stacked-field">
            Color role
            <select aria-label="Brand color role" value={brand.color ?? ""}
              onChange={(event) => setBrand({ color: (event.target.value || undefined) as PaletteRole }, "color")}>
              <option value="">Not linked</option>
              {paletteRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
            </select>
          </label>
        )}
        {isText && (
          <label className="stacked-field">
            Font role
            <select aria-label="Brand font role" value={brand.font ?? ""}
              onChange={(event) => setBrand({ font: (event.target.value || undefined) as FontRole }, "font")}>
              <option value="">Not linked</option>
              {fontRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
            </select>
          </label>
        )}
        {(brand.color || brand.font || brand.logo) && (
          <label className="check-field">
            <input type="checkbox" checked={!!brand.manual?.length}
              onChange={(event) => {
                const keep = event.target.checked;
                onChange((object) => {
                  const link = object.brand;
                  if (!link) return;
                  const manual = (["color", "font", "logo"] as const).filter((key) => link[key]);
                  object.brand = tidy({ ...link, manual: keep && manual.length ? manual : undefined });
                }, "brand-manual");
              }} />
            <span>Keep my styling<small>Brand kits skip this layer</small></span>
          </label>
        )}
      </section>
      <section className="properties-section" aria-label="Resize behavior">
        <div className="section-heading"><h2>When resized</h2><Scaling size={14} /></div>
        <div className="resize-grid">
          <label className="stacked-field">Horizontal
            <select aria-label="Horizontal anchor" value={layout.h ?? ""}
              onChange={(event) => setLayout({ h: (event.target.value || undefined) as HorizontalAnchor }, "h")}>
              <option value="">Auto</option><option value="left">Keep left</option>
              <option value="center">Center</option><option value="right">Keep right</option>
            </select>
          </label>
          <label className="stacked-field">Vertical
            <select aria-label="Vertical anchor" value={layout.v ?? ""}
              onChange={(event) => setLayout({ v: (event.target.value || undefined) as VerticalAnchor }, "v")}>
              <option value="">Auto</option><option value="top">Keep top</option>
              <option value="middle">Middle</option><option value="bottom">Keep bottom</option>
            </select>
          </label>
        </div>
        {isText && (
          <div className="resize-grid">
            {([["minFont", "Smallest text"], ["maxFont", "Largest text"]] as const).map(([key, label]) => (
              <label key={key} className="stacked-field">{label}
                <input type="number" inputMode="numeric" min={1} max={2000} placeholder="Auto" aria-label={`${label} in pixels`}
                  value={layout[key] ?? ""}
                  onChange={(event) => {
                    const size = Number(event.target.value);
                    setLayout({ [key]: size > 0 ? size : undefined }, key);
                  }} />
              </label>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
