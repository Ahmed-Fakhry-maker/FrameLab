import type { LucideIcon } from "lucide-react";
import { TooltipButton } from "./TooltipButton";

/** A toolbar button. `keepFocus` leaves the cursor where it was, so a style reaches the selected words. */
export function ToolButton({ label, icon: Icon, onRun, active, disabled, keepFocus }: {
  label: string; icon: LucideIcon; onRun: () => void; active?: boolean; disabled?: boolean; keepFocus?: boolean;
}) {
  return (
    <TooltipButton className={`icon-button ${active ? "active" : ""}`} title={label} aria-pressed={active} disabled={disabled}
      onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined} onClick={onRun}><Icon size={17} /></TooltipButton>
  );
}
