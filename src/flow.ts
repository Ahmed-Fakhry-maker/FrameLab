// Documents keep their spacing: when text gets taller or shorter, the layers below it follow.
import { Rect, Textbox } from "fabric";
import type { Canvas, FabricObject } from "fabric";
import type { DesignObject } from "./editor.ts";
import { layersBelow, paperOf } from "./paper.ts";
import type { Page } from "./schema.ts";

/** Whether an artboard moves layers to make room for text. */
export const flows = (page: Pick<Page, "width" | "height" | "meta">) => !!paperOf(page) && page.meta?.flow !== false;

const still = (object: FabricObject, height: number) => {
  const { top, height: tall } = object.getBoundingRect();
  // Locked layers, panels behind the text, and anything attached to the bottom edge stay where they are.
  return !object.visible || object.lockMovementY || (object as DesignObject).layout?.v === "bottom" ||
    (object instanceof Rect && (tall > height * 0.4 || top + tall >= height - 1));
};
/**
 * Change one text layer and move everything under it by the difference.
 * Returns true when that pushed something past the end of the page.
 */
export function reflow(canvas: Canvas, text: FabricObject, page: Pick<Page, "height">, before: number) {
  if (!(text instanceof Textbox) || text.group || text.angle) return false;
  text.setCoords();
  const now = text.getScaledHeight(), shift = now - before;
  if (Math.abs(shift) < 0.5) return false;
  const others = canvas.getObjects().filter((object) => object !== text && !still(object, page.height));
  const bounds = (object: FabricObject) => { object.setCoords(); return object.getBoundingRect(); };
  const old = { ...bounds(text), height: before };
  const boxes = [old, ...others.map(bounds)];
  const moved = layersBelow(boxes, 0);
  for (const index of moved) {
    const object = others[index - 1];
    object.set({ top: object.top + shift });
    object.setCoords();
  }
  canvas.requestRenderAll();
  const reach = (index: number, by: number) => boxes[index].top + boxes[index].height + by;
  return shift > 0 && ((reach(0, shift) > page.height && reach(0, 0) <= page.height) ||
    moved.some((index) => reach(index, shift) > page.height && reach(index, 0) <= page.height));
}
export const PAGE_FULL = "This page is full. Shorten some text, or move a section to a new page.";
