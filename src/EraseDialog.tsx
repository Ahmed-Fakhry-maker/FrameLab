import { useEffect, useRef, useState } from "react";
import type { FabricImage } from "fabric";
import { Eraser, Undo2, X } from "lucide-react";
import { BrushSize, BrushStage } from "./BrushStage";
import type { DesignObject } from "./editor";
import { newCanvas, originalOf, sizeOf } from "./photoRender";
import { Cancelled, eraseObject, saveRepairs, workingCopy } from "./photoTools";
import type { Repair } from "./photoTools";
import { PATCH_LIMIT } from "./schema";
import type { PhotoPatch } from "./schema";
import { clearPicture, drawStroke } from "./stroke";
import type { Stroke } from "./stroke";

type Props = { image: FabricImage; onApply: (retouch: PhotoPatch[]) => void };
/** Paint over something unwanted and fill the space from its surroundings. */
export function EraseDialog({ image, onApply }: Props) {
  const earlier = (image as DesignObject).retouch, source = originalOf(image);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [busy, setBusy] = useState("Opening the picture…");
  const [message, setMessage] = useState("");
  const [size, setSize] = useState(8);
  const stop = useRef(new AbortController());
  const view = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLCanvasElement>(null);
  const full = (earlier?.length ?? 0) + repairs.length >= PATCH_LIMIT;

  useEffect(() => {
    const control = new AbortController();
    stop.current = control;
    workingCopy(source, earlier).then((canvas) => {
      if (control.signal.aborted) return;
      setPhoto(canvas);
      setBusy("");
    }, () => { setBusy(""); setMessage("This picture could not be opened. Try a smaller one."); });
    return () => control.abort();
  }, [source, earlier]);
  useEffect(() => {
    const context = view.current?.getContext("2d");
    if (!photo || !context) return;
    context.globalCompositeOperation = "copy";
    context.drawImage(photo, 0, 0);
    context.globalCompositeOperation = "source-over";
    const scale = photo.width / sizeOf(source).width;
    for (const { picture, x, y, width, height } of repairs) context.drawImage(picture, x * scale, y * scale, width * scale, height * scale);
  }, [photo, repairs, source]);
  useEffect(() => {
    if (!photo || !marks.current) return;
    clearPicture(marks.current);
    for (const stroke of strokes) drawStroke(marks.current, stroke, "#d9480f");
  }, [photo, strokes]);

  const undo = () => {
    if (busy) return;
    if (strokes.length) setStrokes(strokes.slice(0, -1));
    else setRepairs(repairs.slice(0, -1));
  };
  const erase = async () => {
    if (busy) { stop.current.abort(); stop.current = new AbortController(); return; }
    if (!photo || !strokes.length) return;
    const painted = newCanvas(photo.width, photo.height), { signal } = stop.current;
    for (const stroke of strokes) drawStroke(painted, stroke, "#000");
    setBusy("Erasing…");
    setMessage("");
    try {
      const repair = await eraseObject(source, [...earlier ?? [], ...repairs], painted, signal,
        (done) => setBusy(`Erasing… ${Math.min(99, Math.round(done * 100))}%`));
      if (repair) { setRepairs((list) => [...list, repair]); setStrokes([]); setMessage("Erased. Paint again to erase something else."); }
      else setMessage("Too little of the picture is left to copy from. Paint a smaller area.");
    } catch (error) {
      setMessage(error instanceof Cancelled ? "Stopped. Nothing was erased." : "This area could not be erased. Paint a smaller one.");
    }
    setBusy("");
  };
  const apply = async () => {
    const { signal } = stop.current;
    setBusy("Saving…");
    try {
      const added = await saveRepairs(repairs);
      if (!signal.aborted) onApply([...earlier ?? [], ...added]);
    } catch { setBusy(""); setMessage("The changes could not be saved. Try again."); }
  };
  return (
    <div className="photo-tool" onKeyDown={(event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      undo();
    }}>
      <h2>Erase an object</h2>
      <p>Paint over it, including its shadow, then choose Erase. This runs on your device, and the original stays in the project.</p>
      {photo && (
        <BrushStage width={photo.width} height={photo.height} size={size} color="#d9480f99" busy={!!busy || full}
          label="Photo to erase from" onStroke={(stroke) => setStrokes([...strokes, stroke])}>
          <canvas ref={view} width={photo.width} height={photo.height} aria-hidden="true" data-erase-result />
          <canvas ref={marks} width={photo.width} height={photo.height} aria-hidden="true" className="erase-marks" />
        </BrushStage>
      )}
      <p className="tool-status" role="status">
        {busy || message || (full ? "This picture has reached its limit of erased areas." : strokes.length ? "Choose Erase to fill the painted area." : "Nothing is painted yet.")}
      </p>
      <div className="crop-shapes">
        <button className="small-button" data-erase onClick={() => void erase()} disabled={!photo || busy === "Saving…" || (!busy && !strokes.length)}>
          {busy.startsWith("Erasing") ? <X size={12} /> : <Eraser size={12} />}{busy.startsWith("Erasing") ? "Stop" : "Erase"}
        </button>
        <button className="small-button" onClick={undo} disabled={!!busy || (!strokes.length && !repairs.length)}><Undo2 size={12} />Undo last</button>
      </div>
      <BrushSize value={size} onChange={setSize} />
      <button className="primary-button modal-primary" onClick={() => void apply()} disabled={!!busy || !repairs.length || !!strokes.length}>Apply</button>
    </div>
  );
}
