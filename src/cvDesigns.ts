// How each CV template looks, as measurements and styles at 96 pixels per inch. src/cvLayout.ts draws
// any CV with any of these. No browser code. Edges are measured from the nearest side of the paper,
// so the same design fits A4 and Letter.
import type { CvInfo } from "./cvInfo.ts";
import type { Paint, TextStyle, Theme } from "./draw.ts";
import { sizeRange, spacingRange } from "./cv.ts";
import type { CvLook, SectionKind } from "./cv.ts";

export const a4 = { width: 794, height: 1123 }, letter = { width: 816, height: 1056 };
export const theme = (primary: string, secondary: string, accent: string, text: string, heading: string, body: string): Theme =>
  ({ primary, secondary, accent, background: "#ffffff", text, heading, body });

/** Two of these say where something is across the page. */
export type Across = { left?: number; right?: number; width?: number };
/** How a column writes its sections. */
export type ColumnLook = {
  title?: Partial<TextStyle>; details?: Partial<TextStyle>; job?: Partial<TextStyle>; dates?: Partial<TextStyle>;
  /** Line under section titles, or null for none. */
  rule?: Paint | null;
  /** Space above a section. */
  gap?: number;
  upper?: boolean;
  /** Languages on one line. */
  inline?: boolean;
  /** Section titles stand beside their words, in a margin this wide. */
  aside?: number;
  /** Dates stand to the left of their entry, in a margin this wide. */
  gutter?: number;
};
type Words = Partial<TextStyle> & { size: number; /** Space above. */ gap?: number };
type PhotoSpot = Across & { top: number; size: number; circle?: true; round?: number };
export type Header = Across & {
  top: number;
  align?: "center";
  name: Words;
  headline: Words;
  /** On one line under the headline, or one under another at a place of its own. Otherwise the side column has them. */
  contact?: Words & ({ mark?: string; right?: number; /** What the line opens on an artboard, instead of the email address. */ opens?: "site" } | { stack: Across & { top: number } });
  /** A colored band behind it, reaching this far below its words. */
  panel?: { color: Paint; under: number };
  /** Text keeps clear of the photo, when there is one. */
  photo?: PhotoSpot;
  rule?: { gap: number; thickness: number };
  /** Space before the first section. */
  below: number;
};
export type Side = Across & {
  look: ColumnLook;
  /** The sections it takes. Short lists with a title of their own go here too. */
  takes: SectionKind[];
  /** Starts with the contact details. */
  contact?: true;
  /** Color behind the whole column, up to the edge of the paper. */
  panel?: { color: Paint; width: number };
  /** Where it starts, for a column beside the name. Otherwise it starts under the header. */
  top?: number;
  photo?: PhotoSpot & { gap: number };
  /** Read before the main column. */
  first?: true;
};
export const families = ["One column", "Colored header", "Side headings", "Two columns"] as const;
export type CvDesign = {
  id: string; name: string; tags: string[]; family: (typeof families)[number];
  /** The paper it was drawn for. */
  size: { width: number; height: number };
  /** Designs with a matching letter are also in the template library. */
  info: Omit<CvInfo, "pair"> & { pair?: string };
  theme: Theme;
  /** Color across the top edge of every page. */
  bar?: number;
  header: Header;
  main: Across & { look: ColumnLook };
  side?: Side;
};

const serif = "DM Serif Display";
const heading = (size: number, more: Partial<TextStyle> = {}): Words => ({ size, font: "heading", weight: "700", color: "primary", line: 1.1, ...more });
const headline = (size: number, gap: number, color: Paint = "accent"): Words => ({ size, color, line: 1.25, gap });
const contact = (size: number, gap: number, more: Partial<TextStyle> & { mark?: string; right?: number; opens?: "site" } = {}) => ({ size, line: 1.45, gap, ...more });

/** One column in reading order, the layout applicant tracking systems read best. Most templates are variations of it. */
type OneColumn = Omit<CvDesign, "family" | "header" | "main" | "side" | "tags"> & {
  tags: string[]; edge: number; right?: number; top: number; name: string; called: Words; does: Words; reach: Header["contact"];
  look: ColumnLook; below?: number; center?: true; family?: CvDesign["family"]; band?: Header["panel"];
};
const column = ({ edge, right = edge, top, called, does, reach, look, below = look.gap ?? 32, center, family = "One column", band, tags, ...rest }: OneColumn): CvDesign => ({
  ...rest, tags: ["cv", "resume", ...tags], family,
  header: { left: edge, right, top, ...(center ? { align: "center" } : {}), name: called, headline: does, contact: reach, ...(band ? { panel: band } : {}), below },
  main: { left: edge, right, look },
});

export const cvDesigns: CvDesign[] = [
  column({
    id: "cv-classic", name: "Classic", size: a4, tags: ["simple", "one column"],
    info: { industry: "Operations", level: "Mid-career", ats: true, pair: "cv-letter" },
    theme: theme("#1f3a2e", "#b9c6aa", "#7a5a34", "#2b332e", "Lora", "DM Sans"),
    edge: 60, top: 52, called: heading(40), does: headline(17, 4), reach: contact(14, 10), look: {},
  }),
  {
    id: "cv-sidebar", name: "Quiet sidebar", size: a4, tags: ["cv", "resume", "modern", "two columns"], family: "Two columns",
    info: { industry: "Creative and design", level: "Senior", ats: false, pair: "letter-sidebar" },
    theme: theme("#1d3f5e", "#c9d6e2", "#b3552f", "#26323d", "Montserrat", "Inter"),
    header: { left: 290, right: 52, top: 56, name: heading(38, { spacing: -15 }), headline: headline(16, 5), below: 32 },
    main: { left: 290, right: 52, look: { title: { size: 18 } } },
    side: {
      left: 32, width: 192, top: 60, first: true, contact: true, takes: ["skills", "languages", "certificates", "awards"], panel: { color: "#eef3f7", width: 254 },
      look: { rule: "secondary", title: { size: 15.5 }, details: { size: 13 } },
    },
  },
  {
    id: "cv-portrait", name: "Portrait panel", size: a4, tags: ["cv", "resume", "photo", "two columns"], family: "Two columns",
    info: { industry: "Sales and marketing", level: "Mid-career", ats: false, pair: "letter-portrait" },
    theme: theme("#23483f", "#9fc0b0", "#d98a4e", "#26332f", serif, "DM Sans"),
    header: { left: 300, right: 54, top: 60, name: { size: 46, font: "heading", color: "primary", line: 1.05 }, headline: headline(17, 4, "#a85a22"), below: 32 },
    main: { left: 300, right: 54, look: { title: { size: 23, weight: "400" } } },
    side: {
      left: 34, width: 196, top: 54, first: true, contact: true, takes: ["skills", "languages", "certificates", "awards"], panel: { color: "primary", width: 262 },
      photo: { left: 51, top: 54, size: 160, circle: true, gap: 36 },
      look: { title: { size: 19, weight: "400", color: "background" }, details: { size: 13.5, color: "background" }, job: { color: "background" }, dates: { color: "background" } },
    },
  },
  column({
    id: "cv-minimal", name: "Plain and clear", size: a4, tags: ["minimal", "ats", "black"],
    info: { industry: "Finance", level: "Mid-career", ats: true, pair: "letter-minimal" },
    theme: theme("#111111", "#c8c8c8", "#555555", "#222222", "Inter", "Inter"),
    edge: 64, top: 58, called: heading(32, { spacing: -20 }), does: headline(15, 5), reach: contact(13.5, 8, { mark: "|" }),
    look: { upper: true, title: { size: 13.5, spacing: 90 }, gap: 34 },
  }),
  column({
    id: "cv-executive", name: "Executive", size: letter, tags: ["letter size", "leadership", "formal"],
    info: { industry: "Operations", level: "Executive", ats: true, pair: "letter-executive" },
    theme: theme("#1c2a44", "#a9b4c6", "#8d6a2f", "#2a3140", "Playfair Display", "Lora"), bar: 10,
    edge: 66, top: 46, center: true, called: heading(40), does: headline(16, 6), reach: contact(13.5, 7, { line: 1.4 }),
    look: { gap: 24, details: { line: 1.4 } },
  }),
  {
    id: "cv-first-job", name: "First job", size: letter, tags: ["cv", "resume", "letter size", "student", "graduate"], family: "Colored header",
    info: { industry: "Technology", level: "Student and graduate", ats: false, pair: "letter-first-job" },
    theme: theme("#0c5a5e", "#a9d3c9", "#c4592b", "#1f3536", "Space Grotesk", "DM Sans"),
    header: {
      left: 60, right: 336, top: 34, name: heading(42), headline: headline(17, 6), panel: { color: "#e6f3ef", under: 40 },
      contact: { size: 13.5, line: 1.45, gap: 6, stack: { right: 60, width: 236, top: 44 } }, below: 30,
    },
    main: { left: 60, right: 60, look: { gap: 24, details: { line: 1.4 } } },
  },
  {
    id: "cv-creative", name: "Bold header", size: a4, tags: ["cv", "resume", "creative", "photo", "color"], family: "Two columns",
    info: { industry: "Creative and design", level: "Mid-career", ats: false, pair: "letter-creative" },
    theme: theme("#b5362a", "#f1b7a6", "#1d3f5e", "#2b1d1a", "Montserrat", "DM Sans"),
    header: {
      left: 56, right: 228, top: 46, name: heading(46, { color: "background", line: 1.05, spacing: -25 }), headline: headline(18, 6, "background"),
      contact: contact(13.5, 19, { color: "background" }), panel: { color: "primary", under: 46 }, photo: { right: 60, top: 34, size: 138, round: 20 }, below: 34,
    },
    main: { left: 56, right: 308, look: {} },
    side: { right: 56, width: 212, takes: ["skills", "languages", "certificates", "awards"], look: { title: { size: 17 }, details: { size: 13.5 } } },
  },
  {
    id: "cv-tech", name: "Engineer", size: a4, tags: ["cv", "resume", "tech", "developer", "two columns"], family: "Two columns",
    info: { industry: "Technology", level: "Senior", ats: false, pair: "letter-tech" },
    theme: theme("#2433b8", "#c5cbf5", "#b8452a", "#1b2140", "Space Grotesk", "Inter"),
    header: {
      left: 54, right: 294, top: 50, name: heading(40, { spacing: -20 }), headline: headline(17, 2),
      contact: { size: 13.5, line: 1.45, gap: 5, stack: { right: 54, width: 220, top: 56 } }, rule: { gap: 16, thickness: 3 }, below: 25,
    },
    main: { left: 54, right: 300, look: { rule: null, details: { size: 13.5 } } },
    side: { right: 54, width: 206, takes: ["profile", "skills", "languages", "certificates", "awards"], look: { rule: null, title: { size: 17 }, details: { size: 13.5 } } },
  },
  column({
    id: "cv-academic", name: "Academic", size: a4, tags: ["research", "teaching", "publications"],
    info: { industry: "Education and research", level: "Mid-career", ats: false, pair: "letter-academic" },
    theme: theme("#4a2f3f", "#cdbcc5", "#7a4b2a", "#33282e", "Lora", "Lora"),
    edge: 70, top: 54, called: heading(34, { line: 1.15 }), does: headline(16, 3), reach: contact(13.5, 8),
    look: { title: { size: 17 }, details: { size: 13.5 }, gap: 24 },
  }),
  column({
    id: "cv-graduate", name: "Graduate", size: letter, tags: ["graduate", "student", "internship", "letter size"],
    info: { industry: "Business and consulting", level: "Student and graduate", ats: true, pair: "letter-graduate" },
    theme: theme("#22404f", "#b7c8d1", "#9a4d1f", "#1f2b31", "Montserrat", "Inter"),
    edge: 60, top: 50, called: heading(36, { spacing: -15 }), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 26, title: { size: 17 }, details: { size: 13.5 } },
  }),
  column({
    id: "cv-software", name: "Software engineer", size: a4, tags: ["developer", "engineer", "backend"],
    info: { industry: "Technology", level: "Senior", ats: true, pair: "letter-software" },
    theme: theme("#163a5f", "#c3d0dc", "#0f766e", "#1c2530", "Inter", "Inter"),
    edge: 60, top: 54, called: heading(36, { spacing: -20 }), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 28, title: { size: 17 }, details: { size: 13.5 } },
  }),
  column({
    id: "cv-nurse", name: "Nurse", size: a4, tags: ["nurse", "nhs", "clinical", "hospital"],
    info: { industry: "Healthcare", level: "Mid-career", ats: true, pair: "letter-nurse" },
    theme: theme("#0f5c6e", "#b5d6dc", "#b2475d", "#1d3036", "DM Sans", "DM Sans"),
    edge: 60, top: 54, called: heading(38, { spacing: -15 }), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 28, title: { size: 18 }, details: { size: 13.5 } },
  }),
  column({
    id: "cv-legal", name: "Solicitor", size: a4, tags: ["lawyer", "solicitor", "attorney", "formal"],
    info: { industry: "Legal", level: "Senior", ats: true, pair: "letter-legal" },
    theme: theme("#1b2a41", "#b8c0cc", "#7d2e2e", "#262a31", "Playfair Display", "Lora"),
    edge: 66, top: 54, called: heading(36), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 26, title: { size: 18 }, details: { size: 13.5, line: 1.45 } },
  }),
  column({
    id: "cv-sales", name: "Sales", size: letter, tags: ["sales", "account executive", "letter size"],
    info: { industry: "Sales and marketing", level: "Mid-career", ats: true, pair: "letter-sales" },
    theme: theme("#7a1f3d", "#e2bccb", "#1f5f7a", "#2a1f24", "Montserrat", "Inter"), bar: 8,
    edge: 60, top: 46, called: heading(38, { spacing: -20 }), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } },
  }),
  column({
    id: "cv-finance-director", name: "Finance director", size: letter, tags: ["cfo", "finance", "board", "letter size"],
    info: { industry: "Finance", level: "Executive", ats: true, pair: "letter-finance-director" },
    theme: theme("#0f2d3c", "#a7b8c2", "#8a6d3b", "#1f2a30", "Playfair Display", "Inter"), bar: 10,
    edge: 66, top: 44, center: true, called: heading(38), does: headline(16, 7), reach: contact(13.5, 7, { line: 1.4 }), below: 24,
    look: { gap: 22, title: { size: 17 }, details: { size: 13.5, line: 1.4 } },
  }),
  column({
    id: "cv-career-change", name: "Career change", size: a4, tags: ["career change", "transferable skills", "teacher"],
    info: { industry: "Education and research", level: "Career change", ats: true, pair: "letter-career-change" },
    theme: theme("#3d3a8c", "#cfcdea", "#b4531f", "#25243a", "Space Grotesk", "DM Sans"),
    edge: 60, top: 52, called: heading(38, { spacing: -20 }), does: headline(16, 4), reach: contact(13.5, 8, { opens: "site" }),
    look: { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } },
  }),
  column({
    id: "cv-engineer", name: "Civil engineer", size: a4, tags: ["engineer", "chartered", "construction"],
    info: { industry: "Engineering", level: "Mid-career", ats: true, pair: "letter-engineer" },
    theme: theme("#264653", "#b9cdd3", "#b45f06", "#1e2a2e", "Oswald", "Inter"),
    edge: 60, top: 54, called: heading(40), does: headline(16, 4), reach: contact(13.5, 8),
    look: { gap: 28, upper: true, title: { size: 17, weight: "400", spacing: 40 }, details: { size: 13.5 } },
  }),
  column({
    id: "cv-project-manager", name: "Project manager", size: letter, tags: ["project manager", "pmp", "delivery", "letter size"],
    info: { industry: "Operations", level: "Senior", ats: true, pair: "letter-project-manager" },
    theme: theme("#2f3e46", "#c4cdd1", "#b23a48", "#222b30", "Inter", "Inter"),
    edge: 64, top: 52, called: heading(34, { spacing: -20 }), does: headline(15, 5), reach: contact(13.5, 8, { mark: "|" }),
    look: { upper: true, gap: 26, title: { size: 13.5, spacing: 90 }, details: { size: 13.5, line: 1.45 } },
  }),
  column({
    id: "cv-teacher", name: "Teacher", size: a4, tags: ["teacher", "school", "primary"],
    info: { industry: "Education and research", level: "Mid-career", ats: true, pair: "letter-teacher" },
    theme: theme("#2d6a4f", "#bcd9c8", "#9c4a1a", "#1f2e27", serif, "DM Sans"),
    edge: 62, top: 56, called: { size: 44, font: "heading", color: "primary", line: 1.05 }, does: headline(17, 4), reach: contact(14, 10),
    look: { gap: 30, title: { size: 21, weight: "400" }, details: { size: 14 } },
  }),
  column({
    id: "cv-hospitality", name: "Restaurant manager", size: letter, tags: ["hospitality", "restaurant", "hotel", "letter size"], family: "Colored header",
    info: { industry: "Hospitality", level: "Mid-career", ats: true, pair: "letter-hospitality" },
    theme: theme("#8c2f39", "#e6c2c6", "#2f5d50", "#2b2123", serif, "DM Sans"),
    edge: 60, top: 34, band: { color: "#f7ecec", under: 20 }, called: { size: 42, font: "heading", color: "primary", line: 1.05 },
    does: headline(17, 4), reach: contact(13.5, 8), below: 30,
    look: { gap: 24, inline: true, title: { size: 20, weight: "400" }, details: { size: 13.5, line: 1.45 } },
  }),
  {
    id: "cv-consultant", name: "Consultant", size: a4, tags: ["cv", "resume", "consulting", "strategy", "two columns"], family: "Two columns",
    info: { industry: "Business and consulting", level: "Senior", ats: false, pair: "letter-consultant" },
    theme: theme("#14213d", "#d6dbe5", "#b7791f", "#1d2433", "Montserrat", "Inter"),
    header: {
      left: 56, right: 298, top: 42, name: heading(40, { color: "background", spacing: -20 }), headline: headline(17, 6, "#e9c46a"),
      panel: { color: "primary", under: 36 }, below: 34,
    },
    main: { left: 56, right: 308, look: { title: { size: 18 }, details: { size: 13.5 } } },
    side: {
      right: 36, width: 210, contact: true, takes: ["skills", "languages", "certificates", "awards"], panel: { color: "#eef1f6", width: 274 },
      look: { title: { size: 15.5 }, details: { size: 13 } },
    },
  },
  {
    id: "cv-data", name: "Data analyst", size: a4, tags: ["cv", "resume", "data", "analyst", "two columns"], family: "Two columns",
    info: { industry: "Technology", level: "Mid-career", ats: false, pair: "letter-data" },
    theme: theme("#3a2f8f", "#cbc6ee", "#c0394f", "#1e1b2e", "Space Grotesk", "Inter"),
    header: {
      left: 48, right: 226, top: 40, name: heading(42, { color: "background", spacing: -25 }), headline: headline(18, 8, "#d9d4ff"),
      contact: contact(13.5, 9, { color: "background", right: 146 }), panel: { color: "primary", under: 28 }, below: 34,
    },
    main: { left: 282, right: 50, look: { title: { size: 18 }, details: { size: 13.5 } } },
    side: { left: 48, width: 196, first: true, takes: ["skills", "languages", "certificates", "awards"], look: { title: { size: 16 }, details: { size: 13 } } },
  },

  // Drawn only on CV pages, so they can be longer than one page. They have no matching letter yet.
  column({
    id: "cv-margin", name: "Side headings", size: a4, tags: ["modern", "side headings"], family: "Side headings",
    info: { industry: "Business and consulting", level: "Mid-career", ats: false },
    theme: theme("#1f4e5f", "#c5d5da", "#8f4a22", "#232c30", "Montserrat", "Inter"),
    edge: 60, top: 56, called: heading(36, { spacing: -20 }), does: headline(16, 4), reach: contact(13.5, 8), below: 30,
    look: { aside: 150, gap: 24, title: { size: 14.5 }, details: { size: 13.5 } },
  }),
  column({
    id: "cv-timeline", name: "Dates first", size: a4, tags: ["timeline", "chronological", "dates"], family: "Side headings",
    info: { industry: "Engineering", level: "Mid-career", ats: false },
    theme: theme("#7a2e2e", "#e0c9c4", "#3f5a4a", "#2c2524", serif, "DM Sans"),
    edge: 60, top: 54, called: { size: 44, font: "heading", color: "primary", line: 1.05 }, does: headline(17, 4), reach: contact(13.5, 10), below: 30,
    look: { gutter: 138, gap: 28, title: { size: 21, weight: "400" }, details: { size: 13.5 }, dates: { color: "accent", weight: "700" } },
  }),
  {
    id: "cv-rail", name: "Right panel", size: a4, tags: ["cv", "resume", "photo", "two columns", "modern"], family: "Two columns",
    info: { industry: "Hospitality", level: "Mid-career", ats: false },
    theme: theme("#2f4a36", "#c3cfb6", "#8a5116", "#262e27", "Lora", "DM Sans"),
    header: { left: 56, right: 306, top: 58, name: heading(40), headline: headline(17, 4), below: 30 },
    main: { left: 56, right: 306, look: { title: { size: 18 }, details: { size: 13.5 }, gap: 28 } },
    side: {
      right: 34, width: 204, top: 58, contact: true, takes: ["skills", "languages", "certificates", "awards"], panel: { color: "#eff3ea", width: 272 },
      photo: { right: 34, top: 58, size: 204, round: 14, gap: 30 }, look: { title: { size: 16 }, details: { size: 13 } },
    },
  },
  {
    id: "cv-photo", name: "Photo and one column", size: a4, tags: ["cv", "resume", "photo", "one column", "europe"], family: "One column",
    info: { industry: "Healthcare", level: "Mid-career", ats: false },
    theme: theme("#28456b", "#c4d0df", "#8c4a2f", "#232a35", "Montserrat", "DM Sans"),
    header: {
      left: 212, right: 60, top: 66, name: heading(36, { spacing: -15 }), headline: headline(17, 5), contact: contact(13.5, 10),
      photo: { left: 60, top: 54, size: 128, round: 12 }, below: 32,
    },
    main: { left: 60, right: 60, look: { gap: 28, title: { size: 18 }, details: { size: 13.5 } } },
  },
  column({
    id: "cv-senior", name: "Two-page senior", size: a4, tags: ["two pages", "leadership", "executive", "long"], family: "Side headings",
    info: { industry: "Operations", level: "Executive", ats: false },
    theme: theme("#22304a", "#bcc5d3", "#7f5a24", "#282d38", "Playfair Display", "Lora"), bar: 10,
    edge: 64, top: 52, called: heading(42), does: headline(17, 5), reach: contact(13.5, 9), below: 34,
    look: { aside: 148, gap: 30, title: { size: 17 }, details: { size: 14 } },
  }),
  column({
    id: "cv-scholar", name: "Full academic", size: a4, tags: ["two pages", "research", "publications", "teaching", "long"], family: "Side headings",
    info: { industry: "Education and research", level: "Senior", ats: false },
    theme: theme("#23395b", "#c2cad6", "#6d4c2f", "#272b33", "Lora", "Lora"),
    edge: 64, top: 54, called: heading(34, { line: 1.15 }), does: headline(16, 3), reach: contact(13.5, 8), below: 26,
    look: { gutter: 132, gap: 26, title: { size: 17 }, details: { size: 13.5 } },
  }),
];

const byId = new Map(cvDesigns.map((design) => [design.id, design]));
/** A template that is no longer here, or comes from a newer version, is drawn as the first one. */
export const cvDesign = (id: string) => byId.get(id) ?? cvDesigns[0];
export const showsPhoto = ({ header, side }: CvDesign) => !!(header.photo ?? side?.photo);

/** Text on paper stays at least this big: 9 points. */
const READABLE = 12;
/** Settings that make a CV shorter, a little at a time: tighter spacing, then smaller text, then narrow margins. */
export function tighter(look: CvLook, design = cvDesign(look.template)): CvLook[] {
  const sizes = [design.main.look, design.side?.look].flatMap((column) => column ? [column.details?.size ?? 14, column.dates?.size ?? 13.5] : []);
  const least = Math.min(look.size, Math.max(sizeRange.least, READABLE / Math.min(...sizes, design.header.contact?.size ?? 14)));
  const between = (from: number, to: number, share: number) => Math.round((from + (Math.min(from, to) - from) * share) * 100) / 100;
  const part = (index: number) => (index + 1) / 6, six = [0, 1, 2, 3, 4, 5], small = Math.ceil(least * 100) / 100;
  const close = between(look.spacing, 0.8, 1);
  return [
    look,
    ...six.map((index) => ({ ...look, spacing: between(look.spacing, 0.8, part(index)) })),
    ...six.map((index) => ({ ...look, spacing: close, size: between(look.size, small, part(index)) })),
    ...six.map((index) => ({ ...look, margin: "narrow" as const, size: between(look.size, small, 1), spacing: between(close, spacingRange.least, part(index)) })),
  ];
}
