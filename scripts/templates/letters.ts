import type { Definition, Paint, Studio, TextStyle } from "./dsl.ts";
import { Column, cvs, letter as letterSize } from "./cvs.ts";

// A cover letter for every CV. Each one takes its CV's size, colors, fonts, and
// header, so the pair looks like one application. The template check makes sure
// both carry the same name and point at each other.

type Person = { name: string; headline: string; contact: [text: string, link?: string][] };
type Styles = { name?: Partial<TextStyle>; headline?: Partial<TextStyle>; contact?: Partial<TextStyle> };
/** How the CV's header looks. */
type Head = Styles & (
  | { kind: "plain"; x?: number; top?: number; center?: boolean; bar?: number; join?: string; rule?: Paint | null }
  | { kind: "band"; fill: Paint; height: number; x?: number; top?: number; light?: Paint; photo?: string; stacked?: boolean }
  | { kind: "side"; fill: Paint; width: number; light?: Paint; photo?: string; title?: Partial<TextStyle> }
  | { kind: "split"; rule: Paint }
);
type Spec = { cv: string; person: Person; head: Head; to: string; greeting: string; body: string[] };

const nameStyle: TextStyle = { size: 40, font: "heading", weight: "700", color: "primary", line: 1.1 };
const headlineStyle: TextStyle = { size: 17, color: "accent", line: 1.25 };
const contactStyle: TextStyle = { size: 14, line: 1.45 };

/** Draws the header and returns where the letter's text goes. */
function header(s: Studio, { name, headline, contact }: Person, head: Head) {
  const W = s.width, H = s.height;
  const link = contact.find(([, url]) => url)?.[1];
  const tint = (light?: Paint) => (light ? { color: light } : {});
  if (head.kind === "plain") {
    const x = head.x ?? 60, width = W - 2 * x, align = head.center ? "center" as const : "left" as const;
    if (head.bar) s.box(0, 0, W, head.bar, "primary", { name: "Top bar" });
    const column = new Column(s, x, head.top ?? (head.bar ? 46 : 52), width)
      .text(name, "Name", { ...nameStyle, align, ...head.name })
      .text(headline, "Headline", { ...headlineStyle, align, ...head.headline }, 4)
      .text(contact.map(([text]) => text).join(head.join ?? "   ·   "), "Contact", { ...contactStyle, align, link, ...head.contact }, 10);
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
      contact.forEach(([text, url], index) => s.text(text, W - x - 236, 44 + index * 22, 236,
        { ...contactStyle, size: 13.5, align: "right", ...light, ...head.contact, name: "Contact", link: url }));
    else column.text(contact.map(([text]) => text).join("   ·   "), "Contact", { ...contactStyle, ...light, link, ...head.contact }, 8);
    return { x, y: head.height + 4, width };
  }
  if (head.kind === "side") {
    const light = tint(head.light);
    s.box(0, 0, head.width, H, head.fill, { name: "Sidebar panel" });
    if (head.photo) s.image(head.photo, (head.width - 160) / 2, 54, 160, 160, { circle: true, name: "Photo" });
    const side = new Column(s, 32, head.photo ? 250 : 60, head.width - 64, { title: { size: 15.5, ...light, ...head.title }, details: { size: 13, ...light } })
      .title("Contact", true);
    contact.forEach(([text, url], index) => side.details(text, url ? { link: url } : {}, index ? 3 : 11));
    const x = head.width + 36, width = W - x - 52;
    const column = new Column(s, x, 56, width)
      .text(name, "Name", { ...nameStyle, ...head.name })
      .text(headline, "Headline", { ...headlineStyle, ...head.headline }, 4);
    return { x, y: column.y + 8, width };
  }
  new Column(s, 54, 50, 446)
    .text(name, "Name", { ...nameStyle, ...head.name })
    .text(headline, "Headline", { ...headlineStyle, ...head.headline }, 2);
  contact.forEach(([text, url], index) => s.text(text, W - 274, 56 + index * 21, 220,
    { ...contactStyle, size: 13.5, align: "right", ...head.contact, name: "Contact", link: url }));
  s.rule(54, 134, W - 108, head.rule, 3);
  return { x: 54, y: 140, width: W - 108 };
}

function make({ cv: id, person, head, to, greeting, body }: Spec): Definition {
  const cv = cvs.find((item) => item.id === id);
  if (!cv?.cv) throw new Error(`No CV called ${id}`);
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
  {
    cv: "cv-classic", head: plain(),
    person: { name: "Maya Holloway", headline: "Operations manager", contact: [["maya@holloway.example", "maya@holloway.example"], ["020 5550 0131"], ["Leeds, UK"]] },
    to: "Hiring team\nRidge & Trail\n12 Example Street, Leeds", greeting: "Dear hiring team,",
    body: [
      "I am applying for the regional operations role you advertised this month. For the past five years I have run two warehouses for Fern & Field, where my team cut late deliveries from 12% to 3%.",
      "What drew me to Ridge & Trail is your plan to open four stores without adding a third depot. I have done something similar: we absorbed 30% more orders by changing when routes were planned, not by hiring more drivers. I would enjoy working through the same problem with you.",
      "I also care about how people are treated while things change. Every supervisor on my team started on the warehouse floor, and most are still with us.",
      "My CV is attached. I would be glad to talk whenever suits you.",
    ],
  },
  {
    cv: "cv-sidebar", head: { kind: "side", fill: "#eef3f7", width: 254, name: { size: 38, spacing: -15 }, headline: { size: 16 } },
    person: { name: "Daniel Okoro", headline: "Senior product designer", contact: [["daniel@okoro.example", "daniel@okoro.example"], ["020 5550 0148", "02055500148"], ["okoro.example", "okoro.example"], ["Bristol, UK"]] },
    to: "Design team\nCity Transport Authority\n40 Example Way, Bristol", greeting: "Dear Ms Patel,",
    body: [
      "I am applying for the lead service designer role. For eight years I have designed public services that people can finish on the first try. At Harbour Health, my redesign of appointment booking raised completed bookings by 31%.",
      "Your plan to put tickets, journey planning, and refunds in one place is the kind of problem I enjoy. I would start by watching people use what exists today, including people who rely on screen readers, and share what we learn every month.",
      "I would welcome the chance to show you some of this work in person. My portfolio is at okoro.example.",
    ],
  },
  {
    cv: "cv-portrait",
    head: { kind: "side", fill: "primary", width: 262, light: "background", photo: "portrait-sage", title: { size: 19, weight: "400" },
      name: { size: 46, weight: "400", line: 1.05 }, headline: { color: "#a85a22" } },
    person: { name: "Lina Haddad", headline: "Marketing lead", contact: [["lina@haddad.example", "lina@haddad.example"], ["020 5550 0162", "02055500162"], ["Manchester, UK"]] },
    to: "Hiring team\nNorthern Lights Festival\n5 Example Square, Manchester", greeting: "Dear hiring team,",
    body: [
      "I am writing to apply for the head of marketing role. At Casa Norte I grew our newsletter from 8,000 readers to 52,000 and launched two store openings that sold out their first weekend, on a budget that stayed on plan.",
      "A festival depends on clear dates, honest numbers, and a ticket page that works. I have run 35 seasonal campaigns across email, print, and social, and I enjoy the planning as much as the launch.",
      "I would love to talk about how I could help this year's festival reach new audiences. Thank you for reading.",
    ],
  },
  {
    cv: "cv-minimal", head: plain({ x: 64, join: "   |   ", name: { size: 32, spacing: -20 }, headline: { size: 15 }, contact: { size: 13.5 } }),
    person: { name: "Samuel Reyes", headline: "Financial analyst", contact: [["samuel@reyes.example", "samuel@reyes.example"], ["020 5550 0177"], ["Birmingham, UK"]] },
    to: "Finance team\nCanalside Water\n8 Example Row, Birmingham", greeting: "Dear Mr Okafor,",
    body: [
      "I am applying for the senior financial analyst role. At Meridian Transit I built the fare forecast behind a £48 million yearly budget and cut month-end reporting from nine days to four.",
      "I understand that Canalside Water is moving to a new planning system next year. At Brightwell Energy I replaced six spreadsheets with one shared cost model, and I would bring the same patience to making sure the new numbers can be trusted.",
      "I am a chartered management accountant and enjoy explaining results to people outside finance. I would be glad to discuss the role at a time that suits you.",
    ],
  },
  {
    cv: "cv-executive", head: plain({ x: 66, center: true, bar: 10, ...small }),
    person: { name: "Eleanor Whitcombe", headline: "Chief operating officer", contact: [["eleanor@whitcombe.example", "eleanor@whitcombe.example"], ["555 0119"], ["Portland, Oregon"]] },
    to: "Board of Directors\nNorthwest Precision Group\n200 Example Avenue, Portland, Oregon", greeting: "Dear Ms. Alvarez,",
    body: [
      "I am writing about the chief executive role at Northwest Precision Group. In five years as chief operating officer at Cascade Tool Works, I grew yearly revenue from $80 million to $210 million and opened two plants on budget.",
      "Your board has said the next leader must grow the business without losing the culture that built it. That is the work I know best. At Alder Homeware I introduced profit sharing for all 900 employees, and staff turnover fell to the lowest in our industry.",
      "I would welcome a conversation about your plans for the next five years and how I could help deliver them.",
    ],
  },
  {
    cv: "cv-first-job", head: { kind: "band", fill: "#e6f3ef", height: 148, top: 34, stacked: true, name: { size: 42 } },
    person: { name: "Priya Nair", headline: "Computer science graduate", contact: [["priya@nair.example", "priya@nair.example"], ["555 0184", "5550184"], ["nair.example/projects", "nair.example/projects"]] },
    to: "Engineering team\nOpenRoute Maps\n77 Example Street, Columbus, Ohio", greeting: "Dear hiring team,",
    body: [
      "I am applying for the junior software engineer role. I graduated in computer science this year and have already shipped two apps that people use every day, including Bus Buddy, which shows live bus arrivals to 2,300 students a week.",
      "OpenRoute helps people get around without a car, which is why I built Bus Buddy in the first place. I would love to learn from a team that reviews code carefully, and I am happy to start with bugs, tests, and documentation.",
      "My projects are at nair.example/projects. Thank you for your time.",
    ],
  },
  {
    cv: "cv-creative",
    head: { kind: "band", fill: "primary", height: 206, x: 56, top: 46, light: "background", photo: "portrait-amber",
      name: { size: 46, spacing: -25, line: 1.05 }, headline: { size: 18 }, contact: { size: 13.5 } },
    person: { name: "Jonah Ekström", headline: "Illustrator and art director", contact: [["jonah@ekstrom.example", "jonah@ekstrom.example"], ["020 5550 0193"], ["Glasgow, UK"]] },
    to: "Creative team\nHollow Oak Books\n3 Example Lane, Edinburgh", greeting: "Dear Ms Grant,",
    body: [
      "I would like to be considered for the role of art director at Hollow Oak Books. At Paper Lantern Press I have commissioned covers for 64 titles, five of which went on to win awards.",
      "I admire how your children's list feels handmade, from the endpapers to the spine. I draw and letter by hand myself, and I know how to brief illustrators so that the first sketch arrives early and the final files arrive tidy.",
      "My portfolio is at ekstrom.example. I would be delighted to bring printed proofs to a meeting.",
    ],
  },
  {
    cv: "cv-tech", head: { kind: "split", rule: "primary", name: { spacing: -20 } },
    person: { name: "Amina Vale", headline: "Platform engineer", contact: [["amina@vale.example", "amina@vale.example"], ["vale.example", "vale.example"], ["Remote, based in Cardiff"]] },
    to: "Engineering team\nStillwater Systems\nRemote", greeting: "Dear hiring team,",
    body: [
      "I am applying for the staff platform engineer role. At Harbourline I cut average build time from 22 minutes to 6 and moved 40 services onto one deployment path with no planned downtime.",
      "Your job advert mentions slow releases and noisy alerts, which are the problems I enjoy most. I also maintain Tidepool, an open source deployment tool with 60 contributors, so I am used to writing documentation and reviewing changes from people I have never met.",
      "I would be happy to talk through how I would spend my first ninety days.",
    ],
  },
  {
    cv: "cv-academic", head: plain({ x: 70, name: { size: 34, line: 1.15 }, ...small }),
    person: { name: "Dr. Tomás Arriaga", headline: "Lecturer in coastal ecology", contact: [["tomas@arriaga.example", "tomas@arriaga.example"], ["020 5550 0155"], ["Plymouth, UK"]] },
    to: "Search committee\nSchool of Ocean Sciences\nUniversity of the North Coast", greeting: "Dear Professor Hughes,",
    body: [
      "I am writing to apply for the post of senior lecturer in coastal ecology. My research follows how restored salt marshes recover over many years, and I lead a group of three doctoral students at the Southwest Marine Institute.",
      "Your school's long-term monitoring sites would let my group extend a five-year survey of 14 restored marshes into a twenty-year record. I teach field methods to 90 undergraduates a year and would be glad to contribute to your field school.",
      "I enclose my CV and a list of publications. Thank you for considering my application.",
    ],
  },
  {
    cv: "cv-graduate", head: plain({ top: 50, name: { size: 36, spacing: -15 }, ...small }),
    person: { name: "Grace Adeyemi", headline: "Economics graduate", contact: [["grace@adeyemi.example", "grace@adeyemi.example"], ["555 0126"], ["Chicago, Illinois"]] },
    to: "Recruiting team\nNorthpoint Advisory\n100 Example Plaza, Chicago, Illinois", greeting: "Dear recruiting team,",
    body: [
      "I am applying for the business analyst program starting this fall. Last summer I interned with your strategy team, where I built a market sizing model that went into a retail client's board pack.",
      "I enjoyed the pace of client work and the habit of checking every number twice. I graduated from Lakeshore University with a 3.8 average and placed second of 40 teams in a regional case competition.",
      "I would be glad to return and keep learning from your consultants. Thank you for your time.",
    ],
  },
  {
    cv: "cv-software", head: plain({ top: 54, name: { size: 36, spacing: -20 }, ...small }),
    person: { name: "Mateo Ferreira", headline: "Senior software engineer", contact: [["mateo@ferreira.example", "mateo@ferreira.example"], ["020 5550 0112"], ["ferreira.example"], ["London, UK"]] },
    to: "Engineering team\nCoinbridge Payments\n20 Example Street, London", greeting: "Dear hiring team,",
    body: [
      "I am applying for the principal engineer role on your payments platform. At Ledgerly I led the rebuild of card payments, which now handles 4 million transactions a day, and cut failed payouts by 38%.",
      "I enjoy the unglamorous parts of payments: retries, reconciliation, and alerts that mean something. I also care about the people writing the code, and I mentor four engineers through design reviews and pairing.",
      "I would welcome a conversation about your plans for the platform.",
    ],
  },
  {
    cv: "cv-nurse", head: plain({ top: 54, name: { size: 38, spacing: -15 }, ...small }),
    person: { name: "Hannah Mbeki", headline: "Registered adult nurse", contact: [["hannah@mbeki.example", "hannah@mbeki.example"], ["020 5550 0138"], ["Nottingham, UK"]] },
    to: "Recruitment team\nCity Hospital\nExample Road, Nottingham", greeting: "Dear Ms Adebayo,",
    body: [
      "I am applying for the post of senior staff nurse on your acute medical unit. I have worked on busy medical and surgical wards for seven years, and I currently care for up to eight patients a shift on a 32-bed unit.",
      "I lead my ward's falls prevention work, which cut falls by a quarter in a year, and I supervise nursing students on placement. I would bring the same care for safety and good teaching to your team.",
      "I am available for interview at any time and can provide references from my current ward manager.",
    ],
  },
  {
    cv: "cv-legal", head: plain({ x: 66, top: 54, name: { size: 36 }, ...small }),
    person: { name: "Charlotte Fenwick", headline: "Senior associate, employment law", contact: [["charlotte@fenwick.example", "charlotte@fenwick.example"], ["020 5550 0174"], ["London, UK"]] },
    to: "Recruitment partner\nLangford Hale LLP\n1 Example Court, London", greeting: "Dear Mr Ashworth,",
    body: [
      "I am applying for the role of legal director in your employment team. At Hartley Rowe LLP I run a caseload of 35 tribunal claims and recently advised a retailer with 6,000 staff on a national restructure.",
      "Your firm is known for advice that clients can act on without a second meeting, which is how I like to work. I am also an accredited mediator and find that many disputes settle sooner when both sides feel heard.",
      "I would be pleased to discuss the role in confidence.",
    ],
  },
  {
    cv: "cv-sales", head: plain({ bar: 8, name: { size: 38, spacing: -20 }, ...small }),
    person: { name: "Marcus Bell", headline: "Account executive", contact: [["marcus@bell.example", "marcus@bell.example"], ["555 0143"], ["Denver, Colorado"]] },
    to: "Sales leadership\nBrightline Software\n500 Example Boulevard, Denver, Colorado", greeting: "Dear Ms. Chen,",
    body: [
      "I am applying for the senior account executive role. At Summit Cloud I closed $2.4 million in new business last year, 128% of quota, and shortened our average sales cycle from 94 days to 61.",
      "Brightline sells to the same mid-sized companies I have worked with for five years. I know their budgets, their buying committees, and why they leave. I have won back three customers who moved to a competitor, and I would bring that patience to your accounts.",
      "I would welcome a call to talk about your territory plans.",
    ],
  },
  {
    cv: "cv-finance-director", head: plain({ x: 66, top: 44, center: true, bar: 10, name: { size: 38 }, ...small }),
    person: { name: "Victoria Osei", headline: "Chief financial officer", contact: [["victoria@osei.example", "victoria@osei.example"], ["555 0167"], ["Atlanta, Georgia"]] },
    to: "Chair of the Board\nMagnolia Health Partners\n900 Example Parkway, Atlanta, Georgia", greeting: "Dear Mr. Whitfield,",
    body: [
      "I am writing about the chief financial officer position at Magnolia Health Partners. In five years at Brookfield Care Group I raised $350 million to open 14 new clinics and led the sale of the company to a national provider.",
      "Your plan to double the number of clinics by 2030 will need steady funding and numbers the board can trust. I have built finance teams that close the books in five days, and I chair the audit committee of a housing trust, so I know what boards need to see.",
      "I would be glad to meet at your convenience.",
    ],
  },
  {
    cv: "cv-career-change", head: plain({ name: { size: 38, spacing: -20 }, ...small }),
    person: { name: "Owen Price", headline: "Teacher moving into learning design", contact: [["owen@price.example", "owen@price.example"], ["020 5550 0186"], ["price.example/portfolio"], ["Cardiff, UK"]] },
    to: "People team\nGreenleaf Energy\n14 Example Quay, Cardiff", greeting: "Dear hiring team,",
    body: [
      "I am applying for the learning designer role. After eight years teaching science I am moving into workplace learning, and I have already built a six-module online course that 92% of the teachers at my school finished in its first month.",
      "Teaching has given me skills that carry straight across: planning learning from the end goal, explaining hard ideas simply, and checking whether people can now do what they could not do before. I have also completed a certificate in instructional design.",
      "Examples of my courses are at price.example/portfolio. I would be glad to talk about how I could help your new starters.",
    ],
  },
  {
    cv: "cv-engineer", head: plain({ top: 54, ...small }),
    person: { name: "Ravi Chandran", headline: "Chartered civil engineer", contact: [["ravi@chandran.example", "ravi@chandran.example"], ["020 5550 0129"], ["Glasgow, UK"]] },
    to: "Recruitment team\nForthright Engineering\n2 Example Wharf, Edinburgh", greeting: "Dear Mr Campbell,",
    body: [
      "I am applying for the post of principal flood engineer. I am a chartered civil engineer and lead the design of a £14 million flood scheme that will protect 600 homes.",
      "I enjoy the whole life of a scheme, from the first model run to standing in a village hall explaining the plans to residents. I manage four engineers and two technicians and would welcome the chance to grow a larger team.",
      "I would be happy to discuss the role and my current projects at your convenience.",
    ],
  },
  {
    cv: "cv-project-manager", head: plain({ x: 64, join: "   |   ", name: { size: 34, spacing: -20 }, headline: { size: 15 }, contact: { size: 13.5 } }),
    person: { name: "Daniela Ruiz", headline: "Senior project manager", contact: [["daniela@ruiz.example", "daniela@ruiz.example"], ["555 0158"], ["Austin, Texas"]] },
    to: "Hiring team\nRedbud Medical Center\n300 Example Drive, Austin, Texas", greeting: "Dear Mr. Patel,",
    body: [
      "I am applying for the program manager role for your new hospital wing. At Lonestar Health Systems I moved 1,800 staff to a new $25 million campus two weeks ahead of schedule.",
      "Large moves in healthcare succeed when clinical teams trust the plan. I hold monthly risk reviews that anyone can attend, and I keep sponsors informed before they need to ask. I am a certified project management professional with eleven years of delivery behind me.",
      "I would welcome the opportunity to talk about your timeline.",
    ],
  },
  {
    cv: "cv-teacher", head: plain({ x: 62, top: 56, name: { size: 44, weight: "400", line: 1.05 } }),
    person: { name: "Fiona Lennox", headline: "Primary school teacher", contact: [["fiona@lennox.example", "fiona@lennox.example"], ["020 5550 0191"], ["Edinburgh, UK"]] },
    to: "Head Teacher\nArthur's Seat Primary\nExample Road, Edinburgh", greeting: "Dear Mrs Murray,",
    body: [
      "I am applying for the post of principal teacher for literacy. I lead reading at Leith Walk Primary, where the share of pupils meeting their reading targets rose from 64% to 81% in two years.",
      "I would bring the same approach to your school: short daily reading sessions, books that children choose themselves, and regular notes home so parents can help. I also run an after-school coding club and would be glad to start one with you.",
      "Thank you for considering my application. I look forward to hearing from you.",
    ],
  },
  {
    cv: "cv-hospitality", head: { kind: "band", fill: "#f7ecec", height: 150, top: 34, name: { size: 42, weight: "400", line: 1.05 }, contact: { size: 13.5 } },
    person: { name: "Sofia Marino", headline: "Restaurant manager", contact: [["sofia@marino.example", "sofia@marino.example"], ["555 0172"], ["San Diego, California"]] },
    to: "General Manager\nThe Lantern Hotel\n45 Example Street, San Diego, California", greeting: "Dear Mr. Navarro,",
    body: [
      "I am applying for the food and beverage manager role at The Lantern Hotel. For the past four years I have run Harbor & Vine, a 140-seat restaurant with 38 staff and $4.2 million in yearly sales.",
      "In that time our average guest rating rose from 4.2 to 4.7 stars and staff turnover halved. I did it with fair rotas, steady training, and a habit of walking the floor every hour. I would bring the same care to your restaurant, bar, and events.",
      "I would welcome the chance to meet and see the hotel in person.",
    ],
  },
  {
    cv: "cv-consultant",
    head: { kind: "band", fill: "primary", height: 150, x: 56, top: 34, light: "background", name: { spacing: -20 }, headline: { color: "#e9c46a" }, contact: { size: 13.5 } },
    person: { name: "Henrik Aalto", headline: "Management consultant", contact: [["henrik@aalto.example", "henrik@aalto.example"], ["020 5550 0107"], ["London, UK"]] },
    to: "Partner\nAlder & Finch\n9 Example Place, London", greeting: "Dear Ms Lindgren,",
    body: [
      "I am writing to apply for the director role in your financial services practice. At Bridgewater Partners I lead teams of four to eight, and I recently helped a regional bank save £40 million in 18 months without closing a branch.",
      "I like work where the numbers are hard and the people matter. Your practice is known for staying with clients after the report is delivered, which is how I have built lasting relationships with seven energy clients.",
      "I would be glad to talk about how I could help grow the practice.",
    ],
  },
  {
    cv: "cv-data",
    head: { kind: "band", fill: "primary", height: 170, x: 48, top: 40, light: "background", name: { size: 42, spacing: -25 }, headline: { size: 18, color: "#d9d4ff" }, contact: { size: 13.5 } },
    person: { name: "Zara Qureshi", headline: "Data analyst", contact: [["zara@qureshi.example", "zara@qureshi.example"], ["020 5550 0115"], ["Manchester, UK"]] },
    to: "Data team\nPocketful Bank\n6 Example Street, Manchester", greeting: "Dear hiring team,",
    body: [
      "I am applying for the senior data analyst role. At Basketful I built the weekly sales dashboard read by 200 staff and designed 40 A/B tests, including one that raised checkouts by 6%.",
      "I enjoy helping product teams decide what to build next, and I am careful to explain what the numbers cannot tell us as well as what they can. I also cut a key report's run time from three hours to ten minutes, which freed the team for better questions.",
      "I would welcome the chance to talk about your data plans.",
    ],
  },
];

export const letters: Definition[] = specs.map(make);
