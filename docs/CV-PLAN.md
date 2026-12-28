# FrameLab CV plan

Written 22 December 2026, after a review of `main` at `65c2418`. This plan covers turning FrameLab from a design editor with CV templates into a website for making professional CVs.

## 1. Review

### What to keep

| Area | Why it is worth keeping |
| --- | --- |
| 22 CVs, each with a matching cover letter | They cover 11 industries and 5 career stages. The build checks that every pair matches. |
| ATS rules | The build enforces them on the 14 CVs marked ATS-friendly (applicant tracking systems can read them). |
| PDF export | Text is real and selectable, in reading order, with working links. |
| Privacy | There is no account, and nothing is uploaded. For a document full of personal details, this is a selling point. |
| `Column` in `scripts/templates/cvs.ts` | It already turns job lists into a laid-out page. It can become the CV layout engine. |
| `src/print.ts` | Documents and spreadsheets already become printable pages here. A CV can use the same path. |

### What is missing

| # | Finding | Evidence | Effect |
| --- | --- | --- | --- |
| 1 | **A CV is loose text boxes, not data.** | `src/blocks.ts` adds separate layers. The project format has no "job" or "education" type. | Most of the gaps below follow from this one. |
| 2 | **Changing template does not carry content over.** | Choosing "Software engineer" while on "My CV" added a second page with sample person Mateo Ferreira. | People must retype their CV to try another look. |
| 3 | **No automatic second page.** | `src/flow.ts` says "This page is full. Shorten some text, or move a section to a new page." | Longer CVs need manual layout work. |
| 4 | **ATS-friendly describes the template, not the user's CV.** | `scripts/check-templates.mjs` runs at build time only. | Someone can add a photo or odd heading and never be warned. |
| 5 | **The first screen is a design tool.** | The site opens on 148 visible buttons, with Shapes, Present, Snapping, and rulers. There is no landing page or `h1`. | New visitors do not see how to make a CV, and search engines find little to index. |
| 6 | **Phones show a shrunken page.** | At 390 px wide, the A4 page appears at 37% zoom. | Editing CV text on a phone is slow and fiddly. |
| 7 | **No Word export.** | Exports are PDF, PNG, and SVG. | Some employers and recruiters ask for `.docx`. |
| 8 | **PDF lacks accessibility details.** | `writePdf` sets a title, but no language, author, or structure tags. | Screen readers get less help than they could. |
| 9 | **Limited Arabic support.** | The included fonts are Latin only. Arabic is exported as a picture with invisible text over it. There are no right-to-left templates. | Arabic CVs cannot look or export as well as English ones. |
| 10 | **Many CVs look alike.** | Most ATS templates share one column, similar sizes, and similar spacing. | 22 templates feel like fewer. |

Unit tests: 75 of 75 pass. No console errors appeared while opening the site and adding a template. The browser and acceptance suites were not run for this review.

## 2. Direction

**Content first, design second.** People fill in their details once. FrameLab lays them out in any template, adds pages, checks the result, and exports it.

Decisions this plan makes:

- **A new `cv` page type** holds structured content plus a chosen look. It joins `doc` and `sheet` as a page with its own editor.
- **The design editor stays as "Customize freely"**, a one-way copy to an ordinary artboard. The structured CV is kept.
- **Posters, slides, whiteboards, and the rest stay**, under "More tools". Nothing is deleted, and old projects still open.
- **No server is needed for modules 1 to 9.** Module 10 is optional and is the only one that sends CV text anywhere.

## 3. Modules

Size is relative: S, M, or L.

### Module 1 · CV data (M)

Everything else depends on this.

**Status: built on 22 December 2026; released on 28 December 2026.** Checks: `scripts/cv.test.mjs` and `acceptance.mjs cvdata`. Module 3 added the button that creates a CV page.

- **1.1 Content model** (`src/cv.ts`, no browser code)
  - 1.1.1 Person: name, headline, email, phone, city, links, optional photo
  - 1.1.2 Standard sections: profile, experience, education, skills, languages, certificates, projects, publications, volunteering, awards
  - 1.1.3 Custom sections with a title and entries
  - 1.1.4 Section order, and show or hide for each section and entry
  - 1.1.5 Dates stored as month and year, with "Present"
- **1.2 Look settings**
  - 1.2.1 Template, colors, and heading and body fonts
  - 1.2.2 Text size, spacing, and margins
  - 1.2.3 A4 or Letter, kept as the size of the page
- **1.3 Storage**
  - 1.3.1 Add `cv` to `PageType` and validate it in `src/schema.ts`
  - 1.3.2 Undo, autosave, and `.framelab` files
  - 1.3.3 Existing projects open unchanged
- **1.4 Sample content**
  - 1.4.1 Move the text of the 22 CVs out of their drawings and into this model
  - 1.4.2 Remember which sample a CV started from, so leftover sample words can be found. Module 5.2.2 shows the warning.

**Done when** a CV saves, reopens, undoes, and survives a file download, and old fixtures still pass.

### Module 2 · Layout engine and templates (L)

**Status: built on 22 December 2026; released on 28 December 2026.** Any CV can be drawn in any of 28 templates. Checks: `npm run test:cvs` and `acceptance.mjs cvlooks`.

- The library's 22 CVs come from the same designs, and their files did not change.
- 2.3.3: the one-column templates are now variations of one shared layout. All of them stay in the library, because each has a matching letter.
- 2.4: six new designs: Side headings, Dates first, Right panel, Photo and one column, Two-page senior, and Full academic. They appear only when changing the template of a CV page. They are not in the library yet, because they have no letters.
- "Fit to one page" never goes under 9 points for descriptions. When that is not enough, it says so and changes nothing.
- A photo is kept when a template has no place for it, and comes back in one that does.

- **2.1 Engine**
  - 2.1.1 Move `Column` from `scripts/templates` into `src`
  - 2.1.2 Draw any CV data in any template through `printPages`
  - 2.1.3 Handle missing sections, long names, and long links
- **2.2 Automatic pages**
  - 2.2.1 Continue on a new page when one is full
  - 2.2.2 Keep a heading with its first entry, and avoid splitting short entries
  - 2.2.3 Optional name and page number on later pages
  - 2.2.4 "Fit to one page" within readable text sizes
- **2.3 Convert the templates**
  - 2.3.1 The 14 ATS-friendly CVs
  - 2.3.2 The 8 designed CVs, with sidebars and photos
  - 2.3.3 Merge near-duplicates into one template with variations
- **2.4 New designs**
  - 2.4.1 Layouts that differ in structure, not only in color
  - 2.4.2 Two-page senior and academic versions
  - 2.4.3 Regional choices, such as with or without a photo
- **2.5 Template switching**
  - 2.5.1 Keep all content and change only the look, in one undo step
  - 2.5.2 Previews that show the user's own content

**Done when** every template draws short, normal, and three-page sample CVs with no overlap or lost text.

### Module 3 · CV editor (L)

**Status: built on 23 December 2026; released on 28 December 2026.** Start one with **New CV** in the project menu. Margins are a choice of three (narrow, normal, wide) instead of a slider, since every template is checked at those three. Checks: `scripts/cv.test.mjs` and `acceptance.mjs cveditor`.

- **3.1 Layout**
  - 3.1.1 Form on the left, live page on the right
  - 3.1.2 Three steps: Content, Design, Check and download
  - 3.1.3 Click text on the page to jump to its field
- **3.2 Section forms**
  - 3.2.1 Add, edit, duplicate, hide, and remove entries
  - 3.2.2 Reorder by dragging or by keyboard
  - 3.2.3 Bullet lists with bold, italic, and links
- **3.3 Design panel**
  - 3.3.1 Template switcher
  - 3.3.2 Color themes with checked contrast, and font pairs
  - 3.3.3 Size, spacing, and margin sliders with safe limits
- **3.4 Phones**
  - 3.4.1 Full-width form with a Preview button
  - 3.4.2 The right keyboard for email, phone, and links
- **3.5 Customize freely**
  - 3.5.1 Copy the CV to an artboard in the existing editor
  - 3.5.2 Explain that later form changes will not reach the copy

**Done when** someone can finish a CV at 390 px wide, and with a keyboard only.

### Module 4 · Website and first visit (M)

**Status: built on 23 December 2026; released on 28 December 2026.** The editor moved to `/editor/`, and `/` is now the landing page. One part differs from the list below:

- The gallery has the 22 templates with a matching letter. The six newer designs without one are still only in the editor.

The sitemap and full sharing addresses appear once the build knows the site's address, from Vercel or `SITE_URL`. Checks: `scripts/site.test.mjs`, and `acceptance.mjs website mycvs`.

- **4.1 Landing page**
  - 4.1.1 One clear promise and one main button, "Create my CV"
  - 4.1.2 Real template previews, privacy message, and common questions
  - 4.1.3 Loads without the editor code
- **4.2 Start choices**
  - 4.2.1 Start new, import a CV, or see an example
  - 4.2.2 Ask for job type, career stage, and country, then suggest three templates
- **4.3 Template gallery**
  - 4.3.1 Its own page, with the existing industry, stage, and ATS filters
  - 4.3.2 Large preview, "Use this template", and the matching letter
- **4.4 My CVs**
  - 4.4.1 List, rename, duplicate, and delete
  - 4.4.2 Remind people to download a backup, because CVs live in this browser
- **4.5 Move the general tools**
  - 4.5.1 Put posters, slides, whiteboards, and the rest under "More tools"
  - 4.5.2 Remove Present, Shapes, and Snapping from the CV screens
- **4.6 Search engines**
  - 4.6.1 Static pages for each industry and template
  - 4.6.2 Titles, descriptions, sitemap, and sharing pictures

**Done when** a new visitor reaches an editable CV in two clicks, and returning visitors land on their work.

### Module 5 · CV check (M)

**Status: built on 23 December 2026; released on 28 December 2026.** The Finish step shows what to look at, and each finding opens its field. Checks: `scripts/cvcheck.test.mjs` and `acceptance.mjs cvcheck`. Not tried with a real tracking system.

- **5.1 ATS check on the user's own CV**
  - 5.1.1 Move the build rules into code that both the build and the editor use
  - 5.1.2 Check contact details, headings, dates, pictures, and columns
  - 5.1.3 Show the plain text a tracking system would read, taken from the exported PDF
- **5.2 Writing check, on the device**
  - 5.2.1 Results without numbers, weak openings, repeated verbs, and very long bullets
  - 5.2.2 Leftover sample text, date gaps, and mixed date styles
  - 5.2.3 Length advice by career stage
- **5.3 Match a job advert**
  - 5.3.1 Paste an advert and see which of its key words are missing
  - 5.3.2 Never suggest claiming a skill the person does not have
- **5.4 Results**
  - 5.4.1 A list of fixes that link to the field
  - 5.4.2 No made-up "ATS score", because each system works differently

**Done when** each rule has passing and failing test CVs.

### Module 6 · Cover letters (S)

**Status: built on 23 December 2026; released on 28 December 2026.** Checks: `scripts/letter.test.mjs` and `acceptance.mjs cvletters`.

- **6.1 Letter data:** recipient, company, role, greeting, body, and sign-off
- **6.2 Shared details:** name, contact, and look come from the CV and follow its changes
- **6.3 Several letters per CV,** one for each job
- **6.4 Writing prompts** for the opening, evidence, and closing

**Done when** changing the CV's template or phone number updates its letters.

### Module 7 · Export (M)

**Status: built on 23 December 2026; released on 28 December 2026.** Checks: `scripts/export.test.mjs` and `acceptance.mjs cvdownload`. Word files were opened in Word. Google Docs opened one on 28 December 2026 (next plan 1.2.2): headings, bullets, bold, dates, and links came through, on one page.

- **7.1 PDF**
  - 7.1.1 Language, author, and subject
  - 7.1.2 Structure tags for headings and lists, after a short trial with `pdf-lib`
  - 7.1.3 File names such as `Maya-Holloway-CV.pdf`
- **7.2 Word**
  - 7.2.1 Editable `.docx` with real headings and lists
  - 7.2.2 One clean Word layout first, not a copy of every design
- **7.3 Plain text** for online application forms
- **7.4 CV and letter together,** as one file or two
- **7.5 Data export** in the open JSON Resume format

**Done when** exports open correctly in Word, Google Docs, and common PDF readers, and text reads back in the right order.

### Module 8 · Import (M)

**Status: built on 23 December 2026; released on 28 December 2026.** Checks: `scripts/import.test.mjs` and `acceptance.mjs cvimport`. Photos and the old design are not imported. The order of a PDF's text depends on the program that made it, which is why there is a review step.

- **8.1 From an existing CV**
  - 8.1.1 Read PDFs with the existing `src/pdfRead.ts`
  - 8.1.2 Read `.docx` files
  - 8.1.3 Sort text into sections by headings and dates
- **8.2 Review step:** show original and result side by side, and mark uncertain parts
- **8.3 From older FrameLab CVs,** using layer names such as "Job title" and "Dates"
- **8.4 From JSON Resume files**

**Done when** a test set of CVs imports with no text lost. Anything that cannot be placed goes to an "Unsorted" section.

### Module 9 · Languages (L)

**Status: built on 23 December 2026; released on 28 December 2026.** Checks: `scripts/bidi.test.mjs`, `scripts/i18n.test.mjs`, `npm run test:cvs`, and `acceptance.mjs cvarabic`. The CV form is translated; the start page, menus, and other tools stay in English. A native speaker has not yet read the Arabic wording (next plan 1.2.1). Arabic words inside an English CV are still a picture with searchable words over it in PDFs.

- **9.1 CV language**
  - 9.1.1 Section titles and dates in the CV's language, separate from the interface
  - 9.1.2 English and Arabic first
- **9.2 Arabic**
  - 9.2.1 Arabic fonts, with their licenses
  - 9.2.2 Mirrored layouts, and mixed Arabic and English lines
  - 9.2.3 Real Arabic text in PDFs, after a short trial. This is the riskiest part.
- **9.3 Interface translation**

**Done when** an Arabic PDF looks right and its text can be searched and copied.

### Module 10 · Optional online services (L)

**Status: 10.3 built; the rest not started.** Each part needs decisions about cost, a server, and privacy. The [next plan](NEXT-PLAN.md) puts them in order: 10.3 in phase 2, 10.1 in phase 3, 10.2 in phase 4, and 10.4 in phase 6.

Decide on this only after modules 1 to 7 are in use.

- **10.1 Writing help with AI:** improve a bullet, shorten a profile, or draft a letter. This needs a small server, usage limits, and clear consent before any text is sent.
- **10.2 Accounts and sync** between devices
- **10.3 Share by link:** built on 28 December 2026 and released on 29 December 2026 (next plan, module 2.2), with no expiry date, since a real one needs a server.
- **10.4 Payments,** if the site should earn money

**Done when** the site still works fully without any of these switched on.

### Module 11 · Quality, throughout (S per release)

**Status: tests and documents are up to date for modules 1 to 9.** Firefox, Safari's engine (WebKit), and an automated accessibility check pass, after five fixes ([device checks](device-checks.md)). Still open: real phones (11.4), including Safari on an iPhone, and a person using a screen reader. The device checks list the steps, and phase 1 of the [next plan](NEXT-PLAN.md) covers them.

- **11.1 Tests:** unit tests for data, layout, and checks, plus browser tests for each module's "done when"
- **11.2 Accessibility:** keyboard, screen reader, contrast, and reduced motion
- **11.3 Speed:** do not load the design editor on the landing page or in the CV form
- **11.4 Real devices:** at least one Android phone and one iPhone
- **11.5 Documents:** update the README, privacy page, and `ROADMAP.md`, whose 16-category Canva goal no longer fits

## 4. Order

| Release | Modules | What people get |
| --- | --- | --- |
| **A · Core** | 1, 2.1 to 2.3, 2.5, 3.1 to 3.4 | Fill in a CV once, switch templates freely, and get extra pages automatically |
| **B · Website** | 4, 6, 7.1 | A clear CV website with linked letters |
| **C · Trust** | 5, 7.2 to 7.5, 3.5 | Checks on their own CV, Word export, and free design |
| **D · Reach** | 8, 9, 2.4 | Import, Arabic, and more designs |
| **E · Optional** | 10 | Online services, if wanted |

Release A should go out complete. Merging to `main` publishes the site, so build it on a branch and merge once templates and editor work together.

## 5. Risks

| Risk | Response |
| --- | --- |
| Live preview may be slow while typing | Redraw after a short pause, and only the pages that changed. Measure on a phone in release A. |
| Older app versions do not know `cv` pages | Checked: they refuse the whole project, without changing it. The project version stays at 2. After CV pages are released, do not roll the site back to an earlier version, because saved projects with a CV would look damaged. |
| Two kinds of CV could confuse people | Call the structured one "CV" and the free copy "Custom design". |
| Browser storage can be cleared | Keep the backup reminder in 4.4.2 visible. |
| The site drifts back into a general design tool | New work must help someone make, check, or send a CV. |
