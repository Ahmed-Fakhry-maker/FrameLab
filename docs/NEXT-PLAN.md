# FrameLab next plan

Written 27 December 2026, after modules 1 to 9 of the [CV plan](CV-PLAN.md) were built on `cv-data` and checked in Chrome, Firefox, and WebKit ([device checks](device-checks.md)). It puts the remaining work, ranked from critical to low, into six phases.

- **A phase** is a stage. Start one when the phase before it is done, unless its "Starts" line says otherwise.
- **A module** is one session's work. Each ends with a prompt to paste into a new session.
- **A sub-module** is a step in that session. Steps marked "needs you" wait for your answer.

Where two pieces of work have the same rank, the one that needs no server comes first.

## Overview

| Phase | Modules | Rank | Waits for you at | Starts |
| --- | --- | --- | --- | --- |
| 1 · Check and release the CV work | 1.1 Real phones and screen readers, 1.2 Ready to release, 1.3 Release | Critical | 1.1 (you do the checks), 1.2.1, 1.2.2, 1.3.2 | Now |
| 2 · Send and share, with no server | 2.1 Picture downloads, 2.2 Share by link, 2.3 Online CV page | High and medium | 2.2.1 | Released on 29 December 2026 |
| 3 · Writing help with AI | 3.1 Decisions, 3.2 The server, 3.3 Writing tools, 3.4 Consent and fallback | High | 3.1, 3.2.2 | After phase 1 |
| 4 · Keep work across devices | 4.1 Decision, 4.2 Sync | Medium | 4.1 | After phase 1 |
| 5 · Comfort in the editor | 5.1 Project tags and links, 5.2 Zoom | Low | Nothing | After phase 1, alongside the others |
| 6 · Payments | 6.1 Research and decision, 6.2 Payments | Low | 6.1 | Once phase 3 is live |

Phases 2, 3, 4, and 6 hold the CV plan's module 10, which it says to decide "only after modules 1 to 7 are in use". That is why phase 1 releases them first.

The computer has 7.8 GB of memory, and browser test suites can't overlap, so run one or two sessions at a time.

## Rules for every session

- **About FrameLab:** a free CV maker that runs in the browser (React 19, TypeScript, Vite, Fabric 7, Zustand, Tailwind 4, pdf-lib). CVs stay in the browser: the project in localStorage `framelab-project-v2`, photos and files in the IndexedDB database "framelab". The site is static on Vercel, has no server code yet, and promises "Free. No account. Your CV stays on your device." (`src/site/pages.ts`, `public/privacy.html`).
- **Branches:** work on a branch of your own. Until phase 1 has merged `cv-data` into `main`, branch from `cv-data`, and ask me before merging back into it. After that, branch from `main`. `main` deploys to production: never push or merge to it.
- **Where to build:** D: is slow, so build and test on a copy in your scratchpad on C:. Copy the repo without `node_modules`, `.git`, `.claude`, and `.taste-skill`, run `npm ci --offline --ignore-scripts` there, then copy `src`, `scripts`, and `docs` over after each edit. Never copy files back from C: to D:.
- **Memory:** run one browser test suite at a time. Before `npm run test:browser` or `scripts/acceptance.mjs`, check that no other session is running one.
- **Text and access:** new interface text goes through `t()`, with an Arabic translation in `src/i18nArabic.ts` (`scripts/i18n.test.mjs` checks). Everything works with a keyboard, a screen reader, and right to left.
- **Checks:** add unit tests (`scripts/*.test.mjs`, listed in `npm test`) and an acceptance check (a section in `scripts/acceptance.mjs`). Before committing, pass `npm run build`, `npm test`, `npm run lint`, `npm run test:browser`, and `node scripts/acceptance.mjs website mycvs cv cvlooks cveditor cvimport cvletters cvdownload cvarabic cvcheck cvdata cvshare cvweb cvai cvwriting`. Try the change in Chrome, Firefox, and WebKit, as described in `C:\Users\Ahmed\.claude\projects\D--projects-FrameLab\memory\cross-browser-testing-setup.md`.
- **Documents:** update your module's status line in this plan, the CV plan where it applies, and the README and `public/privacy.html` when what people are told changes.
- **Commits:** commit and push your branch only after every check passes, then report the results.
- **Never:** put keys or passwords in code, commits, or chat; sign up for services or enter payment details; or send real CVs to outside services. Tests use sample CVs.

## Phase 1 · Check and release the CV work

Rank: critical. Starts: now. Everything on `cv-data` gets checked where people use it, then goes live.

### Module 1.1 · Real phones and screen readers (M)

**Status: scripted part done on 28 December 2026; the rest needs you.** On the live site, scripts ran every step a script can: the CV journey in Chrome on a Pixel 7 and WebKit on an iPhone 15 (17 of 17 each), phone steps 2, 4, and 8, and the seven screen-reader steps read from the accessibility tree in Chrome and Firefox on a desktop and on both phones. All passed. A second run scripted each of the nine phone steps on both phones and the reader steps on the iPhone, and all passed too. It also measured something the first run had missed: turned sideways, the bars left the form 75 to 108 px, and a keyboard covered it completely. For 1.1.5, the CV editor now scrolls as one page on screens 500 px tall or less, and the `cveditor` acceptance section checks it ([device checks](device-checks.md#fixed-too-little-room-when-turned-sideways)). On 29 December 2026, NVDA listened to the seven reader steps in Chrome on the live site: what it said passes steps 3, 5, 6, and 7 and the text box in step 4, and the main heading, the headings list, and bold still need a person ([device checks](device-checks.md#heard-with-nvda)). Still needs you: the parts that need a real phone, Safari itself, or a screen reader's speech, which the device checks list. You hold the phones and run the screen reader, and the session guides you and fixes what fails. The steps are in the [device checks](device-checks.md), under "Still needs a person".

- **1.1.1 iPhone with Safari:** steps 1 to 9, including moving a backup into the Home Screen app.
- **1.1.2 Android phone with Chrome:** steps 1 to 8.
- **1.1.3 Screen reader on Windows:** NVDA or Narrator, with Firefox or Chrome, through the seven screen-reader steps.
- **1.1.4 VoiceOver on the iPhone:** the same seven steps.
- **1.1.5 Fixes:** each failure gets a cause, a fix, and a test where a test can catch it.
- **1.1.6 Results:** recorded in the device checks, with module 11's status updated in the CV plan.

**Done when** every step passes on both phones and with a screen reader, or each failure is fixed or written down as known.

```text
Work on module 1.1, "Real phones and screen readers", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. I'll do the checks on my own phones and screen reader, using the https Vercel preview of `cv-data`, which I'll give you. Guide me one step at a time, wait for my answer, keep a list of what passed, and fix what fails. When you finish, update the module's status line and report the results.
```

### Module 1.2 · Ready to release (S)

**Status: 1.2.2, 1.2.3, and 1.2.4 done on 28 December 2026; 1.2.1 waits for you.** Every check passed with nothing to fix: build, 152 unit tests, lint, 28 CV designs with 12 CVs each, 64 browser checks, and all 135 acceptance checks. A complete CV was also made from the landing page, typed key by key (contact details, two links, a profile, three jobs, education, skills, languages, a check, a letter, PDF, Word, and the CV and letter in one PDF), in Chrome on a desktop and a Pixel 7, Firefox, and WebKit on an iPhone 15: 14 of 14 steps each, with no console errors, and the PDF's text read back complete and in order. The release note is in [release-cv.md](release-cv.md). For 1.2.2, the sample Word CV was uploaded to Google Drive and opened in Google Docs: the name, headline, and contact line with both links at the top; Profile, Experience, Education, Skills, and Languages as real headings; three jobs newest first with their dates on the right; real bullet lists; bold kept; and one page, with nothing overlapping.

- **1.2.1 Arabic wording (needs you):** a native speaker reads the Arabic CV form, the Arabic sample, and the section titles (CV plan, module 9).
- **1.2.2 Word in Google Docs (needs you):** open a downloaded Word CV in Google Docs, which the CV plan's module 7 still lists as open.
- **1.2.3 Full test run:** `npm run build`, `npm test`, `npm run lint`, `npm run test:cvs`, `npm run test:browser`, and `node scripts/acceptance.mjs` with no section names, which runs every section.
- **1.2.4 Release note:** what people get, and the CV plan's warning that once CV pages are live, the site must never be rolled back to an earlier version, or saved projects with a CV would look damaged.

**Done when** every check passes, 1.2.1 and 1.2.2 are done or knowingly skipped, and you have read the note.

```text
Work on module 1.2, "Ready to release", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. For 1.2.1 and 1.2.2, tell me exactly what to do or check, and wait for my answers. Fix anything the checks find. When you finish, update the module's status line, show me the release note, and report the results.
```

### Module 1.3 · Release (S)

**Status: done on 28 December 2026.** Pull request #6 merged `cv-data` into `main` as `78e533c`; GitHub's check (lint, build, unit, browser, and acceptance tests) passed first. Live check on frame-lab-gold.vercel.app: a complete CV made from the landing page in Chrome passed 14 of 14 steps (contact details, profile, three jobs, education, skills, languages, the check, PDF with every part in order, Word, a letter, the CV and letter in one PDF, and a reload that kept everything), and an Arabic CV opened right to left; the console showed no errors or warnings. Modules 1 to 9 are marked as released in the CV plan.

- **1.3.1 Pull request:** from `cv-data` into `main`, with the release note from 1.2.4. If `gh` isn't signed in, the session gives you the GitHub compare link instead.
- **1.3.2 Merge (needs you):** you merge, and Vercel publishes the site.
- **1.3.3 Live check:** on the live site, start a CV from the landing page, type a name, download the PDF, reload, and open an Arabic CV, then check the console for errors.
- **1.3.4 Records:** modules 1 to 9 marked as released in the CV plan.

**Done when** the live site runs the CV work and the live check passes.

```text
Work on module 1.3, "Release", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Open the pull request (1.3.1) and stop: merging is mine (1.3.2). After I tell you it's merged, do 1.3.3 and 1.3.4, update the module's status line, and report the results.
```

## Phase 2 · Send and share, with no server

Rank: high (2.2) and medium (2.1, 2.3). Starts: after phase 1. Three more ways to send a CV, all made in the browser, so the promise that a CV stays on the device still holds. Modules 2.1 and 2.3 both change the download menu (`src/CvDownload.tsx` and `src/cvFiles.ts`), so run them one after the other. Module 2.2 can run alongside either.

### Module 2.1 · Picture downloads (S)

**Status: released on 29 December 2026.** Built on the `send-and-share` branch and merged into `main` with pull request #9, after GitHub's check passed; the live site then passed the checks for pictures, share links, the viewer, and the web page in Chrome. PNG and JPG at 200 dpi (A4 is 1654 px wide), one picture for each page, numbered when there are several (`Name-CV-1.png`), with the letter's pages first when both parts are in one download. JPG is drawn on white. The menu says to send the PDF for real applications. The `cvdownload` and `cvarabic` acceptance sections compare the pictures of an English and an Arabic CV with their PDFs, and `scripts/export.test.mjs` checks the names. PNG and JPG, for LinkedIn, WhatsApp, and job boards that want an image.

- **2.1.1 Pages as pictures:** the PDF's pages come from `cvPages(page)` in `src/print.ts`, and `exportPage` in `src/render.ts` already makes PNG and SVG for the design editor. Add JPG, drawn on white, at about 200 dpi (A4 is 1654 px wide at that).
- **2.1.2 Download menu:** PNG and JPG in the format list in `src/CvDownload.tsx` and in `cvFile()` in `src/cvFiles.ts`, with a note to send the PDF for real applications.
- **2.1.3 Several pages and letters:** one picture per page (`Name-CV-1.png` and so on) or one tall picture, and letters work too, alone or with the CV.
- **2.1.4 Checks:** pictures of an English and an Arabic CV match their PDFs, the `cvdownload` acceptance section checks them, and new text is translated.

**Done when** both formats download for every part, look the same as the PDF, and pass the checks.

```text
Work on module 2.1, "Picture downloads", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them, then do 2.1.1 to 2.1.4 in order. No decisions are mine unless you find a real trade-off. When you finish, update the module's status line and report the results.
```

### Module 2.2 · Share by link (M)

**Status: released on 29 December 2026.** Built on the `send-and-share` branch and merged into `main` with pull request #9, after GitHub's check passed; the live site then passed the checks for pictures, share links, the viewer, and the web page in Chrome. Your 2.2.1 choices: the photo is left out, links have no expiry, and the button is in the Finish step. Links start with `1.` (the format version) and measure 1,080 to 2,457 characters for the samples and 2,696 for a long CV; a CV over 8,000 gets a clear message. Letters are left out too. The viewer at `/view/` loads 3.6 KB of its own code plus the drawing code, not the design editor's, draws the CV exactly as the editor does, reads it aloud as real headings and lists, and offers "Download PDF" and "Save a copy to My CVs". Links are read through `parseCv`, with the unpacked size capped, and a broken link says so. `scripts/share.test.mjs` covers the round trip of every sample, damaged links, and oversized CVs, and the `cvshare` acceptance section opens a link in a browser with nothing saved and confirms the server never receives the CV. CV plan 10.3. Recruiters and job forms often ask for a link rather than a file. The link carries the CV after the `#`, a part that browsers never send to the server, so no server is needed and FrameLab never sees the CV.

- **2.2.1 Decisions (needs you):** whether photos are left out or shrunk into the link, since they are stored as local `asset:` IDs. Whether links get a soft expiry date, which the viewer honors but the data in the link outlives (a real expiry needs a server). And where the button goes: the Finish step in `src/CvFinish.tsx`, or the Export menu.
- **2.2.2 Link format:** the CV compressed (CompressionStream with "deflate-raw"), then base64url, with a format version. Measure links for the samples in `src/cvSamples.ts` and for a long CV, since some apps cut long links, and set a limit with a clear message.
- **2.2.3 Viewer:** read-only, drawn exactly as in the editor, with "Download PDF" and "Save a copy to My CVs". It stays light: CV plan 11.3 says not to load the design editor's code where it isn't needed.
- **2.2.4 Safety:** an opened link is untrusted input. It is read through `readCv` in `src/cv.ts`, which checks and limits everything, and a broken or changed link gets a clear message.
- **2.2.5 Privacy and checks:** the privacy page says anyone with the link can read the CV and the server never receives it. Unit tests cover the round trip and damaged links, and an acceptance check opens a link in a browser with no saved data.

**Done when** a shared link opens in another browser with no saved data, the CV can be downloaded or saved there, the server never receives its text, and the editor works as before for people who never share.

```text
Work on module 2.2, "Share by link", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Start with 2.2.1: give me the options and your recommendation, and wait for my answers before writing code. Then do 2.2.2 to 2.2.5 in order. When you finish, update the module's status line and report the results.
```

### Module 2.3 · Online CV page (M)

**Status: released on 29 December 2026.** Built on the `send-and-share` branch and merged into `main` with pull request #9, after GitHub's check passed; the live site then passed the checks for pictures, share links, the viewer, and the web page in Chrome. "Web page" in the download menu saves `Name-CV.html`: one file with real headings, lists, and links, the template's colors, its two fonts inside the file (77 to 100 KB for the samples, and 92 KB with a photo), a layout that fits a phone, and print styles. It has no scripts, and its own security rule stops it loading anything from elsewhere. Search engines get a title, a description, Open Graph tags, and schema.org `Person` data (work, schooling, skills, and languages). The photo goes in only when "Put my photo on the page" is ticked, as a 480-pixel JPG. Arabic pages run right to left with Arabic fonts. `src/cvWeb.ts` makes the page; `scripts/web.test.mjs` checks that every sample's page is well formed, that its data parses, and that typed markup or `javascript:` links cannot get in; the `cvweb` acceptance section opens English, photo, and Arabic pages offline. A "Web page" download: one self-contained HTML file that someone can put on GitHub Pages, Netlify, or their own site. Hosting pages on FrameLab would need a server and accounts, so it is not part of this module.

- **2.3.1 HTML from the CV:** built from the CV data (`src/cv.ts`), following the structure of the plain-text and JSON Resume exports (`src/cvExport.ts`), with real headings, lists, and links, and no scripts.
- **2.3.2 Look:** close to the chosen template's colors and fonts (`cvTheme` in `src/cvLayout.ts`; the fonts in `src/fonts.ts` are all under the SIL Open Font License, which allows embedding). Right to left for Arabic, and good when printed.
- **2.3.3 Search engines:** a title, a description, Open Graph tags, and schema.org `Person` data as JSON-LD.
- **2.3.4 Photo:** embedded only if the person chooses to.
- **2.3.5 Download menu and checks:** "Web page" in `src/CvDownload.tsx` and `cvFile()` in `src/cvFiles.ts`, tests that the HTML is valid, the JSON-LD parses, and Arabic runs right to left, and new text translated.

**Done when** the file opens offline, reads well with a screen reader, and passes the checks in English and Arabic.

```text
Work on module 2.3, "Online CV page", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them, then do 2.3.1 to 2.3.5 in order. If module 2.1 is still running in another session, wait for it, because both change the download menu. Ask me before planning any hosting on FrameLab. When you finish, update the module's status line and report the results.
```

## Phase 3 · Writing help with AI

Rank: high. Starts: after phase 1. CV plan 10.1: improve a bullet, shorten a profile, or draft a letter. This is the first time FrameLab would send text anywhere, so the phase begins with your decisions, and the site must work fully with AI switched off.

### Module 3.1 · Decisions (S)

**Status: done on 29 December 2026.** You chose, and 3.1.5 has the decision. The options, costs, sources, and draft wording are in [decisions](decisions.md#31-ai-writing-help). Nothing was built.

- **3.1.1 Where the model runs:** a small Vercel function with FrameLab's key, people's own API keys, or a model on the device, with rough monthly costs for each.
- **3.1.2 Model:** if it is Claude, a current model chosen for cost and quality, using the claude-api skill.
- **3.1.3 Limits:** requests per person per day, how they are counted (for example with Vercel KV), and what people see at the limit.
- **3.1.4 Consent and wording:** what people are told before text is sent and who receives it, with drafts for the privacy page and for the landing page's "stays on your device".
- **3.1.5 Decision (29 December 2026):** a Vercel function with FrameLab's key, using Claude Haiku 5.5, with 20 requests per person per day.
  - **Where:** one function in `api/`. People's own keys were turned down because few job seekers have one, and a model on the device because Chrome's has no Arabic and does not run on phones.
  - **Model:** `claude-haiku-5-5` for all three tools, with the name in one setting. About $0.50 per 1,000 requests (an estimate). Its quality on CVs is untested, so before release compare English and Arabic samples with `claude-sonnet-5-6` (about $10 per 1,000), and use Sonnet for letters only if Haiku's are weak.
  - **Limits:** 20 requests a day for each person, counted by a random ID in their browser, and 100 a day for each IP address, stored only in scrambled form and deleted within two days. Both are counted in Upstash Redis from Vercel's Marketplace, since Vercel KV no longer exists. Vercel's one free rate-limit rule stops bursts.
  - **Hard stop on spending:** prepaid Claude credit with automatic top-up off, and a monthly spend limit in the Claude Console. When it runs out, AI pauses and everything else works.
  - **Consent:** off until someone turns it on, and easy to turn off. Only the text a button needs is sent, and FrameLab never adds the name, contact details, or photo. Modules 3.3 and 3.4 use the [draft wording](decisions.md#314-consent-and-wording).
  - **Needs you in 3.2.2:** a Claude Console account with $5 of credit and automatic top-up off, its key added in Vercel, and Upstash Redis added from Vercel's Marketplace.

**Done when** you have chosen and your choice is written here.

```text
Work on module 3.1, "Decisions", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Research 3.1.1 to 3.1.4, give me the options with costs and your recommendation, and wait for my choice. Don't build anything or sign up for any service. Write my decision into 3.1.5, update the module's status line, and report.
```

### Module 3.2 · The server (M)

**Status: built on 29 December 2026; 3.2.2 is put off, at your choice, until module 3.3's writing buttons are built.** The function is `api/write.js`, with its parts in `server/` ([README](../README.md)). It takes one request at a time (improve, shorten, or letter), counts it, asks the model with fixed instructions, and answers. It never stores or logs what people wrote: a failure is reported by its kind only. If requests can't be counted, the model isn't asked, so spending always has a limit. A failure on our side costs nobody a request. Without its keys the function says it is unavailable, so it is safe to release first. Vercel builds it without errors; its preview needs your sign-in, so its answer there is not checked yet. Still to do before release: the keys, a first real answer on a Vercel preview, and comparing Haiku with Sonnet on sample CVs.

- **3.2.1 Function:** one function in `api/` that handles one kind of request at a time (improve, shorten, or draft a letter) with fixed instructions, and never stores or logs CV text. On the same site, it needs no change to the security policy's `connect-src 'self'`.
- **3.2.2 Key (needs you):** you add the key as a Vercel environment variable. It never goes in code, commits, or chat.
- **3.2.3 Limits and abuse:** as decided in 3.1.3.
- **3.2.4 Fake model:** a stand-in for tests and acceptance checks, so they never call the real model.

**Done when** the function works on a Vercel preview with its limits, and its tests pass with the fake model.

```text
Work on module 3.2, "The server", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 3.1's decision first, and follow them. Never put the API key in code, commits, or our chat: when you reach 3.2.2, ask me to add it in Vercel. When you finish, update the module's status line and report the results.
```

### Module 3.3 · Writing tools in the editor (M)

**Status: built on 29 December 2026, hidden until module 3.4.** The three tools work against the fake model in English and Arabic. The text boxes improve the line with the cursor, the profile's box shortens it, and a letter is drafted from the CV and an advert pasted there. Each suggestion shows before and after, changes nothing until it is used, and is one step to undo. If the words have changed meanwhile, it can't be used. Checked in Chrome, Firefox and WebKit. Not yet tried with the real model, which needs 3.2.2.

For module 3.4: the buttons show when `writingOn()` in `src/useWriting.ts` says so, which is when `framelab-writing` is `on` in the browser's storage, and always with `npm run dev`. Nothing sets it yet, so nothing is sent from the live site. Problems already have their own messages (`problemText` in `src/writing.ts`). The full name, contact details, links, and photo are left out of a letter's request, also where they stand in the text; a first name on its own, or other people's names, are not, so the consent text should say so.

From module 3.2: `POST /api/write` takes and answers what `server/rules.js` describes. `npm run dev` and the acceptance checks answer it with the fake model, and `[decline]` or `[fail]` in the text shows those two problems. The server can't recognise a name or phone number, so the editor must leave out the person's name, contact details, and links when it sends a CV for a letter: don't send `cvText` as it is. A letter comes back as its body only, one paragraph a line, since FrameLab adds the greeting and sign-off.

- **3.3.1 Improve a bullet:** from the text boxes (`src/RichText.tsx`).
- **3.3.2 Shorten the profile.**
- **3.3.3 Draft a cover letter:** from the CV and, if given, a job advert (`src/CvLetters.tsx` and `src/cvLetter.ts`; `src/cvMatch.ts` already compares a CV with an advert).
- **3.3.4 Before and after:** every suggestion shows both, with accept and reject. Nothing changes silently, and undo works.
- **3.3.5 Arabic:** Arabic CVs get Arabic answers, right to left.
- **3.3.6 Keyboard and screen reader:** each tool works from the keyboard, and suggestions are announced.

**Done when** the three tools work against the fake model in English and Arabic, with tests.

```text
Work on module 3.3, "Writing tools in the editor", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 3.1's decision first, and follow them. Build against the fake model from 3.2.4. No decisions are mine unless you find a real trade-off. When you finish, update the module's status line and report the results.
```

### Module 3.4 · Consent, privacy and fallback (S)

**Status: not started.** Can run alongside module 3.3.

- **3.4.1 Consent:** asked the first time, remembered, and easy to take back, with a way to turn AI off.
- **3.4.2 Wording:** the privacy page and the landing page stay true, using the drafts from 3.1.4.
- **3.4.3 Fallback:** with AI off, over its limit, or unreachable, everything else works as before (the CV plan's rule for module 10).
- **3.4.4 Checks:** an acceptance check of consent and fallback, using the fake model.

**Done when** no text is sent without consent, and FrameLab works fully without AI.

```text
Work on module 3.4, "Consent, privacy and fallback", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 3.1's decision first, and follow them, then do 3.4.1 to 3.4.4 in order. When you finish, update the module's status line and report the results.
```

## Phase 4 · Keep work across devices

Rank: medium. Starts: after phase 1. CV plan 10.2. Today a CV lives in one browser, protected only by backup files.

### Module 4.1 · Decision (S)

**Status: done on 29 December 2026.** You chose, and 4.1.5 has the decision. The comparison and the hard cases are in [decisions](decisions.md#41-keep-work-across-devices). Nothing was built.

- **4.1.1 Folder sync, no account:** the backup saved into a folder people already sync (OneDrive, Dropbox, iCloud Drive), with the File System Access API in Chrome and Edge, and download and open elsewhere.
- **4.1.2 People's own cloud:** Google Drive's app folder or OneDrive, signed in with OAuth. No FrameLab server, but it needs an OAuth app and the providers' review.
- **4.1.3 FrameLab accounts:** a hosted database, encrypted end to end so FrameLab can't read CVs, with a new privacy policy and accounts deleted on request.
- **4.1.4 Hard cases:** two devices changing the same CV, working offline, Safari deleting saved data, and an iPhone Home Screen app keeping its own storage.
- **4.1.5 Decision (29 December 2026):** 4.1.1, folder sync with no account.
  - **Computers with Chrome or Edge:** people pick a folder that OneDrive, Dropbox, or iCloud Drive already syncs, and FrameLab keeps the project file there up to date.
  - **Everywhere else** (Safari, Firefox, iPhone, and Android until it is tested on a real phone): download the file, and open it on the other device, as today.
  - **Two devices changed the same work:** nothing is overwritten. FrameLab asks whether to keep this device's, use the folder's, or keep both.
  - **Offline, Safari deleting data, the iPhone Home Screen app, and projects over 200 MB:** as described in [hard cases](decisions.md#414-hard-cases-with-a-folder).
  - **People are told** that the file is not encrypted, so anyone who can open the folder can read it.
  - **Not chosen:** Google Drive sign-in (its app-folder permission avoids the long review, but Google asks for a home page on a domain you own, and sign-in needs a click to renew) and FrameLab accounts (the most work, and other people's data to look after).

**Done when** you have chosen and your choice is written here.

```text
Work on module 4.1, "Decision", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Compare 4.1.1 to 4.1.3 for cost, privacy, effort, and browsers, cover 4.1.4, give me your recommendation, and wait for my choice. Don't create accounts or sign up for any service. Write my decision into 4.1.5, update the module's status line, and report.
```

### Module 4.2 · Sync (L)

**Status: not started.** Needs module 4.1. Its first step rewrites these sub-modules to fit that choice.

- **4.2.1 Fit the plan:** 4.2.2 to 4.2.5 rewritten for the choice in 4.1.5, and shown to you.
- **4.2.2 What is synced:** the project and its files, in the backup format that My CVs already reads and writes (`src/MyCvs.tsx`).
- **4.2.3 Turning it on:** on and off, and when it last synced, in My CVs.
- **4.2.4 Conflicts and offline:** as decided in 4.1.4.
- **4.2.5 Privacy and checks:** the privacy page, and a check that syncs between two browsers.

**Done when** a CV made in one browser appears in another, and nothing changes for people who leave sync off.

```text
Work on module 4.2, "Sync", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 4.1's decision first, and follow them. Start with 4.2.1: rewrite the sub-modules for that decision, show me, and wait for my OK before building. When you finish, update the module's status line and report the results.
```

## Phase 5 · Comfort in the editor

Rank: low. Starts: after phase 1, and can run alongside phases 2 to 4. Needs no decisions from you.

### Module 5.1 · Project tags and links (S)

**Status: not started.** Technology tags and links to the code or a demo, which help developers. Today an entry (`Entry` in `src/cv.ts`) has a title, place, dates, level, and text, but no links or tags.

- **5.1.1 Data:** optional links (up to two, checked like the person's links in `readCv`) and tags, with limits, at least for projects.
- **5.1.2 Form:** in `src/CvForm.tsx` and `src/CvFields.tsx`. Tags go in one text box, separated by commas, which is easier with a keyboard and a screen reader than chips.
- **5.1.3 Templates:** shown in every template (`src/cvLayout.ts`), with `npm run test:cvs` and `scripts/check-templates.mjs` passing.
- **5.1.4 Exports and import:** clickable links in the PDF, like contact links. Word (`src/docx.ts`), plain text and JSON Resume (`cvText` and `jsonResume` in `src/cvExport.ts`, using `projects[].url` and `projects[].keywords`), and JSON Resume import (`src/cvImport.ts`).
- **5.1.5 Samples:** tags and a link for the projects in the "Computer science graduate" and "Platform engineer" samples (`src/cvSamples.ts`).

**Done when** a project with tags and a link shows in every template and export, the PDF link opens, and a JSON Resume file round-trips, in English and Arabic.

```text
Work on module 5.1, "Project tags and links", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them, then do 5.1.1 to 5.1.5 in order. No decisions are mine unless you find a real trade-off. When you finish, update the module's status line and report the results.
```

### Module 5.2 · Zoom for the live page (S)

**Status: not started.** Today the page in `.cv-sheets` (`src/CvEditor.tsx`) always fits the space beside the form.

- **5.2.1 Controls:** "Fit" (the default), and steps or a slider from about 50% to 200%, showing the value, with a proper label. The browser's own Ctrl and plus, and Ctrl and minus, stay untouched.
- **5.2.2 Sharp pages:** drawn at the zoomed size, not stretched.
- **5.2.3 Clicks:** clicking words still jumps to the field where they are typed. The click handling in `src/CvEditor.tsx` divides by the page's on-screen scale.
- **5.2.4 Phones, Arabic, and checks:** the phone page view stays as it is unless it needs a change, right to left works, and the `cveditor` acceptance section checks zoom.

**Done when** zooming keeps the page sharp and clickable, and works by keyboard.

```text
Work on module 5.2, "Zoom for the live page", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them, then do 5.2.1 to 5.2.4 in order. No decisions are mine unless you find a real trade-off. When you finish, update the module's status line and report the results.
```

## Phase 6 · Payments

Rank: low. Starts: once something worth paying for is live, such as AI writing help (phase 3). CV plan 10.4. The site promises "Free", and its privacy page rules out ads.

### Module 6.1 · Research and decision (S)

**Status: done on 29 December 2026.** You chose, and 6.1.4 has the decision. The options, fees, and sources are in [decisions](decisions.md#61-payments). Nothing was built.

- **6.1.1 Models:** tips, paid AI credits, or a one-time upgrade. Ads are out.
- **6.1.2 Providers:** Stripe Checkout, or a merchant of record such as Paddle or Lemon Squeezy, which handles VAT and sales tax.
- **6.1.3 What each needs:** a server for payment webhooks, accounts or license keys, refunds, tax, changes to the terms and privacy page, and fees.
- **6.1.4 Decision (29 December 2026):** FrameLab stays free, with a tip link later. No checkout, webhook, license, or refund code.
  - **Tip link:** GitHub Sponsors, which takes no fee from personal accounts. It is added after 3 January 2027, once you have a Sponsors page and Vercel has confirmed that its free Hobby plan, which is for "personal or non-commercial use", allows a tip link.
  - **Look again** if AI costs pass $20 a month. The best paid option is then a one-time upgrade that raises the daily AI limit, sold through Paddle (5% + 50¢, VAT handled). It would also need Vercel Pro, from $20 a month.
  - **Ruled out:** Lemon Squeezy, which takes no new sign-ups and closes on 31 March 2027; AI credits, since Paddle bans "stored value"; and Polar, which bans donations and closely reviews CV and AI writing tools.
  - **Module 6.2 shrinks** to the tip link and one line about it on the privacy page. Its first step, 6.2.1, rewrites it.

**Done when** you have chosen and your choice is written here.

```text
Work on module 6.1, "Research and decision", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Research 6.1.1 to 6.1.3, give me your recommendation, and wait for my choice. Don't sign up for anything, create accounts, or enter payment details. Write my decision into 6.1.4, update the module's status line, and report.
```

### Module 6.2 · Payments (M)

**Status: not started.** Needs module 6.1. Its first step rewrites these sub-modules to fit that choice.

- **6.2.1 Fit the plan:** 6.2.2 to 6.2.4 rewritten for the choice in 6.1.4, and shown to you.
- **6.2.2 Checkout:** in the provider's test mode only, until you switch it to live yourself.
- **6.2.3 Unlocking:** what a payment unlocks (credits or a license), and refunds.
- **6.2.4 Terms and privacy:** both updated, and everything that was free stays free.

**Done when** a test-mode payment unlocks the paid feature, a refund takes it back, and nothing free has changed.

```text
Work on module 6.2, "Payments", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 6.1's decision first, and follow them. Start with 6.2.1: rewrite the sub-modules for that decision, show me, and wait for my OK. Use the provider's test mode only, and never handle live keys or real payment details. When you finish, update the module's status line and report the results.
```
