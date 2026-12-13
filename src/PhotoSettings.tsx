import { useEffect, useRef } from "react";
import type { FabricImage } from "fabric";
import { Crop, SlidersHorizontal } from "lucide-react";
import type { DesignObject } from "./editor";
import { adjustKeys, isNeutral, photoPresets, sameAdjust } from "./photo";
import type { AdjustKey } from "./photo";
import { drawPhoto } from "./photoRender";
import type { PhotoAdjust } from "./schema";

const labels: Record<AdjustKey, string> = {
  exposure: "Exposure", contrast: "Contrast", saturation: "Saturation", warmth: "Warmth", sharpness: "Sharpness",
};
const original = (image: FabricImage) =>
  (image as unknown as { _originalElement: HTMLImageElement })._originalElement;

function PresetPicture({ source, adjust }: { source: HTMLImageElement; adjust: PhotoAdjust }) {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let cancelled = false;
    const { naturalWidth, naturalHeight } = source;
    if (!naturalWidth || !naturalHeight) return;
    // Cover a square of 72 pixels, whatever the picture's shape.
    void drawPhoto(source, Math.ceil(72 * Math.max(1, naturalWidth / naturalHeight)), adjust, () => cancelled)
      .then((picture) => { if (picture && !cancelled) holder.current?.replaceChildren(picture); }, () => {});
    return () => { cancelled = true; };
  }, [source, adjust]);
  return <span ref={holder} className="preset-picture" aria-hidden="true" />;
}

type Props = {
  image: FabricImage;
  /** A `key` merges a slider's steps into one undo. Presets leave it out. */
  onAdjust: (adjust: PhotoAdjust, key?: AdjustKey) => void;
  onCrop: () => void;
};
export function PhotoSettings({ image, onAdjust, onCrop }: Props) {
  const adjust = (image as DesignObject).adjust ?? {};
  const source = original(image);
  return (
    <section className="properties-section" aria-label="Photo editing">
      <div className="section-heading"><h2>Edit photo</h2><SlidersHorizontal size={14} /></div>
      <button className="panel-export-button" onClick={onCrop}><Crop size={13} />Crop picture</button>
      <div className="photo-presets" role="group" aria-label="Photo filters">
        {photoPresets.map((preset) => (
          <button key={preset.id} aria-pressed={sameAdjust(adjust, preset.adjust)}
            aria-label={`${preset.name} filter`} onClick={() => onAdjust(preset.adjust)}>
            <PresetPicture source={source} adjust={preset.adjust} />
            <span>{preset.name}</span>
          </button>
        ))}
      </div>
      {adjustKeys.map((key) => (
        <label key={key} className="photo-slider">
          <span className="appearance-label"><span>{labels[key]}</span><span>{adjust[key] ?? 0}</span></span>
          <input className="opacity-slider" type="range" min={key === "sharpness" ? 0 : -100} max={100}
            aria-label={labels[key]} value={adjust[key] ?? 0}
            onChange={(event) => onAdjust({ ...adjust, [key]: Number(event.target.value) }, key)} />
        </label>
      ))}
      {!isNeutral(adjust) && (
        <button className="text-button" onClick={() => onAdjust({})}>Reset adjustments</button>
      )}
    </section>
  );
}
