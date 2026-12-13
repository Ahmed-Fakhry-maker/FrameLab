import { useState } from "react";
import { Link2 } from "lucide-react";
import { linkAddress } from "./paper";

/**
 * A number that shows exactly what is typed while it has focus, even when the
 * layer settles on another value, such as the narrowest width a word allows.
 */
export function NumberField({ label, value, disabled, title, onChange }: {
  label: string; value: number; disabled?: boolean; title?: string; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      type="number"
      title={title}
      disabled={disabled}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = Number(event.target.value);
        if (Number.isFinite(next) && next >= 1 && next <= 8000) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/** Only complete addresses are saved, so a half-typed one never reaches a PDF. */
export function LinkField({ value, onChange }: { value?: string; onChange: (value?: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value ?? "";
  const wrong = draft !== null && draft.trim() !== "" && !linkAddress(draft);
  return (
    <section className="properties-section" aria-label="Link">
      <div className="section-heading"><h2>Link</h2><Link2 size={14} /></div>
      <label className="stacked-field">
        Web, email, or phone
        <input type="text" inputMode="url" aria-label="Link address" placeholder="example.com or me@example.com" maxLength={2000}
          autoCapitalize="none" spellCheck={false} value={shown} aria-invalid={wrong} aria-describedby="link-note"
          onChange={(event) => {
            const typed = event.target.value;
            setDraft(typed);
            if (!typed.trim()) onChange(undefined);
            else if (linkAddress(typed)) onChange(typed.trim());
          }}
          onBlur={() => { if (!wrong) setDraft(null); }} />
      </label>
      <p id="link-note" className={wrong ? "field-error" : "link-note"}>
        {wrong ? "Enter a web address, email address, or phone number." : "Opens when someone clicks this layer in a PDF."}
      </p>
    </section>
  );
}
