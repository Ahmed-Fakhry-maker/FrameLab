# FrameLab roadmap audit · 13 December 2026, updated 16 December 2026

## Where the work stands

| Commit | What it finished |
| --- | --- |
| `0cf4fdb` | Phase 0 and categories 1 to 3. The audit below reviews this commit. |
| `ccf0b24` | Fixes for findings 1, 2, and 4 to 8, and the first part of category 4: cropping, adjustments, and filters. |
| `48f3a4a`, `fd8dec0` | Part of category 8, taken ahead of the order below: PDFs with real text, A4 and Letter pages, CV templates and blocks, lists, and spacing. |
| `3ae54e4` | **The stopping point on 14 December.** A fix for the browser checks, with no new features. |
| `ba472c7` | The rest of category 4: [background removal](src/cutout.ts) and [object removal](src/erase.ts). |
| `cb30afc` | Category 6: [presentations](#category-6-presentations). |
| `446a2c7` | Category 7: [whiteboards](#category-7-whiteboards). |
| Branch `phase-4`, 16 December | The rest of category 8: [documents and PDFs](#category-8-documents-and-pdfs). Category 9: [spreadsheets](#category-9-spreadsheets). |

Eight of the twelve targeted categories now pass their acceptance checks. None is released, so the official count is still 0 of 16. **Next: category 5, stock media, which needs a provider agreement first.**

## Original audit


**Incomplete.** At commit `0cf4fdb`, three of the twelve targeted categories have end-to-end implementations. That is 25% of the target, or 18.75% of the original sixteen categories. The [release rule](ROADMAP.md#status) requires a shipped version. The repository records zero released categories. This review covers the local checkout and its production build, with no independent deployment evidence.

## Fresh verification

| Command | Result |
| --- | --- |
| `npm run build` | Passed including TypeScript and all 60 manifests. The sandbox denied access to the output directory, so the successful run used the host. |
| `npm run lint` | Passed |
| `npm test` | 20 geometry checks and 14 document tests passed |
| `npm run test:browser` | First run stopped at [tooltip assertion](scripts/smoke.mjs#L114), expecting lightning and reading arrow left. Direct rerun of the same script passed 64 checks. The cause was unresolved at the time; see finding 7. |
| `npm run test:acceptance` | 36 checks passed in the local production build, including 60 template round trips, 30 picture replacements, brand switching across three artboards, font substitution, resize and undo, multi-format export, keyboard controls and both themes at four sizes. |

The [acceptance suite](scripts/acceptance.mjs#L1) targets phases 0 and 1. It provides no acceptance evidence for phases 2 through 6. Add workflow tests with each remaining category and record a release version before counting it.

## Acceptance review

| Roadmap item | Assessment | Evidence or missing workflow |
| --- | --- | --- |
| Phase 0, project protection | Implemented with limits | Version 2 migration, IndexedDB media, history, commands and fixtures exist. Browser checks passed for legacy exports, interrupted migration, offline reopen and storage recovery. [Trials](docs/trials.md) used phone emulation and the prototype scripts were discarded. |
| 1. Templates | Implemented | [Catalog validation](scripts/check-templates.mjs) checks six categories, metadata, asset hashes and editable layers. All 60 passed the build check. |
| 2. Brand kits | Implemented | [Brand application](src/brand.ts), kit storage, font substitution and preview dialogs exist. Unit tests passed for switching roles, manual exceptions and logo sizing. |
| 3. Resizing | Implemented | [Resize logic](src/resize.ts) and the copy dialog support multiple output sizes and review flags. Edge alignment passed unit testing. |
| 4. Photo editing | Missing at `0cf4fdb`, now implemented with limits | See [category 4](#category-4-photo-editing). |
| 5. Stock media | Missing | Local images and icons exist. No provider search, favorites, audio or footage attachment and playback workflow. |
| 6. Presentations | Missing at `0cf4fdb`, now implemented with limits | See [category 6](#category-6-presentations). At that commit, slide templates and a [slide page type](src/schema.ts#L4) exist. No timed player, notes, media controls or multipage handouts. |
| 7. Whiteboards | Missing at `0cf4fdb`, now implemented with limits | See [category 7](#category-7-whiteboards). |
| 8. Documents and PDF | Missing at `0cf4fdb`, now started | PDFs have searchable text, links, and several pages. Text that flows from page to page, page breaks, and PDF import are missing. |
| 9. Spreadsheets | Missing | No grid, formula evaluation, CSV workflow or linked charts. |
| 10. Websites and email | Missing | No responsive section editor, HTML exports, site publishing or withdrawal. |
| 11. Integrations | Missing | No authenticated Drive or Dropbox connectors, token lifecycle or account isolation. |
| 12. Collaboration | Missing | No hosted workspaces, roles, synchronization, comments, team templates or per-user undo. |

The four deferred categories are outside the target. Phase 0 earns no category credit.

## Findings

Findings 1 to 3 came from the original audit. Findings 4 to 8 were added on review. The code changes were made on top of `0cf4fdb`. The table above describes that commit; results after the changes are under [Verification after the fixes](#verification-after-the-fixes).

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | High | A recovery download could be too large for the app to open, and left out missing pictures without saying so. | Fixed |
| 2 | Medium | A late media retry could show "All changes saved" after a newer save had failed. | Fixed, reproduced on the old build first |
| 3 | Gap | The design audit is incomplete and no physical phone has been measured. | **Open** |
| 4 | High | Two tabs on the same project silently overwrote each other. The last one to save won. | Fixed |
| 5 | Medium | Hiding the "could not save" message hid it for every later failure until a reload. | Fixed |
| 6 | Medium | A picture whose file type the system does not know could be added, but the downloaded project was then refused. | Fixed |
| 7 | Medium | The tooltip check failed at random. | Fixed, cause found |
| 8 | Low | One acceptance assertion (`length >= 0`) could never fail. | Removed |

**1. Recovery downloads.** [bundle.ts](src/bundle.ts) now holds one 200 MB limit for saving and opening. A larger project downloads as several files. Each is a complete project with some of the artboards, and no artboard is dropped. A refused file says how large it is and what the limit is.

- The audit asked to require every referenced picture. Refusing would leave someone who has lost one picture unable to save the rest, so the download goes ahead and states how many are missing. It also looks in browser storage first, where the old version only looked in memory.
- A single artboard over 200 MB still cannot be downloaded. The message names the artboard.
- Parts cannot be merged back into one project inside the app.

**2. Saved status.** [store.ts](src/store.ts) tracks the newest project save separately from media. A finished media retry can no longer report success for both.

**4. Two tabs.** When another tab saves a different version, saving pauses and a banner offers **Open other version** or **Keep this version**. Selecting another artboard is not a conflict. This does not merge edits; that is category 12.

**7. Tooltip check.** This closes the unresolved cause under *Fresh verification*. The check scrolls, then moves the pointer. If the computer pauses in between, the control that scrolled under the resting pointer opens its own description, and the check read that one. A 500 ms pause reproduced it. The check now waits for the description that belongs to its control, and passes with the same pause.

## Verification after the fixes

| Command | Result |
| --- | --- |
| `npm run build`, `npm run lint` | Passed |
| `npm test` | 20 geometry checks and 18 document tests passed |
| `npm run test:browser` | 64 checks passed |
| `npm run test:acceptance` | 49 checks passed. The new ones cover late retries, two tabs, missing and untyped pictures, files at, just below, and above 200 MB, and photo editing. |

The last full acceptance run passed 45 checks. The other four, in `fonts` and `resize`, stopped on a mistake in a test helper and passed once it was corrected. Several checks failed at random while the computer was short on memory. Each was traced to a fixed wait in the test scripts and now waits for the result.

## Remaining before release

1. Measure photo-heavy projects on a real phone, and either finish or retire the design audit (finding 3).
2. Choose a version number (`package.json` still says 0.0.0), ship the build, and record the version in the [roadmap status](ROADMAP.md#status). Categories 1 to 4, 6, and 7 count only then.

## Category 4, photo editing

**Adjustments.** Pictures can be cropped, adjusted (exposure, contrast, saturation, warmth, sharpness), and given one of eight filters. The original file is kept, and every step can be undone. The first trial suggested WebGL and a worker. The code instead follows sliders with a 640-pixel preview and processes exports in strips, so preview and export share one calculation and work offline. Moving a slider on a 17.7 megapixel photo froze a laptop for at most 181 ms.

**Background and object removal.** Both run on the person's device. Nothing is uploaded, and there is no model to download or license. [Trial 4](docs/trials.md#4-background-and-object-removal) has the method and the measurements.

| Roadmap check | Evidence |
| --- | --- |
| Enhance, remove a background, erase an object, undo each step, reopen | `node scripts/acceptance.mjs photo cutout` |
| Preview and exports match | The same sections compare the preview, PNG, SVG, and PDF. |
| Hair, soft edges, and textured backgrounds | Measured against [drawn photos whose true edges are known](scripts/photo-fixtures.mjs). |
| Transparency | **Limited.** Sheer fabric can be kept or removed, but it keeps the old background's color. |

Other limits:

- The subject is found by color, with no knowledge of what a person or product is. A cluttered photo needs a few brush strokes.
- The fixtures are mostly drawings, plus two real photographs. Portraits of real people have not been tested.
- A repeating pattern such as bricks can show a small break where an object was erased.
- A saved outline is at most 1,280 pixels on its longest side, so very large exports have slightly softer edges.
- A real phone has not been measured.

## Category 6, presentations

Artboards play in their own order as slides. The player [draws a separate copy](src/slideView.ts) of each slide, so animation never touches saved positions. Every wait is an animation the browser can hold, so one pause stops transitions, entrances, timed slides, sound, and video together.

| Roadmap check | Evidence |
| --- | --- |
| A ten-slide deck plays with transitions, timed text, audio, and video | `node scripts/acceptance.mjs present` |
| Pause, resume, go backward, and exit without changing the design | The same section compares the saved project before and after, and a finished slide with its PNG. |
| Reduced motion | Layers and slides change without movement when the system asks for less motion. |
| Static PDF handouts | One slide with notes, three with writing lines, or six to a page, with searchable text. |

Limits:

- Sound and video are uploaded files of up to 100 MB each. Online media waits for category 5.
- A video is stored in the project file, which is limited to 200 MB for one artboard.
- Pictures and PDFs show a still from the video. There is no export of the moving presentation.
- Format support is the browser's. Chrome does not play every MOV file, for example.
- The timer restarts if someone moves a timed slide on to its next entrance by hand.
- Tested in Chrome only, with an emulated phone. iPhones have no fullscreen for web pages, so a deck fills the browser window there. A projector with a second screen has not been tried.

## Category 7, whiteboards

A whiteboard is a page with no edges, shown in a workspace of its own. Its canvas covers only the window and [looks at part of the board](src/BoardCanvas.tsx), so positions are not held to the 8,000-pixel artboard limit. Notes, sections, and drawings are ordinary layers. A connector stores the ids of the two layers it joins, and its line is [worked out again](src/boardLayers.ts) whenever either one moves, also inside a group.

| Roadmap check | Evidence |
| --- | --- |
| Moving a note updates its connectors | `node scripts/acceptance.mjs whiteboard` drags a connected note with the mouse. One undo puts both back. |
| Grouped notes survive a reload | The same section also opens them from a project file in a clean browser. |
| 200 notes on desktop and touch | Wheel, pinch, and one finger. A typical frame took 17 ms, and the longest 50 ms, on a laptop and on an emulated phone without a CPU slowdown. |
| Section exports leave out unrelated notes | PNG, SVG, and PDF, with a note that overlaps the section's edge and a connector that leads out of it. |

Limits:

- A layer belongs to a section when its middle is inside. A note across the edge is either exported, and cut off at the edge, or left out.
- Exports are at most 8,000 pixels on their longest side before scaling, so a very wide board comes out small. Export its sections instead.
- One board holds up to 2,000 layers. Drawings share the browser's roughly 5 MB of project storage, so many long ones can fill it.
- Connectors take the shortest way and do not go around other layers.
- Tested in Chrome only. A physical phone, a tablet, and a pen have not been tried.
- People cannot work on one board together until category 12.

## Category 8, documents and PDFs

A document is a page of [blocks](src/doc.ts): headings, paragraphs, lists, quotes, pictures, charts, and page breaks. The editor and the exports [break it into pages](src/docLayout.ts) with the same code, so what is on screen is what is in the file. An imported PDF becomes ordinary artboards. [Reading a page](src/pdfRead.ts) decides which text and pictures can be layers, and [everything else](src/pdfImport.ts) is drawn into one locked picture behind them.

| Roadmap check | Evidence |
| --- | --- |
| A three-page document reflows after an insertion | `node scripts/acceptance.mjs documents` adds a long paragraph to chapter 1. The document becomes four pages, later parts move on, and undo puts it back. |
| Text correction and image replacement in a digital PDF | `node scripts/acceptance.mjs pdfimport` corrects a heading and replaces a photo. |
| Exports keep order and searchable text | Both sections read their PDFs back with a separate reader. |
| Scans, missing fonts, protected files, mixed sizes | Scans are labelled and stay pictures. Fonts and their replacements are listed before importing. Passwords, files that forbid copying, and damaged files each have their own message. |

Limits:

- FrameLab does not read the words on scanned paper.
- Text stays in the locked background when the editor cannot copy it exactly: Arabic and Hebrew, leaning or mirrored letters, letters drawn as shapes, and text under something else. That includes text another program hid with a black box. The words are not imported, so they cannot be uncovered.
- Our own PDFs draw system fonts such as Georgia as pictures, so that text is not editable after importing them again.
- A file that forbids copying is imported as pictures, even though it opens.
- Other fonts have other widths. Letter spacing is adjusted so lines keep their length.
- Forms, comments, and drawings in a PDF are part of the background.
- Documents have no tables, columns, footnotes, headers, or comments. Word files cannot be opened.
- Tested in Chrome only, with PDFs made by FrameLab and by the checks. Try files from Word, InDesign, and a real scanner before release.

This work also fixed an older bug: locked layers were unlocked again after a reload.

## Category 9, spreadsheets

| Roadmap check | Evidence |
| --- | --- |
| 1,000 rows, an edit, and a sort keep totals and linked charts right after a reload | `node scripts/acceptance.mjs spreadsheets` compares every total with numbers worked out separately, and the chart's bars with the totals. |
| Circular references | Named `#CYCLE!`, and only where something depends on the circle. A chain of 20,000 formulas is fine. |
| Quoted CSV fields and formula-like text | Commas, quotes, and line breaks survive. Text that starts with = is never run on import, and gets an apostrophe in exports so other programs do not run it either. |

**One difference from the roadmap.** It asks for a vetted formula engine. The well-known one, HyperFormula, is offered under the GPL or a paid licence, which would decide the licence of this whole project. [The engine here](src/formula.ts) is our own and covers arithmetic, comparisons, text joining, and about twenty functions. Its [checks](scripts/sheet.test.mjs) compare it with the usual spreadsheet results. It is small, so unusual formulas from other programs may show `#NAME?`.

Limits:

- CSV files carry values only: no formulas, looks, widths, filters, or charts.
- Excel files cannot be opened.
- Totals count rows that a filter hides.
- Dates are text, so they sort alphabetically.
- At most 20,000 rows, 200 columns, and 200,000 filled cells. A large sheet can fill the browser's roughly 5 MB of project storage sooner.
- Charts are bars, lines, or pie.

## Order for the missing categories

Each is a project of its own, and some cannot be finished with code alone.

| Next | Category | Needs first |
| --- | --- | --- |
| 1 | 5. Stock media | A provider agreement and a small server to keep its key private. |
| 2 | 10. Websites, 11. Integrations, 12. Collaboration | Hosting, accounts, and approved Google and Dropbox apps. Request these early. |

Add acceptance sections with each category, as `acceptance.mjs` does for the finished ones.
