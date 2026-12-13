import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { FabricImage } from "fabric";
import { moveCrop, resizeCrop, shapeCrop } from "./photo";
import type { Corner, CropBox } from "./photo";

const shapes = [
  { name: "Free" }, { name: "Original", original: true }, { name: "1:1", ratio: 1 }, { name: "4:5", ratio: 4 / 5 },
  { name: "3:2", ratio: 3 / 2 }, { name: "16:9", ratio: 16 / 9 }, { name: "9:16", ratio: 9 / 16 },
];
const corners: [Corner, string][] = [["nw", "Top left"], ["ne", "Top right"], ["sw", "Bottom left"], ["se", "Bottom right"]];
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;

type Props = { image: FabricImage; onApply: (box: CropBox) => void };
/** Choose the visible part of a picture. The rest stays in the file and can come back. */
export function CropDialog({ image, onApply }: Props) {
  const picture = image.getOriginalSize();
  const whole = { x: 0, y: 0, ...picture };
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; box: CropBox; corner?: Corner } | null>(null);
  const [box, setBox] = useState<CropBox>({ x: image.cropX, y: image.cropY, width: image.width, height: image.height });
  const [shape, setShape] = useState("Free");
  const ratioOf = (name: string) => {
    const found = shapes.find((item) => item.name === name);
    return found?.original ? picture.width / picture.height : found?.ratio;
  };
  useEffect(() => {
    const element = image.getElement() as HTMLImageElement, target = canvas.current!;
    const size = image.getOriginalSize();
    const scale = Math.min(1, 1000 / Math.max(size.width, size.height));
    target.width = Math.max(1, size.width * scale);
    target.height = Math.max(1, size.height * scale);
    target.getContext("2d")?.drawImage(element, 0, 0, target.width, target.height);
  }, [image]);

  const change = (from: CropBox, dx: number, dy: number, corner?: Corner) =>
    setBox(corner ? resizeCrop(from, corner, dx, dy, picture, ratioOf(shape)) : moveCrop(from, dx, dy, picture));
  const handlers = (corner?: Corner) => ({
    onPointerDown: (event: PointerEvent) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, box, corner };
    },
    onPointerMove: (event: PointerEvent) => {
      const start = drag.current, width = stage.current?.clientWidth;
      if (!start || !width) return;
      const scale = picture.width / width;
      change(start.box, (event.clientX - start.x) * scale, (event.clientY - start.y) * scale, start.corner);
    },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    onKeyDown: (event: KeyboardEvent) => {
      const direction = arrows[event.key];
      if (!direction) return;
      event.preventDefault();
      event.stopPropagation();
      const step = Math.max(1, Math.max(picture.width, picture.height) * (event.shiftKey ? 0.05 : 0.01));
      change(box, direction[0] * step, direction[1] * step, corner);
    },
  });
  const unchanged = box.x === 0 && box.y === 0 && box.width === picture.width && box.height === picture.height;
  return (
    <>
      <h2>Crop picture</h2>
      <p>Drag the frame or its corners. Arrow keys work too. Nothing is removed from the original.</p>
      <div className="crop-stage" ref={stage}
        style={{ aspectRatio: `${picture.width} / ${picture.height}`, maxWidth: `calc(46dvh * ${picture.width / picture.height})` }}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="crop-frame" role="group" tabIndex={0}
          aria-label={`Crop frame, ${Math.round(box.width)} by ${Math.round(box.height)} pixels`}
          style={{
            left: percent(box.x, picture.width), top: percent(box.y, picture.height),
            width: percent(box.width, picture.width), height: percent(box.height, picture.height),
          }} {...handlers()}>
          {corners.map(([corner, name]) => (
            <button key={corner} className={`crop-corner ${corner}`} aria-label={`${name} crop corner`} {...handlers(corner)} />
          ))}
        </div>
      </div>
      <div className="crop-shapes" role="group" aria-label="Crop shape">
        {shapes.map(({ name }) => (
          <button key={name} className="small-button" aria-pressed={shape === name} onClick={() => {
            setShape(name);
            const ratio = ratioOf(name);
            if (ratio) setBox(shapeCrop(box, ratio, picture));
          }}>{name}</button>
        ))}
      </div>
      <button className="primary-button modal-primary" onClick={() => onApply(box)}>Apply crop</button>
      <button className="text-button" disabled={unchanged} onClick={() => { setShape("Free"); setBox(whole); }}>Show the whole picture</button>
    </>
  );
}
