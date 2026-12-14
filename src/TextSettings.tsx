import { List, ListOrdered } from "lucide-react";
import type { Textbox } from "fabric";
import type { ListKind } from "./schema";
import { TooltipButton } from "./TooltipButton";

type Props = {
  text: Textbox & { list?: ListKind };
  onChange: (values: { lineHeight?: number; charSpacing?: number }) => void;
  onList: (list: ListKind | undefined) => void;
};
const kinds = [["bullet", "Bulleted list", List], ["number", "Numbered list", ListOrdered]] as const;

/** Settings for whole paragraphs: lists, line spacing, and letter spacing. */
export function TextSettings({ text, onChange, onList }: Props) {
  return (
    <>
      <div className="text-options list-options" role="group" aria-label="Lists">
        {kinds.map(([kind, label, Icon]) => (
          <TooltipButton key={kind} className={`icon-button ${text.list === kind ? "active" : ""}`} title={label} aria-label={label}
            aria-pressed={text.list === kind} onClick={() => onList(text.list === kind ? undefined : kind)}>
            <Icon size={17} />
          </TooltipButton>
        ))}
      </div>
      <div className="resize-grid">
        <label className="stacked-field">Line spacing
          <input type="number" aria-label="Line spacing" min={0.5} max={4} step={0.05} value={Number(text.lineHeight.toFixed(2))}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (value >= 0.5 && value <= 4) onChange({ lineHeight: value });
            }} />
        </label>
        <label className="stacked-field">Letter spacing
          <input type="number" aria-label="Letter spacing" min={-200} max={1000} step={10} value={Math.round(text.charSpacing)}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (event.target.value && value >= -200 && value <= 1000) onChange({ charSpacing: value });
            }} />
        </label>
      </div>
      <p className="link-note">Select words inside the text to style only those.</p>
    </>
  );
}
