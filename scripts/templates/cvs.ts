import type { Definition, Paint, Studio, TextStyle, Theme } from "./dsl.ts";

// CVs and a matching letter at printed size, 96 pixels per inch. Layer names match
// the parts in src/blocks.ts, so blocks added later copy the template's own style.
const a4 = { width: 794, height: 1123 }, letter = { width: 816, height: 1056 };
const theme = (primary: string, secondary: string, accent: string, text: string, heading: string, body: string): Theme =>
  ({ primary, secondary, accent, background: "#ffffff", text, heading, body });

type Look = {
  title?: Partial<TextStyle>; details?: Partial<TextStyle>; job?: Partial<TextStyle>; dates?: Partial<TextStyle>;
  /** Line under section titles, or null for none. */
  rule?: Paint | null; gap?: number; upper?: boolean;
};
type Job = [title: string, dates: string, points: string];

/** Writes one column from top to bottom, using the real height of every text. */
class Column {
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
        .title("Boards and awards")
        .details("Board member, Pacific Apprenticeship Fund, since 2020\nRegional Manufacturer of the Year, 2022", { list: "bullet" });
    },
  },
  {
    id: "cv-first-job", name: "First job", size: letter, tags: ["cv", "resume", "letter size", "student", "graduate"],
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
  {
    id: "cv-letter", name: "Cover letter", size: a4, tags: ["cover letter", "cv", "application", "simple"],
    theme: theme("#1f3a2e", "#b9c6aa", "#7a5a34", "#2b332e", "Lora", "DM Sans"),
    draw(s) {
      const column = new Column(s, 60, 52, 674, { details: { size: 15, line: 1.6 } })
        .text("Maya Holloway", "Name", { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 })
        .text("Operations manager", "Headline", { size: 17, color: "accent", line: 1.25 }, 4)
        .text("maya@holloway.example   ·   020 5550 0131   ·   Leeds, UK", "Contact", { size: 14, line: 1.45, link: "maya@holloway.example" }, 10);
      s.rule(60, column.y + 16, 674, "secondary");
      column.y += 16;
      column
        .details("14 January 2027", {}, 30)
        .details("Hiring team\nRidge & Trail\n12 Example Street, Leeds", {}, 18)
        .details("Dear hiring team,", {}, 26)
        .details("I am applying for the regional operations role you advertised this month. For the past five years I have run two warehouses for Fern & Field, where my team cut late deliveries from 12% to 3%.", {}, 14)
        .details("What drew me to Ridge & Trail is your plan to open four stores without adding a third depot. I have done something similar: we absorbed 30% more orders by changing when routes were planned, not by hiring more drivers. I would enjoy working through the same problem with you.", {}, 14)
        .details("I also care about how people are treated while things change. Every supervisor on my team started on the warehouse floor, and most are still with us.", {}, 14)
        .details("My CV is attached. I would be glad to talk whenever suits you.", {}, 14)
        .details("Yours faithfully,", {}, 26)
        .text("Maya Holloway", "Signature", { size: 22, font: "heading", color: "primary", line: 1.2 }, 12);
    },
  },
];
