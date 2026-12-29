// The website around the editor: the landing page, start page, template gallery, and one page for each
// template and kind of job. vite.config.ts writes these as plain HTML files, so they open without the
// editor's code and search engines can read them. No browser code.
import { cvDesign, cvDesigns, showsPhoto } from "../cvDesigns.ts";
import type { CvDesign } from "../cvDesigns.ts";
import { industries, levels } from "../cvInfo.ts";
import type { Industry } from "../cvInfo.ts";
import { countries, EDITOR, startLink, suggest } from "../cvStart.ts";
import type { Choice } from "../cvStart.ts";

export type SitePage = { path: string; title: string; description: string; body: string; /** For link previews. */ image?: string; /** Runs before the page is drawn. */ script?: string };

const esc = (text: string) => text.replace(/[&<>"]/g, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]!);
const slug = (text: string) => text.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Every CV design is on the website. Most have a matching cover letter in the library. */
export const listed = cvDesigns;
const twoPages = ({ tags }: CvDesign) => tags.includes("two pages");
export const choices: Choice[] = listed.map((design) => ({ id: design.id, industry: design.info.industry, level: design.info.level, ats: design.info.ats, photo: showsPhoto(design) }));
export const templatePath = ({ name }: CvDesign) => `/cv-templates/${slug(name)}/`;
export const industryPath = (industry: Industry) => `/cv-templates/for/${slug(industry)}/`;

/** What each template is good at, in one sentence. */
const about: Record<string, string> = {
  "cv-classic": "Serif headings with a thin line under each, and dates lined up on the right. A safe first choice for almost any job.",
  "cv-sidebar": "Contact details, skills, and languages sit in a pale blue column, so your experience gets the wide side of the page.",
  "cv-portrait": "A dark green panel holds your photo and short facts, next to a calm column for your experience.",
  "cv-minimal": "Black text on white and nothing else. It prints well and leaves every word to speak for itself.",
  "cv-executive": "A centered name and a formal serif, with room for board roles and awards.",
  "cv-first-job": "Projects and education come first, under a light green header, for when your work experience is still short.",
  "cv-creative": "A red header with your name in large type and your photo beside it. It is made to be remembered.",
  "cv-tech": "Experience and open source work on the left, with languages, tools, and talks in a narrow column.",
  "cv-academic": "Research interests, positions, publications, and grants, in the order that committees expect.",
  "cv-graduate": "Leads with your degree and projects, then internships and volunteering.",
  "cv-software": "Technical skills and certifications get sections of their own, in one column that tracking systems can follow.",
  "cv-nurse": "Licences and registrations have their own section, right after your ward experience.",
  "cv-legal": "A formal serif, with admissions and practice courses set apart from your degree.",
  "cv-sales": "A summary and achievements with numbers, under a burgundy band.",
  "cv-finance-director": "Made for finance leaders: board roles, qualifications, and a formal centered name.",
  "cv-career-change": "Skills and projects come before past jobs, so your new direction is the first thing people read.",
  "cv-engineer": "Condensed headings and separate sections for licences and technical skills.",
  "cv-project-manager": "Certifications and delivery results are easy to find, with small capitals for section titles.",
  "cv-teacher": "Friendly serif headings, with room for training and certificates.",
  "cv-hospitality": "A soft pink header with one column below, so tracking systems can still read it.",
  "cv-consultant": "A navy header, with expertise and industries in a column beside your engagements.",
  "cv-data": "A purple header, with tools and languages beside your projects and experience.",
  "cv-margin": "Section titles stand in a margin of their own on the left, so each part of your CV is easy to find.",
  "cv-timeline": "Dates stand first, in a column on the left, so a reader sees your career in order at a glance.",
  "cv-rail": "Your photo, contact details, and skills sit in a pale green panel on the right, beside your experience.",
  "cv-photo": "A photo next to your name and one calm column below it, the way many European employers expect.",
  "cv-senior": "Two pages with side headings and a thin bar across the top, for leaders with a long record to show.",
  "cv-scholar": "Two pages with dates in the margin, for publications, grants, teaching, and talks.",
};

/** What people hiring in each field look for. */
const advice: Record<Industry, { intro: string; tips: [string, string, string] }> = {
  "Business and consulting": {
    intro: "Show the problem, what you did about it, and what changed.",
    tips: ["Start each point with the result, then say how you got there.", "Name the size of the work: the budget, the team, or the number of sites.", "If a client's name is confidential, describe the client: “a regional hospital group”."],
  },
  "Creative and design": {
    intro: "Your portfolio does most of the work, so make its link easy to find.",
    tips: ["Put the portfolio link in your contact details, and check that it opens.", "Say what your part was in work made by a team.", "Large studios may use tracking systems. Keep an ATS-friendly version for online forms."],
  },
  "Education and research": {
    intro: "Schools want to see who you teach and what helped them. Universities want research, teaching, and funding.",
    tips: ["Give the age group, subject, and class size for each teaching job.", "List qualifications and safeguarding training with their dates.", "For research posts, two or more pages are normal. Put publications in one consistent style."],
  },
  Engineering: {
    intro: "Say what you designed or built, to which standard, and what it had to withstand.",
    tips: ["Put licences and chartered status near the top.", "Name the standards and software you use every day.", "Give the scale of each project: its value, its length, or its capacity."],
  },
  Finance: {
    intro: "Accuracy is part of the job, so the CV itself is a test.",
    tips: ["Use figures: the size of a budget, the time a report took before and after.", "Write qualifications in full once, with their short form.", "Keep the layout plain. A formal page suits a formal field."],
  },
  Healthcare: {
    intro: "Employers check your registration first, then where you have worked and with whom.",
    tips: ["Give your registration body and status. Share the number when they ask for it.", "Name the ward or setting, and how many beds or patients it had.", "List training that must be renewed, with the date you last did it."],
  },
  Hospitality: {
    intro: "Managers read quickly between shifts. Put your role, the kind of place, and its size first.",
    tips: ["Say how many covers, rooms, or staff you looked after.", "List food safety and alcohol licences with their dates.", "Say when you can work, if the advert asks."],
  },
  Legal: {
    intro: "A clear, careful page matters here more than an unusual one.",
    tips: ["State where and when you were admitted.", "Group your work by practice area, and keep clients' names out unless they are public.", "Read it aloud once. A single typing error counts against you."],
  },
  Operations: {
    intro: "Show what runs better because you were there.",
    tips: ["Give the before and the after: cost, time, errors, or stock.", "Name the systems you have used, such as the planning or warehouse software.", "Say how many people and places you were responsible for."],
  },
  "Sales and marketing": {
    intro: "Numbers are the quickest proof: targets, growth, and what a campaign cost.",
    tips: ["Give your target as well as your result, so the result means something.", "Name the customers you sell to: their size, field, and region.", "For marketing, link to one or two campaigns people can look at."],
  },
  Technology: {
    intro: "Say what you built, who used it, and what you were responsible for.",
    tips: ["List the languages and tools you would be happy to be asked about.", "Describe the effect, not only the technology: faster, cheaper, or used by more people.", "Link to code or writing if it is recent and shows your own work."],
  },
};

const card = (design: CvDesign, extra = "") => {
  const { id, name, info, size } = design, width = Math.round(480 * size.width / size.height);
  return `<li class="card" data-id="${id}" data-industry="${esc(info.industry)}" data-level="${esc(info.level)}" data-ats="${info.ats}" data-photo="${showsPhoto(design)}">
<a href="${templatePath(design)}"><img src="/templates/previews/${id}.webp" srcset="/templates/previews/${id}.webp ${width}w, /templates/large/${id}.webp 900w" sizes="(max-width: 640px) 44vw, 270px" width="${size.width}" height="${size.height}" loading="lazy" alt="" /><strong>${esc(name)}</strong></a>
<p>${esc(info.industry)} · ${esc(info.level)}</p>${info.ats || showsPhoto(design) || twoPages(design) ? `<p class="tags">${info.ats ? "<span>ATS-friendly</span>" : ""}${showsPhoto(design) ? "<span>Photo</span>" : ""}${twoPages(design) ? "<span>Two pages</span>" : ""}</p>` : ""}${extra}</li>`;
};
const options = (items: readonly string[], any: string) => `<option value="">${any}</option>${items.map((item) => `<option>${esc(item)}</option>`).join("")}`;
const field = (name: string, label: string, content: string) => `<label>${label}<select name="${name}" autocomplete="off">${content}</select></label>`;
const jobs = field("industry", "Kind of job", options(industries, "Any")), stages = field("level", "Career stage", options(levels, "Any"));
const lower = (text: string) => text.toLowerCase();

// Landing page

export const looks = [["cv-classic", "Classic"], ["cv-sidebar", "Quiet sidebar"], ["cv-consultant", "Consultant"], ["cv-data", "Data analyst"], ["cv-executive", "Executive"]] as const;
const questions: [string, string][] = [
  ["Is it free?", "Yes. There is no account, no trial, and no mark on your CV."],
  ["Can applicant tracking systems (ATS) read it?", `Many companies use software that reads CVs before a person does. ${listed.filter(({ info }) => info.ats).length} of the ${listed.length} templates are marked ATS-friendly: one column, no pictures, and section titles that software recognises. No template can promise a result, because each system works in its own way.`],
  ["Where is my CV saved?", "In this browser, on this device. It is never sent to us or to anyone else. If you clear the browser's data, it is gone, so download a copy when you finish. You can open that copy later on any computer."],
  ["Can I use my phone?", "Yes. The form fills the screen, and one button shows the page."],
  ["What do I send to employers?", "A PDF. Its text can be selected and searched, and your email address and links open when someone clicks them. If a form or an agency asks for Word, you can download that too, in a plain layout with the same words."],
  ["Can I bring in the CV I already have?", "Yes, from a PDF, a Word file, plain text, or JSON Resume. The file is read on your device, and you check the result before you use it. Its old design and photo are not kept."],
  ["Can I write my CV in Arabic?", "Yes. Every template also runs from right to left, with Arabic section titles, months, and fonts, and the form itself can be in Arabic. The rest of FrameLab is in English."],
  ["Can I change the template later?", "Whenever you like. Your words stay, and FrameLab lays them out again."],
];
const landing: SitePage = {
  path: "/", script: "/returning.js", title: "FrameLab: make a professional CV in your browser",
  description: `Write your CV once and see it in ${listed.length} professional templates, most with a matching cover letter. Free, with no account, and your CV stays on your device.`,
  body: `<section class="hero band"><div class="hero-words">
<h1>Write your CV once. Give it the right look.</h1>
<p>Fill in a simple form. FrameLab lays out your words in ${listed.length} professional templates and gives you a PDF that employers can open, search, and print.</p>
<a class="button bright" href="/start/">Create my CV</a>
<p class="small">Free. No account. Your CV stays on your device.</p></div>
<div class="hero-picture"><img id="same" src="/templates/same/cv-classic.webp" width="794" height="1123" fetchpriority="high" alt="An example CV in the Classic template" />
<div class="looks" role="group" aria-label="See the same CV in another template" hidden>${looks.map(([id, name], index) => `<button type="button" data-look="${id}" aria-pressed="${!index}"><img src="/templates/same/${id}.webp" width="794" height="1123" loading="lazy" alt="" />${name}</button>`).join("")}</div></div></section>
<section class="band"><h2>Type on one side, see the page on the other</h2>
<p class="lead">Add jobs, courses, and skills in any order. The page is laid out for you, and grows to a second one when it needs to. Before you send it, FrameLab points out missing contact details and example text you forgot to replace.</p>
<img class="shot" src="/images/editor.webp" width="1440" height="900" loading="lazy" alt="The CV form on the left, with the finished page on the right" /></section>
<section class="band soft"><h2>Start from a template for your job</h2>
<ul class="cards">${["cv-nurse", "cv-software", "cv-teacher", "cv-sales", "cv-graduate", "cv-creative", "cv-engineer", "cv-legal", "cv-hospitality", "cv-consultant"].map((id) => card(cvDesign(id))).join("")}</ul>
<p><a class="button" href="/cv-templates/">See all ${listed.length} templates</a></p>
<ul class="links" aria-label="Templates by kind of job">${industries.map((industry) => `<li><a href="${industryPath(industry)}">${esc(industry)}</a></li>`).join("")}</ul></section>
<section class="band dark"><h2>Your CV is nobody else's business</h2>
<p class="lead">A CV holds your name, address, phone number, and history. FrameLab never uploads it. There are no accounts, cookies, or trackers.</p>
<p class="lead">That also means only you can keep it safe: download a copy when you finish. <a href="/privacy.html">Read the privacy page</a></p></section>
<section class="band asked"><h2>Questions</h2><div><div class="questions">${questions.map(([question, answer]) => `<details><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join("")}</div>
<p><a class="button" href="/start/">Create my CV</a></p></div></section>`,
};

// Start page

const start: SitePage = {
  path: "/start/", title: "Start your CV | FrameLab",
  description: "Say what kind of job you want and where, and get three CV templates that suit it. Start with an empty form or an example.",
  body: `<section class="band"><h1>Start your CV</h1>
<p class="lead">Pick a template to open it. Your answers only change the suggestions, and you can switch templates later without typing anything again.</p>
<div class="answers" id="answers">${jobs}${stages}${field("country", "Country", `<option value="">Another country</option>${countries.map(({ code, name }) => `<option value="${code}">${esc(name)}</option>`).join("")}`)}
${field("language", "Language of the CV", `<option value="">English</option><option value="ar">Arabic (العربية)</option>`)}
<fieldset><legend>Begin with</legend><label><input type="radio" name="words" value="example" autocomplete="off" checked />An example to change</label><label><input type="radio" name="words" value="empty" autocomplete="off" />An empty form</label></fieldset></div>
<p id="advice" class="note" role="status"></p>
<ul class="cards three" id="suggestions">${listed.map((design) => {
    const { id, name } = design, shown = suggest(choices, {}).findIndex((item) => item.id === id);
    return `<li class="card" data-id="${id}" data-industry="${esc(design.info.industry)}" data-level="${esc(design.info.level)}" data-ats="${design.info.ats}" data-photo="${showsPhoto(design)}"${shown < 0 ? " hidden" : ""}>
<a href="${esc(startLink({ kind: "cv", template: id, example: true }))}"><img src="/templates/large/${id}.webp" width="${design.size.width}" height="${design.size.height}" loading="lazy" alt="" /><strong>${esc(name)}</strong> <span class="use">Start from this example</span></a><p class="why">${design.info.ats ? "ATS-friendly" : ""}</p></li>`;
  }).join("")}</ul>
<p>Already have a CV? <a href="${EDITOR}?new=import">Import it from a PDF or Word file</a>, and check it before you use it.</p>
<p>Want something else? <a href="/cv-templates/">Browse all ${listed.length} templates</a>. Already have a FrameLab backup? <a href="${EDITOR}">Open the editor</a>, then choose <strong>My CVs</strong> and <strong>Open a backup</strong>.</p></section>`,
};

// Gallery

const gallery: SitePage = {
  path: "/cv-templates/", title: `${listed.length} professional CV templates | FrameLab`,
  description: `Browse ${listed.length} free CV templates by kind of job and career stage, with ATS-friendly designs marked. Most have a matching cover letter.`,
  body: `<section class="band"><h1>CV templates</h1>
<p class="lead">Every template takes your words as they are when you switch, and most have a matching cover letter.</p>
<div class="answers" id="filters">${jobs}${stages}<label class="check"><input type="checkbox" name="ats" autocomplete="off" />ATS-friendly only</label></div>
<p id="count" class="note" role="status">${listed.length} templates</p>
<ul class="cards" id="gallery">${listed.map((design) => card(design)).join("")}</ul>
<div id="none" hidden><p>No template fits all of these yet. Every template works for any job, so try one filter less.</p><button type="button" class="button" id="clear">Clear filters</button></div>
<h2>By kind of job</h2><ul class="links">${industries.map((industry) => `<li><a href="${industryPath(industry)}">${esc(industry)}</a></li>`).join("")}</ul></section>`,
};
const trail = (...links: [string, string][]) => `<nav class="trail" aria-label="Where you are">${links.map(([name, path]) => `<a href="${path}">${esc(name)}</a>`).join(" <span aria-hidden=\"true\">/</span> ")}</nav>`;

const templatePage = (design: CvDesign): SitePage => {
  const { id, name, info, size, family } = design, letterPaper = size.width === 816, photo = showsPhoto(design);
  const facts: [string, string][] = [
    ["Good for", `${info.industry}, ${lower(info.level)}`], ["Layout", family],
    ["Tracking systems", info.ats ? "ATS-friendly: one column with standard section titles" : "Made for people to read. Use an ATS-friendly one for online forms"],
    ["Photo", photo ? "Has a place for one" : "None"], ["Paper", "A4 or US Letter"],
    ...(twoPages(design) ? [["Length", "Two pages, for a long record. It grows or shrinks with your words"] as [string, string]] : []),
    ...(info.pair ? [] : [["Cover letter", "Add one in the editor, in the same look"] as [string, string]]),
  ];
  const others = listed.filter((other) => other !== design && (other.info.industry === info.industry || other.family === family)).sort((a, b) => Number(b.info.industry === info.industry) - Number(a.info.industry === info.industry)).slice(0, 5);
  return {
    path: templatePath(design), title: `${name} CV template${info.ats ? ", ATS-friendly" : ""} | FrameLab`, image: `/share/${id}.jpg`,
    description: `${about[id]} Free, ${info.pair ? "with a matching cover letter and" : "with"} no account.`,
    body: `<section class="band">${trail(["CV templates", "/cv-templates/"], [info.industry, industryPath(info.industry)])}
<div class="template"><img class="sheet" src="/templates/large/${id}.webp" width="${size.width}" height="${size.height}" fetchpriority="high" alt="${esc(name)} CV template, filled in with an example${twoPages(design) ? ". The first of two pages" : ""}" />
<div><h1>${esc(name)} CV template</h1><p class="lead">${esc(about[id])}</p>
<div class="actions"><a class="button" href="${esc(startLink({ kind: "cv", template: id, letterPaper, example: true }))}">Use this template</a>
<a class="button quiet" href="${esc(startLink({ kind: "cv", template: id, letterPaper }))}">Start with an empty form</a></div>
<dl>${facts.map(([term, text]) => `<div><dt>${term}</dt><dd>${esc(text)}</dd></div>`).join("")}</dl>
${info.pair ? `<div class="pair"><img src="/templates/large/${info.pair}.webp" width="${size.width}" height="${size.height}" loading="lazy" alt="The matching cover letter" />
<div><h2>With a matching letter</h2><p>The same name, header, colors, and fonts, so both look like one application.</p>
<a href="${esc(startLink({ kind: "cv", template: id, letterPaper, example: true, withLetter: true }))}">Use the CV and the letter</a></div></div>` : ""}</div></div></section>
<section class="band soft"><h2>Similar templates</h2><ul class="cards">${others.map((other) => card(other)).join("")}</ul></section>`,
  };
};

const industryPage = (industry: Industry): SitePage => {
  const { intro, tips } = advice[industry], made = listed.filter(({ info }) => info.industry === industry);
  const more = suggest(choices.filter((choice) => choice.industry !== industry && choice.ats), {}, Math.max(0, 6 - made.length)).map(({ id }) => cvDesign(id));
  return {
    path: industryPath(industry), title: `${industry} CV templates | FrameLab`,
    description: `Free CV templates for ${lower(industry)}, with three tips for writing yours. No account, and your CV stays on your device.`,
    body: `<section class="band">${trail(["CV templates", "/cv-templates/"])}
<h1>${esc(industry)} CV templates</h1><p class="lead">${esc(intro)}</p>
<p><a class="button" href="/start/?industry=${encodeURIComponent(industry)}">Create my CV</a></p>
<ul class="cards">${made.map((design) => card(design)).join("")}</ul></section>
<section class="band soft"><h2>Three things to get right</h2><ul class="tips">${tips.map((tip) => `<li>${esc(tip)}</li>`).join("")}</ul></section>
<section class="band"><h2>Also a good fit</h2><p class="lead">These suit almost any job, and tracking systems can read them.</p><ul class="cards">${more.map((design) => card(design)).join("")}</ul></section>`,
  };
};

export const sitePages: SitePage[] = [landing, start, gallery, ...listed.map(templatePage), ...industries.map(industryPage)];

/** The whole HTML file. `site` is the address of the live site, when it is known. */
export function renderPage({ path, title, description, body, image = "/share.png", script }: SitePage, { site, js, css }: { site: string; js: string; css: string[] }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="description" content="${esc(description)}" />
<meta name="theme-color" content="#ffffff" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="FrameLab" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta name="twitter:card" content="summary_large_image" />
${site ? `<link rel="canonical" href="${site}${path}" />
<meta property="og:url" content="${site}${path}" />
<meta property="og:image" content="${site}${image}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${esc(title)}" />
` : ""}<link rel="icon" type="image/svg+xml" href="/framelab-icon.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
${script ? `<script src="${script}"></script>\n` : ""}<script src="/theme.js"></script>
${css.map((file) => `<link rel="stylesheet" href="${file}" />`).join("\n")}
<script type="module" src="${js}"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="brand" href="/?home"><img src="/framelab-icon.svg" width="36" height="36" alt="" />FrameLab</a>
<nav aria-label="Main"><a href="/cv-templates/"${path === "/cv-templates/" ? " aria-current=\"page\"" : ""}>Templates</a><a href="${EDITOR}" data-saved hidden>My CVs</a>${path === "/start/" ? "" : `<a class="button" href="/start/">Create my CV</a>`}</nav></header>
<main id="main">
${body}
</main>
<footer class="band"><div><strong>FrameLab</strong><p>Professional CVs and matching cover letters, made in your browser.</p></div>
<ul aria-label="More tools"><li><strong>More tools</strong></li><li><a href="${esc(startLink({ kind: "artboard" }))}">Posters and designs</a></li><li><a href="${esc(startLink({ kind: "board" }))}">Whiteboard</a></li><li><a href="${esc(startLink({ kind: "doc" }))}">Document</a></li><li><a href="${esc(startLink({ kind: "sheet" }))}">Spreadsheet</a></li></ul>
<ul aria-label="About"><li><strong>About</strong></li><li><a href="/privacy.html">Privacy</a></li><li><a href="/credits.html">Licenses and credits</a></li><li><a href="https://github.com/Ahmed-Fakhry-maker/FrameLab/issues" rel="noreferrer">Report a problem</a></li></ul></footer>
</body>
</html>
`;
}
export const sitemap = (site: string) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...sitePages.map(({ path }) => path), "/privacy.html", "/credits.html"].map((path) => `<url><loc>${site}${path}</loc></url>`).join("\n")}
</urlset>
`;
export const robots = (site: string) => `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ""}`;
