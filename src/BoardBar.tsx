import { PenLine, Spline, SquareDashed, StickyNote } from "lucide-react";
import { noteColors } from "./board";
import type { BoardMode, Pen } from "./BoardCanvas";
import type { DesignObject } from "./editor";
import type { ConnectorLink } from "./schema";
import { TooltipButton } from "./TooltipButton";

const inks = [["Black", "#26302b"], ["Red", "#c8372d"], ["Blue", "#2563c9"], ["Green", "#23824f"], ["Orange", "#d9791a"]] as const;
const widths = [["Thin", 3], ["Medium", 6], ["Thick", 12]] as const;
type Props = {
  mode: BoardMode; pen: Pen; from: string | null; selected: DesignObject[];
  onAdd: (kind: "note" | "section") => void;
  onMode: (mode: BoardMode) => void;
  onConnect: () => void;
  onPen: (pen: Pen) => void;
  onColor: (color: string) => void;
  onConnector: (change: Partial<ConnectorLink>) => void;
};
/** The whiteboard's own tools, above the board, with the choices that fit what is selected. */
export function BoardBar({ mode, pen, from, selected, onAdd, onMode, onConnect, onPen, onColor, onConnector }: Props) {
  const notes = selected.filter(({ panel }) => panel), link = selected.length === 1 ? selected[0].connector : undefined;
  const swatch = (name: string, color: string, current: boolean, choose: () => void) => (
    <button key={color} className="board-swatch" aria-label={name} title={name} aria-pressed={current} style={{ background: color }} onClick={choose} />
  );
  return (
    <div className="board-bar" onPointerDown={(event) => event.stopPropagation()} onWheel={(event) => event.stopPropagation()}>
      <div role="toolbar" aria-label="Whiteboard tools">
        <TooltipButton title="Add a note (N)" aria-label="Add a note" onClick={() => onAdd("note")}><StickyNote size={18} /><span>Note</span></TooltipButton>
        <TooltipButton title="Add a section (S)" aria-label="Add a section" onClick={() => onAdd("section")}><SquareDashed size={18} /><span>Section</span></TooltipButton>
        <TooltipButton title="Connect two layers (C)" aria-label="Connect" aria-pressed={mode === "connect"} onClick={onConnect}><Spline size={18} /><span>Connect</span></TooltipButton>
        <TooltipButton title="Draw (D)" aria-label="Draw" aria-pressed={mode === "draw"} onClick={() => onMode(mode === "draw" ? "select" : "draw")}><PenLine size={18} /><span>Draw</span></TooltipButton>
      </div>
      {mode === "connect" && <p role="status">{from ? "Now choose where it leads." : "Choose the layer it starts from."}</p>}
      {mode === "draw" && <div role="group" aria-label="Pen">
        {inks.map(([name, color]) => swatch(`${name} pen`, color, pen.color === color, () => onPen({ ...pen, color })))}
        <select aria-label="Pen width" value={pen.width} onChange={(event) => onPen({ ...pen, width: Number(event.target.value) })}>
          {widths.map(([name, width]) => <option key={width} value={width}>{name}</option>)}
        </select>
      </div>}
      {mode === "select" && !!notes.length && <div role="group" aria-label="Note color">
        {noteColors.map(([name, color]) => swatch(name, color, notes.every((note) => note.backgroundColor === color), () => onColor(color)))}
      </div>}
      {mode === "select" && link && <div role="group" aria-label="Connector style">
        <select aria-label="Connector shape" value={link.shape ?? "curved"} onChange={(event) => onConnector({ shape: event.target.value === "straight" ? "straight" : undefined })}>
          <option value="curved">Curved</option><option value="straight">Straight</option>
        </select>
        <select aria-label="Arrowheads" value={link.ends ?? "end"} onChange={(event) => onConnector({ ends: event.target.value === "end" ? undefined : event.target.value as "none" | "both" })}>
          <option value="end">Arrow at the end</option><option value="both">Arrow at both ends</option><option value="none">No arrows</option>
        </select>
      </div>}
    </div>
  );
}
