import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Clapperboard, Film, Music, Play, Trash2 } from "lucide-react";
import type { DesignObject } from "./editor";
import { entranceEffects, NOTES_LIMIT, transitions } from "./schema";
import type { Entrance, Page, SlideSettings, Transition } from "./schema";
import { byOrder, effectNames, ENTRANCE_SECONDS, slideOf, startNames, transitionNames, TRANSITION_SECONDS } from "./slides";

/** Seconds that can be half typed, such as "1.", without changing the slide. */
function Seconds({ label, value, least, most, onChange }: { label: string; value: number; least: number; most: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="stacked-field">{label}
      <input type="number" step={0.1} min={least} max={most} aria-label={label} value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (event.target.value && next >= least && next <= most) onChange(next);
        }} onBlur={() => setDraft(null)} />
    </label>
  );
}

type Props = {
  page: Page;
  pageCount: number;
  layers: DesignObject[];
  selection: DesignObject | null;
  onSlide: (change: Partial<SlideSettings>, key?: string) => void;
  onAll: () => void;
  onEntrance: (entrance: Entrance | undefined, key?: string) => void;
  onOrder: (ids: string[]) => void;
  onSelect: (id: string) => void;
  onVideo: (file: File) => void;
  onVideoChange: (change: { loop?: boolean; muted?: boolean }) => void;
  onSound: (file: File) => void;
  onPlay: () => void;
};
/** Everything about an artboard, or one of its layers, that only matters while presenting. */
export function SlidePanel(props: Props) {
  const { page, pageCount, layers, selection, onSlide, onEntrance } = props;
  const slide = slideOf(page), { transition = "none", audio } = slide;
  const videoInput = useRef<HTMLInputElement>(null), soundInput = useRef<HTMLInputElement>(null);
  const top = selection && layers.some(({ id }) => id === selection.id) ? selection : null;
  const entrance = top?.entrance, animated = byOrder(layers);
  const change = (values: Partial<Entrance>, key?: string) => onEntrance({ effect: "fade", start: "click", ...entrance, ...values }, key);
  const move = (index: number, by: number) => {
    const ids = animated.map(({ id }) => id!), [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id);
    props.onOrder(ids);
  };
  const pick = (input: typeof videoInput, accept: string, use: (file: File) => void, data: string) => (
    <input ref={input} type="file" className="hidden-input" accept={accept} {...{ [data]: "" }} onChange={(event) => {
      const file = event.target.files?.[0];
      if (file) use(file);
      event.target.value = "";
    }} />
  );
  return (
    <div className="slide-panel">
      {top && (
        <section className="properties-section" aria-label="Layer entrance">
          <div className="section-heading"><h2>Entrance</h2><Clapperboard size={14} /></div>
          <label className="stacked-field">Effect
            <select aria-label="Entrance effect" value={entrance?.effect ?? ""}
              onChange={(event) => event.target.value ? change({ effect: event.target.value as Entrance["effect"] }) : onEntrance(undefined)}>
              <option value="">Already on the slide</option>
              {entranceEffects.map((effect) => <option key={effect} value={effect}>{effectNames[effect]}</option>)}
            </select>
          </label>
          {entrance && <>
            <label className="stacked-field">Starts
              <select aria-label="Entrance start" value={entrance.start} onChange={(event) => change({ start: event.target.value as Entrance["start"] })}>
                {Object.entries(startNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <div className="field-pair">
              <Seconds key={`wait-${top.id}`} label="Wait (seconds)" value={entrance.delay ?? 0} least={0} most={600} onChange={(delay) => change({ delay: delay || undefined }, "delay")} />
              {entrance.effect !== "appear" &&
                <Seconds key={`take-${top.id}`} label="Length (seconds)" value={entrance.seconds ?? ENTRANCE_SECONDS} least={0.1} most={20} onChange={(seconds) => change({ seconds }, "seconds")} />}
            </div>
          </>}
          {top.video && <>
            <p className="link-note">{top.video.name} plays when {entrance ? "this layer appears" : "the slide opens"}. Exports show this picture.</p>
            <label className="check-field"><input type="checkbox" checked={!!top.video.loop} onChange={(event) => props.onVideoChange({ loop: event.target.checked || undefined })} /><span>Repeat the video</span></label>
            <label className="check-field"><input type="checkbox" checked={!!top.video.muted} onChange={(event) => props.onVideoChange({ muted: event.target.checked || undefined })} /><span>Play without sound</span></label>
          </>}
        </section>
      )}
      {!!animated.length && (
        <section className="properties-section" aria-label="Entrance order">
          <div className="section-heading"><h2>Order of appearance</h2></div>
          <ol className="entrance-list">
            {animated.map((layer, index) => (
              <li key={layer.id}>
                <button className="review-item" aria-current={layer.id === top?.id || undefined} onClick={() => props.onSelect(layer.id!)}>
                  <strong>{layer.layerName || "Layer"}</strong><span>{effectNames[layer.entrance!.effect]}, {startNames[layer.entrance!.start].toLowerCase()}</span>
                </button>
                <button className="icon-button" aria-label={`Show ${layer.layerName || "layer"} earlier`} disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={14} /></button>
                <button className="icon-button" aria-label={`Show ${layer.layerName || "layer"} later`} disabled={index === animated.length - 1} onClick={() => move(index, 1)}><ArrowDown size={14} /></button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="properties-section" aria-label="Slide">
        <div className="section-heading"><h2>Slide</h2><Play size={14} /></div>
        <button className="panel-export-button" onClick={props.onPlay} disabled={slide.skip}><Play size={13} />Present from this slide</button>
        <label className="stacked-field">Transition into this slide
          <select aria-label="Transition" value={transition} onChange={(event) => onSlide({ transition: event.target.value === "none" ? undefined : event.target.value as Transition })}>
            {transitions.map((id) => <option key={id} value={id}>{transitionNames[id]}</option>)}
          </select>
        </label>
        {transition !== "none" && <Seconds key={`transition-${page.id}`} label="Transition length (seconds)" value={slide.seconds ?? TRANSITION_SECONDS} least={0.1} most={5} onChange={(seconds) => onSlide({ seconds }, "seconds")} />}
        <label className="check-field">
          <input type="checkbox" checked={!!slide.advance} onChange={(event) => onSlide({ advance: event.target.checked ? 5 : undefined })} />
          <span>Move on by itself<small>Waits for entrances to finish</small></span>
        </label>
        {slide.advance && <Seconds key={`advance-${page.id}`} label="Show for (seconds)" value={slide.advance} least={0.5} most={3600} onChange={(advance) => onSlide({ advance }, "advance")} />}
        <label className="check-field">
          <input type="checkbox" checked={!!slide.skip} onChange={(event) => onSlide({ skip: event.target.checked || undefined })} />
          <span>Skip when presenting</span>
        </label>
        {pageCount > 1 && <button className="text-button" onClick={props.onAll}>Use this transition and timing on every slide</button>}
      </section>
      <section className="properties-section" aria-label="Speaker notes">
        <div className="section-heading"><h2>Speaker notes</h2></div>
        <textarea className="notes-field" aria-label="Speaker notes" rows={6} maxLength={NOTES_LIMIT} value={slide.notes ?? ""} placeholder="Only you see these while presenting."
          onChange={(event) => onSlide({ notes: event.target.value || undefined }, "notes")} />
      </section>
      <section className="properties-section" aria-label="Sound and video">
        <div className="section-heading"><h2>Sound and video</h2><Film size={14} /></div>
        {pick(videoInput, "video/*", props.onVideo, "data-add-video")}
        {pick(soundInput, "audio/*", props.onSound, "data-add-sound")}
        <button className="panel-export-button" onClick={() => videoInput.current?.click()}><Film size={13} />Add a video</button>
        <button className="panel-export-button" onClick={() => soundInput.current?.click()}><Music size={13} />{audio ? "Change the sound" : "Add a sound"}</button>
        {audio && <>
          <p className="sound-name"><span>{audio.name}</span><button className="icon-button" aria-label="Remove the sound" onClick={() => onSlide({ audio: undefined })}><Trash2 size={14} /></button></p>
          <label className="check-field"><input type="checkbox" checked={!!audio.loop} onChange={(event) => onSlide({ audio: { ...audio, loop: event.target.checked || undefined } })} /><span>Repeat</span></label>
          <label className="check-field"><input type="checkbox" checked={!!audio.keep} onChange={(event) => onSlide({ audio: { ...audio, keep: event.target.checked || undefined } })} /><span>Keep playing on the next slides</span></label>
        </>}
        <p className="link-note">These play only while presenting. Pictures and PDFs show a still.</p>
      </section>
    </div>
  );
}
