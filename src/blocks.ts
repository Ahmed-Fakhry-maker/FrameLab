// Ready-made CV sections. Each one takes its look from the text already on the page.
import { Line, Textbox } from "fabric";
import type { Canvas, FabricObject } from "fabric";
import { named } from "./editor.ts";
import type { DesignObject } from "./editor.ts";
import { loadFonts } from "./fonts.ts";
import { overlaps } from "./paper.ts";
import type { BrandLink, ListKind } from "./schema.ts";
import "./text.ts";

/** The parts of a CV. Templates use the same layer names, so blocks can match them. */
type Part = "Name" | "Headline" | "Section title" | "Job title" | "Dates" | "Details" | "Contact";
type Piece = { part: Part; text: string; gap?: number; list?: ListKind; /** Dates that sit beside the title. */ beside?: string } | { rule: true; gap: number };
type Block = { id: string; name: string; note: string; tags: string; pieces: Piece[] };

const section = (title: string): Piece[] => [{ part: "Section title", text: title, gap: 32 }, { rule: true, gap: 6 }];
const job: Piece[] = [
  { part: "Job title", text: "Job title, Company", beside: "2022 – Present", gap: 18 },
  { part: "Details", list: "bullet", gap: 6, text: "Start with what you improved, and say by how much\nDescribe one project and your part in it\nName the tools, people, or budget you worked with" },
];
const school: Piece[] = [
  { part: "Job title", text: "Degree, University", beside: "2018 – 2021", gap: 18 },
  { part: "Details", text: "Grade, main subjects, or a final project worth mentioning", gap: 6 },
];
export const blocks: Block[] = [
  { id: "header", name: "Name and contact", note: "Top of the page", tags: "header title email phone", pieces: [
    { part: "Name", text: "Your Name" }, { part: "Headline", text: "The job you do", gap: 4 },
    { part: "Contact", text: "you@example.com   ·   020 5550 0100   ·   City, Country", gap: 10 }] },
  { id: "profile", name: "Profile", note: "Two or three sentences", tags: "summary about objective", pieces: [...section("Profile"),
    { part: "Details", text: "Say what you do, how long you have done it, and what you want next. Keep it to three lines and make it fit the job you are applying for.", gap: 11 }] },
  { id: "experience", name: "Experience", note: "Section with one job", tags: "work employment career", pieces: [...section("Experience"), ...job] },
  { id: "job", name: "Another job", note: "Job, dates, and bullets", tags: "experience work entry role", pieces: job },
  { id: "education", name: "Education", note: "Section with one course", tags: "school university degree study", pieces: [...section("Education"), ...school] },
  { id: "school", name: "Another course", note: "Course and dates", tags: "education degree certificate training", pieces: school },
  { id: "skills", name: "Skills", note: "Short bullet list", tags: "abilities tools software", pieces: [...section("Skills"),
    { part: "Details", list: "bullet", text: "A skill the job advert asks for\nA tool you use every week\nSomething you could teach others", gap: 11 }] },
  { id: "languages", name: "Languages", note: "Language and level", tags: "speak fluent native", pieces: [...section("Languages"),
    { part: "Details", text: "English: fluent\nArabic: native", gap: 11 }] },
  { id: "certificates", name: "Certificates", note: "Name, issuer, and year", tags: "awards courses license training", pieces: [...section("Certificates"),
    { part: "Details", list: "bullet", text: "Certificate name, issuer, year\nAward name, organization, year", gap: 11 }] },
];

type Look = Partial<Pick<Textbox, "fontFamily" | "fontSize" | "fontWeight" | "fontStyle" | "fill" | "charSpacing" | "lineHeight" | "textAlign">>;
const plain: Record<Part, Look & { brand: BrandLink }> = {
  Name: { fontFamily: "Lora", fontSize: 38, fontWeight: "700", fill: "#234b37", lineHeight: 1.1, brand: { color: "primary", font: "heading" } },
  Headline: { fontSize: 17, lineHeight: 1.25, brand: { color: "text", font: "body" } },
  "Section title": { fontFamily: "Lora", fontSize: 19, fontWeight: "700", fill: "#234b37", lineHeight: 1.2, brand: { color: "primary", font: "heading" } },
  "Job title": { fontSize: 15, fontWeight: "700", lineHeight: 1.3, brand: { color: "text", font: "body" } },
  Dates: { fontSize: 13.5, lineHeight: 1.45, brand: { color: "text", font: "body" } },
  Details: { fontSize: 14, lineHeight: 1.5, brand: { color: "text", font: "body" } },
  Contact: { fontSize: 14, lineHeight: 1.5, brand: { color: "text", font: "body" } },
};
const right = ({ left, width }: { left: number; width: number }) => left + width;
const bounds = (object: FabricObject) => { object.setCoords(); return object.getBoundingRect(); };

/** Where the block goes: the column of the selected layer, or the widest column of text. */
function columnOf(canvas: Canvas, page: { width: number; height: number }) {
  const texts = canvas.getObjects().filter((object) => object instanceof Textbox && object.visible && !object.angle);
  const picked = canvas.getActiveObject();
  const near = picked instanceof Textbox && !picked.group ? bounds(picked) : undefined;
  const sections = texts.filter((object) => ["Section title", "Details"].includes((object as DesignObject).layerName ?? "")).map(bounds);
  const options = near ? sections.filter((box) => box.left < right(near) && right(box) > near.left) : sections;
  const widest = options.sort((a, b) => b.width - a.width)[0];
  return widest ? { left: widest.left, width: widest.width } : { left: 57, width: page.width - 114 };
}

/** Add a block under everything in its column. Returns the new layers, or nothing when the page has no room. */
export async function addBlock(canvas: Canvas, id: string, page: { width: number; height: number }) {
  const block = blocks.find((item) => item.id === id);
  if (!block) throw new Error("Unknown block");
  const column = columnOf(canvas, page), objects = canvas.getObjects();
  const inColumn = { ...column, top: -1e5, height: 2e5 };
  const look = (part: Part) => {
    const same = objects.filter((object): object is Textbox & DesignObject =>
      object instanceof Textbox && (object as DesignObject).layerName === part && !object.angle);
    // A sidebar can have its own colors, so prefer a layer from the same column.
    const model = same.findLast((object) => overlaps(bounds(object), inColumn)) ?? same.at(-1);
    if (!model) return { fontFamily: "DM Sans", fill: "#2b3a30", ...plain[part] };
    const { fontFamily, fontSize, fontWeight, fontStyle, fill, charSpacing, lineHeight, brand } = model;
    return { fontFamily, fontSize, fontWeight, fontStyle, fill, charSpacing, lineHeight, brand };
  };
  const used = block.pieces.flatMap((piece) => "part" in piece ? [look(piece.part).fontFamily!] : []);
  await loadFonts([...new Set(used)]);
  const lowest = objects.filter((object) => object.visible).map(bounds)
    .filter((box) => overlaps(box, inColumn) && box.height < page.height * 0.4 && box.top + box.height < page.height - 1)
    .reduce((low, box) => Math.max(low, box.top + box.height), 0);
  const rules = objects.filter((object) => (object as DesignObject).layerName === "Section rule");
  const titled = objects.some((object) => (object as DesignObject).layerName === "Section title");
  const added: FabricObject[] = [];
  let top = lowest || 50;
  const write = (part: Part, text: string, left: number, width: number, rest: object = {}) => {
    const { brand, ...style } = look(part);
    const object = named(new Textbox(text, { left, top, width, ...style, ...rest }), part, brand && { ...brand });
    added.push(object);
    return object;
  };
  for (const [index, piece] of block.pieces.entries()) {
    // Whole pixels keep small text and thin lines crisp.
    top = Math.ceil(top + (index || lowest ? piece.gap ?? 0 : 0));
    if ("rule" in piece) {
      const model = rules.findLast((object) => overlaps({ ...bounds(object), height: 1 }, inColumn)) ?? rules.at(-1);
      // A page whose titles have no line under them stays that way.
      if (titled && !model) continue;
      const color = String(model?.stroke || model?.fill || "#b9c6aa"), brand = (model as DesignObject | undefined)?.brand ?? { color: "secondary" };
      const thickness = model?.strokeWidth || 1;
      added.push(named(new Line([0, 0, column.width, 0], { left: column.left, top, stroke: color, fill: color, strokeWidth: thickness }), "Section rule", { ...brand }));
      top += thickness;
      continue;
    }
    const { part, text, list, beside } = piece;
    const dates = beside && column.width >= 360 ? write("Dates", beside, right(column) - 130, 130, { textAlign: "right" }) : undefined;
    const object = write(part, text, column.left, column.width - (dates ? 142 : 0), { list });
    top += object.height;
    if (beside && !dates) { top += 2; top += write("Dates", beside, column.left, column.width).height; }
  }
  if (top > page.height) return undefined;
  canvas.discardActiveObject();
  canvas.add(...added);
  return added;
}
