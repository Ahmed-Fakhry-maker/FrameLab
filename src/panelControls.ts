// Handles that change a note's or section's size without stretching its words.
import { Control, controlsUtils } from "fabric";
import type { Textbox, TransformActionHandler } from "fabric";
import type { Panel } from "./schema.ts";

const LEAST = 40;
const resize = (wide: boolean, tall: boolean): TransformActionHandler => controlsUtils.wrapWithFireEvent("resizing", controlsUtils.wrapWithFixedAnchor((_, transform, x, y) => {
  const target = transform.target as unknown as Textbox & { panel: Panel };
  const point = controlsUtils.getLocalPoint(transform, transform.originX, transform.originY, x, y);
  const before = `${target.width} ${target.height}`;
  // Words that need more room than this still get it.
  if (wide) target.set({ width: Math.max(LEAST, Math.abs(point.x) / target.scaleX) });
  if (tall) target.set({ panel: { ...target.panel, height: Math.max(LEAST, Math.round(Math.abs(point.y) / target.scaleY)) } });
  return before !== `${target.width} ${target.height}`;
}));
const handle = (x: number, y: number) => new Control({
  x, y, actionName: "resizing", actionHandler: resize(!!x, !!y), cursorStyleHandler: controlsUtils.scaleCursorStyleHandler,
});
export const panelControls = {
  tl: handle(-0.5, -0.5), tr: handle(0.5, -0.5), bl: handle(-0.5, 0.5), br: handle(0.5, 0.5),
  mt: handle(0, -0.5), mb: handle(0, 0.5), ml: handle(-0.5, 0), mr: handle(0.5, 0),
};
