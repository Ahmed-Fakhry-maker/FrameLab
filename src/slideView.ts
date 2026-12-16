// Draws one slide as a stack of page elements, so layers can move and videos can play
// without touching the design. Everything comes from an offscreen copy of the artboard.
import { FabricImage, FabricText, Group } from "fabric";
import type { FabricObject, StaticCanvas } from "fabric";
import { assetUrl, hasAsset, loadAssets } from "./assets.ts";
import type { DesignObject } from "./editor.ts";
import type { Box } from "./paper.ts";
import { renderFullPhotos } from "./photoRender.ts";
import { withSurface } from "./render.ts";
import { ASSET } from "./schema.ts";
import type { EntranceEffect, LayerVideo, Page, Transition } from "./schema.ts";
import { timeline } from "./slides.ts";
import type { Step } from "./slides.ts";

export type SlideView = {
  page: Page;
  /** Fills the screen. The slide is centered inside it. */
  frame: HTMLElement;
  steps: Step[];
  parts: Map<string, HTMLElement>;
  videos: { id: string; element: HTMLVideoElement }[];
};

const element = (className: string, box?: Box) => {
  const node = document.createElement("div");
  node.className = className;
  if (box) Object.assign(node.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  return node;
};
/** Draw only some layers, at `scale` device pixels per artboard pixel. */
function drawLayers(canvas: StaticCanvas, chosen: FabricObject[], box: Box, scale: number, background: boolean) {
  const all = canvas.getObjects(), shown = new Set(chosen);
  const before = all.map((object) => ({ visible: object.visible, blend: object.globalCompositeOperation }));
  const { backgroundColor } = canvas;
  all.forEach((object) => {
    object.visible = object.visible && shown.has(object);
    // The page blends a separate layer with what is under it. Blending here would mix it with nothing.
    if (!background) object.globalCompositeOperation = "source-over";
  });
  if (!background) canvas.backgroundColor = "";
  try { return canvas.toCanvasElement(scale, box); }
  finally {
    all.forEach((object, index) => { object.visible = before[index].visible; object.globalCompositeOperation = before[index].blend; });
    canvas.backgroundColor = backgroundColor;
  }
}
/** The part of the artboard a layer covers, with room for shadows and slanted letters. */
function area(object: FabricObject, page: Page): Box | null {
  const bounds = object.getBoundingRect();
  const spare = object.shadow ? Math.max(page.width, page.height) / 4 : object instanceof FabricText ? object.fontSize * object.scaleY * 0.5 + 4 : 4;
  const left = Math.max(0, Math.floor(bounds.left - spare)), top = Math.max(0, Math.floor(bounds.top - spare));
  const width = Math.min(page.width, Math.ceil(bounds.left + bounds.width + spare)) - left;
  const height = Math.min(page.height, Math.ceil(bounds.top + bounds.height + spare)) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}
function videoOver(object: FabricImage, { src, loop, muted }: LayerVideo, box: Box, poster: HTMLElement) {
  const { width, height } = object, natural = object.getOriginalSize();
  const [a, b, c, d, e, f] = object.calcTransformMatrix();
  const hold = element("show-video");
  Object.assign(hold.style, {
    width: `${width}px`, height: `${height}px`, opacity: String(object.opacity),
    transform: `matrix(${a},${b},${c},${d},${e - (a * width + c * height) / 2 - box.left},${f - (b * width + d * height) / 2 - box.top})`,
  });
  const video = document.createElement("video");
  Object.assign(video, { src: assetUrl(src.slice(ASSET.length)), loop: !!loop, muted: !!muted, playsInline: true, preload: "auto" });
  Object.assign(video.style, { left: `${-object.cropX}px`, top: `${-object.cropY}px`, width: `${natural.width}px`, height: `${natural.height}px` });
  hold.hidden = true;
  // The still picture stays until the video has something to show, and for good if it cannot play.
  video.addEventListener("loadeddata", () => { hold.hidden = false; poster.style.visibility = "hidden"; });
  hold.append(video);
  return { hold, video };
}
const wordsIn = (object: FabricObject): string[] => !object.visible ? []
  : object instanceof FabricText ? [object.text] : object instanceof Group ? object.getObjects().flatMap(wordsIn) : [];

export async function drawSlide(page: Page): Promise<SlideView> {
  const frame = element("show-frame"), slide = element("show-slide");
  Object.assign(slide.style, { width: `${page.width}px`, height: `${page.height}px` });
  Object.assign(slide.dataset, { width: page.width, height: page.height });
  frame.append(slide);
  const parts = new Map<string, HTMLElement>(), videos: SlideView["videos"] = [];
  const dots = devicePixelRatio || 1;
  const scale = Math.min(3, 3840 / Math.max(page.width, page.height),
    Math.max(0.5, Math.min(screen.width * dots / page.width, screen.height * dots / page.height)));
  return withSurface(page, async (canvas) => {
    const objects = canvas.getObjects() as DesignObject[];
    const media = objects.flatMap(({ video }) => video ? [video.src.slice(ASSET.length)] : []);
    await loadAssets(media);
    await renderFullPhotos(canvas);
    const whole = { left: 0, top: 0, width: page.width, height: page.height };
    let run: FabricObject[] = [], first = true;
    const flush = () => {
      if (!first && !run.length) return;
      const layer = element("show-layer", whole);
      layer.append(drawLayers(canvas, run, whole, scale, first));
      slide.append(layer);
      run = [];
      first = false;
    };
    for (const object of objects) {
      if (!object.visible) continue;
      const attached = object.video;
      const video = (object as FabricObject) instanceof FabricImage && attached && hasAsset(attached.src) ? attached : undefined;
      const blend = object.globalCompositeOperation, blended = blend !== "source-over";
      if (!object.entrance && !video && !(blended && !first)) { run.push(object); continue; }
      const box = area(object, page);
      if (!box) continue;
      flush();
      const layer = element("show-layer", box), picture = drawLayers(canvas, [object], box, scale, false);
      // Pixels come in whole numbers, so keep their size instead of stretching the picture to the layer.
      Object.assign(picture.style, { width: `${picture.width / scale}px`, height: `${picture.height / scale}px` });
      if (blended) layer.style.mixBlendMode = blend;
      layer.append(picture);
      if (video) {
        const { hold, video: player } = videoOver(object as unknown as FabricImage, video, box, picture);
        layer.append(hold);
        videos.push({ id: object.id!, element: player });
      }
      if (object.entrance && object.id) parts.set(object.id, layer);
      slide.append(layer);
    }
    flush();
    slide.setAttribute("role", "img");
    slide.setAttribute("aria-label", [page.name, ...objects.flatMap(wordsIn)].join(". ").slice(0, 2000));
    const steps = timeline(objects.filter((object) => object.id && parts.has(object.id)) as { id: string }[]);
    return { page, frame, steps, parts, videos };
  });
}

/** Where a layer starts. It always ends exactly where it was designed. */
export function entranceFrames(effect: EntranceEffect, part: HTMLElement, page: Page): Keyframe[] {
  const end = { opacity: 1, transform: "none" };
  if (effect === "rise") return [{ opacity: 0, transform: `translateY(${page.height * 0.06}px)` }, end];
  if (effect === "slide") return [{ transform: `translateX(${-(part.offsetLeft + part.offsetWidth)}px)` }, { transform: "none" }];
  if (effect === "grow") return [{ opacity: 0, transform: "scale(0.6)" }, end];
  if (effect === "wipe") return [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }];
  return [{ opacity: 0 }, { opacity: 1 }];
}
export const transitionFrames: Record<Exclude<Transition, "none">, { enter: Keyframe[]; leave?: Keyframe[] }> = {
  fade: { enter: [{ opacity: 0 }, { opacity: 1 }] },
  push: { enter: [{ transform: "translateX(100%)" }, { transform: "none" }], leave: [{ transform: "none" }, { transform: "translateX(-100%)" }] },
  wipe: { enter: [{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0)" }] },
  zoom: { enter: [{ opacity: 0, transform: "scale(0.82)" }, { opacity: 1, transform: "none" }], leave: [{ opacity: 1 }, { opacity: 0 }] },
};
