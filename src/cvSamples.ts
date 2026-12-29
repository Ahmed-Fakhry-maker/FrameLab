// The words of the CV templates: made-up people, kept apart from the designs in src/cvDesigns.ts.
// Sections are in the order a person would read them, whatever column a template puts them in.
import { newLook } from "./cv.ts";
import type { Body, Cv, Entry, Person, Section, SectionKind } from "./cv.ts";
import type { Span } from "./doc.ts";
import type { ListKind } from "./schema.ts";

type Sample = { person: Person; /** A portrait in public/templates/media. */ photo?: string; sections: Section[] };
/** Title, place, dates such as "2021 – present", and points. One point is a sentence, and more are a list. Projects can add links and tags. */
type Row = [title: string, place: string, dates: string, points: string, more?: Pick<Entry, "links" | "tags">];

const body = (text: string | Span[], list?: ListKind): Body =>
  ({ ...(list ? { list } : {}), lines: typeof text === "string" ? text.split("\n").map((line) => [{ text: line }]) : [text] });
const entry = ([title, place, dates, points, more]: Row): Entry => {
  const [first, last] = dates.split(" – "), years = /^\d{4}$/.test(first);
  return {
    id: "", title, ...(place ? { place } : {}),
    // A single year is when something was finished.
    ...(!years ? { when: dates } : last ? { from: first, to: last } : { to: first }),
    ...more, text: body(points, points.includes("\n") ? "bullet" : undefined),
  };
};
const words = (kind: SectionKind, list?: ListKind) => (text: string | Span[], look = list): Section => ({ id: kind, kind, text: body(text, look) });
const rows = (kind: SectionKind) => (list: Row[]): Section => ({ id: kind, kind, entries: list.map(entry) });
const profile = words("profile"), skills = words("skills", "bullet"), certificates = words("certificates"), awards = words("awards");
const publications = words("publications", "number"), volunteering = words("volunteering");
const experience = rows("experience"), education = rows("education"), projects = rows("projects");
/** One language on each line, such as "French: fluent". */
const languages = (text: string): Section => ({
  id: "languages", kind: "languages",
  entries: text.split("\n").map((line) => { const [title, level] = line.split(": "); return { id: "", title, level }; }),
});
const titled = (title: string, section: Section): Section => ({ ...section, title });
const custom = (title: string, text: string | Span[], list?: ListKind): Section =>
  ({ id: title.toLowerCase().replace(/\W+/g, "-"), kind: "custom", title, text: body(text, list) });

const samples: Record<string, Sample> = {
  "cv-classic": {
    person: { name: "Maya Holloway", headline: "Operations manager", email: "maya@holloway.example", phone: "020 5550 0131", city: "Leeds, UK", links: [] },
    sections: [
      profile("Operations manager with nine years in food and retail logistics. I simplify how teams plan their week, and I am looking for a regional role with a company that is growing carefully."),
      experience([
        ["Operations Manager", "Fern & Field", "2021 – present", "Cut late deliveries from 12% to 3% by rebuilding the weekly route plan\nLead a team of 24 across two warehouses and one customer desk\nMoved stock counts from paper to handheld scanners in three months"],
        ["Shift Supervisor", "Northgate Foods", "2017 – 2021", "Trained 40 new starters and halved first-month turnover\nRan the evening shift for a site shipping 9,000 orders a day"],
        ["Warehouse Assistant", "Northgate Foods", "2015 – 2017", "Picked, packed, and checked orders, then trained others to do the same"],
      ]),
      education([
        ["BA Business Management", "University of Leeds", "2012 – 2015", "Upper second class. Final project on reducing waste in chilled storage."],
      ]),
      skills("Route and shift planning\nBudgets up to £1.2 million\nExcel, Power BI, and warehouse systems\nCoaching first-time supervisors"),
      languages("English: native\nSpanish: conversational"),
    ],
  },
  "cv-sidebar": {
    person: { name: "Daniel Okoro", headline: "Senior product designer", email: "daniel@okoro.example", phone: "020 5550 0148", city: "Bristol, UK", links: [{ address: "okoro.example" }] },
    sections: [
      profile("I design public services that people can finish on the first try. Eight years across health, housing, and transport, usually as the only designer on a delivery team."),
      experience([
        ["Senior Designer", "Harbour Health", "2021 – present", "Redesigned appointment booking and raised completed bookings by 31%\nSet up monthly research with 60 patients, including screen reader users\nMentor two junior designers"],
        ["Product Designer", "Lowtide Housing", "2018 – 2021", "Turned a 14-page repair form into five questions\nBuilt the shared component library used by six teams"],
        ["Junior Designer", "Studio Wren", "2016 – 2018", "Designed sites for museums and charities from first sketch to launch"],
      ]),
      education([
        ["BSc Human-Centred Design", "Bristol", "2013 – 2016", "First class. Placement year with a city transport team."],
      ]),
      skills("Service design\nUser research\nFigma and prototyping\nWorkshop planning\nAccessibility reviews"),
      languages("English: native\nFrench: fluent\nIgbo: conversational"),
      certificates("Certified accessibility specialist, 2023\nService design diploma, 2020", "bullet"),
    ],
  },
  "cv-portrait": {
    person: { name: "Lina Haddad", headline: "Marketing lead", email: "lina@haddad.example", phone: "020 5550 0162", city: "Manchester, UK", links: [] },
    photo: "portrait-sage",
    sections: [
      profile("Marketing lead who enjoys the unglamorous parts: clear briefs, honest numbers, and campaigns that launch on time. Seven years with food, travel, and arts organizations."),
      experience([
        ["Marketing Lead", "Casa Norte", "2022 – present", "Grew newsletter readers from 8,000 to 52,000 in two years\nManage a team of four and a yearly budget of £300,000\nLaunched two store openings that sold out their first weekend"],
        ["Campaign Manager", "Ridge & Trail", "2019 – 2022", "Ran 35 seasonal campaigns across email, print, and social\nLowered the cost of each booking by 27%"],
        ["Marketing Assistant", "City Arts Trust", "2017 – 2019", "Wrote programs, posters, and weekly listings for three venues"],
      ]),
      education([
        ["BA English and Media", "Manchester", "2014 – 2017", "Edited the student magazine for two years."],
      ]),
      skills("Campaign planning\nEditing and proofreading\nPaid social and search\nEvents for up to 400 people\nBudget reporting"),
      languages("Arabic: native\nEnglish: fluent\nGerman: basic"),
      custom("Interests", "Open water swimming, radio drama, and community gardens"),
    ],
  },
  "cv-minimal": {
    person: { name: "Samuel Reyes", headline: "Financial analyst", email: "samuel@reyes.example", phone: "020 5550 0177", city: "Birmingham, UK", links: [] },
    sections: [
      titled("Summary", profile("Analyst with six years in energy and public transport. I build forecasts that non-finance colleagues can use, and explain what changed in plain words.")),
      experience([
        ["Financial Analyst", "Meridian Transit", "2020 – present", "Built the fare forecast used to set a £48 million yearly budget\nReduced month-end reporting from nine days to four\nPresent results to the board every quarter"],
        ["Junior Analyst", "Brightwell Energy", "2018 – 2020", "Checked 1,200 supplier invoices a month and recovered £90,000 in errors\nReplaced six spreadsheets with one shared cost model"],
      ]),
      education([
        ["Chartered Management Accountant", "", "2021", "Passed every paper at the first attempt."],
        ["BSc Economics", "University of Birmingham", "2015 – 2018", "First class. Dissertation on regional bus fares."],
      ]),
      skills("Forecasting and budgeting\nExcel, SQL, and Power BI\nPresenting to people outside finance"),
      volunteering("Treasurer for a neighbourhood sports club with 180 members since 2019."),
    ],
  },
  "cv-executive": {
    person: { name: "Eleanor Whitcombe", headline: "Chief operating officer", email: "eleanor@whitcombe.example", phone: "555 0119", city: "Portland, Oregon", links: [] },
    sections: [
      profile("Operating executive who has led two manufacturers from regional to national scale. Known for steady plans, low staff turnover, and factories that run safely."),
      experience([
        ["Chief Operating Officer", "Cascade Tool Works", "2019 – present", "Grew yearly revenue from $80 million to $210 million in five years\nOpened two plants on budget and created 340 jobs\nCut workplace injuries by 62%"],
        ["Vice President of Operations", "Alder Homeware", "2013 – 2019", "Brought 11 suppliers down to 4 and saved $6 million a year\nIntroduced profit sharing for all 900 employees"],
        ["Plant Director", "Alder Homeware", "2008 – 2013", "Led a plant of 260 people to its first year without a missed shipment"],
      ]),
      education([
        ["MBA", "Oregon Graduate School of Business", "2006 – 2008", "Focus on manufacturing strategy."],
        ["BS Industrial Engineering", "Cascadia University", "1999 – 2003", "Graduated with honors."],
      ]),
      custom("Board roles", "Board member, Pacific Apprenticeship Fund, since 2020\nTrustee, Portland Makers Trust, 2016 – 2021", "bullet"),
      awards("Regional Manufacturer of the Year, 2022"),
    ],
  },
  "cv-first-job": {
    person: { name: "Priya Nair", headline: "Computer science graduate", email: "priya@nair.example", phone: "555 0184", city: "", links: [{ address: "nair.example/projects" }] },
    sections: [
      titled("About me", profile("Recent graduate who likes finishing things. I have shipped two small apps that people use, and I am looking for a first role on a team that reviews code kindly and often.")),
      projects([
        ["Bus Buddy", "Android app", "2025", "Shows live arrivals for a campus of 18,000 students\nReached 2,300 weekly users in the first term",
          { tags: ["Kotlin", "Android", "Room"], links: [{ address: "nair.example/bus-buddy", label: "Code" }] }],
        ["Pantry", "web app", "2024", "Tracks what a food bank has in stock and what it needs\nBuilt with two classmates and still used every day",
          { tags: ["TypeScript", "React", "PostgreSQL"], links: [{ address: "nair.example/pantry", label: "Code" }, { address: "pantry.nair.example", label: "Demo" }] }],
      ]),
      education([
        ["BS Computer Science", "Lakeside University", "2021 – 2025", "Grade average of 3.7. Courses in databases, networks, and human-computer interaction."],
      ]),
      titled("Work experience", experience([
        ["Library Assistant", "Lakeside University", "2022 – 2025", "Helped up to 80 students a shift find books, rooms, and equipment\nWrote the guide that new assistants now follow"],
      ])),
      skills("TypeScript, Python, and Kotlin\nSQL and simple data models\nWriting clear instructions"),
      languages("English: native\nMalayalam: fluent"),
    ],
  },
  "cv-creative": {
    person: { name: "Jonah Ekström", headline: "Illustrator and art director", email: "jonah@ekstrom.example", phone: "020 5550 0193", city: "Glasgow, UK", links: [] },
    photo: "portrait-amber",
    sections: [
      profile("I draw for books, packaging, and the occasional mural. Clients come back because the first sketch is early and the last file is tidy."),
      experience([
        ["Art Director", "Paper Lantern Press", "2020 – present", "Commissioned covers for 64 titles, 5 of them award winners\nLead a small team of three designers"],
        ["Freelance Illustrator", "", "2015 – 2020", "Worked with 70 clients, from bakeries to a national museum\nPainted six public murals across Scotland"],
        ["Designer", "Studio Kestrel", "2012 – 2015", "Designed packaging for tea, coffee, and chocolate"],
      ]),
      education([
        ["BA Illustration", "Glasgow", "2009 – 2012", "Winner of the final year drawing prize."],
      ]),
      skills("Book covers\nBrand illustration\nHand lettering\nPrint production\nArt direction"),
      custom("Tools", "Ink and gouache\nProcreate\nInDesign and Illustrator", "bullet"),
      awards("Northern Book Cover of the Year, 2023\nYoung Illustrator shortlist, 2016", "bullet"),
      custom("Portfolio", [{ text: "ekstrom.example", link: "ekstrom.example" }]),
    ],
  },
  "cv-tech": {
    person: { name: "Amina Vale", headline: "Platform engineer", email: "amina@vale.example", phone: "", city: "Remote, based in Cardiff", links: [{ address: "vale.example" }] },
    sections: [
      profile("I make it boring to release software. Eight years in backend and infrastructure, with a soft spot for good error messages."),
      experience([
        ["Platform Engineer", "Harbourline", "2021 – present", "Cut average build time from 22 minutes to 6\nMoved 40 services to one deployment path with no planned downtime\nRun the on-call rota and write the follow-up reports"],
        ["Backend Engineer", "Wave Labs", "2018 – 2021", "Built the billing service that handles 3 million events a day\nBrought test coverage from 30% to 85%"],
        ["Developer", "Fieldnote", "2016 – 2018", "Shipped the first public API and its documentation"],
      ]),
      titled("Open source", projects([
        ["Tidepool", "deployment tool", "2020 – present", "Creator and maintainer. 4,100 stars and 60 contributors.\nUsed by two universities and a weather service",
          { tags: ["Go", "Kubernetes", "Terraform"], links: [{ address: "vale.example/tidepool", label: "Code" }, { address: "tidepool.vale.example", label: "Docs" }] }],
      ])),
      education([
        ["MEng Software Engineering", "Cardiff", "2012 – 2016", "First class. Thesis on caching for slow networks."],
      ]),
      titled("Languages and tools", skills("Go, TypeScript, and Python\nPostgreSQL and Redis\nKubernetes and Terraform\nGitHub Actions\nOpenTelemetry")),
      custom("Talks", "Deploys on a Friday, 2024\nLogs people can read, 2022", "bullet"),
      titled("Spoken languages", languages("English: native\nWelsh: fluent")),
    ],
  },
  "cv-academic": {
    person: { name: "Dr. Tomás Arriaga", headline: "Lecturer in coastal ecology", email: "tomas@arriaga.example", phone: "020 5550 0155", city: "Plymouth, UK", links: [] },
    sections: [
      custom("Research interests", "Salt marsh recovery, long-term field monitoring, and how coastal communities use scientific data."),
      titled("Positions", experience([
        ["Lecturer", "Southwest Marine Institute", "2020 – present", "Lead a group of three doctoral students and one technician\nTeach field methods to 90 undergraduates a year"],
        ["Postdoctoral Researcher", "Bay Research Centre", "2016 – 2020", "Ran a five-year survey of 14 restored marshes"],
      ])),
      education([
        ["PhD Marine Biology", "University of Galicia", "2012 – 2016", "Thesis: Sediment and seedling survival in restored marshes."],
        ["MSc Ecology", "University of Galicia", "2010 – 2012", "Awarded with distinction."],
      ]),
      titled("Selected publications", publications("Arriaga, T. (2024). Ten winters of marsh recovery. Example Journal of Coastal Studies, 12, 41–58.\nArriaga, T. and Bell, R. (2021). Counting seedlings from the air. Example Field Methods, 7, 9–22.\nArriaga, T. (2018). What the tide leaves behind. Example Ecology Letters, 3, 101–115.")),
      custom("Grants and service", "Coastal Futures grant, £240,000, 2022\nReviewer for three journals\nOrganizer of a yearly field school", "bullet"),
      languages("Spanish: native\nEnglish: fluent\nGalician: fluent"),
    ],
  },
  "cv-graduate": {
    person: { name: "Grace Adeyemi", headline: "Economics graduate", email: "grace@adeyemi.example", phone: "555 0126", city: "Chicago, Illinois", links: [] },
    sections: [
      profile("Economics graduate who enjoys turning messy data into a clear recommendation. I am looking for an analyst role where I can learn from experienced consultants and work with clients early."),
      education([
        ["BA Economics", "Lakeshore University", "2022 – 2026", "Grade average of 3.8 and on the dean's list every semester\nFinal project: pricing a bike share scheme for students"],
      ]),
      experience([
        ["Strategy Intern", "Northpoint Advisory", "Summer 2025", "Built a market sizing model used in a retail client's board pack\nInterviewed 25 store managers and summarized what they needed"],
        ["Student Ambassador", "Lakeshore University", "2023 – 2026", "Led campus tours for 1,200 visiting families\nTrained eight new ambassadors each fall"],
      ]),
      projects([
        ["Midwest Business Challenge", "case competition", "2025", "Second place out of 40 teams with a delivery plan for a regional grocer."],
      ]),
      skills("Excel models and pivot tables\nSQL and Tableau\nResearch interviews\nPresenting to small groups"),
      volunteering("Tax return helper at a community center, 2024 and 2025 seasons."),
    ],
  },
  "cv-software": {
    person: { name: "Mateo Ferreira", headline: "Senior software engineer", email: "mateo@ferreira.example", phone: "020 5550 0112", city: "London, UK", links: [{ address: "ferreira.example" }] },
    sections: [
      titled("Summary", profile("Backend engineer with ten years building payment and booking systems. I care about steady releases, readable code, and helping newer engineers grow.")),
      experience([
        ["Senior Software Engineer", "Ledgerly", "2021 – present", "Led the rebuild of card payments, now handling 4 million transactions a day\nCut failed payouts by 38% with better retries and alerts\nRun design reviews and mentor four engineers"],
        ["Software Engineer", "TripNest", "2017 – 2021", "Built the search service behind 60,000 hotel bookings a week\nMoved the team from monthly to daily releases"],
        ["Junior Developer", "Brightside Digital", "2015 – 2017", "Delivered web apps for retail and charity clients"],
      ]),
      titled("Technical skills", skills("Languages: Java, Kotlin, TypeScript, and Go\nData: PostgreSQL, Kafka, and Redis\nCloud: AWS, Docker, Kubernetes, and Terraform\nPractices: testing, code review, and incident response")),
      education([
        ["BSc Computer Science", "University of Leeds", "2011 – 2014", "First class. Final project on fraud detection."],
      ]),
      titled("Certifications", certificates("Cloud architecture certificate, 2023\nKubernetes administrator certificate, 2022", "bullet")),
    ],
  },
  "cv-nurse": {
    person: { name: "Hannah Mbeki", headline: "Registered adult nurse", email: "hannah@mbeki.example", phone: "020 5550 0138", city: "Nottingham, UK", links: [] },
    sections: [
      profile("Registered nurse with seven years on acute medical and surgical wards. Calm in busy shifts, careful with records, and known for clear handovers. Looking for a senior staff nurse role."),
      experience([
        ["Staff Nurse", "Acute Medical Unit, Trentside Hospital", "2021 – present", "Care for up to eight patients a shift on a 32-bed unit\nLead the ward's falls prevention work, which cut falls by 25%\nSupervise and assess nursing students on placement"],
        ["Staff Nurse", "Surgical Ward, Trentside Hospital", "2018 – 2021", "Prepared patients for surgery and managed their recovery\nTrained colleagues on the new electronic records system"],
        ["Healthcare Assistant", "Meadowbank Care Home", "2015 – 2018", "Supported 40 residents with daily care while studying"],
      ]),
      titled("Licences and certifications", certificates("Registered adult nurse, registration current\nAdvanced life support, renewed 2025\nIntravenous therapy and cannulation", "bullet")),
      education([
        ["BSc Adult Nursing", "University of Nottingham", "2015 – 2018", "Placements in emergency, community, and older people's care."],
      ]),
      skills("Patient assessment and early warning scores\nMedicines management\nWound care\nElectronic patient records"),
    ],
  },
  "cv-legal": {
    person: { name: "Charlotte Fenwick", headline: "Senior associate, employment law", email: "charlotte@fenwick.example", phone: "020 5550 0174", city: "London, UK", links: [] },
    sections: [
      profile("Employment solicitor with nine years advising employers and senior executives. I take tribunal claims from first letter to hearing and write advice that busy managers can act on."),
      experience([
        ["Senior Associate", "Hartley Rowe LLP", "2021 – present", "Run a caseload of 35 tribunal claims and settle most before hearing\nAdvised a retailer with 6,000 staff on a national restructure\nTrain junior lawyers and lead the team's client seminars"],
        ["Associate", "Marsh & Quill", "2016 – 2021", "Drafted contracts, policies, and settlement agreements\nWorked on a two-week discrimination hearing as junior to counsel"],
        ["Trainee Solicitor", "Marsh & Quill", "2014 – 2016", "Seats in employment, property, litigation, and corporate law"],
      ]),
      titled("Licences and certifications", certificates("Admitted as a solicitor in England and Wales, 2016\nAccredited mediator, 2022", "bullet")),
      education([
        ["Legal Practice Course", "City Law School", "2013 – 2014", "Distinction."],
        ["LLB Law", "University of Durham", "2010 – 2013", "Upper second class."],
      ]),
      skills("Tribunal claims and appeals\nRestructuring and redundancy\nNegotiation and settlement\nClear written advice"),
    ],
  },
  "cv-sales": {
    person: { name: "Marcus Bell", headline: "Account executive", email: "marcus@bell.example", phone: "555 0143", city: "Denver, Colorado", links: [] },
    sections: [
      titled("Summary", profile("Account executive who has beaten quota five years running, selling software to mid-sized companies. I win by listening first and keeping promises after the contract is signed.")),
      experience([
        ["Account Executive", "Summit Cloud", "2022 – present", "Closed $2.4 million in new business in 2025, 128% of quota\nShortened the average sales cycle from 94 days to 61\nPresident's Club in 2023 and 2025"],
        ["Sales Development Representative", "Summit Cloud", "2020 – 2022", "Booked 410 qualified meetings, the most on a team of 12\nWrote the outreach guide the team still uses"],
        ["Retail Sales Associate", "Peak Outfitters", "2017 – 2020", "Top seller in the store for six quarters"],
      ]),
      custom("Achievements", "Grew one account from $40,000 to $310,000 a year\nWon back three customers who had left for a competitor", "bullet"),
      skills("Discovery calls and demos\nNegotiation and forecasting\nSalesforce and HubSpot"),
      education([
        ["BS Communication", "Front Range University", "2013 – 2017", "Captain of the debate team."],
      ]),
    ],
  },
  "cv-finance-director": {
    person: { name: "Victoria Osei", headline: "Chief financial officer", email: "victoria@osei.example", phone: "555 0167", city: "Atlanta, Georgia", links: [] },
    sections: [
      titled("Professional summary", profile("Finance executive with 20 years in healthcare and consumer businesses. I have led two companies through a sale and built finance teams that close the books in five days.")),
      titled("Professional experience", experience([
        ["Chief Financial Officer", "Brookfield Care Group", "2019 – present", "Raised $350 million to open 14 new clinics\nLed the sale of the company to a national provider\nBuilt a finance team of 45 across three states"],
        ["Vice President of Finance", "Orchard Foods", "2012 – 2019", "Freed $28 million of working capital in two years\nCompleted three acquisitions and joined their systems within a year"],
        ["Finance Manager", "Orchard Foods", "2006 – 2012", "Ran budgets and forecasts for a $600 million division"],
      ])),
      custom("Board roles", "Audit committee chair, Southern Housing Trust, since 2021\nTreasurer, Atlanta Youth Music, 2016 – 2022", "bullet"),
      education([
        ["MBA", "Peachtree School of Business", "2004 – 2006", "Concentration in finance."],
        ["BS Accounting", "Georgia Coastal University", "1998 – 2002", "Graduated summa cum laude."],
      ]),
      titled("Certifications", certificates("Certified public accountant")),
    ],
  },
  "cv-career-change": {
    person: { name: "Owen Price", headline: "Teacher moving into learning design", email: "owen@price.example", phone: "020 5550 0186", city: "Cardiff, UK", links: [{ address: "price.example/portfolio" }] },
    sections: [
      profile("Science teacher of eight years, now moving into workplace learning design. I plan lessons that hold attention, measure what people learned, and change what does not work."),
      skills("Designing courses from first idea to final quiz\nWriting clear instructions and short videos\nRunning workshops for adults\nArticulate Rise, Figma, and Google Workspace"),
      projects([
        ["Staff training course", "Cwm Valley School", "2024", "Six online modules on new marking software for 70 teachers\n92% finished it in the first month, without reminders"],
        ["Online revision course", "volunteer", "2023", "Recorded 30 short lessons that 1,400 students have used"],
      ]),
      experience([
        ["Teacher of Science", "Cwm Valley School", "2018 – present", "Teach 180 students a year, aged 11 to 18\nRaised top grades in my classes from 31% to 47%\nMentor new teachers in their first year"],
        ["Teacher of Science", "Riverside Academy", "2017 – 2018", "Planned and taught science to students aged 11 to 16"],
      ]),
      education([
        ["PGCE Secondary Science", "Cardiff University", "2016 – 2017", "Qualified teacher status. BSc Biology, Swansea, 2013 – 2016."],
      ]),
      titled("Training", certificates("Instructional design certificate, 2025\nLearning analytics short course, 2024", "bullet")),
    ],
  },
  "cv-engineer": {
    person: { name: "Ravi Chandran", headline: "Chartered civil engineer", email: "ravi@chandran.example", phone: "020 5550 0129", city: "Glasgow, UK", links: [] },
    sections: [
      profile("Civil engineer with eight years designing roads, drainage, and flood defences. Chartered, comfortable on site, and good at explaining designs to councils and residents."),
      experience([
        ["Senior Engineer", "Clyde & Forth Consulting", "2022 – present", "Lead design of a £14 million flood scheme protecting 600 homes\nManage four engineers and two technicians\nPresent designs at public meetings and council committees"],
        ["Civil Engineer", "Ironbridge Infrastructure", "2017 – 2022", "Designed drainage for 12 kilometres of new road\nSupervised contractors on site for an 18-month bridge project"],
      ]),
      education([
        ["MEng Civil Engineering", "University of Strathclyde", "2012 – 2017", "First class. Year in industry with a water company."],
      ]),
      titled("Licences and certifications", certificates("Chartered engineer, 2021\nSite safety certificate, renewed 2025", "bullet")),
      skills("Drainage and flood modelling\nRoad and junction design\nAutoCAD Civil 3D and InfoWorks\nCost estimates and contract management"),
    ],
  },
  "cv-project-manager": {
    person: { name: "Daniela Ruiz", headline: "Senior project manager", email: "daniela@ruiz.example", phone: "555 0158", city: "Austin, Texas", links: [] },
    sections: [
      titled("Summary", profile("Project manager with eleven years delivering technology and facilities projects worth up to $25 million. I keep plans honest, risks visible, and sponsors informed before they need to ask.")),
      experience([
        ["Senior Project Manager", "Lonestar Health Systems", "2020 – present", "Moved 1,800 staff to a new $25 million campus, two weeks early\nRun a portfolio of nine projects and a team of five managers\nIntroduced monthly risk reviews now used across the company"],
        ["Project Manager", "Copperline Logistics", "2015 – 2020", "Rolled out warehouse software to 14 sites with no lost orders\nBrought projects in at 4% under budget on average"],
        ["Project Coordinator", "Copperline Logistics", "2013 – 2015", "Kept plans, budgets, and minutes for six projects at once"],
      ]),
      titled("Certifications", certificates("Project Management Professional, 2016\nAgile practitioner certificate, 2021", "bullet")),
      skills("Planning, budgets, and risk management\nStakeholder and supplier management\nJira, Smartsheet, and MS Project"),
      education([
        ["BBA Management", "Hill Country University", "2009 – 2013", "Minor in information systems."],
      ]),
    ],
  },
  "cv-teacher": {
    person: { name: "Fiona Lennox", headline: "Primary school teacher", email: "fiona@lennox.example", phone: "020 5550 0191", city: "Edinburgh, UK", links: [] },
    sections: [
      profile("Primary teacher with six years in busy city schools. I plan lessons every child can join, keep parents in the loop, and lead my school's reading work."),
      experience([
        ["Class Teacher", "Leith Walk Primary", "2021 – present", "Teach a class of 28 children aged 8 and 9\nLead reading across the school: pupils meeting their targets rose from 64% to 81%\nRun the after-school coding club"],
        ["Class Teacher", "Portobello Primary", "2019 – 2021", "Taught children aged 5 to 7 and planned with a team of three"],
      ]),
      education([
        ["PGDE Primary Education", "University of Edinburgh", "2018 – 2019", "Fully registered teacher."],
        ["MA English Literature", "University of Aberdeen", "2014 – 2018", "Upper second class."],
      ]),
      skills("Lesson planning for mixed abilities\nAssessment and progress reports\nSupporting children with additional needs\nWorking with parents and carers"),
      certificates("Child protection training, renewed 2025\nFirst aid at work, 2024", "bullet"),
    ],
  },
  "cv-hospitality": {
    person: { name: "Sofia Marino", headline: "Restaurant manager", email: "sofia@marino.example", phone: "555 0172", city: "San Diego, California", links: [] },
    sections: [
      profile("Restaurant manager with nine years in busy dining rooms, from serving tables to running the whole floor. Guests come back, staff stay, and the numbers add up."),
      experience([
        ["Restaurant Manager", "Harbor & Vine", "2021 – present", "Run a 140-seat restaurant with 38 staff and $4.2 million in yearly sales\nRaised the average guest rating from 4.2 to 4.7 stars\nHalved staff turnover with fair rotas and steady training"],
        ["Assistant Manager", "Casa Lumi", "2017 – 2021", "Managed private events for up to 200 guests\nTrained 60 servers on wine and allergens"],
        ["Server and Shift Lead", "Casa Lumi", "2015 – 2017", "Led evening shifts and handled the cash close"],
      ]),
      skills("Staff scheduling and training\nFood safety and allergen control\nStock and cost control\nTill and reservation systems"),
      titled("Certifications", certificates("Food protection manager certificate, 2024\nResponsible alcohol service, 2025", "bullet")),
      education([
        ["Certificate in Hospitality Management", "Bayside College", "2014 – 2015", "Studied while working evening shifts."],
      ]),
      languages("English: fluent\nItalian: native\nSpanish: conversational"),
    ],
  },
  "cv-consultant": {
    person: { name: "Henrik Aalto", headline: "Management consultant", email: "henrik@aalto.example", phone: "020 5550 0107", city: "London, UK", links: [] },
    sections: [
      profile("Consultant with ten years helping banks, energy companies, and public bodies cut cost without cutting service. I like hard numbers, plain slides, and teams that keep going after we leave."),
      experience([
        ["Senior Manager", "Bridgewater Partners", "2020 – present", "Lead teams of four to eight on strategy and operations work\nHelped a regional bank save £40 million in 18 months\nGrew energy clients from two accounts to seven"],
        ["Consultant", "Bridgewater Partners", "2016 – 2020", "Delivered 20 projects in retail, energy, and government\nBuilt the firm's first pricing toolkit"],
        ["Analyst", "Nordlys Capital", "2014 – 2016", "Researched and valued companies for investors"],
      ]),
      education([
        ["MSc Finance", "University of Helsinki", "2012 – 2014", "Exchange term in Singapore."],
      ]),
      titled("Expertise", skills("Strategy and growth\nCost reduction\nOperating models\nWorkshop facilitation")),
      custom("Industries", "Banking\nEnergy\nRetail\nPublic sector", "bullet"),
      languages("Finnish: native\nEnglish: fluent\nSwedish: fluent"),
    ],
  },
  "cv-data": {
    person: { name: "Zara Qureshi", headline: "Data analyst", email: "zara@qureshi.example", phone: "020 5550 0115", city: "Manchester, UK", links: [] },
    sections: [
      profile("Data analyst who helps product teams decide what to build next. Five years in online retail and travel, turning raw clicks into clear answers."),
      experience([
        ["Data Analyst", "Basketful", "2022 – present", "Built the weekly sales dashboard read by 200 staff\nDesigned 40 A/B tests, one of which raised checkouts by 6%\nCut report run time from three hours to ten minutes"],
        ["Junior Analyst", "Journeywise", "2020 – 2022", "Answered 30 data requests a week from marketing and product\nCleaned and documented the bookings data model"],
      ]),
      projects([
        ["City cycling dashboard", "open data", "2024", "Public dashboard of 2 million bike hire journeys"],
      ]),
      education([
        ["BSc Mathematics", "University of Manchester", "2017 – 2020", "First class."],
      ]),
      skills("SQL and Python\nDashboards and reports\nA/B testing\nData cleaning\nStatistics"),
      custom("Tools", "BigQuery and dbt\nLooker and Power BI\nGit and Airflow", "bullet"),
      languages("English: native\nUrdu: fluent"),
    ],
  },

  // Drawn only on CV pages, with no matching letter in the library.
  "cv-margin": {
    person: { name: "Elif Demir", headline: "Management consultant", email: "elif@demir.example", phone: "020 5550 0186", city: "London, UK", links: [{ address: "linkedin.com/in/elifdemir" }] },
    sections: [
      profile("Consultant with six years helping retailers and public bodies decide what to stop doing. I turn messy data into a short list of choices, and stay long enough to see the plan work."),
      experience([
        ["Senior Consultant", "Thornbury Partners", "2022 – present", "Led a cost review for a 140-store retailer that saved £9 million a year\nRun workshops with boards and front-line staff in the same week\nCoach three analysts through their first client projects"],
        ["Consultant", "Thornbury Partners", "2020 – 2022", "Rebuilt a council's waiting list model, which cut average waits by five weeks\nWrote the business case for a £40 million digital programme"],
        ["Business Analyst", "Greyfield Retail", "2018 – 2020", "Built the weekly sales dashboard used by 60 regional managers"],
      ]),
      education([["BSc Economics", "London School of Economics", "2015 – 2018", "Upper second class. Dissertation on pricing in local markets."]]),
      skills("Cost and operating model reviews\nExcel modelling and SQL\nWorkshop facilitation\nWriting for boards"),
      languages("English: fluent\nTurkish: native\nGerman: conversational"),
    ],
  },
  "cv-timeline": {
    person: { name: "Callum Reid", headline: "Mechanical design engineer", email: "callum@reid.example", phone: "020 5550 0193", city: "Sheffield, UK", links: [] },
    sections: [
      profile("Mechanical engineer with seven years designing pumps and valves for water and energy plants. I like the step from drawing to factory floor, and I make parts that are easy to build and repair."),
      experience([
        ["Senior Design Engineer", "Hallam Flow Systems", "2021 – present", "Redesigned a pump housing that is 18% lighter and passed every pressure test first time\nLead design reviews for a team of five engineers\nCut the parts on our main valve from 46 to 31"],
        ["Design Engineer", "Hallam Flow Systems", "2018 – 2021", "Took three products from first sketch to production\nWrote the test plans used by the factory's quality team"],
        ["Graduate Engineer", "Don Valley Castings", "2017 – 2018", "Worked on the foundry floor, in quality, and in the drawing office"],
      ]),
      education([["MEng Mechanical Engineering", "University of Sheffield", "2013 – 2017", "First class. Final project on vibration in small pumps."]]),
      titled("Licences and certifications", certificates("Incorporated engineer, 2022\nSix Sigma green belt, 2020", "bullet")),
      skills("SolidWorks and Creo\nFinite element analysis\nDesign for manufacture\nTolerance stacks and drawings"),
    ],
  },
  "cv-rail": {
    person: { name: "Amara Nwosu", headline: "Front office manager", email: "amara@nwosu.example", phone: "020 5550 0157", city: "Edinburgh, UK", links: [] },
    photo: "portrait-olive",
    sections: [
      profile("Hotel manager with eight years at the front desk and behind it. I make arrivals feel easy, keep the team steady on the busiest nights, and look after the numbers that owners ask about."),
      experience([
        ["Front Office Manager", "The Calton Hotel", "2021 – present", "Lead 22 receptionists, porters, and night staff in a 180-room hotel\nRaised guest review scores from 8.4 to 9.1 in two years\nMoved check-in to tablets, which cut queues at peak times by half"],
        ["Guest Relations Supervisor", "Lochside Resort", "2018 – 2021", "Planned arrivals for weddings and groups of up to 300 guests\nTrained new staff on complaints and room upgrades"],
        ["Receptionist", "Lochside Resort", "2016 – 2018", "Welcomed guests, handled bookings, and closed the night audit"],
      ]),
      education([["HND Hospitality Management", "Edinburgh College", "2014 – 2016", "Placement at a city centre hotel."]]),
      skills("Rotas and training\nRoom pricing and upselling\nOpera and booking systems\nHandling complaints"),
      languages("English: native\nIgbo: fluent\nFrench: conversational"),
      certificates("First aid at work, renewed 2025\nPersonal licence for alcohol sales", "bullet"),
    ],
  },
  "cv-photo": {
    person: { name: "Johanna Weber", headline: "Physiotherapist", email: "johanna@weber.example", phone: "020 5550 0168", city: "Cardiff, UK", links: [] },
    photo: "portrait-slate",
    sections: [
      profile("Physiotherapist with six years in hospital and community care. I help people get moving again after surgery and strokes, and I write plans that patients and families can follow at home."),
      experience([
        ["Senior Physiotherapist", "Taff Valley Hospital", "2022 – present", "Run the stroke rehabilitation clinic, seeing 30 patients a week\nStarted a group exercise class that shortened hospital stays by two days\nSupervise four junior physiotherapists and students"],
        ["Physiotherapist", "Cardiff Community Health", "2019 – 2022", "Treated patients at home after falls and joint replacements\nSet up home exercise videos in English and Welsh"],
      ]),
      titled("Licences and certifications", certificates("Registered physiotherapist, registration current\nAcupuncture for pain, 2023", "bullet")),
      education([["BSc Physiotherapy", "Cardiff University", "2016 – 2019", "Placements in intensive care, sports injuries, and older people's care."]]),
      skills("Neurological rehabilitation\nFalls prevention\nExercise plans and patient teaching\nElectronic patient records"),
      languages("German: native\nEnglish: fluent\nWelsh: basic"),
    ],
  },

  // Two pages each, for people with a long record.
  "cv-senior": {
    person: { name: "Margaret Osei", headline: "Chief operating officer", email: "margaret@osei.example", phone: "020 5550 0199", city: "Birmingham, UK", links: [{ address: "osei.example" }] },
    sections: [
      profile("Operations executive with 24 years in transport, energy, and public services. I take over organizations that have outgrown how they work, and leave them calmer, safer, and easier to run. Used to regulated settings, union partnership, and boards that ask hard questions."),
      titled("Highlights", custom("Highlights", "Turned a yearly loss of £11 million into a surplus of £4 million within three years\nBrought serious injuries at work down by 62% across 40 depots\nLed 3,100 people through a merger with no strike days\nWon a ten-year regional rail contract worth £780 million", "bullet")),
      experience([
        ["Chief Operating Officer", "Meridian Transit Group", "2019 – present", "Run daily service for 1.4 million passengers a week, with a budget of £310 million\nMerged two control rooms and cut the time to restore service after a fault from 48 to 19 minutes\nReplaced 260 diesel buses with electric ones, on time and £6 million under budget\nSet up a weekly meeting where depot staff put problems straight to the board"],
        ["Director of Operations", "Northern Grid Services", "2014 – 2019", "Led 1,200 engineers and planners who keep power on for 2 million homes\nBrought emergency repairs back in house and saved £3.5 million a year\nRebuilt storm planning after the 2015 floods, which halved the time homes spent without power\nAgreed a five-year deal on hours and pay with three unions"],
        ["Head of Service Delivery", "Calder City Council", "2009 – 2014", "Ran waste, roads, and parks for 480,000 residents\nMoved to collection routes planned by data and cut fuel use by a fifth\nKept every library open through a 14% budget cut by sharing buildings with health clinics"],
        ["Depot General Manager", "Meridian Buses", "2004 – 2009", "Managed 340 drivers, mechanics, and planners at the busiest depot in the region\nRaised on-time departures from 81% to 95%\nStarted an apprenticeship that has since trained 120 mechanics"],
        ["Operations Graduate", "Meridian Buses", "2001 – 2004", "Worked in every department, from the wash bay to timetable planning"],
      ]),
      custom("Board roles", "Trustee, Midlands Transport Museum, since 2021\nNon-executive director, Brightwater Housing, 2017 – 2023\nGovernor, Eastfield Technical College, 2012 – 2018", "bullet"),
      education([
        ["Executive MBA", "Ashdown Business School", "2011 – 2013", "Distinction. Dissertation on handing decisions to front-line teams."],
        ["BEng Mechanical Engineering", "University of Birmingham", "1998 – 2001", "First class."],
      ]),
      certificates("Chartered engineer, since 2008\nDirector certificate in company direction, 2016\nCertificate in occupational safety, 2006", "bullet"),
      awards("Operations leader of the year, Transport Forum, 2022\nSafety award for large employers, 2020", "bullet"),
      languages("English: native\nTwi: fluent\nFrench: conversational"),
    ],
  },
  "cv-scholar": {
    person: { name: "Dr. Ingrid Solheim", headline: "Reader in environmental history", email: "ingrid@solheim.example", phone: "020 5550 0204", city: "Edinburgh, UK", links: [{ address: "solheim.example/research" }] },
    sections: [
      custom("Research interests", "How fishing towns in the North Atlantic understood and argued about changing seas between 1750 and 1950. I work with harbor logs, church records, and letters, and I build open data sets that other historians can check and reuse."),
      titled("Positions", experience([
        ["Reader in Environmental History", "University of Lothian", "2019 – present", "Lead a group of four researchers and five doctoral students\nDirect the master's program in environmental history"],
        ["Lecturer in Modern History", "University of Lothian", "2013 – 2019", "Designed and taught six new courses for undergraduates\nSet up the harbor records project with three regional archives"],
        ["Research Fellow", "Bergen Maritime Institute", "2010 – 2013", "Transcribed and published 11,000 harbor log entries as open data"],
      ])),
      education([
        ["PhD History", "University of Bergen", "2006 – 2010", "Thesis: Cold water, warm rooms. Weather talk in Norwegian fishing towns, 1780 – 1880."],
        ["MA History", "University of Bergen", "2004 – 2006", "Awarded with distinction."],
        ["BA History and Geography", "University of Tromsø", "2001 – 2004", "First class."],
      ]),
      publications("Solheim, I. (2023). The Year the Herring Left. Example University Press.\nSolheim, I. and Reid, C. (2022). Counting storms in parish records. Example Journal of Climate History, 9, 112–139.\nSolheim, I. (2021). Who owns a harbor log? Example Archives Review, 44, 20–37.\nSolheim, I., Bakke, T. and Moreau, L. (2019). Open data for small archives. Example Digital History, 6, 1–24.\nSolheim, I. (2018). Talking about ice in Shetland, 1816 – 1840. Example Northern Studies, 31, 55–81.\nSolheim, I. (2016). Letters from the fish market. Example Journal of Everyday History, 12, 201–226.\nReid, C. and Solheim, I. (2015). Wind words. Example Language and Place, 3, 77–95.\nSolheim, I. (2012). Weather and worship on the west coast. Example Church History, 28, 140–163."),
      titled("Grants", projects([
        ["Harbor Records Online", "Example Humanities Council", "2020 – 2024", "£640,000 as principal investigator, with archives in Bergen, Lerwick, and Tórshavn"],
        ["Small Seas Network", "Nordic Research Fund", "2016 – 2018", "£85,000 for workshops that brought together 40 historians and ocean scientists"],
      ])),
      custom("Teaching", "Environmental history since 1700, for second-year students\nReading old handwriting, for master's students\nHistory with data, a summer school open to the public\nEight doctoral students supervised to completion", "bullet"),
      custom("Service", "Editor, Example Journal of Climate History, since 2021\nExternal examiner at two universities\nOrganizer of the yearly Coasts and Archives meeting, 2014 – 2019", "bullet"),
      titled("Awards and fellowships", awards("Prize for a first book in northern history, 2023\nVisiting fellow, Reykjavik Center for the Sea, 2017", "bullet")),
      languages("Norwegian: native\nEnglish: fluent\nDanish: fluent\nIcelandic: reading"),
    ],
  },
};

/** The example for CVs in Arabic, in any template. */
export const ARABIC_SAMPLE = "arabic";
const arabic: Sample = {
  person: { name: "نور الشامي", headline: "مديرة عمليات", email: "nour@alshami.example", phone: "+971 4 555 0131", city: "دبي، الإمارات", links: [] },
  sections: [
    profile("مديرة عمليات لديها تسع سنوات من الخبرة في الخدمات اللوجستية لقطاع الأغذية والتجزئة. أبسّط طريقة تخطيط الفرق لأسبوع العمل، وأبحث عن دور إقليمي في شركة تنمو بعناية."),
    experience([
      ["مديرة عمليات", "شركة الواحة للأغذية", "2021 – present", "خفضت التوصيلات المتأخرة من 12% إلى 3% بإعادة بناء خطة المسارات الأسبوعية\nأقود فريقًا من 24 شخصًا في مستودعين ومكتب لخدمة العملاء\nنقلت جرد المخزون من الورق إلى نظام SAP خلال ثلاثة أشهر"],
      ["مشرفة وردية", "أسواق النخيل", "2017 – 2021", "درّبت 40 موظفًا جديدًا وخفضت ترك العمل في الشهر الأول إلى النصف\nأدرت الوردية المسائية في موقع يشحن 9,000 طلب يوميًا"],
      ["مساعدة مستودع", "أسواق النخيل", "2015 – 2017", "جهزت الطلبات وراجعتها، ثم درّبت زملائي على ذلك"],
    ]),
    education([["بكالوريوس إدارة أعمال", "جامعة المثال", "2011 – 2015", "بتقدير جيد جدًا. مشروع التخرج عن تقليل الهدر في التخزين المبرد."]]),
    skills("تخطيط المسارات والورديات\nإدارة ميزانيات حتى 5 ملايين درهم\nMicrosoft Excel وPower BI وأنظمة المستودعات\nتدريب المشرفين الجدد"),
    languages("العربية: اللغة الأم\nالإنجليزية: بطلاقة"),
  ],
};

export const sampleIds = Object.keys(samples);
export const hasSample = (id: string) => id === ARABIC_SAMPLE || id in samples;
export const samplePhoto = (id: string) => samples[id]?.photo;
/** A CV filled with a template's sample words, and marked so they can be found again. Its photo is added by whoever has the file. */
export function sampleCv(id: string): Cv {
  const sample = id === ARABIC_SAMPLE ? arabic : samples[id];
  if (!sample) throw new Error(`No sample CV called ${id}`);
  return structuredClone({
    person: sample.person,
    sections: sample.sections.map((section) => section.entries
      ? { ...section, entries: section.entries.map((item, index) => ({ ...item, id: `${section.id}-${index + 1}` })) } : section),
    look: newLook(id === ARABIC_SAMPLE ? undefined : id), sample: id, ...(id === ARABIC_SAMPLE ? { language: "ar" as const } : {}),
  });
}
