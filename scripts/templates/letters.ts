import { contacts } from "../../src/cv.ts";
import type { Person } from "../../src/cv.ts";
import { sampleCv } from "../../src/cvSamples.ts";
import { letterWords } from "../../src/letterSamples.ts";
import type { Definition, Paint, Studio, TextStyle } from "./dsl.ts";
import { letter as letterSize } from "../../src/cvDesigns.ts";
import { Column } from "./column.ts";
import { cvs } from "./cvs.ts";

// A cover letter for every CV. Each one takes its CV's size, colors, fonts, and
// header, so the pair looks like one application. The template check makes sure
// both carry the same name and point at each other.

type Styles = { name?: Partial<TextStyle>; headline?: Partial<TextStyle>; contact?: Partial<TextStyle> };
/** How the CV's header looks. */
type Head = Styles & (
  | { kind: "plain"; x?: number; top?: number; center?: boolean; bar?: number; join?: string; rule?: Paint | null }
  | { kind: "band"; fill: Paint; height: number; x?: number; top?: number; light?: Paint; photo?: string; stacked?: boolean }
  | { kind: "side"; fill: Paint; width: number; light?: Paint; photo?: string; title?: Partial<TextStyle> }
  | { kind: "split"; rule: Paint }
);
type Spec = { cv: string; head: Head };

const nameStyle: TextStyle = { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 };
const headlineStyle: TextStyle = { size: 17, color: "accent", line: 1.25 };
const contactStyle: TextStyle = { size: 14, line: 1.45 };

/** Draws the header and returns where the letter's text goes. */
function header(s: Studio, person: Person, head: Head) {
  const { name, headline } = person, contact = contacts(person);
  const W = s.width, H = s.height;
  const link = contact.find((item) => item.link)?.link;
  const tint = (light?: Paint) => (light ? { color: light } : {});
  if (head.kind === "plain") {
    const x = head.x ?? 60, width = W - 2 * x, align = head.center ? "center" as const : "left" as const;
    if (head.bar) s.box(0, 0, W, head.bar, "primary", { name: "Top bar" });
    const column = new Column(s, x, head.top ?? (head.bar ? 46 : 52), width)
      .text(name, "Name", { ...nameStyle, align, ...head.name })
      .text(headline, "Headline", { ...headlineStyle, align, ...head.headline }, 4)
      .text(contact.map(({ text }) => text).join(head.join ?? "   ·   "), "Contact", { ...contactStyle, align, link, ...head.contact }, 10);
    const rule = head.rule === undefined ? "secondary" : head.rule;
    if (rule) s.rule(x, column.y + 16, width, rule);
    return { x, y: column.y + 17, width };
  }
  if (head.kind === "band") {
    const x = head.x ?? 60, width = W - 2 * x, light = tint(head.light);
    s.box(0, 0, W, head.height, head.fill, { name: "Header panel" });
    if (head.photo) s.image(head.photo, W - x - 138, (head.height - 138) / 2, 138, 138, { round: 20, name: "Photo" });
    const inner = head.photo ? width - 170 : head.stacked ? width - 260 : width;
    const column = new Column(s, x, head.top ?? 40, inner)
      .text(name, "Name", { ...nameStyle, ...light, ...head.name })
      .text(headline, "Headline", { ...headlineStyle, ...light, ...head.headline }, 4);
    if (head.stacked)
      contact.forEach(({ text, link: url }, index) => s.text(text, W - x - 236, 44 + index * 22, 236,
        { ...contactStyle, size: 13.5, align: "right", ...light, ...head.contact, name: "Contact", link: url }));
    else column.text(contact.map(({ text }) => text).join("   ·   "), "Contact", { ...contactStyle, ...light, link, ...head.contact }, 8);
    return { x, y: head.height + 4, width };
  }
  if (head.kind === "side") {
    const light = tint(head.light);
    s.box(0, 0, head.width, H, head.fill, { name: "Sidebar panel" });
    if (head.photo) s.image(head.photo, (head.width - 160) / 2, 54, 160, 160, { circle: true, name: "Photo" });
    const side = new Column(s, 32, head.photo ? 250 : 60, head.width - 64, { title: { size: 15.5, ...light, ...head.title }, details: { size: 13, ...light } })
      .title("Contact", true);
    contact.forEach(({ text, link: url }, index) => side.details(text, url ? { link: url } : {}, index ? 3 : 11));
    const x = head.width + 36, width = W - x - 52;
    const column = new Column(s, x, 56, width)
      .text(name, "Name", { ...nameStyle, ...head.name })
      .text(headline, "Headline", { ...headlineStyle, ...head.headline }, 4);
    return { x, y: column.y + 8, width };
  }
  new Column(s, 54, 50, 446)
    .text(name, "Name", { ...nameStyle, ...head.name })
    .text(headline, "Headline", { ...headlineStyle, ...head.headline }, 2);
  contact.forEach(({ text, link: url }, index) => s.text(text, W - 274, 56 + index * 21, 220,
    { ...contactStyle, size: 13.5, align: "right", ...head.contact, name: "Contact", link: url }));
  s.rule(54, 134, W - 108, head.rule, 3);
  return { x: 54, y: 140, width: W - 108 };
}

function make({ cv: id, head }: Spec): Definition {
  const cv = cvs.find((item) => item.id === id), words = letterWords(id);
  if (!cv?.cv || !words) throw new Error(`No CV or letter called ${id}`);
  const { recipient, company, address, greeting, body } = words, to = [recipient, company, address].filter(Boolean).join("\n");
  const { person } = sampleCv(id);
  const us = cv.size?.width === letterSize.width;
  const formal = /^Dear (hiring|recruiting|recruitment) team/i.test(greeting);
  return {
    id: cv.cv.pair, name: `${cv.name} letter`, size: cv.size, theme: cv.theme,
    tags: ["cover letter", "application", ...cv.tags.filter((tag) => !["cv", "resume"].includes(tag))],
    cv: { ...cv.cv, pair: cv.id },
    draw(s) {
      const { x, y, width } = header(s, person, head);
      const narrow = width < 560;
      const column = new Column(s, x, y, width, { details: narrow ? { size: 14, line: 1.55 } : { size: 15, line: 1.6 } })
        .details(us ? "January 14, 2027" : "14 January 2027", {}, 30)
        .details(to, {}, 18)
        .details(greeting, {}, 26);
      for (const paragraph of body) column.details(paragraph, {}, 14);
      column
        .details(us ? "Sincerely," : formal ? "Yours faithfully," : "Yours sincerely,", {}, 26)
        .text(person.name, "Signature", { size: 22, font: "heading", color: "primary", line: 1.2, ...(head.name?.weight ? { weight: head.name.weight } : {}) }, 12);
    },
  };
}

const plain = (style: Omit<Extract<Head, { kind: "plain" }>, "kind"> = {}): Head => ({ kind: "plain", ...style });
const small = { headline: { size: 16 }, contact: { size: 13.5 } };

const specs: Spec[] = [
  { cv: "cv-classic", head: plain() },
  { cv: "cv-sidebar", head: { kind: "side", fill: "#eef3f7", width: 254, name: { size: 38, spacing: -15 }, headline: { size: 16 } } },
  { cv: "cv-portrait", head: { kind: "side", fill: "primary", width: 262, light: "background", photo: "portrait-sage", title: { size: 19, weight: "400" }, name: { size: 46, weight: "400", line: 1.05 }, headline: { color: "#a85a22" } } },
  { cv: "cv-minimal", head: plain({ x: 64, join: "   |   ", name: { size: 32, spacing: -20 }, headline: { size: 15 }, contact: { size: 13.5 } }) },
  { cv: "cv-executive", head: plain({ x: 66, center: true, bar: 10, ...small }) },
  { cv: "cv-first-job", head: { kind: "band", fill: "#e6f3ef", height: 148, top: 34, stacked: true, name: { size: 42 } } },
  { cv: "cv-creative", head: { kind: "band", fill: "primary", height: 206, x: 56, top: 46, light: "background", photo: "portrait-amber", name: { size: 46, spacing: -25, line: 1.05 }, headline: { size: 18 }, contact: { size: 13.5 } } },
  { cv: "cv-tech", head: { kind: "split", rule: "primary", name: { spacing: -20 } } },
  { cv: "cv-academic", head: plain({ x: 70, name: { size: 34, line: 1.15 }, ...small }) },
  { cv: "cv-graduate", head: plain({ top: 50, name: { size: 36, spacing: -15 }, ...small }) },
  { cv: "cv-software", head: plain({ top: 54, name: { size: 36, spacing: -20 }, ...small }) },
  { cv: "cv-nurse", head: plain({ top: 54, name: { size: 38, spacing: -15 }, ...small }) },
  { cv: "cv-legal", head: plain({ x: 66, top: 54, name: { size: 36 }, ...small }) },
  { cv: "cv-sales", head: plain({ bar: 8, name: { size: 38, spacing: -20 }, ...small }) },
  { cv: "cv-finance-director", head: plain({ x: 66, top: 44, center: true, bar: 10, name: { size: 38 }, ...small }) },
  { cv: "cv-career-change", head: plain({ name: { size: 38, spacing: -20 }, ...small }) },
  { cv: "cv-engineer", head: plain({ top: 54, ...small }) },
  { cv: "cv-project-manager", head: plain({ x: 64, join: "   |   ", name: { size: 34, spacing: -20 }, headline: { size: 15 }, contact: { size: 13.5 } }) },
  { cv: "cv-teacher", head: plain({ x: 62, top: 56, name: { size: 44, weight: "400", line: 1.05 } }) },
  { cv: "cv-hospitality", head: { kind: "band", fill: "#f7ecec", height: 150, top: 34, name: { size: 42, weight: "400", line: 1.05 }, contact: { size: 13.5 } } },
  { cv: "cv-consultant", head: { kind: "band", fill: "primary", height: 150, x: 56, top: 34, light: "background", name: { spacing: -20 }, headline: { color: "#e9c46a" }, contact: { size: 13.5 } } },
  { cv: "cv-data", head: { kind: "band", fill: "primary", height: 170, x: 48, top: 40, light: "background", name: { size: 42, spacing: -25 }, headline: { size: 18, color: "#d9d4ff" }, contact: { size: 13.5 } } },
];

export const letters: Definition[] = specs.map(make);
