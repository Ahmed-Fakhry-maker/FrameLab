import { useState } from "react";
import { Type } from "lucide-react";
import { bundledFonts, fontAvailable, loadFont, rememberFonts, suggestFont, systemFonts } from "./fonts";

export function FontChoice({ font, value, onChange }: { font: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="font-choice">
      <span>{font}</span>
      <select aria-label={`Replacement for ${font}`} value={value} onChange={(event) => onChange(event.target.value)}>
        <optgroup label="Included with FrameLab">
          {bundledFonts.map((name) => <option key={name}>{name}</option>)}
        </optgroup>
        <optgroup label="On this device">
          {systemFonts.filter(fontAvailable).map((name) => <option key={name}>{name}</option>)}
        </optgroup>
        <option value="">Keep “{font}”</option>
      </select>
    </label>
  );
}

type Props = { fonts: string[]; onApply: (choices: Record<string, string>) => void };
export function FontDialog({ fonts, onApply }: Props) {
  const [choices, setChoices] = useState<Record<string, string>>(
    () => Object.fromEntries(fonts.map((font) => [font, suggestFont(font)])));
  const apply = async (selected: Record<string, string>) => {
    await Promise.all(Object.values(selected).filter(Boolean).map(loadFont));
    rememberFonts(selected);
    onApply(selected);
  };
  return (
    <>
      <div className="modal-icon"><Type size={23} /></div>
      <h2>Some fonts are missing</h2>
      <p>This project uses fonts that are not on this device. Choose a replacement, or keep the original name for a device that has it.</p>
      <div className="font-choices">
        {fonts.map((font) => (
          <FontChoice key={font} font={font} value={choices[font] ?? ""}
            onChange={(value) => setChoices({ ...choices, [font]: value })} />
        ))}
      </div>
      <button className="primary-button modal-primary" onClick={() => void apply(choices)}>Use these fonts</button>
      <button className="text-button" onClick={() => void apply({})}>Keep all original fonts</button>
    </>
  );
}
