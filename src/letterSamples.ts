// The words of the cover letters in the template library, one for each CV that has one. People and
// companies here are made up.
import type { Letter } from "./cv.ts";

type Words = { recipient: string; company: string; address?: string; greeting: string; body: string[] };
const samples: Record<string, Words> = {
  "cv-classic": {
    recipient: "Hiring team", company: "Ridge & Trail", address: "12 Example Street, Leeds", greeting: "Dear hiring team,",
    body: [
      "I am applying for the regional operations role you advertised this month. For the past five years I have run two warehouses for Fern & Field, where my team cut late deliveries from 12% to 3%.",
      "What drew me to Ridge & Trail is your plan to open four stores without adding a third depot. I have done something similar: we absorbed 30% more orders by changing when routes were planned, not by hiring more drivers. I would enjoy working through the same problem with you.",
      "I also care about how people are treated while things change. Every supervisor on my team started on the warehouse floor, and most are still with us.",
      "My CV is attached. I would be glad to talk whenever suits you.",
    ],
  },
  "cv-sidebar": {
    recipient: "Design team", company: "City Transport Authority", address: "40 Example Way, Bristol", greeting: "Dear Ms Patel,",
    body: [
      "I am applying for the lead service designer role. For eight years I have designed public services that people can finish on the first try. At Harbour Health, my redesign of appointment booking raised completed bookings by 31%.",
      "Your plan to put tickets, journey planning, and refunds in one place is the kind of problem I enjoy. I would start by watching people use what exists today, including people who rely on screen readers, and share what we learn every month.",
      "I would welcome the chance to show you some of this work in person. My portfolio is at okoro.example.",
    ],
  },
  "cv-portrait": {
    recipient: "Hiring team", company: "Northern Lights Festival", address: "5 Example Square, Manchester", greeting: "Dear hiring team,",
    body: [
      "I am writing to apply for the head of marketing role. At Casa Norte I grew our newsletter from 8,000 readers to 52,000 and launched two store openings that sold out their first weekend, on a budget that stayed on plan.",
      "A festival depends on clear dates, honest numbers, and a ticket page that works. I have run 35 seasonal campaigns across email, print, and social, and I enjoy the planning as much as the launch.",
      "I would love to talk about how I could help this year's festival reach new audiences. Thank you for reading.",
    ],
  },
  "cv-minimal": {
    recipient: "Finance team", company: "Canalside Water", address: "8 Example Row, Birmingham", greeting: "Dear Mr Okafor,",
    body: [
      "I am applying for the senior financial analyst role. At Meridian Transit I built the fare forecast behind a £48 million yearly budget and cut month-end reporting from nine days to four.",
      "I understand that Canalside Water is moving to a new planning system next year. At Brightwell Energy I replaced six spreadsheets with one shared cost model, and I would bring the same patience to making sure the new numbers can be trusted.",
      "I am a chartered management accountant and enjoy explaining results to people outside finance. I would be glad to discuss the role at a time that suits you.",
    ],
  },
  "cv-executive": {
    recipient: "Board of Directors", company: "Northwest Precision Group", address: "200 Example Avenue, Portland, Oregon", greeting: "Dear Ms. Alvarez,",
    body: [
      "I am writing about the chief executive role at Northwest Precision Group. In five years as chief operating officer at Cascade Tool Works, I grew yearly revenue from $80 million to $210 million and opened two plants on budget.",
      "Your board has said the next leader must grow the business without losing the culture that built it. That is the work I know best. At Alder Homeware I introduced profit sharing for all 900 employees, and staff turnover fell to the lowest in our industry.",
      "I would welcome a conversation about your plans for the next five years and how I could help deliver them.",
    ],
  },
  "cv-first-job": {
    recipient: "Engineering team", company: "OpenRoute Maps", address: "77 Example Street, Columbus, Ohio", greeting: "Dear hiring team,",
    body: [
      "I am applying for the junior software engineer role. I graduated in computer science this year and have already shipped two apps that people use every day, including Bus Buddy, which shows live bus arrivals to 2,300 students a week.",
      "OpenRoute helps people get around without a car, which is why I built Bus Buddy in the first place. I would love to learn from a team that reviews code carefully, and I am happy to start with bugs, tests, and documentation.",
      "My projects are at nair.example/projects. Thank you for your time.",
    ],
  },
  "cv-creative": {
    recipient: "Creative team", company: "Hollow Oak Books", address: "3 Example Lane, Edinburgh", greeting: "Dear Ms Grant,",
    body: [
      "I would like to be considered for the role of art director at Hollow Oak Books. At Paper Lantern Press I have commissioned covers for 64 titles, five of which went on to win awards.",
      "I admire how your children's list feels handmade, from the endpapers to the spine. I draw and letter by hand myself, and I know how to brief illustrators so that the first sketch arrives early and the final files arrive tidy.",
      "My portfolio is at ekstrom.example. I would be delighted to bring printed proofs to a meeting.",
    ],
  },
  "cv-tech": {
    recipient: "Engineering team", company: "Stillwater Systems", address: "Remote", greeting: "Dear hiring team,",
    body: [
      "I am applying for the staff platform engineer role. At Harbourline I cut average build time from 22 minutes to 6 and moved 40 services onto one deployment path with no planned downtime.",
      "Your job advert mentions slow releases and noisy alerts, which are the problems I enjoy most. I also maintain Tidepool, an open source deployment tool with 60 contributors, so I am used to writing documentation and reviewing changes from people I have never met.",
      "I would be happy to talk through how I would spend my first ninety days.",
    ],
  },
  "cv-academic": {
    recipient: "Search committee", company: "School of Ocean Sciences", address: "University of the North Coast", greeting: "Dear Professor Hughes,",
    body: [
      "I am writing to apply for the post of senior lecturer in coastal ecology. My research follows how restored salt marshes recover over many years, and I lead a group of three doctoral students at the Southwest Marine Institute.",
      "Your school's long-term monitoring sites would let my group extend a five-year survey of 14 restored marshes into a twenty-year record. I teach field methods to 90 undergraduates a year and would be glad to contribute to your field school.",
      "I enclose my CV and a list of publications. Thank you for considering my application.",
    ],
  },
  "cv-graduate": {
    recipient: "Recruiting team", company: "Northpoint Advisory", address: "100 Example Plaza, Chicago, Illinois", greeting: "Dear recruiting team,",
    body: [
      "I am applying for the business analyst program starting this fall. Last summer I interned with your strategy team, where I built a market sizing model that went into a retail client's board pack.",
      "I enjoyed the pace of client work and the habit of checking every number twice. I graduated from Lakeshore University with a 3.8 average and placed second of 40 teams in a regional case competition.",
      "I would be glad to return and keep learning from your consultants. Thank you for your time.",
    ],
  },
  "cv-software": {
    recipient: "Engineering team", company: "Coinbridge Payments", address: "20 Example Street, London", greeting: "Dear hiring team,",
    body: [
      "I am applying for the principal engineer role on your payments platform. At Ledgerly I led the rebuild of card payments, which now handles 4 million transactions a day, and cut failed payouts by 38%.",
      "I enjoy the unglamorous parts of payments: retries, reconciliation, and alerts that mean something. I also care about the people writing the code, and I mentor four engineers through design reviews and pairing.",
      "I would welcome a conversation about your plans for the platform.",
    ],
  },
  "cv-nurse": {
    recipient: "Recruitment team", company: "City Hospital", address: "Example Road, Nottingham", greeting: "Dear Ms Adebayo,",
    body: [
      "I am applying for the post of senior staff nurse on your acute medical unit. I have worked on busy medical and surgical wards for seven years, and I currently care for up to eight patients a shift on a 32-bed unit.",
      "I lead my ward's falls prevention work, which cut falls by a quarter in a year, and I supervise nursing students on placement. I would bring the same care for safety and good teaching to your team.",
      "I am available for interview at any time and can provide references from my current ward manager.",
    ],
  },
  "cv-legal": {
    recipient: "Recruitment partner", company: "Langford Hale LLP", address: "1 Example Court, London", greeting: "Dear Mr Ashworth,",
    body: [
      "I am applying for the role of legal director in your employment team. At Hartley Rowe LLP I run a caseload of 35 tribunal claims and recently advised a retailer with 6,000 staff on a national restructure.",
      "Your firm is known for advice that clients can act on without a second meeting, which is how I like to work. I am also an accredited mediator and find that many disputes settle sooner when both sides feel heard.",
      "I would be pleased to discuss the role in confidence.",
    ],
  },
  "cv-sales": {
    recipient: "Sales leadership", company: "Brightline Software", address: "500 Example Boulevard, Denver, Colorado", greeting: "Dear Ms. Chen,",
    body: [
      "I am applying for the senior account executive role. At Summit Cloud I closed $2.4 million in new business last year, 128% of quota, and shortened our average sales cycle from 94 days to 61.",
      "Brightline sells to the same mid-sized companies I have worked with for five years. I know their budgets, their buying committees, and why they leave. I have won back three customers who moved to a competitor, and I would bring that patience to your accounts.",
      "I would welcome a call to talk about your territory plans.",
    ],
  },
  "cv-finance-director": {
    recipient: "Chair of the Board", company: "Magnolia Health Partners", address: "900 Example Parkway, Atlanta, Georgia", greeting: "Dear Mr. Whitfield,",
    body: [
      "I am writing about the chief financial officer position at Magnolia Health Partners. In five years at Brookfield Care Group I raised $350 million to open 14 new clinics and led the sale of the company to a national provider.",
      "Your plan to double the number of clinics by 2030 will need steady funding and numbers the board can trust. I have built finance teams that close the books in five days, and I chair the audit committee of a housing trust, so I know what boards need to see.",
      "I would be glad to meet at your convenience.",
    ],
  },
  "cv-career-change": {
    recipient: "People team", company: "Greenleaf Energy", address: "14 Example Quay, Cardiff", greeting: "Dear hiring team,",
    body: [
      "I am applying for the learning designer role. After eight years teaching science I am moving into workplace learning, and I have already built a six-module online course that 92% of the teachers at my school finished in its first month.",
      "Teaching has given me skills that carry straight across: planning learning from the end goal, explaining hard ideas simply, and checking whether people can now do what they could not do before. I have also completed a certificate in instructional design.",
      "Examples of my courses are at price.example/portfolio. I would be glad to talk about how I could help your new starters.",
    ],
  },
  "cv-engineer": {
    recipient: "Recruitment team", company: "Forthright Engineering", address: "2 Example Wharf, Edinburgh", greeting: "Dear Mr Campbell,",
    body: [
      "I am applying for the post of principal flood engineer. I am a chartered civil engineer and lead the design of a £14 million flood scheme that will protect 600 homes.",
      "I enjoy the whole life of a scheme, from the first model run to standing in a village hall explaining the plans to residents. I manage four engineers and two technicians and would welcome the chance to grow a larger team.",
      "I would be happy to discuss the role and my current projects at your convenience.",
    ],
  },
  "cv-project-manager": {
    recipient: "Hiring team", company: "Redbud Medical Center", address: "300 Example Drive, Austin, Texas", greeting: "Dear Mr. Patel,",
    body: [
      "I am applying for the program manager role for your new hospital wing. At Lonestar Health Systems I moved 1,800 staff to a new $25 million campus two weeks ahead of schedule.",
      "Large moves in healthcare succeed when clinical teams trust the plan. I hold monthly risk reviews that anyone can attend, and I keep sponsors informed before they need to ask. I am a certified project management professional with eleven years of delivery behind me.",
      "I would welcome the opportunity to talk about your timeline.",
    ],
  },
  "cv-teacher": {
    recipient: "Head Teacher", company: "Arthur's Seat Primary", address: "Example Road, Edinburgh", greeting: "Dear Mrs Murray,",
    body: [
      "I am applying for the post of principal teacher for literacy. I lead reading at Leith Walk Primary, where the share of pupils meeting their reading targets rose from 64% to 81% in two years.",
      "I would bring the same approach to your school: short daily reading sessions, books that children choose themselves, and regular notes home so parents can help. I also run an after-school coding club and would be glad to start one with you.",
      "Thank you for considering my application. I look forward to hearing from you.",
    ],
  },
  "cv-hospitality": {
    recipient: "General Manager", company: "The Lantern Hotel", address: "45 Example Street, San Diego, California", greeting: "Dear Mr. Navarro,",
    body: [
      "I am applying for the food and beverage manager role at The Lantern Hotel. For the past four years I have run Harbor & Vine, a 140-seat restaurant with 38 staff and $4.2 million in yearly sales.",
      "In that time our average guest rating rose from 4.2 to 4.7 stars and staff turnover halved. I did it with fair rotas, steady training, and a habit of walking the floor every hour. I would bring the same care to your restaurant, bar, and events.",
      "I would welcome the chance to meet and see the hotel in person.",
    ],
  },
  "cv-consultant": {
    recipient: "Partner", company: "Alder & Finch", address: "9 Example Place, London", greeting: "Dear Ms Lindgren,",
    body: [
      "I am writing to apply for the director role in your financial services practice. At Bridgewater Partners I lead teams of four to eight, and I recently helped a regional bank save £40 million in 18 months without closing a branch.",
      "I like work where the numbers are hard and the people matter. Your practice is known for staying with clients after the report is delivered, which is how I have built lasting relationships with seven energy clients.",
      "I would be glad to talk about how I could help grow the practice.",
    ],
  },
  "cv-data": {
    recipient: "Data team", company: "Pocketful Bank", address: "6 Example Street, Manchester", greeting: "Dear hiring team,",
    body: [
      "I am applying for the senior data analyst role. At Basketful I built the weekly sales dashboard read by 200 staff and designed 40 A/B tests, including one that raised checkouts by 6%.",
      "I enjoy helping product teams decide what to build next, and I am careful to explain what the numbers cannot tell us as well as what they can. I also cut a key report's run time from three hours to ten minutes, which freed the team for better questions.",
      "I would welcome the chance to talk about your data plans.",
    ],
  },
  // Goes with the Arabic CV.
  arabic: {
    recipient: "الأستاذة سارة منصور", company: "شركة الأفق للتوزيع", address: "شارع المثال، دبي", greeting: "الأستاذة سارة منصور المحترمة،",
    body: [
      "أتقدم بطلبي لوظيفة مديرة العمليات الإقليمية لديكم. في شركة الواحة للأغذية خفضت التوصيلات المتأخرة من 12% إلى 3%، وأقود اليوم فريقًا من 24 شخصًا في مستودعين.",
      "أعرف أن شركتكم تفتتح مواقع جديدة هذا العام. لقد نقلت جرد المخزون من الورق إلى نظام SAP خلال ثلاثة أشهر، دون أن يتوقف العمل يومًا واحدًا، ويسعدني أن أفعل ذلك معكم.",
      "يسعدني أن نتحدث في الوقت الذي يناسبكم. شكرًا لوقتكم.",
    ],
  },
};
/** What the letter that goes with a CV sample says, if there is one. */
export const letterWords = (id: string): Words | undefined => samples[id];
/** The same words as a letter to edit. */
export function sampleLetter(id: string): Letter | undefined {
  const words = samples[id];
  if (!words) return undefined;
  const { body, ...rest } = words;
  return { id: `letter-${id}`, ...rest, text: { lines: body.map((text) => [{ text }]) }, sample: id };
}
