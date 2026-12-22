import type { Definition, Paint, Studio, TextStyle, Theme } from "./dsl.ts";

// CVs at printed size, 96 pixels per inch. Layer names match the parts in
// src/blocks.ts, so blocks added later copy the template's own style. Every CV has
// a matching cover letter in letters.ts. Templates marked `ats` must pass the
// applicant tracking checks in scripts/check-templates.mjs.
export const a4 = { width: 794, height: 1123 }, letter = { width: 816, height: 1056 };
export const theme = (primary: string, secondary: string, accent: string, text: string, heading: string, body: string): Theme =>
  ({ primary, secondary, accent, background: "#ffffff", text, heading, body });

type Look = {
  title?: Partial<TextStyle>; details?: Partial<TextStyle>; job?: Partial<TextStyle>; dates?: Partial<TextStyle>;
  /** Line under section titles, or null for none. */
  rule?: Paint | null; gap?: number; upper?: boolean;
};
export type Job = [title: string, dates: string, points: string];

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
  jobs(list: Job[]) {
    for (const [index, [title, dates, points]] of list.entries()) {
      this.y += index ? 20 : 13;
      const job = { size: 15, weight: "700" as const, line: 1.3, ...this.look.job, name: "Job title" };
      const when = { size: 13.5, line: 1.45, ...this.look.dates, name: "Dates" };
      const beside = this.width >= 360;
      if (beside) this.s.text(dates, this.x + this.width - 130, this.y, 130, { align: "right", ...when });
      this.y += this.s.text(title, this.x, this.y, this.width - (beside ? 142 : 0), job).height;
      if (!beside) this.y += 2 + this.s.text(dates, this.x, this.y + 2, this.width, when).height;
      this.details(points, points.includes("\n") ? { list: "bullet" } : {}, 6);
    }
    return this;
  }
}

export const cvs: Definition[] = [
  {
    id: "cv-classic", name: "Classic", size: a4, tags: ["cv", "resume", "simple", "one column"],
    cv: { industry: "Operations", level: "Mid-career", ats: true, pair: "cv-letter" },
    theme: theme("#1f3a2e", "#b9c6aa", "#7a5a34", "#2b332e", "Lora", "DM Sans"),
    draw(s) {
      new Column(s, 60, 52, 674)
        .text("Maya Holloway", "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text("Operations manager", "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text("maya@holloway.example   ·   020 5550 0131   ·   Leeds, UK", "Contact", { size: 14, line: 1.45, link: "maya@holloway.example" }, 10)
        .title("Profile")
        .details("Operations manager with nine years in food and retail logistics. I simplify how teams plan their week, and I am looking for a regional role with a company that is growing carefully.")
        .title("Experience")
        .jobs([
          ["Operations Manager, Fern & Field", "2021 – Present", "Cut late deliveries from 12% to 3% by rebuilding the weekly route plan\nLead a team of 24 across two warehouses and one customer desk\nMoved stock counts from paper to handheld scanners in three months"],
          ["Shift Supervisor, Northgate Foods", "2017 – 2021", "Trained 40 new starters and halved first-month turnover\nRan the evening shift for a site shipping 9,000 orders a day"],
          ["Warehouse Assistant, Northgate Foods", "2015 – 2017", "Picked, packed, and checked orders, then trained others to do the same"],
        ])
        .title("Education")
        .jobs([["BA Business Management, University of Leeds", "2012 – 2015", "Upper second class. Final project on reducing waste in chilled storage."]])
        .title("Skills")
        .details("Route and shift planning\nBudgets up to £1.2 million\nExcel, Power BI, and warehouse systems\nCoaching first-time supervisors", { list: "bullet" })
        .title("Languages")
        .details("English: native\nSpanish: conversational");
    },
  },
  {
    id: "cv-sidebar", name: "Quiet sidebar", size: a4, tags: ["cv", "resume", "modern", "two columns"],
    cv: { industry: "Creative and design", level: "Senior", ats: false, pair: "letter-sidebar" },
    theme: theme("#1d3f5e", "#c9d6e2", "#b3552f", "#26323d", "Montserrat", "Inter"),
    draw(s) {
      s.box(0, 0, 254, a4.height, "#eef3f7", { name: "Sidebar panel" });
      new Column(s, 32, 60, 192, { rule: "secondary", title: { size: 15.5 }, details: { size: 13 } })
        .title("Contact", true)
        .details("daniel@okoro.example", { link: "daniel@okoro.example" })
        .details("020 5550 0148", { link: "02055500148" }, 3)
        .details("okoro.example", { link: "okoro.example" }, 3)
        .details("Bristol, UK", {}, 3)
        .title("Skills")
        .details("Service design\nUser research\nFigma and prototyping\nWorkshop planning\nAccessibility reviews", { list: "bullet" })
        .title("Languages")
        .details("English: native\nFrench: fluent\nIgbo: conversational")
        .title("Certificates")
        .details("Certified accessibility specialist, 2023\nService design diploma, 2020", { list: "bullet" });
      new Column(s, 290, 56, 452, { title: { size: 18 } })
        .text("Daniel Okoro", "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text("Senior product designer", "Headline", { size: 16, color: "accent", line: 1.25 }, 5)
        .title("Profile")
        .details("I design public services that people can finish on the first try. Eight years across health, housing, and transport, usually as the only designer on a delivery team.")
        .title("Experience")
        .jobs([
          ["Senior Designer, Harbour Health", "2021 – Present", "Redesigned appointment booking and raised completed bookings by 31%\nSet up monthly research with 60 patients, including screen reader users\nMentor two junior designers"],
          ["Product Designer, Lowtide Housing", "2018 – 2021", "Turned a 14-page repair form into five questions\nBuilt the shared component library used by six teams"],
          ["Junior Designer, Studio Wren", "2016 – 2018", "Designed sites for museums and charities from first sketch to launch"],
        ])
        .title("Education")
        .jobs([["BSc Human-Centred Design, Bristol", "2013 – 2016", "First class. Placement year with a city transport team."]]);
    },
  },
  {
    id: "cv-portrait", name: "Portrait panel", size: a4, tags: ["cv", "resume", "photo", "two columns"],
    cv: { industry: "Sales and marketing", level: "Mid-career", ats: false, pair: "letter-portrait" },
    theme: theme("#23483f", "#9fc0b0", "#d98a4e", "#26332f", "DM Serif Display", "DM Sans"),
    draw(s) {
      s.box(0, 0, 262, a4.height, "primary", { name: "Sidebar panel" });
      s.image("portrait-sage", 51, 54, 160, 160, { circle: true, name: "Photo" });
      const light = { color: "background" as const };
      new Column(s, 34, 250, 196, { title: { size: 19, weight: "400", ...light }, details: { size: 13.5, ...light } })
        .title("Contact", true)
        .details("lina@haddad.example", { link: "lina@haddad.example" })
        .details("020 5550 0162", { link: "02055500162" }, 3)
        .details("Manchester, UK", {}, 3)
        .title("Skills")
        .details("Campaign planning\nEditing and proofreading\nPaid social and search\nEvents for up to 400 people\nBudget reporting", { list: "bullet" })
        .title("Languages")
        .details("Arabic: native\nEnglish: fluent\nGerman: basic")
        .title("Interests")
        .details("Open water swimming, radio drama, and community gardens");
      new Column(s, 300, 60, 440, { title: { size: 23, weight: "400" } })
        .text("Lina Haddad", "Name", { size: 46, font: "heading", color: "primary", line: 1.05 })
        .text("Marketing lead", "Headline", { size: 17, color: "#a85a22", line: 1.25 }, 4)
        .title("Profile")
        .details("Marketing lead who enjoys the unglamorous parts: clear briefs, honest numbers, and campaigns that launch on time. Seven years with food, travel, and arts organizations.")
        .title("Experience")
        .jobs([
          ["Marketing Lead, Casa Norte", "2022 – Present", "Grew newsletter readers from 8,000 to 52,000 in two years\nManage a team of four and a yearly budget of £300,000\nLaunched two store openings that sold out their first weekend"],
          ["Campaign Manager, Ridge & Trail", "2019 – 2022", "Ran 35 seasonal campaigns across email, print, and social\nLowered the cost of each booking by 27%"],
          ["Marketing Assistant, City Arts Trust", "2017 – 2019", "Wrote programs, posters, and weekly listings for three venues"],
        ])
        .title("Education")
        .jobs([["BA English and Media, Manchester", "2014 – 2017", "Edited the student magazine for two years."]]);
    },
  },
  {
    id: "cv-minimal", name: "Plain and clear", size: a4, tags: ["cv", "resume", "minimal", "ats", "black"],
    cv: { industry: "Finance", level: "Mid-career", ats: true, pair: "letter-minimal" },
    theme: theme("#111111", "#c8c8c8", "#555555", "#222222", "Inter", "Inter"),
    draw(s) {
      new Column(s, 64, 58, 666, { upper: true, title: { size: 13.5, spacing: 90 }, gap: 34 })
        .text("Samuel Reyes", "Name", { size: 32, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Financial analyst", "Headline", { size: 15, color: "accent", line: 1.25 }, 5)
        .text("samuel@reyes.example   |   020 5550 0177   |   Birmingham, UK", "Contact", { size: 13.5, line: 1.45, link: "samuel@reyes.example" }, 8)
        .title("Summary")
        .details("Analyst with six years in energy and public transport. I build forecasts that non-finance colleagues can use, and explain what changed in plain words.")
        .title("Experience")
        .jobs([
          ["Financial Analyst, Meridian Transit", "2020 – Present", "Built the fare forecast used to set a £48 million yearly budget\nReduced month-end reporting from nine days to four\nPresent results to the board every quarter"],
          ["Junior Analyst, Brightwell Energy", "2018 – 2020", "Checked 1,200 supplier invoices a month and recovered £90,000 in errors\nReplaced six spreadsheets with one shared cost model"],
        ])
        .title("Education")
        .jobs([
          ["Chartered Management Accountant", "2021", "Passed every paper at the first attempt."],
          ["BSc Economics, University of Birmingham", "2015 – 2018", "First class. Dissertation on regional bus fares."],
        ])
        .title("Skills")
        .details("Forecasting and budgeting\nExcel, SQL, and Power BI\nPresenting to people outside finance", { list: "bullet" })
        .title("Volunteering")
        .details("Treasurer for a neighbourhood sports club with 180 members since 2019.");
    },
  },
  {
    id: "cv-executive", name: "Executive", size: letter, tags: ["cv", "resume", "letter size", "leadership", "formal"],
    cv: { industry: "Operations", level: "Executive", ats: true, pair: "letter-executive" },
    theme: theme("#1c2a44", "#a9b4c6", "#8d6a2f", "#2a3140", "Playfair Display", "Lora"),
    draw(s) {
      s.box(0, 0, letter.width, 10, "primary", { name: "Top bar" });
      s.text("Eleanor Whitcombe", 66, 46, 684, { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1, align: "center", name: "Name" });
      s.text("Chief operating officer", 66, 98, 684, { size: 16, color: "accent", line: 1.25, align: "center", name: "Headline" });
      s.text("eleanor@whitcombe.example   ·   555 0119   ·   Portland, Oregon", 66, 124, 684, { size: 13.5, line: 1.4, align: "center", name: "Contact", link: "eleanor@whitcombe.example" });
      new Column(s, 66, 164, 684, { gap: 24, details: { line: 1.4 } })
        .title("Profile", true)
        .details("Operating executive who has led two manufacturers from regional to national scale. Known for steady plans, low staff turnover, and factories that run safely.")
        .title("Experience")
        .jobs([
          ["Chief Operating Officer, Cascade Tool Works", "2019 – Present", "Grew yearly revenue from $80 million to $210 million in five years\nOpened two plants on budget and created 340 jobs\nCut workplace injuries by 62%"],
          ["Vice President of Operations, Alder Homeware", "2013 – 2019", "Brought 11 suppliers down to 4 and saved $6 million a year\nIntroduced profit sharing for all 900 employees"],
          ["Plant Director, Alder Homeware", "2008 – 2013", "Led a plant of 260 people to its first year without a missed shipment"],
        ])
        .title("Education")
        .jobs([
          ["MBA, Oregon Graduate School of Business", "2006 – 2008", "Focus on manufacturing strategy."],
          ["BS Industrial Engineering, Cascadia University", "1999 – 2003", "Graduated with honors."],
        ])
        .title("Board roles")
        .details("Board member, Pacific Apprenticeship Fund, since 2020\nTrustee, Portland Makers Trust, 2016 – 2021", { list: "bullet" })
        .title("Awards")
        .details("Regional Manufacturer of the Year, 2022");
    },
  },
  {
    id: "cv-first-job", name: "First job", size: letter, tags: ["cv", "resume", "letter size", "student", "graduate"],
    cv: { industry: "Technology", level: "Student and graduate", ats: false, pair: "letter-first-job" },
    theme: theme("#0c5a5e", "#a9d3c9", "#c4592b", "#1f3536", "Space Grotesk", "DM Sans"),
    draw(s) {
      s.box(0, 0, letter.width, 148, "#e6f3ef", { name: "Header panel" });
      s.text("Priya Nair", 60, 34, 420, { size: 42, font: "heading", weight: "700", color: "primary", line: 1.1, name: "Name" });
      s.text("Computer science graduate", 60, 88, 420, { size: 17, color: "accent", line: 1.25, name: "Headline" });
      s.text("priya@nair.example", 520, 44, 236, { size: 13.5, line: 1.45, align: "right", name: "Contact", link: "priya@nair.example" });
      s.text("555 0184", 520, 66, 236, { size: 13.5, line: 1.45, align: "right", name: "Contact", link: "5550184" });
      s.text("nair.example/projects", 520, 88, 236, { size: 13.5, line: 1.45, align: "right", name: "Contact", link: "nair.example/projects" });
      new Column(s, 60, 178, 696, { gap: 24, details: { line: 1.4 } })
        .title("About me", true)
        .details("Recent graduate who likes finishing things. I have shipped two small apps that people use, and I am looking for a first role on a team that reviews code kindly and often.")
        .title("Projects")
        .jobs([
          ["Bus Buddy, Android app", "2025", "Shows live arrivals for a campus of 18,000 students\nReached 2,300 weekly users in the first term"],
          ["Pantry, web app", "2024", "Tracks what a food bank has in stock and what it needs\nBuilt with two classmates and still used every day"],
        ])
        .title("Education")
        .jobs([["BS Computer Science, Lakeside University", "2021 – 2025", "Grade average of 3.7. Courses in databases, networks, and human-computer interaction."]])
        .title("Work experience")
        .jobs([["Library Assistant, Lakeside University", "2022 – 2025", "Helped up to 80 students a shift find books, rooms, and equipment\nWrote the guide that new assistants now follow"]])
        .title("Skills")
        .details("TypeScript, Python, and Kotlin\nSQL and simple data models\nWriting clear instructions", { list: "bullet" })
        .title("Languages")
        .details("English: native\nMalayalam: fluent");
    },
  },
  {
    id: "cv-creative", name: "Bold header", size: a4, tags: ["cv", "resume", "creative", "photo", "color"],
    cv: { industry: "Creative and design", level: "Mid-career", ats: false, pair: "letter-creative" },
    theme: theme("#b5362a", "#f1b7a6", "#1d3f5e", "#2b1d1a", "Montserrat", "DM Sans"),
    draw(s) {
      s.box(0, 0, a4.width, 206, "primary", { name: "Header panel" });
      s.image("portrait-amber", 596, 34, 138, 138, { round: 20, name: "Photo" });
      s.text("Jonah Ekström", 56, 46, 510, { size: 46, font: "heading", weight: "700", color: "background", line: 1.05, spacing: -25, name: "Name" });
      s.text("Illustrator and art director", 56, 104, 510, { size: 18, color: "background", line: 1.25, name: "Headline" });
      s.text("jonah@ekstrom.example   ·   020 5550 0193   ·   Glasgow, UK", 56, 144, 510, { size: 13.5, color: "background", line: 1.45, name: "Contact", link: "jonah@ekstrom.example" });
      new Column(s, 56, 240, 430)
        .title("Profile", true)
        .details("I draw for books, packaging, and the occasional mural. Clients come back because the first sketch is early and the last file is tidy.")
        .title("Experience")
        .jobs([
          ["Art Director, Paper Lantern Press", "2020 – Present", "Commissioned covers for 64 titles, 5 of them award winners\nLead a small team of three designers"],
          ["Freelance Illustrator", "2015 – 2020", "Worked with 70 clients, from bakeries to a national museum\nPainted six public murals across Scotland"],
          ["Designer, Studio Kestrel", "2012 – 2015", "Designed packaging for tea, coffee, and chocolate"],
        ])
        .title("Education")
        .jobs([["BA Illustration, Glasgow", "2009 – 2012", "Winner of the final year drawing prize."]]);
      new Column(s, 526, 240, 212, { title: { size: 17 }, details: { size: 13.5 } })
        .title("Skills", true)
        .details("Book covers\nBrand illustration\nHand lettering\nPrint production\nArt direction", { list: "bullet" })
        .title("Tools")
        .details("Ink and gouache\nProcreate\nInDesign and Illustrator", { list: "bullet" })
        .title("Awards")
        .details("Northern Book Cover of the Year, 2023\nYoung Illustrator shortlist, 2016", { list: "bullet" })
        .title("Portfolio")
        .details("ekstrom.example", { link: "ekstrom.example" });
    },
  },
  {
    id: "cv-tech", name: "Engineer", size: a4, tags: ["cv", "resume", "tech", "developer", "two columns"],
    cv: { industry: "Technology", level: "Senior", ats: false, pair: "letter-tech" },
    theme: theme("#2433b8", "#c5cbf5", "#b8452a", "#1b2140", "Space Grotesk", "Inter"),
    draw(s) {
      new Column(s, 54, 50, 446)
        .text("Amina Vale", "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Platform engineer", "Headline", { size: 17, color: "accent", line: 1.25 }, 2);
      s.text("amina@vale.example", 520, 56, 220, { size: 13.5, line: 1.45, align: "right", name: "Contact", link: "amina@vale.example" });
      s.text("vale.example", 520, 77, 220, { size: 13.5, line: 1.45, align: "right", name: "Contact", link: "vale.example" });
      s.text("Remote, based in Cardiff", 520, 98, 220, { size: 13.5, line: 1.45, align: "right", name: "Contact" });
      s.rule(54, 134, 686, "primary", 3);
      new Column(s, 54, 162, 440, { rule: null, details: { size: 13.5 } })
        .title("Experience", true)
        .jobs([
          ["Platform Engineer, Harbourline", "2021 – Present", "Cut average build time from 22 minutes to 6\nMoved 40 services to one deployment path with no planned downtime\nRun the on-call rota and write the follow-up reports"],
          ["Backend Engineer, Wave Labs", "2018 – 2021", "Built the billing service that handles 3 million events a day\nBrought test coverage from 30% to 85%"],
          ["Developer, Fieldnote", "2016 – 2018", "Shipped the first public API and its documentation"],
        ])
        .title("Open source")
        .jobs([["Tidepool, deployment tool", "2020 – Present", "Creator and maintainer. 4,100 stars and 60 contributors.\nUsed by two universities and a weather service"]])
        .title("Education")
        .jobs([["MEng Software Engineering, Cardiff", "2012 – 2016", "First class. Thesis on caching for slow networks."]]);
      new Column(s, 534, 162, 206, { rule: null, title: { size: 17 }, details: { size: 13.5 } })
        .title("Profile", true)
        .details("I make it boring to release software. Eight years in backend and infrastructure, with a soft spot for good error messages.")
        .title("Languages and tools")
        .details("Go, TypeScript, and Python\nPostgreSQL and Redis\nKubernetes and Terraform\nGitHub Actions\nOpenTelemetry", { list: "bullet" })
        .title("Talks")
        .details("Deploys on a Friday, 2024\nLogs people can read, 2022", { list: "bullet" })
        .title("Spoken languages")
        .details("English: native\nWelsh: fluent");
    },
  },
  {
    id: "cv-academic", name: "Academic", size: a4, tags: ["cv", "resume", "research", "teaching", "publications"],
    cv: { industry: "Education and research", level: "Mid-career", ats: false, pair: "letter-academic" },
    theme: theme("#4a2f3f", "#cdbcc5", "#7a4b2a", "#33282e", "Lora", "Lora"),
    draw(s) {
      new Column(s, 70, 54, 654, { title: { size: 17 }, details: { size: 13.5 }, gap: 24 })
        .text("Dr. Tomás Arriaga", "Name", { size: 34, font: "heading", weight: "700", color: "primary", line: 1.15 })
        .text("Lecturer in coastal ecology", "Headline", { size: 16, color: "accent", line: 1.25 }, 3)
        .text("tomas@arriaga.example   ·   020 5550 0155   ·   Plymouth, UK", "Contact", { size: 13.5, line: 1.45, link: "tomas@arriaga.example" }, 8)
        .title("Research interests")
        .details("Salt marsh recovery, long-term field monitoring, and how coastal communities use scientific data.")
        .title("Positions")
        .jobs([
          ["Lecturer, Southwest Marine Institute", "2020 – Present", "Lead a group of three doctoral students and one technician\nTeach field methods to 90 undergraduates a year"],
          ["Postdoctoral Researcher, Bay Research Centre", "2016 – 2020", "Ran a five-year survey of 14 restored marshes"],
        ])
        .title("Education")
        .jobs([
          ["PhD Marine Biology, University of Galicia", "2012 – 2016", "Thesis: Sediment and seedling survival in restored marshes."],
          ["MSc Ecology, University of Galicia", "2010 – 2012", "Awarded with distinction."],
        ])
        .title("Selected publications")
        .details("Arriaga, T. (2024). Ten winters of marsh recovery. Example Journal of Coastal Studies, 12, 41–58.\nArriaga, T. and Bell, R. (2021). Counting seedlings from the air. Example Field Methods, 7, 9–22.\nArriaga, T. (2018). What the tide leaves behind. Example Ecology Letters, 3, 101–115.", { list: "number" })
        .title("Grants and service")
        .details("Coastal Futures grant, £240,000, 2022\nReviewer for three journals\nOrganizer of a yearly field school", { list: "bullet" })
        .title("Languages")
        .details("Spanish: native\nEnglish: fluent\nGalician: fluent");
    },
  },
  // Applicant tracking friendly: one column, no pictures, standard section titles.
  {
    id: "cv-graduate", name: "Graduate", size: letter, tags: ["cv", "resume", "graduate", "student", "internship", "letter size"],
    cv: { industry: "Business and consulting", level: "Student and graduate", ats: true, pair: "letter-graduate" },
    theme: theme("#22404f", "#b7c8d1", "#9a4d1f", "#1f2b31", "Montserrat", "Inter"),
    draw(s) {
      new Column(s, 60, 50, 696, { gap: 26, title: { size: 17 }, details: { size: 13.5 } })
        .text("Grace Adeyemi", "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text("Economics graduate", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("grace@adeyemi.example   ·   555 0126   ·   Chicago, Illinois", "Contact", { size: 13.5, line: 1.45, link: "grace@adeyemi.example" }, 8)
        .title("Profile")
        .details("Economics graduate who enjoys turning messy data into a clear recommendation. I am looking for an analyst role where I can learn from experienced consultants and work with clients early.")
        .title("Education")
        .jobs([["BA Economics, Lakeshore University", "2022 – 2026", "Grade average of 3.8 and on the dean's list every semester\nFinal project: pricing a bike share scheme for students"]])
        .title("Experience")
        .jobs([
          ["Strategy Intern, Northpoint Advisory", "Summer 2025", "Built a market sizing model used in a retail client's board pack\nInterviewed 25 store managers and summarized what they needed"],
          ["Student Ambassador, Lakeshore University", "2023 – 2026", "Led campus tours for 1,200 visiting families\nTrained eight new ambassadors each fall"],
        ])
        .title("Projects")
        .jobs([["Midwest Business Challenge, case competition", "2025", "Second place out of 40 teams with a delivery plan for a regional grocer."]])
        .title("Skills")
        .details("Excel models and pivot tables\nSQL and Tableau\nResearch interviews\nPresenting to small groups", { list: "bullet" })
        .title("Volunteering")
        .details("Tax return helper at a community center, 2024 and 2025 seasons.");
    },
  },
  {
    id: "cv-software", name: "Software engineer", size: a4, tags: ["cv", "resume", "developer", "engineer", "backend"],
    cv: { industry: "Technology", level: "Senior", ats: true, pair: "letter-software" },
    theme: theme("#163a5f", "#c3d0dc", "#0f766e", "#1c2530", "Inter", "Inter"),
    draw(s) {
      new Column(s, 60, 54, 674, { gap: 28, title: { size: 17 }, details: { size: 13.5 } })
        .text("Mateo Ferreira", "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Senior software engineer", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("mateo@ferreira.example   ·   020 5550 0112   ·   ferreira.example   ·   London, UK", "Contact", { size: 13.5, line: 1.45, link: "mateo@ferreira.example" }, 8)
        .title("Summary")
        .details("Backend engineer with ten years building payment and booking systems. I care about steady releases, readable code, and helping newer engineers grow.")
        .title("Experience")
        .jobs([
          ["Senior Software Engineer, Ledgerly", "2021 – Present", "Led the rebuild of card payments, now handling 4 million transactions a day\nCut failed payouts by 38% with better retries and alerts\nRun design reviews and mentor four engineers"],
          ["Software Engineer, TripNest", "2017 – 2021", "Built the search service behind 60,000 hotel bookings a week\nMoved the team from monthly to daily releases"],
          ["Junior Developer, Brightside Digital", "2015 – 2017", "Delivered web apps for retail and charity clients"],
        ])
        .title("Technical skills")
        .details("Languages: Java, Kotlin, TypeScript, and Go\nData: PostgreSQL, Kafka, and Redis\nCloud: AWS, Docker, Kubernetes, and Terraform\nPractices: testing, code review, and incident response", { list: "bullet" })
        .title("Education")
        .jobs([["BSc Computer Science, University of Leeds", "2011 – 2014", "First class. Final project on fraud detection."]])
        .title("Certifications")
        .details("Cloud architecture certificate, 2023\nKubernetes administrator certificate, 2022", { list: "bullet" });
    },
  },
  {
    id: "cv-nurse", name: "Nurse", size: a4, tags: ["cv", "resume", "nurse", "nhs", "clinical", "hospital"],
    cv: { industry: "Healthcare", level: "Mid-career", ats: true, pair: "letter-nurse" },
    theme: theme("#0f5c6e", "#b5d6dc", "#b2475d", "#1d3036", "DM Sans", "DM Sans"),
    draw(s) {
      new Column(s, 60, 54, 674, { gap: 28, title: { size: 18 }, details: { size: 13.5 } })
        .text("Hannah Mbeki", "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -15 })
        .text("Registered adult nurse", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("hannah@mbeki.example   ·   020 5550 0138   ·   Nottingham, UK", "Contact", { size: 13.5, line: 1.45, link: "hannah@mbeki.example" }, 8)
        .title("Profile")
        .details("Registered nurse with seven years on acute medical and surgical wards. Calm in busy shifts, careful with records, and known for clear handovers. Looking for a senior staff nurse role.")
        .title("Experience")
        .jobs([
          ["Staff Nurse, Acute Medical Unit, Trentside Hospital", "2021 – Present", "Care for up to eight patients a shift on a 32-bed unit\nLead the ward's falls prevention work, which cut falls by 25%\nSupervise and assess nursing students on placement"],
          ["Staff Nurse, Surgical Ward, Trentside Hospital", "2018 – 2021", "Prepared patients for surgery and managed their recovery\nTrained colleagues on the new electronic records system"],
          ["Healthcare Assistant, Meadowbank Care Home", "2015 – 2018", "Supported 40 residents with daily care while studying"],
        ])
        .title("Licences and certifications")
        .details("Registered adult nurse, registration current\nAdvanced life support, renewed 2025\nIntravenous therapy and cannulation", { list: "bullet" })
        .title("Education")
        .jobs([["BSc Adult Nursing, University of Nottingham", "2015 – 2018", "Placements in emergency, community, and older people's care."]])
        .title("Skills")
        .details("Patient assessment and early warning scores\nMedicines management\nWound care\nElectronic patient records", { list: "bullet" });
    },
  },
  {
    id: "cv-legal", name: "Solicitor", size: a4, tags: ["cv", "resume", "lawyer", "solicitor", "attorney", "formal"],
    cv: { industry: "Legal", level: "Senior", ats: true, pair: "letter-legal" },
    theme: theme("#1b2a41", "#b8c0cc", "#7d2e2e", "#262a31", "Playfair Display", "Lora"),
    draw(s) {
      new Column(s, 66, 54, 662, { gap: 26, title: { size: 18 }, details: { size: 13.5, line: 1.45 } })
        .text("Charlotte Fenwick", "Name", { size: 36, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text("Senior associate, employment law", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("charlotte@fenwick.example   ·   020 5550 0174   ·   London, UK", "Contact", { size: 13.5, line: 1.45, link: "charlotte@fenwick.example" }, 8)
        .title("Profile")
        .details("Employment solicitor with nine years advising employers and senior executives. I take tribunal claims from first letter to hearing and write advice that busy managers can act on.")
        .title("Experience")
        .jobs([
          ["Senior Associate, Hartley Rowe LLP", "2021 – Present", "Run a caseload of 35 tribunal claims and settle most before hearing\nAdvised a retailer with 6,000 staff on a national restructure\nTrain junior lawyers and lead the team's client seminars"],
          ["Associate, Marsh & Quill", "2016 – 2021", "Drafted contracts, policies, and settlement agreements\nWorked on a two-week discrimination hearing as junior to counsel"],
          ["Trainee Solicitor, Marsh & Quill", "2014 – 2016", "Seats in employment, property, litigation, and corporate law"],
        ])
        .title("Licences and certifications")
        .details("Admitted as a solicitor in England and Wales, 2016\nAccredited mediator, 2022", { list: "bullet" })
        .title("Education")
        .jobs([
          ["Legal Practice Course, City Law School", "2013 – 2014", "Distinction."],
          ["LLB Law, University of Durham", "2010 – 2013", "Upper second class."],
        ])
        .title("Skills")
        .details("Tribunal claims and appeals\nRestructuring and redundancy\nNegotiation and settlement\nClear written advice", { list: "bullet" });
    },
  },
  {
    id: "cv-sales", name: "Sales", size: letter, tags: ["cv", "resume", "sales", "account executive", "letter size"],
    cv: { industry: "Sales and marketing", level: "Mid-career", ats: true, pair: "letter-sales" },
    theme: theme("#7a1f3d", "#e2bccb", "#1f5f7a", "#2a1f24", "Montserrat", "Inter"),
    draw(s) {
      s.box(0, 0, letter.width, 8, "primary", { name: "Top bar" });
      new Column(s, 60, 46, 696, { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } })
        .text("Marcus Bell", "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Account executive", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("marcus@bell.example   ·   555 0143   ·   Denver, Colorado", "Contact", { size: 13.5, line: 1.45, link: "marcus@bell.example" }, 8)
        .title("Summary")
        .details("Account executive who has beaten quota five years running, selling software to mid-sized companies. I win by listening first and keeping promises after the contract is signed.")
        .title("Experience")
        .jobs([
          ["Account Executive, Summit Cloud", "2022 – Present", "Closed $2.4 million in new business in 2025, 128% of quota\nShortened the average sales cycle from 94 days to 61\nPresident's Club in 2023 and 2025"],
          ["Sales Development Representative, Summit Cloud", "2020 – 2022", "Booked 410 qualified meetings, the most on a team of 12\nWrote the outreach guide the team still uses"],
          ["Retail Sales Associate, Peak Outfitters", "2017 – 2020", "Top seller in the store for six quarters"],
        ])
        .title("Achievements")
        .details("Grew one account from $40,000 to $310,000 a year\nWon back three customers who had left for a competitor", { list: "bullet" })
        .title("Skills")
        .details("Discovery calls and demos\nNegotiation and forecasting\nSalesforce and HubSpot", { list: "bullet" })
        .title("Education")
        .jobs([["BS Communication, Front Range University", "2013 – 2017", "Captain of the debate team."]]);
    },
  },
  {
    id: "cv-finance-director", name: "Finance director", size: letter, tags: ["cv", "resume", "cfo", "finance", "board", "letter size"],
    cv: { industry: "Finance", level: "Executive", ats: true, pair: "letter-finance-director" },
    theme: theme("#0f2d3c", "#a7b8c2", "#8a6d3b", "#1f2a30", "Playfair Display", "Inter"),
    draw(s) {
      s.box(0, 0, letter.width, 10, "primary", { name: "Top bar" });
      s.text("Victoria Osei", 66, 44, 684, { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, align: "center", name: "Name" });
      s.text("Chief financial officer", 66, 94, 684, { size: 16, color: "accent", line: 1.25, align: "center", name: "Headline" });
      s.text("victoria@osei.example   ·   555 0167   ·   Atlanta, Georgia", 66, 120, 684, { size: 13.5, line: 1.4, align: "center", name: "Contact", link: "victoria@osei.example" });
      new Column(s, 66, 160, 684, { gap: 22, title: { size: 17 }, details: { size: 13.5, line: 1.4 } })
        .title("Professional summary", true)
        .details("Finance executive with 20 years in healthcare and consumer businesses. I have led two companies through a sale and built finance teams that close the books in five days.")
        .title("Professional experience")
        .jobs([
          ["Chief Financial Officer, Brookfield Care Group", "2019 – Present", "Raised $350 million to open 14 new clinics\nLed the sale of the company to a national provider\nBuilt a finance team of 45 across three states"],
          ["Vice President of Finance, Orchard Foods", "2012 – 2019", "Freed $28 million of working capital in two years\nCompleted three acquisitions and joined their systems within a year"],
          ["Finance Manager, Orchard Foods", "2006 – 2012", "Ran budgets and forecasts for a $600 million division"],
        ])
        .title("Board roles")
        .details("Audit committee chair, Southern Housing Trust, since 2021\nTreasurer, Atlanta Youth Music, 2016 – 2022", { list: "bullet" })
        .title("Education")
        .jobs([
          ["MBA, Peachtree School of Business", "2004 – 2006", "Concentration in finance."],
          ["BS Accounting, Georgia Coastal University", "1998 – 2002", "Graduated summa cum laude."],
        ])
        .title("Certifications")
        .details("Certified public accountant");
    },
  },
  {
    id: "cv-career-change", name: "Career change", size: a4, tags: ["cv", "resume", "career change", "transferable skills", "teacher"],
    cv: { industry: "Education and research", level: "Career change", ats: true, pair: "letter-career-change" },
    theme: theme("#3d3a8c", "#cfcdea", "#b4531f", "#25243a", "Space Grotesk", "DM Sans"),
    draw(s) {
      new Column(s, 60, 52, 674, { gap: 24, title: { size: 17 }, details: { size: 13.5, line: 1.45 } })
        .text("Owen Price", "Name", { size: 38, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Teacher moving into learning design", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("owen@price.example   ·   020 5550 0186   ·   price.example/portfolio   ·   Cardiff, UK", "Contact", { size: 13.5, line: 1.45, link: "price.example/portfolio" }, 8)
        .title("Profile")
        .details("Science teacher of eight years, now moving into workplace learning design. I plan lessons that hold attention, measure what people learned, and change what does not work.")
        .title("Skills")
        .details("Designing courses from first idea to final quiz\nWriting clear instructions and short videos\nRunning workshops for adults\nArticulate Rise, Figma, and Google Workspace", { list: "bullet" })
        .title("Projects")
        .jobs([
          ["Staff training course, Cwm Valley School", "2024", "Six online modules on new marking software for 70 teachers\n92% finished it in the first month, without reminders"],
          ["Online revision course, volunteer", "2023", "Recorded 30 short lessons that 1,400 students have used"],
        ])
        .title("Experience")
        .jobs([
          ["Teacher of Science, Cwm Valley School", "2018 – Present", "Teach 180 students a year, aged 11 to 18\nRaised top grades in my classes from 31% to 47%\nMentor new teachers in their first year"],
          ["Teacher of Science, Riverside Academy", "2017 – 2018", "Planned and taught science to students aged 11 to 16"],
        ])
        .title("Education")
        .jobs([["PGCE Secondary Science, Cardiff University", "2016 – 2017", "Qualified teacher status. BSc Biology, Swansea, 2013 – 2016."]])
        .title("Training")
        .details("Instructional design certificate, 2025\nLearning analytics short course, 2024", { list: "bullet" });
    },
  },
  {
    id: "cv-engineer", name: "Civil engineer", size: a4, tags: ["cv", "resume", "engineer", "chartered", "construction"],
    cv: { industry: "Engineering", level: "Mid-career", ats: true, pair: "letter-engineer" },
    theme: theme("#264653", "#b9cdd3", "#b45f06", "#1e2a2e", "Oswald", "Inter"),
    draw(s) {
      new Column(s, 60, 54, 674, { gap: 28, upper: true, title: { size: 17, weight: "400", spacing: 40 }, details: { size: 13.5 } })
        .text("Ravi Chandran", "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text("Chartered civil engineer", "Headline", { size: 16, color: "accent", line: 1.25 }, 4)
        .text("ravi@chandran.example   ·   020 5550 0129   ·   Glasgow, UK", "Contact", { size: 13.5, line: 1.45, link: "ravi@chandran.example" }, 8)
        .title("Profile")
        .details("Civil engineer with eight years designing roads, drainage, and flood defences. Chartered, comfortable on site, and good at explaining designs to councils and residents.")
        .title("Experience")
        .jobs([
          ["Senior Engineer, Clyde & Forth Consulting", "2022 – Present", "Lead design of a £14 million flood scheme protecting 600 homes\nManage four engineers and two technicians\nPresent designs at public meetings and council committees"],
          ["Civil Engineer, Ironbridge Infrastructure", "2017 – 2022", "Designed drainage for 12 kilometres of new road\nSupervised contractors on site for an 18-month bridge project"],
        ])
        .title("Education")
        .jobs([["MEng Civil Engineering, University of Strathclyde", "2012 – 2017", "First class. Year in industry with a water company."]])
        .title("Licences and certifications")
        .details("Chartered engineer, 2021\nSite safety certificate, renewed 2025", { list: "bullet" })
        .title("Skills")
        .details("Drainage and flood modelling\nRoad and junction design\nAutoCAD Civil 3D and InfoWorks\nCost estimates and contract management", { list: "bullet" });
    },
  },
  {
    id: "cv-project-manager", name: "Project manager", size: letter, tags: ["cv", "resume", "project manager", "pmp", "delivery", "letter size"],
    cv: { industry: "Operations", level: "Senior", ats: true, pair: "letter-project-manager" },
    theme: theme("#2f3e46", "#c4cdd1", "#b23a48", "#222b30", "Inter", "Inter"),
    draw(s) {
      new Column(s, 64, 52, 688, { upper: true, gap: 26, title: { size: 13.5, spacing: 90 }, details: { size: 13.5, line: 1.45 } })
        .text("Daniela Ruiz", "Name", { size: 34, font: "heading", weight: "700", color: "primary", line: 1.1, spacing: -20 })
        .text("Senior project manager", "Headline", { size: 15, color: "accent", line: 1.25 }, 5)
        .text("daniela@ruiz.example   |   555 0158   |   Austin, Texas", "Contact", { size: 13.5, line: 1.45, link: "daniela@ruiz.example" }, 8)
        .title("Summary")
        .details("Project manager with eleven years delivering technology and facilities projects worth up to $25 million. I keep plans honest, risks visible, and sponsors informed before they need to ask.")
        .title("Experience")
        .jobs([
          ["Senior Project Manager, Lonestar Health Systems", "2020 – Present", "Moved 1,800 staff to a new $25 million campus, two weeks early\nRun a portfolio of nine projects and a team of five managers\nIntroduced monthly risk reviews now used across the company"],
          ["Project Manager, Copperline Logistics", "2015 – 2020", "Rolled out warehouse software to 14 sites with no lost orders\nBrought projects in at 4% under budget on average"],
          ["Project Coordinator, Copperline Logistics", "2013 – 2015", "Kept plans, budgets, and minutes for six projects at once"],
        ])
        .title("Certifications")
        .details("Project Management Professional, 2016\nAgile practitioner certificate, 2021", { list: "bullet" })
        .title("Skills")
        .details("Planning, budgets, and risk management\nStakeholder and supplier management\nJira, Smartsheet, and MS Project", { list: "bullet" })
        .title("Education")
        .jobs([["BBA Management, Hill Country University", "2009 – 2013", "Minor in information systems."]]);
    },
  },
  {
    id: "cv-teacher", name: "Teacher", size: a4, tags: ["cv", "resume", "teacher", "school", "primary"],
    cv: { industry: "Education and research", level: "Mid-career", ats: true, pair: "letter-teacher" },
    theme: theme("#2d6a4f", "#bcd9c8", "#9c4a1a", "#1f2e27", "DM Serif Display", "DM Sans"),
    draw(s) {
      new Column(s, 62, 56, 670, { gap: 30, title: { size: 21, weight: "400" }, details: { size: 14 } })
        .text("Fiona Lennox", "Name", { size: 44, font: "heading", color: "primary", line: 1.05 })
        .text("Primary school teacher", "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text("fiona@lennox.example   ·   020 5550 0191   ·   Edinburgh, UK", "Contact", { size: 14, line: 1.45, link: "fiona@lennox.example" }, 10)
        .title("Profile")
        .details("Primary teacher with six years in busy city schools. I plan lessons every child can join, keep parents in the loop, and lead my school's reading work.")
        .title("Experience")
        .jobs([
          ["Class Teacher, Leith Walk Primary", "2021 – Present", "Teach a class of 28 children aged 8 and 9\nLead reading across the school: pupils meeting their targets rose from 64% to 81%\nRun the after-school coding club"],
          ["Class Teacher, Portobello Primary", "2019 – 2021", "Taught children aged 5 to 7 and planned with a team of three"],
        ])
        .title("Education")
        .jobs([
          ["PGDE Primary Education, University of Edinburgh", "2018 – 2019", "Fully registered teacher."],
          ["MA English Literature, University of Aberdeen", "2014 – 2018", "Upper second class."],
        ])
        .title("Skills")
        .details("Lesson planning for mixed abilities\nAssessment and progress reports\nSupporting children with additional needs\nWorking with parents and carers", { list: "bullet" })
        .title("Certificates")
        .details("Child protection training, renewed 2025\nFirst aid at work, 2024", { list: "bullet" });
    },
  },
  {
    id: "cv-hospitality", name: "Restaurant manager", size: letter, tags: ["cv", "resume", "hospitality", "restaurant", "hotel", "letter size"],
    cv: { industry: "Hospitality", level: "Mid-career", ats: true, pair: "letter-hospitality" },
    theme: theme("#8c2f39", "#e6c2c6", "#2f5d50", "#2b2123", "DM Serif Display", "DM Sans"),
    draw(s) {
      s.box(0, 0, letter.width, 150, "#f7ecec", { name: "Header panel" });
      new Column(s, 60, 34, 696, { gap: 24, title: { size: 20, weight: "400" }, details: { size: 13.5, line: 1.45 } })
        .text("Sofia Marino", "Name", { size: 42, font: "heading", color: "primary", line: 1.05 })
        .text("Restaurant manager", "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text("sofia@marino.example   ·   555 0172   ·   San Diego, California", "Contact", { size: 13.5, line: 1.45, link: "sofia@marino.example" }, 8);
      new Column(s, 60, 180, 696, { gap: 24, title: { size: 20, weight: "400" }, details: { size: 13.5, line: 1.45 } })
        .title("Profile", true)
        .details("Restaurant manager with nine years in busy dining rooms, from serving tables to running the whole floor. Guests come back, staff stay, and the numbers add up.")
        .title("Experience")
        .jobs([
          ["Restaurant Manager, Harbor & Vine", "2021 – Present", "Run a 140-seat restaurant with 38 staff and $4.2 million in yearly sales\nRaised the average guest rating from 4.2 to 4.7 stars\nHalved staff turnover with fair rotas and steady training"],
          ["Assistant Manager, Casa Lumi", "2017 – 2021", "Managed private events for up to 200 guests\nTrained 60 servers on wine and allergens"],
          ["Server and Shift Lead, Casa Lumi", "2015 – 2017", "Led evening shifts and handled the cash close"],
        ])
        .title("Skills")
        .details("Staff scheduling and training\nFood safety and allergen control\nStock and cost control\nTill and reservation systems", { list: "bullet" })
        .title("Certifications")
        .details("Food protection manager certificate, 2024\nResponsible alcohol service, 2025", { list: "bullet" })
        .title("Education")
        .jobs([["Certificate in Hospitality Management, Bayside College", "2014 – 2015", "Studied while working evening shifts."]])
        .title("Languages")
        .details("English: fluent, Italian: native, Spanish: conversational");
    },
  },
  // Designed layouts: two columns and colour panels, for applications read by people.
  {
    id: "cv-consultant", name: "Consultant", size: a4, tags: ["cv", "resume", "consulting", "strategy", "two columns"],
    cv: { industry: "Business and consulting", level: "Senior", ats: false, pair: "letter-consultant" },
    theme: theme("#14213d", "#d6dbe5", "#b7791f", "#1d2433", "Montserrat", "Inter"),
    draw(s) {
      s.box(0, 0, a4.width, 150, "primary", { name: "Header panel" });
      s.box(520, 150, a4.width - 520, a4.height - 150, "#eef1f6", { name: "Sidebar panel" });
      s.text("Henrik Aalto", 56, 42, 440, { size: 40, font: "heading", weight: "700", color: "background", line: 1.1, spacing: -20, name: "Name" });
      s.text("Management consultant", 56, 94, 440, { size: 17, color: "#e9c46a", line: 1.25, name: "Headline" });
      new Column(s, 56, 184, 430, { title: { size: 18 }, details: { size: 13.5 } })
        .title("Profile", true)
        .details("Consultant with ten years helping banks, energy companies, and public bodies cut cost without cutting service. I like hard numbers, plain slides, and teams that keep going after we leave.")
        .title("Experience")
        .jobs([
          ["Senior Manager, Bridgewater Partners", "2020 – Present", "Lead teams of four to eight on strategy and operations work\nHelped a regional bank save £40 million in 18 months\nGrew energy clients from two accounts to seven"],
          ["Consultant, Bridgewater Partners", "2016 – 2020", "Delivered 20 projects in retail, energy, and government\nBuilt the firm's first pricing toolkit"],
          ["Analyst, Nordlys Capital", "2014 – 2016", "Researched and valued companies for investors"],
        ])
        .title("Education")
        .jobs([["MSc Finance, University of Helsinki", "2012 – 2014", "Exchange term in Singapore."]]);
      new Column(s, 548, 184, 210, { title: { size: 15.5 }, details: { size: 13 } })
        .title("Contact", true)
        .details("henrik@aalto.example", { link: "henrik@aalto.example" })
        .details("020 5550 0107", { link: "02055500107" }, 3)
        .details("London, UK", {}, 3)
        .title("Expertise")
        .details("Strategy and growth\nCost reduction\nOperating models\nWorkshop facilitation", { list: "bullet" })
        .title("Industries")
        .details("Banking\nEnergy\nRetail\nPublic sector", { list: "bullet" })
        .title("Languages")
        .details("Finnish: native\nEnglish: fluent\nSwedish: fluent");
    },
  },
  {
    id: "cv-data", name: "Data analyst", size: a4, tags: ["cv", "resume", "data", "analyst", "two columns"],
    cv: { industry: "Technology", level: "Mid-career", ats: false, pair: "letter-data" },
    theme: theme("#3a2f8f", "#cbc6ee", "#c0394f", "#1e1b2e", "Space Grotesk", "Inter"),
    draw(s) {
      s.box(0, 0, a4.width, 170, "primary", { name: "Header panel" });
      s.text("Zara Qureshi", 48, 40, 520, { size: 42, font: "heading", weight: "700", color: "background", line: 1.1, spacing: -25, name: "Name" });
      s.text("Data analyst", 48, 96, 520, { size: 18, color: "#d9d4ff", line: 1.25, name: "Headline" });
      s.text("zara@qureshi.example   ·   020 5550 0115   ·   Manchester, UK", 48, 126, 600, { size: 13.5, color: "background", line: 1.45, name: "Contact", link: "zara@qureshi.example" });
      new Column(s, 48, 204, 196, { title: { size: 16 }, details: { size: 13 } })
        .title("Skills", true)
        .details("SQL and Python\nDashboards and reports\nA/B testing\nData cleaning\nStatistics", { list: "bullet" })
        .title("Tools")
        .details("BigQuery and dbt\nLooker and Power BI\nGit and Airflow", { list: "bullet" })
        .title("Languages")
        .details("English: native\nUrdu: fluent");
      new Column(s, 282, 204, 462, { title: { size: 18 }, details: { size: 13.5 } })
        .title("Profile", true)
        .details("Data analyst who helps product teams decide what to build next. Five years in online retail and travel, turning raw clicks into clear answers.")
        .title("Experience")
        .jobs([
          ["Data Analyst, Basketful", "2022 – Present", "Built the weekly sales dashboard read by 200 staff\nDesigned 40 A/B tests, one of which raised checkouts by 6%\nCut report run time from three hours to ten minutes"],
          ["Junior Analyst, Journeywise", "2020 – 2022", "Answered 30 data requests a week from marketing and product\nCleaned and documented the bookings data model"],
        ])
        .title("Projects")
        .jobs([["City cycling dashboard, open data", "2024", "Public dashboard of 2 million bike hire journeys"]])
        .title("Education")
        .jobs([["BSc Mathematics, University of Manchester", "2017 – 2020", "First class."]]);
    },
  },
];
