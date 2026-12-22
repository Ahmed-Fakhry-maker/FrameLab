import { bodyText, contacts, entryDates, entryTitle, sectionTitle } from "../../src/cv.ts";
import type { Body, Cv, Entry } from "../../src/cv.ts";
import { sampleCv } from "../../src/cvSamples.ts";
import type { Definition, Paint, Studio, TextStyle, Theme } from "./dsl.ts";

// CVs at printed size, 96 pixels per inch. Layer names match the parts in
// src/blocks.ts, so blocks added later copy the template's own style. The words are
// in src/cvSamples.ts, and only the layout is here. Every CV has
// a matching cover letter in letters.ts. Templates marked `ats` must pass the
// applicant tracking checks in scripts/check-templates.mjs.
export const a4 = { width: 794, height: 1123 }, letter = { width: 816, height: 1056 };
export const theme = (primary: string, secondary: string, accent: string, text: string, heading: string, body: string): Theme =>
  ({ primary, secondary, accent, background: "#ffffff", text, heading, body });

type Look = {
  title?: Partial<TextStyle>; details?: Partial<TextStyle>; job?: Partial<TextStyle>; dates?: Partial<TextStyle>;
  /** Line under section titles, or null for none. */
  rule?: Paint | null; gap?: number; upper?: boolean; /** Languages on one line. */ inline?: boolean;
};
/** Email, phone, and the rest on one line. */
const contactLine = ({ person }: Cv, mark = "·") => contacts(person).map(({ text }) => text).join(`   ${mark}   `);
/** How a layer shows a list, or a link when that is all it says. */
const lookOf = ({ list, lines }: Body): Partial<TextStyle> => {
  const link = lines.length === 1 && lines[0].length === 1 ? lines[0][0].link : undefined;
  return { ...(list ? { list } : {}), ...(link ? { link } : {}) };
};

/** Writes one column from top to bottom, using the real height of every text. */
export class Column {
  private at = 0;
  private s: Studio;
  private x: number;
  private width: number;
  private look: Look;
  constructor(s: Studio, x: number, y: number, width: number, look: Look = {}) {
    this.s = s; this.x = x; this.y = y; this.width = width; this.look = look;
  }
  get y() { return this.at; }
  /** Whole pixels keep small text and thin lines crisp. */
  set y(value: number) { this.at = Math.ceil(value - 0.01); }
  text(value: string, name: string, style: TextStyle, gap = 0) {
    this.y += gap;
    this.y += this.s.text(value, this.x, this.y, this.width, { ...style, name }).height;
    return this;
  }
  title(value: string, first = false) {
    const { title, rule = "secondary", gap = 32, upper } = this.look;
    this.text(upper ? value.toUpperCase() : value, "Section title",
      { size: 19, font: "heading", weight: "700", color: "primary", line: 1.2, ...title }, first ? 0 : gap);
    if (rule) { this.s.rule(this.x, this.y + 5, this.width, rule); this.y += 6; }
    return this;
  }
  details(value: string, style: Partial<TextStyle> = {}, gap = 11) {
    return this.text(value, "Details", { size: 14, line: 1.5, ...this.look.details, ...style }, gap);
  }
  private entries(list: Entry[]) {
    for (const [index, entry] of list.entries()) {
      this.y += index ? 20 : 13;
      const job = { size: 15, weight: "700" as const, line: 1.3, ...this.look.job, name: "Job title" };
      const when = { size: 13.5, line: 1.45, ...this.look.dates, name: "Dates" };
      const beside = this.width >= 360, dates = entryDates(entry);
      if (beside) this.s.text(dates, this.x + this.width - 130, this.y, 130, { align: "right", ...when });
      this.y += this.s.text(entryTitle(entry), this.x, this.y, this.width - (beside ? 142 : 0), job).height;
      if (!beside) this.y += 2 + this.s.text(dates, this.x, this.y + 2, this.width, when).height;
      if (entry.text) this.details(bodyText(entry.text), lookOf(entry.text), 6);
    }
    return this;
  }
  /** Draws one section of a CV, by its ID. */
  section(cv: Cv, id: string, first = false) {
    const section = cv.sections.find((item) => item.id === id);
    if (!section) throw new Error(`${cv.sample} has no section called ${id}`);
    this.title(sectionTitle(section), first);
    if (section.text) this.details(bodyText(section.text), lookOf(section.text));
    if (section.kind === "languages")
      return this.details((section.entries ?? []).map(({ title, level }) => `${title}: ${level}`).join(this.look.inline ? ", " : "\n"));
    return this.entries(section.entries ?? []);
  }
  /** Contact details one under another, for a sidebar. */
  contact({ person }: Cv) {
    this.title("Contact", true);
    contacts(person).forEach(({ text, link }, index) => this.details(text, link ? { link } : {}, index ? 3 : 11));
    return this;
  }
}

/** Drawn with any CV. Until the editor lays CVs out itself, that is always the template's own sample. */
type CvTemplate = Omit<Definition, "draw"> & { draw: (studio: Studio, cv: Cv) => void };
const templates: CvTemplate[] = [
  {
    id: "cv-classic", name: "Classic", size: a4, tags: ["cv", "resume", "simple", "one column"],
    cv: { industry: "Operations", level: "Mid-career", ats: true, pair: "cv-letter" },
    theme: theme("#1f3a2e", "#b9c6aa", "#7a5a34", "#2b332e", "Lora", "DM Sans"),
    draw(s, cv) {
      new Column(s, 60, 52, 674)
        .text(cv.person.name, "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text(cv.person.headline, "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 14, line: 1.45, link: cv.person.email }, 10)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "skills")
        .section(cv, "languages");
    },
  },
  {
    id: "cv-sidebar", name: "Quiet sidebar", size: a4, tags: ["cv", "resume", "modern", "two columns"],
    cv: { industry: "Creative and design", level: "Senior", ats: false, pair: "letter-sidebar" },
    theme: theme("#1d3f5e", "#c9d6e2", "#b3552f", "#26323d", "Montserrat", "Inter"),
    draw(s, cv) {
      s.box(0, 0, 254, a4.height, "#eef3f7", { name: "Sidebar panel" });
      new Column(s, 32, 60, 192, { rule: "secondary", title: { size: 15.5 }, details: { size: 13 } })
        .contact(cv)
        .section(cv, "skills")
        .section(cv, "languages")
        .section(cv, "certificates");
      new Column(s, 290, 56, 452, { title: { size: 18 } })
        .text(cv.person.name, "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 5)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education");
    },
  },
  {
    id: "cv-portrait", name: "Portrait panel", size: a4, tags: ["cv", "resume", "photo", "two columns"],
    cv: { industry: "Sales and marketing", level: "Mid-career", ats: false, pair: "letter-portrait" },
    theme: theme("#23483f", "#9fc0b0", "#d98a4e", "#26332f", "DM Serif Display", "DM Sans"),
    draw(s, cv) {
      s.box(0, 0, 262, a4.height, "primary", { name: "Sidebar panel" });
      s.image("portrait-sage", 51, 54, 160, 160, { circle: true, name: "Photo" });
      const light = { color: "background" as const };
      new Column(s, 34, 250, 196, { title: { size: 19, weight: "400", ...light }, details: { size: 13.5, ...light } })
        .contact(cv)
        .section(cv, "skills")
        .section(cv, "languages")
        .section(cv, "interests");
      new Column(s, 300, 60, 440, { title: { size: 23, weight: "400" } })
        .text(cv.person.name, "Name", { size: 46, font: "heading", color: "primary", line: 1.05 })
        .text(cv.person.headline, "Headline", { size: 17, color: "#a85a22", line: 1.25 }, 4)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education");
    },
  },
  {
    id: "cv-minimal", name: "Plain and clear", size: a4, tags: ["cv", "resume", "minimal", "ats", "black"],
    cv: { industry: "Finance", level: "Mid-career", ats: true, pair: "letter-minimal" },
    theme: theme("#111111", "#c8c8c8", "#555555", "#222222", "Inter", "Inter"),
    draw(s, cv) {
      new Column(s, 64, 58, 666, { upper: true, title: { size: 13.5, spacing: 90 }, gap: 34 })
        .text(cv.person.name, "Name", { size: 32, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 15, color: "accent", line: 1.25 }, 5)
        .text(contactLine(cv, "|"), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "skills")
        .section(cv, "volunteering");
    },
  },
  {
    id: "cv-executive", name: "Executive", size: letter, tags: ["cv", "resume", "letter size", "leadership", "formal"],
    cv: { industry: "Operations", level: "Executive", ats: true, pair: "letter-executive" },
    theme: theme("#1c2a44", "#a9b4c6", "#8d6a2f", "#2a3140", "Playfair Display", "Lora"),
    draw(s, cv) {
      s.box(0, 0, letter.width, 10, "primary", { name: "Top bar" });
      s.text(cv.person.name, 66, 46, 684, { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1, align: "center", name: "Name" });
      s.text(cv.person.headline, 66, 98, 684, { size: 16, color: "accent", line: 1.25, align: "center", name: "Headline" });
      s.text(contactLine(cv), 66, 124, 684, { size: 13.5, line: 1.4, align: "center", name: "Contact", link: cv.person.email });
      new Column(s, 66, 164, 684, { gap: 24, details: { line: 1.4 } })
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "board-roles")
        .section(cv, "awards");
    },
  },
  {
    id: "cv-first-job", name: "First job", size: letter, tags: ["cv", "resume", "letter size", "student", "graduate"],
    cv: { industry: "Technology", level: "Student and graduate", ats: false, pair: "letter-first-job" },
    theme: theme("#0c5a5e", "#a9d3c9", "#c4592b", "#1f3536", "Space Grotesk", "DM Sans"),
    draw(s, cv) {
      s.box(0, 0, letter.width, 148, "#e6f3ef", { name: "Header panel" });
      s.text(cv.person.name, 60, 34, 420, { size: 42, font: "heading", weight: "700", color: "primary", line: 1.1, name: "Name" });
      s.text(cv.person.headline, 60, 88, 420, { size: 17, color: "accent", line: 1.25, name: "Headline" });
      contacts(cv.person).forEach(({ text, link }, index) => s.text(text, 520, 44 + index * 22, 236, { size: 13.5, line: 1.45, align: "right", name: "Contact", link }));
      new Column(s, 60, 178, 696, { gap: 24, details: { line: 1.4 } })
        .section(cv, "profile", true)
        .section(cv, "projects")
        .section(cv, "education")
        .section(cv, "experience")
        .section(cv, "skills")
        .section(cv, "languages");
    },
  },
  {
    id: "cv-creative", name: "Bold header", size: a4, tags: ["cv", "resume", "creative", "photo", "color"],
    cv: { industry: "Creative and design", level: "Mid-career", ats: false, pair: "letter-creative" },
    theme: theme("#b5362a", "#f1b7a6", "#1d3f5e", "#2b1d1a", "Montserrat", "DM Sans"),
    draw(s, cv) {
      s.box(0, 0, a4.width, 206, "primary", { name: "Header panel" });
      s.image("portrait-amber", 596, 34, 138, 138, { round: 20, name: "Photo" });
      s.text(cv.person.name, 56, 46, 510, { size: 46, font: "heading", weight: "700", color: "background", line: 1.05, spacing: -25, name: "Name" });
      s.text(cv.person.headline, 56, 104, 510, { size: 18, color: "background", line: 1.25, name: "Headline" });
      s.text(contactLine(cv), 56, 144, 510, { size: 13.5, color: "background", line: 1.45, name: "Contact", link: cv.person.email });
      new Column(s, 56, 240, 430)
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "education");
      new Column(s, 526, 240, 212, { title: { size: 17 }, details: { size: 13.5 } })
        .section(cv, "skills", true)
        .section(cv, "tools")
        .section(cv, "awards")
        .section(cv, "portfolio");
    },
  },
  {
    id: "cv-tech", name: "Engineer", size: a4, tags: ["cv", "resume", "tech", "developer", "two columns"],
    cv: { industry: "Technology", level: "Senior", ats: false, pair: "letter-tech" },
    theme: theme("#2433b8", "#c5cbf5", "#b8452a", "#1b2140", "Space Grotesk", "Inter"),
    draw(s, cv) {
      new Column(s, 54, 50, 446)
        .text(cv.person.name, "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 17, color: "accent", line: 1.25 }, 2);
      contacts(cv.person).forEach(({ text, link }, index) => s.text(text, 520, 56 + index * 21, 220, { size: 13.5, line: 1.45, align: "right", name: "Contact", link }));
      s.rule(54, 134, 686, "primary", 3);
      new Column(s, 54, 162, 440, { rule: null, details: { size: 13.5 } })
        .section(cv, "experience", true)
        .section(cv, "projects")
        .section(cv, "education");
      new Column(s, 534, 162, 206, { rule: null, title: { size: 17 }, details: { size: 13.5 } })
        .section(cv, "profile", true)
        .section(cv, "skills")
        .section(cv, "talks")
        .section(cv, "languages");
    },
  },
  {
    id: "cv-academic", name: "Academic", size: a4, tags: ["cv", "resume", "research", "teaching", "publications"],
    cv: { industry: "Education and research", level: "Mid-career", ats: false, pair: "letter-academic" },
    theme: theme("#4a2f3f", "#cdbcc5", "#7a4b2a", "#33282e", "Lora", "Lora"),
    draw(s, cv) {
      new Column(s, 70, 54, 654, { title: { size: 17 }, details: { size: 13.5 }, gap: 24 })
        .text(cv.person.name, "Name", { size: 34, font: "heading", weight: "700", color: "primary", line: 1.15 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 3)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "research-interests")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "publications")
        .section(cv, "grants-and-service")
        .section(cv, "languages");
    },
  },
  // Applicant tracking friendly: one column, no pictures, standard section titles.
  {
    id: "cv-graduate", name: "Graduate", size: letter, tags: ["cv", "resume", "graduate", "student", "internship", "letter size"],
    cv: { industry: "Business and consulting", level: "Student and graduate", ats: true, pair: "letter-graduate" },
    theme: theme("#22404f", "#b7c8d1", "#9a4d1f", "#1f2b31", "Montserrat", "Inter"),
    draw(s, cv) {
      new Column(s, 60, 50, 696, { gap: 26, title: { size: 17 }, details: { size: 13.5 } })
        .text(cv.person.name, "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "education")
        .section(cv, "experience")
        .section(cv, "projects")
        .section(cv, "skills")
        .section(cv, "volunteering");
    },
  },
  {
    id: "cv-software", name: "Software engineer", size: a4, tags: ["cv", "resume", "developer", "engineer", "backend"],
    cv: { industry: "Technology", level: "Senior", ats: true, pair: "letter-software" },
    theme: theme("#163a5f", "#c3d0dc", "#0f766e", "#1c2530", "Inter", "Inter"),
    draw(s, cv) {
      new Column(s, 60, 54, 674, { gap: 28, title: { size: 17 }, details: { size: 13.5 } })
        .text(cv.person.name, "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "skills")
        .section(cv, "education")
        .section(cv, "certificates");
    },
  },
  {
    id: "cv-nurse", name: "Nurse", size: a4, tags: ["cv", "resume", "nurse", "nhs", "clinical", "hospital"],
    cv: { industry: "Healthcare", level: "Mid-career", ats: true, pair: "letter-nurse" },
    theme: theme("#0f5c6e", "#b5d6dc", "#b2475d", "#1d3036", "DM Sans", "DM Sans"),
    draw(s, cv) {
      new Column(s, 60, 54, 674, { gap: 28, title: { size: 18 }, details: { size: 13.5 } })
        .text(cv.person.name, "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "certificates")
        .section(cv, "education")
        .section(cv, "skills");
    },
  },
  {
    id: "cv-legal", name: "Solicitor", size: a4, tags: ["cv", "resume", "lawyer", "solicitor", "attorney", "formal"],
    cv: { industry: "Legal", level: "Senior", ats: true, pair: "letter-legal" },
    theme: theme("#1b2a41", "#b8c0cc", "#7d2e2e", "#262a31", "Playfair Display", "Lora"),
    draw(s, cv) {
      new Column(s, 66, 54, 662, { gap: 26, title: { size: 18 }, details: { size: 13.5, line: 1.45 } })
        .text(cv.person.name, "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "certificates")
        .section(cv, "education")
        .section(cv, "skills");
    },
  },
  {
    id: "cv-sales", name: "Sales", size: letter, tags: ["cv", "resume", "sales", "account executive", "letter size"],
    cv: { industry: "Sales and marketing", level: "Mid-career", ats: true, pair: "letter-sales" },
    theme: theme("#7a1f3d", "#e2bccb", "#1f5f7a", "#2a1f24", "Montserrat", "Inter"),
    draw(s, cv) {
      s.box(0, 0, letter.width, 8, "primary", { name: "Top bar" });
      new Column(s, 60, 46, 696, { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } })
        .text(cv.person.name, "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "achievements")
        .section(cv, "skills")
        .section(cv, "education");
    },
  },
  {
    id: "cv-finance-director", name: "Finance director", size: letter, tags: ["cv", "resume", "cfo", "finance", "board", "letter size"],
    cv: { industry: "Finance", level: "Executive", ats: true, pair: "letter-finance-director" },
    theme: theme("#0f2d3c", "#a7b8c2", "#8a6d3b", "#1f2a30", "Playfair Display", "Inter"),
    draw(s, cv) {
      s.box(0, 0, letter.width, 10, "primary", { name: "Top bar" });
      s.text(cv.person.name, 66, 44, 684, { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, align: "center", name: "Name" });
      s.text(cv.person.headline, 66, 94, 684, { size: 16, color: "accent", line: 1.25, align: "center", name: "Headline" });
      s.text(contactLine(cv), 66, 120, 684, { size: 13.5, line: 1.4, align: "center", name: "Contact", link: cv.person.email });
      new Column(s, 66, 160, 684, { gap: 22, title: { size: 17 }, details: { size: 13.5, line: 1.4 } })
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "board-roles")
        .section(cv, "education")
        .section(cv, "certificates");
    },
  },
  {
    id: "cv-career-change", name: "Career change", size: a4, tags: ["cv", "resume", "career change", "transferable skills", "teacher"],
    cv: { industry: "Education and research", level: "Career change", ats: true, pair: "letter-career-change" },
    theme: theme("#3d3a8c", "#cfcdea", "#b4531f", "#25243a", "Space Grotesk", "DM Sans"),
    draw(s, cv) {
      new Column(s, 60, 52, 674, { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } })
        .text(cv.person.name, "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.links[0].address }, 8)
        .section(cv, "profile")
        .section(cv, "skills")
        .section(cv, "projects")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "certificates");
    },
  },
  {
    id: "cv-engineer", name: "Civil engineer", size: a4, tags: ["cv", "resume", "engineer", "chartered", "construction"],
    cv: { industry: "Engineering", level: "Mid-career", ats: true, pair: "letter-engineer" },
    theme: theme("#264653", "#b9cdd3", "#b45f06", "#1e2a2e", "Oswald", "Inter"),
    draw(s, cv) {
      new Column(s, 60, 54, 674, { gap: 28, upper: true, title: { size: 17, weight: "400", spacing: 40 }, details: { size: 13.5 } })
        .text(cv.person.name, "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text(cv.person.headline, "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "certificates")
        .section(cv, "skills");
    },
  },
  {
    id: "cv-project-manager", name: "Project manager", size: letter, tags: ["cv", "resume", "project manager", "pmp", "delivery", "letter size"],
    cv: { industry: "Operations", level: "Senior", ats: true, pair: "letter-project-manager" },
    theme: theme("#2f3e46", "#c4cdd1", "#b23a48", "#222b30", "Inter", "Inter"),
    draw(s, cv) {
      new Column(s, 64, 52, 688, { upper: true, gap: 26, title: { size: 13.5, spacing: 90 }, details: { size: 13.5, line: 1.45 } })
        .text(cv.person.name, "Name", { size: 34, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text(cv.person.headline, "Headline", { size: 15, color: "accent", line: 1.25 }, 5)
        .text(contactLine(cv, "|"), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "certificates")
        .section(cv, "skills")
        .section(cv, "education");
    },
  },
  {
    id: "cv-teacher", name: "Teacher", size: a4, tags: ["cv", "resume", "teacher", "school", "primary"],
    cv: { industry: "Education and research", level: "Mid-career", ats: true, pair: "letter-teacher" },
    theme: theme("#2d6a4f", "#bcd9c8", "#9c4a1a", "#1f2e27", "DM Serif Display", "DM Sans"),
    draw(s, cv) {
      new Column(s, 62, 56, 670, { gap: 30, title: { size: 21, weight: "400" }, details: { size: 14 } })
        .text(cv.person.name, "Name", { size: 44, font: "heading", color: "primary", line: 1.05 })
        .text(cv.person.headline, "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 14, line: 1.45, link: cv.person.email }, 10)
        .section(cv, "profile")
        .section(cv, "experience")
        .section(cv, "education")
        .section(cv, "skills")
        .section(cv, "certificates");
    },
  },
  {
    id: "cv-hospitality", name: "Restaurant manager", size: letter, tags: ["cv", "resume", "hospitality", "restaurant", "hotel", "letter size"],
    cv: { industry: "Hospitality", level: "Mid-career", ats: true, pair: "letter-hospitality" },
    theme: theme("#8c2f39", "#e6c2c6", "#2f5d50", "#2b2123", "DM Serif Display", "DM Sans"),
    draw(s, cv) {
      s.box(0, 0, letter.width, 150, "#f7ecec", { name: "Header panel" });
      new Column(s, 60, 34, 696, { gap: 24, title: { size: 20, weight: "400" }, details: { size: 13.5, line: 1.45 } })
        .text(cv.person.name, "Name", { size: 42, font: "heading", color: "primary", line: 1.05 })
        .text(cv.person.headline, "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text(contactLine(cv), "Contact", { size: 13.5, line: 1.45, link: cv.person.email }, 8);
      new Column(s, 60, 180, 696, { gap: 24, inline: true, title: { size: 20, weight: "400" }, details: { size: 13.5, line: 1.45 } })
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "skills")
        .section(cv, "certificates")
        .section(cv, "education")
        .section(cv, "languages");
    },
  },
  // Designed layouts: two columns and colour panels, for applications read by people.
  {
    id: "cv-consultant", name: "Consultant", size: a4, tags: ["cv", "resume", "consulting", "strategy", "two columns"],
    cv: { industry: "Business and consulting", level: "Senior", ats: false, pair: "letter-consultant" },
    theme: theme("#14213d", "#d6dbe5", "#b7791f", "#1d2433", "Montserrat", "Inter"),
    draw(s, cv) {
      s.box(0, 0, a4.width, 150, "primary", { name: "Header panel" });
      s.box(520, 150, a4.width - 520, a4.height - 150, "#eef1f6", { name: "Sidebar panel" });
      s.text(cv.person.name, 56, 42, 440, { size: 40, font: "heading", weight: "700", color: "background", line: 1.1, spacing: -20, name: "Name" });
      s.text(cv.person.headline, 56, 94, 440, { size: 17, color: "#e9c46a", line: 1.25, name: "Headline" });
      new Column(s, 56, 184, 430, { title: { size: 18 }, details: { size: 13.5 } })
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "education");
      new Column(s, 548, 184, 210, { title: { size: 15.5 }, details: { size: 13 } })
        .contact(cv)
        .section(cv, "skills")
        .section(cv, "industries")
        .section(cv, "languages");
    },
  },
  {
    id: "cv-data", name: "Data analyst", size: a4, tags: ["cv", "resume", "data", "analyst", "two columns"],
    cv: { industry: "Technology", level: "Mid-career", ats: false, pair: "letter-data" },
    theme: theme("#3a2f8f", "#cbc6ee", "#c0394f", "#1e1b2e", "Space Grotesk", "Inter"),
    draw(s, cv) {
      s.box(0, 0, a4.width, 170, "primary", { name: "Header panel" });
      s.text(cv.person.name, 48, 40, 520, { size: 42, font: "heading", weight: "700", color: "background", line: 1.1, spacing: -25, name: "Name" });
      s.text(cv.person.headline, 48, 96, 520, { size: 18, color: "#d9d4ff", line: 1.25, name: "Headline" });
      s.text(contactLine(cv), 48, 126, 600, { size: 13.5, color: "background", line: 1.45, name: "Contact", link: cv.person.email });
      new Column(s, 48, 204, 196, { title: { size: 16 }, details: { size: 13 } })
        .section(cv, "skills", true)
        .section(cv, "tools")
        .section(cv, "languages");
      new Column(s, 282, 204, 462, { title: { size: 18 }, details: { size: 13.5 } })
        .section(cv, "profile", true)
        .section(cv, "experience")
        .section(cv, "projects")
        .section(cv, "education");
    },
  },
];

export const cvs: Definition[] = templates.map((template) => ({ ...template, draw: (s) => template.draw(s, sampleCv(template.id)) }));
