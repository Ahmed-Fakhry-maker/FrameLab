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
| 5 · Comfort in the editor | 5.1 Project tags and links, 5.2 Zoom | Low | Nothing | Released on 29 December 2026 |
| 6 · Payments | 6.1 Research and decision, 6.2 Payments | Low | 6.1 | Once phase 3 is live |

Phases 2, 3, 4, and 6 hold the CV plan's module 10, which it says to decide "only after modules 1 to 7 are in use". That is why phase 1 releases them first.

The computer has 7.8 GB of memory, and browser test suites can't overlap, so run one or two sessions at a time.

## Rules for every session

- **About FrameLab:** a free CV maker that runs in the browser (React 19, TypeScript, Vite, Fabric 7, Zustand, Tailwind 4, pdf-lib). CVs stay in the browser: the project in localStorage `framelab-project-v2`, photos and files in the IndexedDB database "framelab". The site is static on Vercel, has no server code yet, and promises "Free. No account. Your CV stays on your device." (`src/site/pages.ts`, `public/privacy.html`).
- **Branches:** work on a branch of your own. Until phase 1 has merged `cv-data` into `main`, branch from `cv-data`, and ask me before merging back into it. After that, branch from `main`. `main` deploys to production: never push or merge to it.
- **Where to build:** D: is slow, so build and test on a copy in your scratchpad on C:. Copy the repo without `node_modules`, `.git`, `.claude`, and `.taste-skill`, run `npm ci --offline --ignore-scripts` there, then copy `src`, `scripts`, and `docs` over after each edit. Never copy files back from C: to D:.
- **Memory:** run one browser test suite at a time. Before `npm run test:browser`, `npm run test:ui`, or `scripts/acceptance.mjs`, check that no other session is running one.
- **Text and access:** new interface text goes through `t()`, with an Arabic translation in `src/i18nArabic.ts` (`scripts/i18n.test.mjs` checks). Everything works with a keyboard, a screen reader, and right to left.
- **Checks:** add unit tests (`scripts/*.test.mjs`, listed in `npm test`) and an acceptance check (a section in `scripts/acceptance.mjs`), and for a change people see or touch, a Playwright test in `tests/ui`. Before committing, pass `npm run build`, `npm test`, `npm run lint`, `npm run test:browser`, `npm run test:ui`, and `node scripts/acceptance.mjs website mycvs cv cvlooks cveditor cvimport cvletters cvdownload cvarabic cvcheck cvdata cvshare cvweb`. Try the change in Chrome, Firefox, and WebKit, as described in `C:\Users\Ahmed\.claude\projects\D--projects-FrameLab\memory\cross-browser-testing-setup.md`.
- **Documents:** update your module's status line in this plan, the CV plan where it applies, and the README and `public/privacy.html` when what people are told changes.
- **Commits:** commit and push your branch only after every check passes, then report the results.
- **Never:** put keys or passwords in code, commits, or chat; sign up for services or enter payment details; or send real CVs to outside services. Tests use sample CVs.

## Phase 1 · Check and release the CV work

Rank: critical. Starts: now. Everything on `cv-data` gets checked where people use it, then goes live.

### Module 1.1 · Real phones and screen readers (M)

**Status: scripted part done on 28 December 2026; the rest needs you.** On the live site, scripts ran every step a script can: the CV journey in Chrome on a Pixel 7 and WebKit on an iPhone 15 (17 of 17 each), phone steps 2, 4, and 8, and the seven screen-reader steps read from the accessibility tree in Chrome and Firefox on a desktop and on both phones. All passed. A second run scripted each of the nine phone steps on both phones and the reader steps on the iPhone, and all passed too. It also measured something the first run had missed: turned sideways, the bars left the form 75 to 108 px, and a keyboard covered it completely. For 1.1.5, the CV editor now scrolls as one page on screens 500 px tall or less, and the `cveditor` acceptance section checks it ([device checks](device-checks.md#fixed-too-little-room-when-turned-sideways)). On 29 December 2026, NVDA listened to the seven reader steps in Chrome on the live site: what it said passes steps 3, 5, 6, and 7 and the text box in step 4. A second run with NVDA's voice on passed the rest: the main heading, NVDA's headings list, and bold. VoiceOver on the iPhone is still to do ([device checks](device-checks.md#heard-with-nvda)). Still needs you: the parts that need a real phone, Safari itself, or a screen reader's speech, which the device checks list. You hold the phones and run the screen reader, and the session guides you and fixes what fails. The steps are in the [device checks](device-checks.md), under "Still needs a person".

- **1.1.1 iPhone with Safari:** steps 1 to 9, including moving a backup into the Home Screen app.
- **1.1.2 Android phone with Chrome:** steps 1 to 8.
- **1.1.3 Screen reader on Windows:** NVDA or Narrator, with Firefox or Chrome, through the seven screen-reader steps. Done on 29 December 2026: all seven pass with NVDA in Chrome ([device checks](device-checks.md#heard-with-nvda)).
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

**Status: not started.** Needs you. Nothing is built in this module.

- **3.1.1 Where the model runs:** a small Vercel function with FrameLab's key, people's own API keys, or a model on the device, with rough monthly costs for each.
- **3.1.2 Model:** if it is Claude, a current model chosen for cost and quality, using the claude-api skill.
- **3.1.3 Limits:** requests per person per day, how they are counted (for example with Vercel KV), and what people see at the limit.
- **3.1.4 Consent and wording:** what people are told before text is sent and who receives it, with drafts for the privacy page and for the landing page's "stays on your device".
- **3.1.5 Decision:** written into this module once you choose.

**Done when** you have chosen and your choice is written here.

```text
Work on module 3.1, "Decisions", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them. Research 3.1.1 to 3.1.4, give me the options with costs and your recommendation, and wait for my choice. Don't build anything or sign up for any service. Write my decision into 3.1.5, update the module's status line, and report.
```

### Module 3.2 · The server (M)

**Status: not started.** Needs module 3.1. If 3.1 chose a model on the device or people's own keys, this module shrinks to what that choice needs.

- **3.2.1 Function:** one function in `api/` that handles one kind of request at a time (improve, shorten, or draft a letter) with fixed instructions, and never stores or logs CV text. On the same site, it needs no change to the security policy's `connect-src 'self'`.
- **3.2.2 Key (needs you):** you add the key as a Vercel environment variable. It never goes in code, commits, or chat.
- **3.2.3 Limits and abuse:** as decided in 3.1.3.
- **3.2.4 Fake model:** a stand-in for tests and acceptance checks, so they never call the real model.

**Done when** the function works on a Vercel preview with its limits, and its tests pass with the fake model.

```text
Work on module 3.2, "The server", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" and module 3.1's decision first, and follow them. Never put the API key in code, commits, or our chat: when you reach 3.2.2, ask me to add it in Vercel. When you finish, update the module's status line and report the results.
```

### Module 3.3 · Writing tools in the editor (M)

**Status: not started.** Needs module 3.2's fake model, at least.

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

**Status: not started.** Needs you. Nothing is built in this module.

- **4.1.1 Folder sync, no account:** the backup saved into a folder people already sync (OneDrive, Dropbox, iCloud Drive), with the File System Access API in Chrome and Edge, and download and open elsewhere.
- **4.1.2 People's own cloud:** Google Drive's app folder or OneDrive, signed in with OAuth. No FrameLab server, but it needs an OAuth app and the providers' review.
- **4.1.3 FrameLab accounts:** a hosted database, encrypted end to end so FrameLab can't read CVs, with a new privacy policy and accounts deleted on request.
- **4.1.4 Hard cases:** two devices changing the same CV, working offline, Safari deleting saved data, and an iPhone Home Screen app keeping its own storage.
- **4.1.5 Decision:** written into this module once you choose.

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

**Status: released on 29 December 2026.** Built on the `editor-comfort` branch and merged into `main` with pull request #12, after GitHub's check passed; the live site then passed the checks for tags, PDF links, and zoom in Chrome, with no console errors. Projects, publications, and your own sections have a "Tools or tags, separated by commas (optional)" box (12 tags of up to 40 letters, each kept once) and up to two links with an optional "Shown as" name, read through `parseCv` like the person's links, so only addresses that open are kept. Every template draws the tags on one line and the links on the next, under the title; the PDF's links open, and `npm run test:cvs` checks that in all 28 designs, with a long project added to its awkward CV. Plain text writes `Code: github.com/…`; Word has real hyperlinks; JSON Resume uses `projects[].url` and `projects[].keywords` (with `x-links` for names and a second link, and `x-links` and `x-tags` for other sections); the web page and the share viewer's text show them too. Importing reads them back from JSON Resume (from other tools as well), plain text, and Word. Both developer samples have tags and links. `scripts/extras.test.mjs` checks the limits and the round trips in English and Arabic, and the `cveditor` acceptance section types a project's tags and two links with a keyboard and opens them from the PDF. Technology tags and links to the code or a demo, which help developers. Today an entry (`Entry` in `src/cv.ts`) has a title, place, dates, level, and text, but no links or tags.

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

**Status: released on 29 December 2026.** Built on the `editor-comfort` branch and merged into `main` with pull request #12, after GitHub's check passed; the live site then passed the checks for tags, PDF links, and zoom in Chrome, with no console errors. The status bar under the page has "Smaller", a "Page size" list (Fit, then 50% to 200% in steps of 25), and "Larger". Fit stays the default. The pages are drawn again at the size they show, up to 4 pixels for each page pixel, and the browser's own zoom (which changes `devicePixelRatio`) redraws them too; its keys are left alone. The point in the middle of the view stays there when the size changes, and a page wider than the view can be scrolled to its start. Clicks still find the field, since they already divide by the on-screen size. Phones and windows under 900 px wide hide the controls and show the page as before. The controls have Arabic words and run right to left. The `cveditor` acceptance section checks the sizes, sharpness, clicks at 200%, the keyboard, Arabic, and the phone. Before this, the page in `.cv-sheets` (`src/CvEditor.tsx`) always fitted the space beside the form.

- **5.2.1 Controls:** "Fit" (the default), and steps or a slider from about 50% to 200%, showing the value, with a proper label. The browser's own Ctrl and plus, and Ctrl and minus, stay untouched.
- **5.2.2 Sharp pages:** drawn at the zoomed size, not stretched.
- **5.2.3 Clicks:** clicking words still jumps to the field where they are typed. The click handling in `src/CvEditor.tsx` divides by the page's on-screen scale.
- **5.2.4 Phones, Arabic, and checks:** the phone page view stays as it is unless it needs a change, right to left works, and the `cveditor` acceptance section checks zoom.

**Done when** zooming keeps the page sharp and clickable, and works by keyboard.

**Added on 29 December 2026, on the `page-pan` branch: moving around the page with a mouse or fingers.** You asked to move a zoomed page any way. A mouse now drags the page in any direction (a press that hardly moves is still a click on a word), and Ctrl with the wheel zooms around the pointer: one step for a mouse wheel, smoothly for a trackpad pinch. On a touch screen one finger scrolls the page any way, and two fingers pinch only the page, not the whole editor, between the width that fits and 200%; a pinch that ends at or below that width goes back to Fit. Below 600 px the form and the page still take turns, now also by swiping left for the page and right for the form, and the size buttons show with the page. A swipe on a zoomed page that can still scroll that way scrolls instead, and a sideways swipe no longer takes the browser back. From 600 px, on tablets and phones turned sideways, the form and the page share the screen; on short screens the form starts with half the width. A line between them can be dragged with a mouse or a finger, moved with the arrow keys, Home, and End, and put back with a double click; the width is remembered, and the page keeps at least 240 px. The code is in `src/cvGestures.ts` and `src/CvDivider.tsx`, and the `cveditor` acceptance section checks dragging, Ctrl and the wheel, the line, pinching, and swiping.

**Added on 29 December 2026, on the `page-turn` branch: buttons to go between pages.** You could not get back to the first page: on a phone at 185%, it took eight long finger drags to scroll from the bottom of a page to its top, and more with each extra page. The status bar now says which page is in view ("Page 2 of 3") between two buttons. Next goes to the top-left corner of the next page; Previous goes back to the start of the page in view, then to the one before it, so it always reaches the top of page 1. They work at any size, in English and Arabic, and on a phone they show with the page, large enough to tap; there "Page 1 of 3" takes the place of "3 pages". The `cveditor` acceptance section checks them on a phone.

**Fixed on 29 December 2026, on the `page-turn-test` branch: Previous and Next on Arabic pages.** Arabic lines start at the right, but the buttons went to a page's left edge, so on a zoomed Arabic CV the start of every line was cut off ("ر الشامي" for "نور الشامي"). Each page now says which way it is written, following the CV's language rather than the interface's. An Arabic page starts at its top-right corner, 16 px inside what shows beside any scrollbar. The acceptance check now opens the two-page senior example, so Next is always tested and a one-page CV fails instead of skipping it. It also checks an Arabic page on a phone and on a computer with a scrollbar.

```text
Work on module 5.2, "Zoom for the live page", in docs/NEXT-PLAN.md (or D:\projects\FrameLab\docs\NEXT-PLAN.md, if your checkout doesn't have it). Read the plan's "Rules for every session" first and follow them, then do 5.2.1 to 5.2.4 in order. No decisions are mine unless you find a real trade-off. When you finish, update the module's status line and report the results.
```

## Phase 6 · Payments

Rank: low. Starts: once something worth paying for is live, such as AI writing help (phase 3). CV plan 10.4. The site promises "Free", and its privacy page rules out ads.

### Module 6.1 · Research and decision (S)

**Status: not started.** Needs you. Nothing is built in this module.

- **6.1.1 Models:** tips, paid AI credits, or a one-time upgrade. Ads are out.
- **6.1.2 Providers:** Stripe Checkout, or a merchant of record such as Paddle or Lemon Squeezy, which handles VAT and sales tax.
- **6.1.3 What each needs:** a server for payment webhooks, accounts or license keys, refunds, tax, changes to the terms and privacy page, and fees.
- **6.1.4 Decision:** written into this module once you choose.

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
