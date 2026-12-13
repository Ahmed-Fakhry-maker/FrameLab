import { useRef, useState } from "react";
import { ArrowLeft, Pencil, Plus, Star, Trash2, Upload } from "lucide-react";
import { addAsset, assetUrl } from "./assets";
import { contrast, roleLabels } from "./brand";
import { bundledFonts, systemFonts } from "./fonts";
import { useKits } from "./kits";
import { fontRoles, paletteRoles } from "./schema";
import type { BrandKit } from "./schema";

export type BrandTarget = { kit: BrandKit };
type Props = { onApply: (target: BrandTarget) => void; notify: (message: string) => void };

const newKit = (): BrandKit => ({
  id: crypto.randomUUID(), name: "",
  colors: { primary: "#294836", secondary: "#7d9471", accent: "#c77b59", background: "#f6f3e9", text: "#35503a" },
  fonts: { heading: "Playfair Display", body: "DM Sans" }, logos: [],
});
async function readLogo(file: File) {
  const assetId = await addAsset(file);
  const image = new Image();
  image.src = assetUrl(assetId);
  await image.decode();
  // Vector logos without a fixed size report zero in some browsers.
  return { assetId, name: file.name.slice(0, 100), width: image.naturalWidth || 400, height: image.naturalHeight || 400 };
}

function KitEditor({ initial, existing, onClose, notify }: {
  initial: BrandKit; existing: boolean; onClose: () => void; notify: Props["notify"];
}) {
  const [kit, setKit] = useState(initial);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const { save, remove, kits } = useKits();
  const ratio = contrast(kit.colors.text, kit.colors.background);
  const submit = async () => {
    const name = kit.name.trim();
    if (!name) { setError("Give this brand kit a name."); return; }
    if (kits.some((other) => other.id !== kit.id && other.name.toLowerCase() === name.toLowerCase())) {
      setError("Another brand kit already has this name."); return;
    }
    if (fontRoles.some((role) => !kit.fonts[role].trim())) { setError("Choose a heading font and a body font."); return; }
    const stored = await save({ ...kit, name });
    notify(stored ? "Brand kit saved" : "Browser storage is full. This brand kit lasts until you close the page.");
    onClose();
  };
  return (
    <form className="kit-editor" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <button type="button" className="text-button kit-back" onClick={onClose}><ArrowLeft size={14} /> All brand kits</button>
      <label className="stacked-field">Name
        <input value={kit.name} maxLength={60} placeholder="Studio brand" aria-label="Brand kit name"
          onChange={(event) => { setKit({ ...kit, name: event.target.value }); setError(""); }} />
      </label>
      <fieldset className="kit-colors">
        <legend>Colors</legend>
        {paletteRoles.map((role) => (
          <label key={role}>
            <input type="color" aria-label={`${roleLabels[role]} color`} value={kit.colors[role]}
              onChange={(event) => setKit({ ...kit, colors: { ...kit.colors, [role]: event.target.value } })} />
            <span>{roleLabels[role]}</span><code>{kit.colors[role].slice(1).toUpperCase()}</code>
          </label>
        ))}
        {ratio < 4.5 && <p className="field-hint">Text on background has a {ratio.toFixed(1)}:1 contrast. Aim for 4.5:1 so small text stays readable.</p>}
      </fieldset>
      <fieldset>
        <legend>Fonts</legend>
        <datalist id="kit-fonts">{[...bundledFonts, ...systemFonts].map((font) => <option key={font} value={font} />)}</datalist>
        {fontRoles.map((role) => (
          <label key={role} className="stacked-field">{roleLabels[role]}
            <input list="kit-fonts" maxLength={80} aria-label={`${roleLabels[role]} font`} value={kit.fonts[role]}
              style={{ fontFamily: `"${kit.fonts[role]}"` }}
              onChange={(event) => setKit({ ...kit, fonts: { ...kit.fonts, [role]: event.target.value } })} />
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Logos</legend>
        {kit.logos.map((logo, index) => (
          <div className="kit-logo" key={logo.assetId}>
            <img src={assetUrl(logo.assetId)} alt={logo.name} />
            <button type="button" className="icon-button" aria-pressed={index === 0}
              aria-label={index === 0 ? `${logo.name} is the main logo` : `Make ${logo.name} the main logo`}
              onClick={() => setKit({ ...kit, logos: [logo, ...kit.logos.filter((item) => item !== logo)] })}>
              <Star size={15} fill={index === 0 ? "currentColor" : "none"} />
            </button>
            <button type="button" className="icon-button" aria-label={`Remove ${logo.name}`}
              onClick={() => setKit({ ...kit, logos: kit.logos.filter((item) => item !== logo) })}><Trash2 size={15} /></button>
          </div>
        ))}
        <button type="button" className="upload-button" onClick={() => picker.current?.click()}><Upload size={14} /> Add a logo</button>
        <input ref={picker} type="file" accept="image/*" className="hidden-input" data-kit-logo onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          try {
            const logo = await readLogo(file);
            setKit((current) => current.logos.some((item) => item.assetId === logo.assetId)
              ? current : { ...current, logos: [...current.logos, logo].slice(0, 12) });
          } catch { setError("This logo could not be opened. Try a PNG, JPG, or SVG file."); }
        }} />
      </fieldset>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button type="submit" className="primary-button">Save brand kit</button>
      {existing && (
        <button type="button" className="text-button danger" onBlur={() => setConfirming(false)}
          onClick={() => {
            if (!confirming) { setConfirming(true); return; }
            void remove(kit.id).then(() => { notify("Brand kit deleted. Designs keep their current styling."); onClose(); });
          }}>
          {confirming ? "Delete for good? Select again" : "Delete brand kit"}
        </button>
      )}
    </form>
  );
}

export function BrandPanel({ onApply, notify }: Props) {
  const { kits } = useKits();
  const [editing, setEditing] = useState<BrandKit | null>(null);
  if (editing)
    return <KitEditor key={editing.id} initial={editing} existing={kits.some((kit) => kit.id === editing.id)}
      onClose={() => setEditing(null)} notify={notify} />;
  return (
    <section className="brand-panel" aria-label="Brand kits">
      <div className="section-heading"><h2>Brand kits</h2><span className="quiet">{kits.length || ""}</span></div>
      {!kits.length && <p className="panel-note">Save your logos, colors, and fonts once, then restyle any design that uses brand roles.</p>}
      {kits.map((kit) => (
        <div className="kit-card" key={kit.id} data-kit={kit.name}>
          <button className="kit-apply" aria-label={`Apply ${kit.name}`} onClick={() => onApply({ kit })}>
            <span className="kit-swatches">{paletteRoles.map((role) => <i key={role} style={{ background: kit.colors[role] }} />)}</span>
            <strong style={{ fontFamily: `"${kit.fonts.heading}"` }}>{kit.name}</strong>
            <small>{kit.fonts.heading} · {kit.fonts.body}</small>
          </button>
          <button className="icon-button" aria-label={`Edit ${kit.name}`} onClick={() => setEditing(kit)}><Pencil size={15} /></button>
        </div>
      ))}
      <button className="upload-button" onClick={() => setEditing(newKit())}><Plus size={16} /> New brand kit</button>
    </section>
  );
}
