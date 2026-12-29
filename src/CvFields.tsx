// The small parts of the CV form: rows that open and move, text fields, dates, links, and the photo.
import { later, t } from "./i18n";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Copy, Eye, EyeOff, GripVertical, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { addAsset, assetUrl, loadAssets } from "./assets";
import { parseTags, TAG_LIMIT } from "./cv";
import type { CvDate, Entry, Person, Photo } from "./cv";
import { linkAddress } from "./paper";
import { ASSET } from "./schema";
import { TooltipButton } from "./TooltipButton";
import type { useDrag } from "./useDrag";

const months = [later("January"), later("February"), later("March"), later("April"), later("May"), later("June"), later("July"), later("August"), later("September"), later("October"), later("November"), later("December")];

/** A part of the CV that opens to show its fields. */
export function Row({ id, index, count, title, note, open, hidden, level = 2, drag, onOpen, onMove, onCopy, onHide, onRemove, children }: {
  id: string; index: number; count: number; title: string; note?: string; open: boolean; hidden?: boolean;
  /** Sections are headings of level 2, and the entries inside them of level 3, so a screen reader can jump between them. */ level?: 2 | 3;
  drag: ReturnType<typeof useDrag>; onOpen: () => void; onMove: (to: number) => void; onCopy?: () => void; onHide: () => void; onRemove: () => void; children: ReactNode;
}) {
  const moves = [{ label: t("Move up"), icon: ArrowUp, to: index - 1 }, { label: t("Move down"), icon: ArrowDown, to: index + 1 }];
  const about = [hidden ? t("Hidden") : "", note].filter(Boolean).join(" · ");
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <div className={`cv-row ${open ? "open" : ""} ${hidden ? "hidden-part" : ""} ${drag.mark(index)}`} data-row={id}>
      <div className="cv-row-head">
        <span className="cv-grip" aria-hidden="true" {...drag.handle(index)}><GripVertical size={15} /></span>
        <Heading className="cv-row-heading">
          <button type="button" className="cv-row-title" aria-expanded={open} onClick={onOpen}>
            <ChevronRight size={15} /><span><strong>{title}</strong>{about && <small>{about}</small>}</span>
          </button>
        </Heading>
      </div>
      {open && <div className="cv-row-body">
        {children}
        <div className="cv-row-tools" role="group" aria-label={t("Change {0}", title)}>
          {/* The arrows stay focusable at either end, so moving with a keyboard never loses its place. */}
          {moves.map(({ label, icon: Icon, to }) => (
            <TooltipButton key={label} type="button" className="icon-button" title={label} aria-label={`${label}: ${title}`} aria-disabled={to < 0 || to >= count}
              onClick={() => { if (to >= 0 && to < count) onMove(to); }}><Icon size={16} /></TooltipButton>
          ))}
          {onCopy && <TooltipButton type="button" className="icon-button" title={t("Duplicate")} aria-label={t("Duplicate {0}", title)} onClick={onCopy}><Copy size={16} /></TooltipButton>}
          <TooltipButton type="button" className="icon-button" title={hidden ? t("Show in the CV") : t("Hide from the CV")} aria-label={hidden ? t("Show {0}", title) : t("Hide {0}", title)} onClick={onHide}>
            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}</TooltipButton>
          <TooltipButton type="button" className="icon-button" title={t("Remove")} aria-label={t("Remove {0}", title)} onClick={onRemove}><Trash2 size={16} /></TooltipButton>
        </div>
      </div>}
    </div>
  );
}

export function TextField({ label, value, onChange, field, type = "text", mode, complete, wrong, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; field?: string; type?: "text" | "email" | "tel" | "date"; mode?: "email" | "tel" | "url";
  complete?: string; /** What is wrong with it. */ wrong?: string; placeholder?: string;
}) {
  return (
    <label className="stacked-field">{label}
      <input type={type} dir={mode ? "ltr" : value ? "auto" : undefined} inputMode={mode} autoComplete={complete ?? "off"} maxLength={mode === "url" ? 2000 : 300} value={value} placeholder={placeholder} data-field={field} aria-invalid={!!wrong}
        {...(mode ? { autoCapitalize: "none", spellCheck: false } : {})} onChange={(event) => onChange(event.target.value)} />
      {wrong && <span className="field-error">{wrong}</span>}
    </label>
  );
}

/** A year with an optional month. Only whole years are kept. */
function DateField({ label, value, onChange }: { label: string; value?: CvDate; onChange: (value?: CvDate) => void }) {
  const [draft, setDraft] = useState<string | null>(null), [left, setLeft] = useState(false), note = useId();
  const [year = "", month = ""] = value?.split("-") ?? [], typed = draft ?? year, wrong = !!draft && !/^\d{4}$/.test(draft);
  const give = (nextYear: string, nextMonth: string) => {
    if (!nextYear) onChange(undefined);
    else if (/^\d{4}$/.test(nextYear)) onChange(nextMonth ? `${nextYear}-${nextMonth}` : nextYear);
  };
  return (
    <div className="cv-date" role="group" aria-label={label}>
      <span>{label}</span>
      <select aria-label={t("{0} month", label)} value={month} disabled={!year} onChange={(event) => give(year, event.target.value)}>
        <option value="">{t("Month")}</option>
        {months.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{t(name)}</option>)}
      </select>
      {/* A screen reader reads the mistake with the field, not only that it is wrong. */}
      <input type="text" inputMode="numeric" maxLength={4} placeholder={t("Year")} aria-label={t("{0} year", label)} aria-invalid={wrong && left} aria-describedby={wrong && left ? note : undefined} value={typed}
        onFocus={() => setLeft(false)} onBlur={() => { setLeft(true); if (!wrong) setDraft(null); }}
        onChange={(event) => { const next = event.target.value.replace(/\D/g, ""); setDraft(next); give(next, month); }} />
      {wrong && left && <span id={note} className="field-error">{t("Use four digits, such as 2021.")}</span>}
    </div>
  );
}
export function Dates({ entry, one, change }: { entry: Entry; /** Only the date it was finished. */ one: boolean; change: (values: Partial<Entry>, key: string) => void }) {
  const { from, to, when } = entry, [own, setOwn] = useState(false);
  const backwards = from && to && to !== "present" && (from.length === to.length ? from > to : from.slice(0, 4) > to.slice(0, 4));
  if (own || when) return (
    <div className="cv-dates">
      <TextField label={t("Dates in your own words")} value={when ?? ""} placeholder={t("Summers, 2019 to 2021")} onChange={(value) => { setOwn(true); change({ when: value }, "when"); }} />
      <button type="button" className="text-button" onClick={() => { setOwn(false); if (when) change({ when: undefined }, "dates"); }}>{t("Use months and years")}</button>
    </div>
  );
  return (
    <div className="cv-dates">
      {!one && <DateField label={t("Start")} value={from} onChange={(value) => change({ from: value }, "from")} />}
      {to !== "present" && <DateField label={one ? t("Date") : t("End")} value={to} onChange={(value) => change({ to: value }, "to")} />}
      {!one && <label className="cv-check"><input type="checkbox" checked={to === "present"} onChange={(event) => change({ to: event.target.checked ? "present" : undefined }, "present")} />{t("I still do this")}</label>}
      {backwards && <p className="field-error" role="status">{t("The end is before the start.")}</p>}
      <button type="button" className="text-button" onClick={() => setOwn(true)}>{t("Write dates in my own words")}</button>
    </div>
  );
}

export function LinkFields({ links, onChange, most = 10, placeholder = "linkedin.com/in/you", field }: {
  links: Person["links"]; onChange: (links: Person["links"], key?: string) => void; most?: number; placeholder?: string; /** For the first address, so a click on the page can find it. */ field?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const change = (at: number, values: Partial<Person["links"][number]>, key: string) => onChange(links.map((link, index) => (index === at ? { ...link, ...values } : link)), `${key}-${at}`);
  return (
    <div ref={box}>
      {links.map(({ address, label }, index) => (
        <div className="cv-link" key={index} role="group" aria-label={t("Link {0}", index + 1)}>
          <TextField label={t("Web address")} mode="url" value={address} placeholder={placeholder} field={index ? undefined : field} wrong={address.trim() && !linkAddress(address) ? t("This is not a whole web address yet.") : undefined}
            onChange={(value) => change(index, { address: value }, "link")} />
          <TextField label={t("Shown as (optional)")} value={label ?? ""} placeholder={t("Portfolio")} onChange={(value) => change(index, { label: value }, "link-label")} />
          <TooltipButton type="button" className="icon-button" title={t("Remove link")} aria-label={t("Remove link {0}", index + 1)} onClick={() => onChange(links.filter((_, at) => at !== index))}><X size={16} /></TooltipButton>
        </div>
      ))}
      {links.length < most && <button type="button" className="text-button" onClick={() => {
        onChange([...links, { address: "" }]);
        requestAnimationFrame(() => [...box.current?.querySelectorAll<HTMLElement>(".cv-link") ?? []].at(-1)?.querySelector("input")?.focus());
      }}><Plus size={14} />{t("Add a link")}</button>}
    </div>
  );
}

/** Tags in one box, with commas between them, which is easier with a keyboard and a screen reader than separate chips. */
export function TagsField({ tags, onChange, field }: { tags: string[]; onChange: (tags: string[]) => void; field?: string }) {
  const [typed, setTyped] = useState(tags.join(", ")), [wrong, setWrong] = useState<string>();
  // While someone types, the box keeps their commas and spaces. A change from elsewhere, such as undo, replaces it.
  const same = parseTags(typed).join("\n") === tags.join("\n"), value = same ? typed : tags.join(", ");
  return (
    <TextField label={t("Tools or tags, separated by commas (optional)")} field={field} value={value} placeholder="TypeScript, React, PostgreSQL" wrong={wrong} onChange={(text) => {
      const next = parseTags(text), given = text.split(/[,،]/).filter((tag) => tag.trim()).length;
      setTyped(text);
      setWrong(given > TAG_LIMIT ? t("Only the first {0} tags are kept.", TAG_LIMIT) : undefined);
      onChange(next);
    }} />
  );
}

/** Photos are kept no larger than they can be printed. */
async function photoFrom(file: File): Promise<Photo> {
  const image = await createImageBitmap(file), share = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d")!;
  canvas.width = Math.max(1, Math.round(image.width * share));
  canvas.height = Math.max(1, Math.round(image.height * share));
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("The photo could not be read");
  return { src: `asset:${await addAsset(blob)}`, width: canvas.width, height: canvas.height };
}
export function PhotoField({ photo, shown, onChange, notify }: {
  photo?: Photo; /** Whether the template has a place for it. */ shown: boolean; onChange: (photo?: Photo) => void; notify: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null), [picture, setPicture] = useState<string | null>(null), src = photo?.src;
  useEffect(() => {
    let current = true;
    const id = src?.slice(ASSET.length);
    if (id) loadAssets([id]).then(() => { if (current) setPicture(assetUrl(id)); }, () => undefined);
    return () => { current = false; };
  }, [src]);
  const open = async (file: File | undefined) => {
    if (!file) return;
    try { onChange(await photoFrom(file)); } catch { notify(t("This photo could not be opened. Try another file.")); }
  };
  return (
    <div className="cv-photo">
      {photo && picture && <img src={picture} alt={t("Your photo")} />}
      <div>
        <button type="button" className="panel-export-button" data-field="photo" onClick={() => input.current!.click()}><ImagePlus size={14} />{photo ? t("Change photo") : t("Add a photo")}</button>
        {photo && <button type="button" className="text-button" onClick={() => onChange(undefined)}>{t("Remove photo")}</button>}
        <p className="link-note">{photo && !shown ? t("This template has no place for a photo. Templates marked Photo show it.") : t("Optional. In some countries, such as the UK and the US, it is usual to leave it out.")}</p>
      </div>
      <input ref={input} type="file" accept="image/*" aria-label={t("Photo file")} hidden onChange={(event) => { const [file] = event.target.files ?? []; void open(file); event.target.value = ""; }} />
    </div>
  );
}
