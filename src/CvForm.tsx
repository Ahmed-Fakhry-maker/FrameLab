// The form for what a CV says. Every section and entry can be opened, moved, copied, hidden, and removed.
import { t, uiLanguage } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { ENTRY_LIMIT, ENTRY_LINKS, entryDates, entryTitle, SECTION_LIMIT, sectionKinds, sectionTitle } from "./cv";
import type { Cv, Entry, Person, Section, SectionKind } from "./cv";
import { cvLanguages } from "./cvLanguage";
import { cvDesign, showsPhoto } from "./cvDesigns";
import { copyEntry, copySection, isEmptyBody, kinds, newEntry, newSection, takesText, withEntry, withSection } from "./cvEdit";
import { Dates, LinkFields, PhotoField, Row, TagsField, TextField } from "./CvFields";
import { RichText } from "./RichText";
import { moveItem } from "./slides";
import { useDrag } from "./useDrag";

/** Changes the CV, from what it is at that moment. Changes with the same key in a row are one step to undo. */
export type Edit = (change: (cv: Cv) => Cv, key?: string) => void;
/** A field to go to. `turn` changes every time, so the same field can be asked for twice. */
export type Target = { field: string; turn: number };
type Shared = { edit: Edit; notify: (text: string) => void };

function PersonFields({ cv, edit, notify }: Shared & { cv: Cv }) {
  const { person } = cv, set = (values: Partial<Person>, key?: string) => edit((now) => ({ ...now, person: { ...now.person, ...values } }), key);
  return <>
    <TextField label={t("Full name")} field="name" complete="name" value={person.name} onChange={(name) => set({ name }, "name")} />
    <TextField label={t("Job title or headline")} field="headline" complete="organization-title" value={person.headline} placeholder={t("Operations manager")} onChange={(headline) => set({ headline }, "headline")} />
    <div className="cv-pair">
      <TextField label={t("Email")} field="contact" type="email" mode="email" complete="email" value={person.email} onChange={(email) => set({ email }, "email")} />
      <TextField label={t("Phone")} type="tel" mode="tel" complete="tel" value={person.phone} onChange={(phone) => set({ phone }, "phone")} />
    </div>
    <TextField label={t("City and country")} complete="address-level2" value={person.city} onChange={(city) => set({ city }, "city")} />
    <LinkFields links={person.links} onChange={(links, key) => set({ links }, key)} />
    <PhotoField photo={person.photo} shown={showsPhoto(cvDesign(cv.look.template))} onChange={(photo) => set({ photo })} notify={notify} />
  </>;
}

function EntryFields({ entry, kind, edit, notify }: Shared & { entry: Entry; kind: SectionKind }) {
  const labels = kinds[kind], change = (values: Partial<Entry>, key: string) => edit((cv) => withEntry(cv, entry.id, (now) => ({ ...now, ...values })), `${entry.id}-${key}`);
  return <>
    <TextField label={t(labels.title)} field={`${entry.id}/title`} value={entry.title} onChange={(title) => change({ title }, "title")} />
    {(labels.place || entry.place) && <TextField label={t(labels.place ?? "Place")} value={entry.place ?? ""} onChange={(place) => change({ place }, "place")} />}
    {(labels.level || entry.level) && <TextField label={t("Level (optional)")} value={entry.level ?? ""} placeholder={kind === "languages" ? t("Fluent") : undefined} onChange={(level) => change({ level }, "level")} />}
    {(labels.dates !== "none" || entryDates(entry)) && <Dates entry={entry} one={labels.dates === "one" && !entry.from} change={change} />}
    {(labels.extras || entry.tags?.length) && <TagsField tags={entry.tags ?? []} field={`${entry.id}/tags`} onChange={(tags) => change({ tags: tags.length ? tags : undefined }, "tags")} />}
    {(labels.extras || entry.links?.length) && <div role="group" aria-label={t("Links for {0}", entry.title.trim() || t(labels.fresh))}>
      <LinkFields links={entry.links ?? []} most={ENTRY_LINKS} placeholder="github.com/you/project" field={`${entry.id}/links`}
        onChange={(links, key) => change({ links: links.length ? links : undefined }, key ?? "links")} /></div>}
    {(labels.words || entry.text) && <RichText label={t(labels.words ?? "Details")} value={entry.text} usual="bullet" field={`${entry.id}/text`} notify={notify} onChange={(text) => change({ text }, "text")} />}
  </>;
}

/** Which rows are open, and how to open more. */
type Opened = { open: Set<string>; toggle: (id: string) => void; goTo: (field: string, inside?: string[]) => void };

function SectionFields({ section, language, edit, notify, opened: { open, toggle, goTo } }: Shared & { section: Section; language: Cv["language"]; opened: Opened }) {
  const { id, kind, entries = [] } = section, labels = kinds[kind], name = sectionTitle(section, language), hint = `hint-${id}`, box = useRef<HTMLDivElement>(null);
  const change = (values: Partial<Section>, key?: string) => edit((cv) => withSection(cv, id, (now) => ({ ...now, ...values })), key);
  const list = (next: Entry[]) => change({ entries: next });
  const drag = useDrag((from, to) => list(moveItem(entries, from, to)));
  const addEntry = () => {
    const entry = newEntry();
    change({ entries: [...entries, entry], ...(isEmptyBody(section.text) ? { text: undefined } : {}) });
    goTo(`${entry.id}/title`, [id, entry.id]);
  };
  return (
    <div ref={box}>
      <TextField label={t("Section title")} field={`${id}/title`} value={section.title ?? ""} placeholder={cvLanguages[language ?? "en"].titles[kind]} onChange={(title) => change({ title }, `${id}-title`)} />
      {labels.hint && <p className="link-note" id={hint}>{t(labels.hint)}</p>}
      {takesText(section) && <RichText label={t("{0} text", name)} value={section.text} usual={labels.text === "plain" ? undefined : labels.text} field={`${id}/text`}
        describedBy={labels.hint ? hint : undefined} notify={notify} onChange={(text) => change({ text }, `${id}-text`)} />}
      <div ref={drag.list} className="cv-entries">
        {entries.map((entry, index) => {
          const title = entryTitle(entry, language) || t(labels.fresh);
          return (
            <Row key={entry.id} id={entry.id} index={index} count={entries.length} drag={drag} open={open.has(entry.id)} hidden={entry.hidden} title={title} level={3}
              note={[entryDates(entry, language), entry.level].filter(Boolean).join(" · ") || undefined}
              onOpen={() => toggle(entry.id)} onMove={(to) => list(moveItem(entries, index, to))}
              onCopy={entries.length < ENTRY_LIMIT ? () => list([...entries.slice(0, index + 1), copyEntry(entry), ...entries.slice(index + 1)]) : undefined}
              onHide={() => edit((cv) => withEntry(cv, entry.id, ({ hidden, ...rest }) => (hidden ? rest : { ...rest, hidden: true })))}
              onRemove={() => {
                list(entries.filter((item) => item !== entry));
                notify(t("{0} removed. Undo brings it back.", title));
                requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(".cv-add-entry")?.focus());
              }}>
              <EntryFields entry={entry} kind={kind} edit={edit} notify={notify} />
            </Row>
          );
        })}
      </div>
      {kind !== "profile" && entries.length < ENTRY_LIMIT &&
        <button type="button" className="text-button cv-add-entry" onClick={addEntry}><Plus size={14} />{t(labels.add)}</button>}
    </div>
  );
}

export function CvForm({ cv, edit, target, notify }: Shared & { cv: Cv; target: Target | null }) {
  const { sections, language } = cv, root = useRef<HTMLDivElement>(null), wanted = useRef<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set(["person"])), [adding, setAdding] = useState(false), [turn, setTurn] = useState<number | null>(null);
  const toggle = (id: string) => setOpen((before) => { const next = new Set(before); if (!next.delete(id)) next.add(id); return next; });
  /** Open the rows around a field, then put the cursor in it. */
  const goTo = (field: string, inside: string[]) => { wanted.current = field; setOpen((before) => new Set([...before, ...inside])); };
  const around = (field: string) => {
    const [id] = field.split("/"), section = sections.find((item) => item.id === id || item.entries?.some((entry) => entry.id === id));
    return section ? [section.id, id] : ["person"];
  };
  // Someone clicked a part of the page.
  if (target && target.turn !== turn) { setTurn(target.turn); setOpen(new Set([...open, ...around(target.field)])); }
  useEffect(() => { if (target) wanted.current = target.field; }, [target]);
  useEffect(() => {
    if (!wanted.current) return;
    const field = root.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(wanted.current)}"]`);
    if (!field) return;
    wanted.current = null;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: "center" });
  });
  const change = (next: Section[]) => edit((now) => ({ ...now, sections: next }));
  const drag = useDrag((from, to) => change(moveItem(sections, from, to)));
  const add = (kind: SectionKind) => {
    const section = newSection(kind), entry = section.entries?.[0];
    setAdding(false);
    change([...sections, section]);
    goTo(entry ? `${entry.id}/title` : `${section.id}/${kind === "custom" ? "title" : "text"}`, [section.id, ...(entry ? [entry.id] : [])]);
  };
  const remove = (section: Section, index: number) => {
    change(sections.filter((item) => item !== section));
    notify(t("{0} removed. Undo brings it back.", sectionTitle(section, language)));
    requestAnimationFrame(() => root.current?.querySelectorAll<HTMLElement>(".cv-sections > .cv-row > .cv-row-head .cv-row-title")[Math.max(0, index - 1)]?.focus());
  };
  const personOpen = open.has("person"), more = sectionKinds.filter((kind) => kind === "custom" || !sections.some((section) => section.kind === kind));
  return (
    <div ref={root}>
      <div className={`cv-row ${personOpen ? "open" : ""}`}>
        <div className="cv-row-head">
          <h2 className="cv-row-heading">
            <button type="button" className="cv-row-title" aria-expanded={personOpen} onClick={() => toggle("person")}>
              <ChevronRight size={15} /><span><strong>{t("Contact details")}</strong>{cv.person.name && <small>{cv.person.name}</small>}</span>
            </button>
          </h2>
        </div>
        {personOpen && <div className="cv-row-body"><PersonFields cv={cv} edit={edit} notify={notify} /></div>}
      </div>
      <div ref={drag.list} className="cv-sections">
        {sections.map((section, index) => (
          <Row key={section.id} id={section.id} index={index} count={sections.length} drag={drag} open={open.has(section.id)} hidden={section.hidden} title={sectionTitle(section, language)}
            note={section.entries?.length ? section.entries.length === 1 ? t("1 entry") : t("{0} entries", section.entries.length) : undefined}
            onOpen={() => toggle(section.id)} onMove={(to) => change(moveItem(sections, index, to))}
            onCopy={sections.length < SECTION_LIMIT ? () => change([...sections.slice(0, index + 1), copySection(section), ...sections.slice(index + 1)]) : undefined}
            onHide={() => edit((now) => withSection(now, section.id, ({ hidden, ...rest }) => (hidden ? rest : { ...rest, hidden: true })))}
            onRemove={() => remove(section, index)}>
            <SectionFields section={section} language={language} edit={edit} notify={notify} opened={{ open, toggle, goTo: (field, inside = []) => goTo(field, inside) }} />
          </Row>
        ))}
      </div>
      {sections.length < SECTION_LIMIT && <div className="cv-add">
        <button type="button" className="panel-export-button" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={14} />{t("Add a section")}</button>
        {adding && <div className="cv-kinds" role="group" aria-label={t("Kinds of section")}>
          {more.map((kind) => <button type="button" key={kind} onClick={() => add(kind)}>{kind === "custom" ? t("Your own section") : cvLanguages[uiLanguage()].titles[kind]}</button>)}
        </div>}
      </div>}
    </div>
  );
}
