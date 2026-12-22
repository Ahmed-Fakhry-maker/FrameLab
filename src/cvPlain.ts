// A CV as a plain document: one column, in reading order, continuing onto as many pages as it needs.
// It is how CVs are shown and exported until templates can lay them out.
import { contacts, entryDates, entryTitle, sectionTitle, shownSections } from "./cv.ts";
import type { Body, Cv } from "./cv.ts";
import { newLook } from "./doc.ts";
import type { Block, Doc, Span, TextKind } from "./doc.ts";

export function plainCv(cv: Cv): Doc {
  const { person, look } = cv, blocks: Block[] = [];
  const add = (id: string, kind: TextKind, spans: Span[]) => { if (spans.length) blocks.push({ id, kind, spans }); };
  const say = (text: string | undefined): Span[] => text ? [{ text }] : [];
  const body = (id: string, text: Body | undefined) => text?.lines.forEach((line, index) => add(`${id}-${index}`, text.list ?? "text", line));
  add("name", "title", say(person.name));
  add("headline", "text", say(person.headline));
  add("contact", "text", contacts(person).flatMap((item, index): Span[] => [...(index ? [{ text: "  ·  " }] : []), item]));
  for (const section of shownSections(cv)) {
    add(section.id, "h1", say(sectionTitle(section)));
    body(section.id, section.text);
    for (const entry of section.entries ?? []) {
      if (section.kind === "languages") { add(entry.id, "text", say([entry.title, entry.level].filter(Boolean).join(": "))); continue; }
      const dates = entryDates(entry);
      add(entry.id, "h2", say([entryTitle(entry), entry.level].filter(Boolean).join(" · ")));
      add(`${entry.id}-dates`, "text", say(dates));
      body(entry.id, entry.text);
    }
  }
  const plain = newLook();
  return {
    look: {
      ...plain, heading: look.fonts?.heading ?? plain.heading, body: look.fonts?.body ?? plain.body, ink: look.colors?.text ?? plain.ink,
      size: Math.round(plain.size * look.size * 10) / 10, margin: look.margin,
    },
    blocks,
  };
}
