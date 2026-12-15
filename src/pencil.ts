import { PencilBrush } from "fabric";
import type { Point, TEvent } from "fabric";

/** A pencil whose stroke can be dropped, for when a second finger joins to move the view instead. */
export class Pencil extends PencilBrush {
  private dropped = false;
  drop() {
    this.dropped = true;
    this._reset();
    this.canvas.clearContext(this.canvas.contextTop);
  }
  onMouseDown(pointer: Point, event: TEvent) {
    if (this.canvas._isMainEvent(event.e)) this.dropped = false;
    if (!this.dropped) super.onMouseDown(pointer, event);
  }
  onMouseMove(pointer: Point, event: TEvent) {
    if (!this.dropped) super.onMouseMove(pointer, event);
  }
  onMouseUp(event: TEvent) {
    return this.dropped ? false : super.onMouseUp(event);
  }
  _render(context?: CanvasRenderingContext2D) {
    if (!this.dropped) super._render(context);
  }
}
