import { useEffect, useRef, useState } from "react";
import type { FabricImage } from "fabric";
import { Undo2 } from "lucide-react";
import { BrushSize, BrushStage } from "./BrushStage";
import { KEEP, REMOVE } from "./cutout";
import type { Pixels } from "./cutout";
import type { DesignObject } from "./editor";
import { newCanvas, originalOf } from "./photoRender";
import { Cancelled, maskPicture, pixelsOf, readMask, runPhotoTask, saveCutout, workingCopy } from "./photoTools";
import type { PhotoCutout } from "./schema";
import { drawStroke } from "./stroke";
import type { Stroke } from "./stroke";

type Step = { alpha: Uint8ClampedArray; hints: Uint8Array };
type Props = { image: FabricImage; onApply: (cutout?: PhotoCutout) => void };
const UNDO_LIMIT = 30;
const failed = "This picture could not be edited. Try a smaller one.";
const begin = (alpha: Uint8ClampedArray): Step => ({ alpha, hints: new Uint8Array(alpha.length) });
/** Say what to do when nothing, or everything, was taken for the subject. */
const advice = (alpha: Uint8ClampedArray) => {
  const share = alpha.reduce((sum, value) => sum + value, 0) / 255 / alpha.length;
  return share < 0.002 || share > 0.995 ? "No clear subject was found. Choose Keep and paint over what should stay." : "";
};

/** Hide the background of a picture, then correct the outline by painting on it. */
export function CutoutDialog({ image, onApply }: Props) {
  const saved = (image as DesignObject).cutout;
  const [photo, setPhoto] = useState<{ canvas: HTMLCanvasElement; pixels: Pixels } | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [busy, setBusy] = useState("Finding the subject…");
  const [message, setMessage] = useState("");
  const [keep, setKeep] = useState(true);
  const [smart, setSmart] = useState(true);
  const [alone, setAlone] = useState(false);
  const [size, setSize] = useState(8);
  const stop = useRef(new AbortController());
  const ghost = useRef<HTMLCanvasElement>(null), cut = useRef<HTMLCanvasElement>(null);
  const current = steps.at(-1);

  const attempt = async (label: string, task: (signal: AbortSignal) => Promise<void>) => {
    const { signal } = stop.current;
    setBusy(label);
    setMessage("");
    try { await task(signal); }
    catch (error) { if (!(error instanceof Cancelled)) setMessage(failed); }
    if (!signal.aborted) setBusy("");
  };
  useEffect(() => {
    const control = new AbortController(), { signal } = control;
    stop.current = control;
    const open = async () => {
      const canvas = await workingCopy(originalOf(image), (image as DesignObject).retouch), pixels = pixelsOf(canvas);
      if (!signal.aborted) setPhoto({ canvas, pixels });
      const before = await readMask(saved, pixels.width, pixels.height);
      return before ?? await runPhotoTask("find", { pixels }, signal);
    };
    open().then((alpha) => {
      if (signal.aborted) return;
      setSteps([begin(alpha)]);
      setMessage(advice(alpha));
      setBusy("");
    }, () => { if (!signal.aborted) { setMessage(failed); setBusy(""); } });
    return () => control.abort();
  }, [image, saved]);
  useEffect(() => {
    if (!photo) return;
    ghost.current?.getContext("2d")?.drawImage(photo.canvas, 0, 0);
    const context = cut.current?.getContext("2d");
    if (!context || !current) return;
    const { width, height } = photo.pixels;
    context.globalCompositeOperation = "copy";
    context.drawImage(photo.canvas, 0, 0);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(maskPicture(current.alpha, width, height), 0, 0);
  }, [photo, current]);

  const push = (step: Step) => setSteps((list) => [...list, step].slice(-UNDO_LIMIT));
  const undo = () => { if (!busy && steps.length > 1) setSteps(steps.slice(0, -1)); };
  const paint = (stroke: Stroke) => {
    if (!photo || !current || busy) return;
    const { pixels } = photo, marks = newCanvas(pixels.width, pixels.height);
    drawStroke(marks, stroke, "#000");
    const { data } = pixelsOf(marks), hints = current.hints.slice(), touched = new Uint8Array(hints.length);
    for (let i = 0; i < hints.length; i++) if (data[i * 4 + 3] > 127) { touched[i] = 1; hints[i] = keep ? KEEP : REMOVE; }
    if (smart) {
      void attempt("Finding the edges…", async (signal) => {
        const alpha = await runPhotoTask("refine", { pixels, current: current.alpha, hints, stroke: touched }, signal);
        push({ alpha, hints });
      });
      return;
    }
    const alpha = current.alpha.map((value, i) => {
      const strength = data[i * 4 + 3];
      return keep ? Math.min(pixels.data[i * 4 + 3], Math.max(value, strength)) : Math.min(value, 255 - strength);
    });
    push({ alpha, hints });
  };
  const apply = () => {
    if (!photo || !current) return;
    void attempt("Saving the cutout…", async (signal) => {
      const cutout = await saveCutout(photo.pixels, current.alpha, signal);
      if (!signal.aborted) onApply(cutout);
    });
  };
  const choice = (name: string, value: boolean) => (
    <button className="small-button" aria-pressed={keep === value} onClick={() => setKeep(value)}>{name}</button>
  );
  return (
    <div className="photo-tool" onKeyDown={(event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      undo();
    }}>
      <h2>Remove background</h2>
      <p>Paint over anything to keep or remove it. This runs on your device, and the original stays in the project.</p>
      {photo && (
        <BrushStage width={photo.pixels.width} height={photo.pixels.height} size={size} busy={!!busy || !current}
          color={keep ? "#2f9e6499" : "#d9480f99"} label="Photo to cut out" onStroke={paint}>
          <canvas ref={ghost} width={photo.pixels.width} height={photo.pixels.height} aria-hidden="true" className="cutout-ghost" hidden={alone} />
          <canvas ref={cut} width={photo.pixels.width} height={photo.pixels.height} aria-hidden="true" data-cutout-result />
        </BrushStage>
      )}
      <p className="tool-status" role="status">{busy || message || (alone ? "Showing only what stays." : "Faded parts will be hidden.")}</p>
      <div className="crop-shapes">
        <div className="tool-choice" role="group" aria-label="Brush">{choice("Keep", true)}{choice("Remove", false)}</div>
        <button className="small-button" onClick={undo} disabled={!!busy || steps.length < 2}><Undo2 size={12} />Undo stroke</button>
        <button className="small-button" disabled={!!busy || !photo} onClick={() => void attempt("Finding the subject…", async (signal) => {
          const alpha = await runPhotoTask("find", { pixels: photo!.pixels }, signal);
          push(begin(alpha));
          setMessage(advice(alpha));
        })}>Find again</button>
      </div>
      <BrushSize value={size} onChange={setSize} />
      <label className="check-field">
        <input type="checkbox" checked={smart} onChange={(event) => setSmart(event.target.checked)} />
        <span>Follow edges<small>Turn off to change exactly what you paint</small></span>
      </label>
      <label className="check-field">
        <input type="checkbox" checked={alone} onChange={(event) => setAlone(event.target.checked)} />
        <span>Show result only</span>
      </label>
      <button className="primary-button modal-primary" onClick={apply} disabled={!!busy || !current}>Apply cutout</button>
      {saved && <button className="text-button" onClick={() => onApply()}>Bring the background back</button>}
    </div>
  );
}
