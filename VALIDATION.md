GATE: ERROR (separate website design audit timed out)

## Roadmap phases 0 and 1

**Update, 29 December 2026, UI and UX suite.** A new suite, `npm run test:ui`, opens the website and the CV editor with Playwright in the installed Chrome, as a computer (1440 × 900), a tablet (820 × 1180, touch), and a phone (Pixel 7). It checks accessibility with axe (WCAG 2.2 A and AA, and best practices) in both themes, in Arabic, and in each editor step; that nothing reaches past the screen at eight widths from 320 to 1920 px; the keyboard, focus marks, and dialogs; the size of touch targets, text, and fields; the divider, dragging a zoomed page, Ctrl and the wheel, pinching, and swiping; wider text spacing; reduced motion; and layout shift and paint time while pages load. Its 104 tests run on each of the three screens: on the finished code, 213 runs passed twice in a row, and 99 were skipped because they do not apply to that screen, such as a mouse on a phone. It found six problems, now fixed:

- A year with a mistake said only that it was wrong. A screen reader now reads "Use four digits, such as 2021." with the field.
- A second pinch soon after the first often did nothing. A zoom draws the page again and swaps in a new canvas, and a touch that began on the old one lost the rest of its moves. Fingers now land on the element around the canvas, which stays. The check failed 10 times in 12 before the fix and 5 in 6 on the live site, and passed 24 times in 24 after it.
- On touch screens, the project name (13 px) and the page size (12 px) were small enough for Safari on an iPhone or iPad to zoom the whole page into them. Both are now 16 px there.
- The project name box cut off names of about 20 letters, such as "Maya Holloway CV 2027", even on a computer, because its width assumed 7.5 px a letter. It is now measured in characters.
- On a 1920 px screen, a paragraph on the start page ran 132 characters on one line. Website paragraphs now stop at 70ch, about 95 letters in this font.
- The browser checks' helper left every Chrome profile behind on Windows: 365 of them, about 18 GB, had filled drive C:. It now retries the deletion.

The suite's swipes carry the times of a real finger, a 60th of a second apart, because on a busy computer a swipe sent through Chrome's test interface could take longer than the 800 ms the editor allows. On the finished code, 166 unit tests, 64 browser checks, and the 52 checks of the CV acceptance sections (`website mycvs cv cvlooks cveditor cvimport cvletters cvdownload cvarabic cvcheck cvdata cvshare cvweb`) pass, and `npm run test:cvs` finds no problems in 28 designs with 12 CVs each. A full acceptance run just before the last fix, which changed only how the page picture takes touches, passed all 146 checks, including `large`, which had been failing on this computer while drive C: was full. The changed parts were also tried by hand in Chrome, and with a script in Firefox and in WebKit, the engine of Safari, including its iPhone profile for the 16 px fields, with no errors in the console. Not changed: most website text runs 81 to 95 characters a line, more than the 80 that WCAG 1.4.8 asks at level AAA. The suite itself runs in Chrome, and in Edge with `PW_CHANNEL=msedge`, where its website and gesture tests also passed. Not tested: Safari itself, a physical phone, or a real screen reader, and axe finds only the problems that a program can.

**Update, 24 December 2026, checks, letters, exports, import, and Arabic.** 152 unit tests pass, and `npm run test:cvs` draws all 28 CV designs with 12 CVs each, three of them in Arabic, with no problems. New acceptance sections: `cvcheck` (3 checks), `cvletters` (3), `cvdownload` (2), `cvimport` (3), and `cvarabic` (2). A full run on the finished code passed 64 browser checks and 132 acceptance checks, and two sections stopped: Chrome did not start for `large`, and a download in `cvarabic` never arrived, because Windows held an empty file with the same name. Neither was a fault in the editor. The test helper now clears such files, and both sections passed when run again, for 136 acceptance checks in all. The Arabic section compares each PDF with the page as pictures, because one build had PDFs whose text read back perfectly while most Amiri letters were invisible. Word files, including an Arabic one, were opened in Word. The start page's Arabic path was also followed by hand in a browser. Not tested: Google Docs, a real tracking system, a screen reader, a physical phone, Safari, or Firefox, and no native speaker has read the Arabic wording yet.

**Update, 23 December 2026, website and My CVs.** 98 unit tests, 64 browser checks, and 122 acceptance checks pass, including the new sections `website` (7 checks) and `mycvs` (3 checks). They follow a new visitor from the landing page to an empty CV in two clicks, a returning visitor back to saved work, the suggestions, the gallery's filters, a template with its matching letter, and renaming, copying, deleting, restoring, and backing up CVs. The landing page loads less than 20 KB of its own script and none of the editor's. Website pages were checked at 320, 390, 768, 1024, and 1440 px, the start page and My CVs with only a keyboard, and five kinds of page in both themes. `npm run test:cvs` finds no problems. Not tested: the live address, since nothing is released, a physical phone, a screen reader, Safari, or Firefox.

**Update, 23 December 2026, CV editor.** 91 unit tests, 64 browser checks, and 112 acceptance checks pass in one run, including the new section `cveditor` (5 checks): it writes a CV at 390 px wide with only a keyboard, exports it, then moves, hides, copies, drags, and restyles parts with a mouse. `npm run test:cvs` still finds no problems. Turning each page and template preview into a PNG held up the page for up to 4 s on a computer short of memory, so previews now show the canvas itself, and a color change took 78 ms there. Not tested: a physical phone with its own keyboard, a screen reader, typing with an input method such as Japanese, Safari, or Firefox.

**Update, 22 December 2026, CV layouts.** 87 unit tests, 64 browser checks, and 107 acceptance checks pass, including the new sections `cvdata` (4 checks) and `cvlooks` (3). `npm run test:cvs` draws all 28 CV designs with nine CVs each, from empty to very long, and finds no lost words, overlapping text, or text off the page. In the full run, `release` and `large` failed because of the folder and the computer they ran on, and both passed when run again alone on the same build. Not tested: a real applicant tracking system, a physical phone, Safari, or Firefox.

**Update, 21 December 2026, imports in the background.** Reading or importing a PDF stopped whenever its tab was in the background, for example after someone switched tabs during a long import, and went on only when they came back. pdf.js waits for the screen's next frame before each step, and a browser gives a background tab none. The import no longer waits for frames: with another tab in front, four pages were read in 0.8 s and imported in 0.7 s. 75 unit tests and the `pdfimport` section pass, which now has a sixth check for this that fails on the build before the fix. One run of that section stalled on an empty file, which Windows leaves behind when a check moves a download before Chrome has marked it as coming from the internet. The checks now skip empty files. Not tested: Safari and Firefox, which may slow background tabs in their own way.

**Update, 19 December 2026, preview test.** On the branch's preview deployment, which sends the live site's security rules, a PDF with red in an sRGB profile, in no profile, and in a CMYK profile imported with the colours pdf.js reads: the sRGB red matched the plain one exactly, and the CMYK red came out as pdf.js's estimate. A small JPEG 2000 picture and a JBIG2 picture made for the test showed in their exact colours. Ranges such as B30:ZZZ999999 gave the right results with no pause over 50 ms, tab-separated cells kept their commas, and the spreadsheet preview showed the total of all 60 rows, with its column letters over a widened column. Pasting one cell or one column the way Excel copies it cleared the cell below, because Excel ends the copied text with a line break. That line break no longer counts as a row, and 75 unit tests pass with the fix. Not tested: scans from a real scanner, a real paste from Excel (the test sent Excel's text in a paste event), a physical phone, Safari, or Firefox.

**Update, 19 December 2026, review fixes.** 74 unit tests, 64 browser checks, and 97 acceptance checks pass in one run, after merging version 1.0 and fixing four problems a review found: PDF import tried decoders that the site's security rules block, a range such as A1:ZZZ999999 froze the tab, cells pasted from another spreadsheet split at commas, and the spreadsheet preview worked out formulas from its first rows only. A later change to SUMIF, which now pairs cells by place as other spreadsheets do, passed the unit tests and the `spreadsheets` section. On GitHub's Windows servers, the `present` section failed the same way it does when the browser asks for less motion: the slide show then skips the transition that one check waits for. The section now asks for full motion, and passes with less motion forced. Not tested: PDFs whose colours depend on colour profiles, which are now read as plain RGB or CMYK, a physical phone, Safari, or Firefox.

**Update, 16 December 2026, documents, PDF import, and spreadsheets.** 74 unit tests, 64 browser checks, and 95 acceptance checks pass, including the new sections `documents` (5 checks), `pdfimport` (5), and `spreadsheets` (4). The PDFs in these checks are made by FrameLab and by [a script](scripts/pdf-fixtures.mjs). Not tested: PDFs from Word or InDesign, scans in JBIG2 or JPEG 2000, typing with an input method such as Japanese, a physical phone, Safari, or Firefox.

**Update, 16 December 2026, version 1.0.** 42 unit tests, 64 browser checks, and 83 acceptance checks pass in one run, including the new `node scripts/acceptance.mjs release` section (2 checks). The checks now send the security headers from `vercel.json` and fail if those block anything. Not tested: the live site, a physical phone or tablet, Safari, or Firefox.

**Update, 15 December 2026, whiteboards.** 42 unit tests, 64 browser checks, and 81 acceptance checks pass in one run, including the new `node scripts/acceptance.mjs whiteboard` section (7 checks). It moves around 200 notes with a wheel, a pinch, and one finger: a typical frame took 17 ms and the longest 50 ms, on a laptop and an emulated phone without a CPU slowdown. Not tested: a physical phone or tablet, a pen, Safari, or Firefox.

**Update, 15 December 2026, presentations.** 35 unit tests, 64 browser checks, and 74 acceptance checks pass, including the new `node scripts/acceptance.mjs present` section (7 checks). In the full run, the `large` section timed out opening a 200 MB project while the computer was also compiling. It passed twice on the same build when run alone. Not tested: a projector or second screen, a physical phone, Safari, or Firefox.

**Update, 15 December 2026.** Background and object removal: 30 document tests, 64 browser checks, and 67 acceptance checks pass, including the new `node scripts/acceptance.mjs cutout` section (7 checks). `node scripts/review-photos.mjs` draws the fixtures for review by eye. Not tested: portraits of real people, a physical phone, Safari, or Firefox.

**Update, 14 December 2026.** CV tools: 23 document tests, 64 browser checks, and the new `node scripts/acceptance.mjs cv` section pass. It exports all ten CV templates and compares PDF with PNG at twice the size, because browsers and PDF viewers smooth 12 px letters differently. It also covers lists in PDF, SVG, and PNG, word styling, spacing that follows text, and CV blocks. Not tested: a real applicant tracking system, Acrobat, Safari, Firefox, a physical phone, or lists in right-to-left text.

**Update, 13 December 2026.** After the fixes in the [roadmap audit](ROADMAP-AUDIT.md), 18 document tests, 64 browser checks, and 49 acceptance checks pass. New sections: `node scripts/acceptance.mjs tabs large photo`. The record below describes the build before those fixes.

Checked on 12 December 2026 against the production build, with Chrome on Windows 10. TypeScript, Oxlint, 20 geometry checks, 14 document tests, the original 64 browser checks, and 36 acceptance checks pass. All 60 templates pass their build check.

| Area | What was checked | Command |
| --- | --- | --- |
| Old projects | A version 1 project opens, changes, undoes, redoes, downloads, and reopens offline in a clean browser. PNG, SVG, and PDF exports match those from the old version for three fixtures. | `node scripts/acceptance.mjs files` |
| Recovery | The page closes in the middle of an upgrade, media goes missing, and a save is damaged. | `… recovery` |
| Full storage | Local storage is really filled. Media storage refuses writes through a simulated quota error, because Chrome ignored its own quota override. | `… storage` |
| Templates | All 60 open with their media, match their preview, accept new text, and undo in one step. The 30 with a picture accept a replacement. | `… templates` |
| Brand kits | Two kits, three artboards, a missing font, manual styling, selection only, undo, reload, and project files. | `… brand fonts` |
| Resizing | Story and landscape copies in one step and one undo, a long heading, a rotated group, a corner logo, a full-bleed photo, flags, anchors, and custom sizes. | `… resize` |
| Release demo | A poster takes a saved brand, becomes two social sizes, and each size exports as PNG, SVG, and PDF. | `… demo` |
| Screens | New panels and dialogs at 320, 390, 768, and 1,440 px in both themes, and by keyboard. | `… layouts` |

All 60 templates were also resized to all six preset sizes and reviewed by eye. None raised a flag. Some tall photos lose part of their subject in a wide frame, and text over a photo can lose contrast. The editor does not detect either case.

Performance with the four-artboard fixture, median of three loads on the same laptop:

| Measure | Old, laptop | New, laptop | Old, slow phone profile | New, slow phone profile |
| --- | ---: | ---: | ---: | ---: |
| Editor ready | 139 ms | 210 ms | 470 ms | 658 ms |
| Memory after 40 edits | 16.5 MB | 9.2 MB | 16.5 MB | 9.3 MB |
| Peak memory | 27.5 MB | 21.3 MB | 27.5 MB | 19.6 MB |
| Longest freeze after opening | 0 ms | 0 ms | 67 ms | 113 ms |
| Undo | 14.9 ms | 28.1 ms | 63 ms | 60.1 ms |
| Project in local storage | 248 KB | 50 KB | 248 KB | 50 KB |

The editor starts later than before because pictures now come from a database. Memory and local storage fell in return. The pictures themselves now sit in IndexedDB, once each, and are not counted in the last row. Laptop undo varied between 18 and 35 ms across runs, against 12 to 19 ms before. The phone profile is Chrome with a 4× CPU slowdown. No physical phone, Safari, or Firefox was tested.

## Earlier workspace feature verification

The production build and TypeScript checks, Oxlint, 20 geometry checks, and all 60 browser checks pass on the combined source. The browser suite uses an isolated profile and leaves the user's saved project untouched.

The new feature regressions verify that both artboards render together and remain mounted while editing and undoing; real pointer dragging snaps to object edges and equal gaps with live measurements; disabling snapping permits free movement; shapes, text, photos, uploaded files, and icons preserve the actual drop coordinates after zoom and pan; and vector icons support category filtering, empty search results, insertion, recoloring, and reload. The existing editing, project import/export, PNG/SVG/PDF downloads, 16 responsive viewports, touch gestures, reduced motion, and theme checks also pass.

The shared-workspace screenshot was visually inspected. The asset categories fit on one row and both artboards remain visible with Fit all artboards.

The separate design skill gate could not finish: its consistency checks could not walk the 1440px and 390px views, its layout check timed out, and copy checks had no rendered page to inspect. This is an incomplete audit, not a design-audit pass. The earlier findings below remain as a historical record; no waivers were added.

## Earlier validation record

GATE: OPEN 44 (rounds used up)

The editor implementation passes its production build, TypeScript checks, Oxlint, and 41 browser integration checks. The separate website design audit remains open; its individual findings are recorded below rather than reported as a pass.

## Functional verification

`npm run test:browser` uses a fresh Chromium profile and a separate download directory for every run. The latest run checked the current combined source, including the responsive-panel changes.

1. New visitors start with the Classic CV, whose layers are all editable.
2. Add a shape.
3. Undo and redo.
4. Duplicate a selection.
5. Change a layer's fill.
6. Group and ungroup layers.
7. Add editable text and inspect its font settings.
8. Add an artboard and undo to an empty canvas.
9. Reload and restore a blank artboard.
10. Switch artboards while preserving content.
11. Open the full-design preview.
12. Download a PNG with the expected 1080 × 1400 dimensions at 2×.
13. Download an SVG with embedded image data and the photograph's blend styling.
14. Download a valid PDF.
15. Download a complete project file.
16. Import the file and restore its layers.
17. Hide and show a layer.
18. Reject an unsupported layer type without replacing the current project.
19. Create an editable artboard from a template.
20. Open the mobile asset panel without overflowing the document.
21. Complete the flow without uncaught browser errors.

The expanded suite also passed 16 viewport cases (320 × 568 through 1920 × 1080, including phone landscape), touch asset insertion and drawer closing, two-finger pinch zoom without modifying artwork, touch panning and fit reset, and reduced-motion behavior. These add 20 checks to the core flow, for 41 total.

## Visual direction and checks

This is a software application: cream and sage surfaces, a forest-green accent, DM Sans interface typography, and Georgia in the sample artwork. The first screen is the working editor. There is no marketing hero, scroll-driven animation, or promotional section sequence. The botanical poster and avatar are demo content, not claims about a real business or user.

Desktop and phone screenshots were inspected, along with 1024 × 768, 820 × 1180, and 768 × 1024 views. Additional screenshots verify the combined responsive implementation. Browser profiles and captures are local, ignored files in `.taste-skill`.

The website design skill's third and final audit recorded 44 open findings with no waivers. Many concern marketing-page conventions (hero sections, a single `.wrap`, calls to action, section heights, and a limited number of button variants). Other findings concern visible labels on compact editor controls, clipped ruler labels, and a shader identifier inside Fabric's vendor code. This audit ran before the final responsive-panel consolidation; it is retained as an audit record and is not a claim of full accessibility or design-audit compliance.

The standalone production-load check, recorded before the last responsive consolidation, completed with zero failures and seven warnings across desktop and phone. Warnings covered the graphics-library JavaScript size, image dimensions/thumbnails, and one desktop first-paint measurement. This was a single local CPU-rendered run, not a field-performance benchmark. No broken requests were observed in the completed run.

The two local demo photos are credited in the README. Custom artwork can be supplied through image upload; no external image service is required to open a saved project. The DM Sans web font has a system-font fallback.

## Practical limits

- Project storage is local to this browser. There is no cloud account or collaboration service.
- Large image-heavy projects can exceed browser storage; use downloadable `.framelab` files. Storage failures are reflected in the save indicator.
- Undo history is capped at 60 snapshots and resets after reload.
- PDF export contained a raster rendering of the active artboard until 13 December 2026. It now keeps real text. SVG preserves vector shapes and text.
- Export targets the active artboard; the project file contains all artboards.

## Recorded open design-audit findings

1. **shader-lint** (1440 px): a shader uses "sample" as a name (line 19: vec4 sample = texture2D(uTexture, vTexCoord + uDelta * percent);): GLSL ES reserves it, so a strict GPU rejects the whole shader and the picture stays empty

   Target: `deps/fabric.js "sample"`

2. **hero-fill** (1440 px): the next section shows on the first screen: it starts at 818px on a 900px screen (the hero ends at 818px)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.artboard-bar "Artboards 1 Botanical poster 01"`

3. **flush** (1440, 390 px): its last line sits 0px above the lower edge of div.workspace, where the ground changes to div.artboard-bar

   Target: `div.editor-body > main.main-editor > div.workspace > div.ruler-vertical "0 100 200 300 400 500 600 700 800 900 10"`

4. **overlap-text** (1440 px): lies over the text "1100" (div.ruler-horizontal > span:nth-of-type(12))

   Target: `div#root > div.app-shell > div.editor-body > aside.properties-panel "Design Arrange Artboard W H ° Custom siz"`

5. **button-styles** (1440, 390 px): 5 button styles on one screen: soft, outline #e1e5db ("Preview"); soft, fill #edf2e5, outline #dfe7d4 ("All"); soft, fill #345b3f ("Export"); soft, fill #e6eddc ("Select"); soft, fill #f4f7ed, outline #90a477 ("Botanical poster 01"); the odd ones out: "Export", "Select", "Botanical poster 01"

   Target: `(one screen)`

6. **button-styles** (1440, 390 px): 5 button styles on the page: soft, outline #e1e5db x4 ("Preview"); soft, fill #345b3f x1 ("Export"); soft, fill #e6eddc x1 ("Select"); soft, fill #edf2e5, outline #dfe7d4 x3 ("All"); soft, fill #f4f7ed, outline #90a477 x1 ("Botanical poster 01")

   Target: `(the page)`

7. **button-styles** (1440 px): one button style (soft, fill #edf2e5, outline #dfe7d4) in 3 heights: 27, 33, 47px ("Add a heading H1" 47px, "All" 27px)

   Target: `aside.asset-panel > div.asset-scroll > section.asset-section.text-section > button.text-asset.heading-asset "Add a heading H1"`

8. **cta** (1440, 390 px): the hero has no button (the nav's does not count)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace`

9. **copy-headline** (1440 px): the page has no visible h1

   Target: `(the page)`

10. **copy-headings** (1440 px): "A few good words" names no product, part, place or section (2 headings like it; at most one brand line per page) (and 1 more like it: "A touch of nature")

   Target: `div.asset-scroll > section.asset-section.text-section > div.section-heading > h2 "A few good words"`

11. **off-grid** (1440 px): left edge at 200.5px, 5.5px off a common edge of its section at 195px (5 elements, like button:nth-of-type(3))

   Target: `aside.asset-panel > div.panel-tabs > button:nth-of-type(2) > span "8"`

12. **off-grid** (1440 px): left edge at 130px, 12px off a common edge of its section at 142px (3 elements, like button:nth-of-type(2))

   Target: `div.editor-body > aside.asset-panel > div.asset-categories > button:nth-of-type(2) "Shapes"`

13. **off-grid** (1440 px): left edge at 245.5px, 5.5px off a common edge of its section at 251px (3 elements, like button:nth-of-type(4))

   Target: `div.editor-body > aside.asset-panel > div.asset-categories > button:nth-of-type(4) "Photos"`

14. **off-grid** (1440 px): left edge at 138px, 4px off a common edge of its section at 142px (3 elements, like button:nth-of-type(3))

   Target: `div.editor-body > aside.asset-panel > div.asset-footer > span:nth-of-type(2) "A little space for your next big idea."`

15. **field-label** (1440 px): a input[type=text] without a label you can see: only an aria-label names it

   Target: `div.app-shell > header.app-header > div.project-title:nth-of-type(2) > input`

16. **field-label** (1440 px): a input[type=text] without a label you can see: only a placeholder ("Search your inspiration") names it

   Target: `div.editor-body > aside.asset-panel:nth-of-type(1) > div.asset-search:nth-of-type(2) > input`

17. **field-label** (1440 px): a input[type=text] without a label you can see: only an aria-label names it

   Target: `aside.properties-panel:nth-of-type(2) > div.properties-scroll:nth-of-type(2) > div.properties-section.object-properties:nth-of-type(1) > input.name-input`

18. **field-label** (1440 px): a input[type=color] without a label you can see: only an aria-label names it

   Target: `div.properties-scroll:nth-of-type(2) > div.properties-section:nth-of-type(2) > div.color-field:nth-of-type(2) > input`

19. **field-label** (1440 px): a input[type=range] without a label you can see: only an aria-label names it

   Target: `aside.properties-panel:nth-of-type(2) > div.properties-scroll:nth-of-type(2) > div.properties-section:nth-of-type(3) > input.opacity-slider`

20. **field-label** (1440 px): a select[type=select-one] without a label you can see: only an aria-label names it

   Target: `div.properties-scroll:nth-of-type(2) > div.properties-section.export-section:nth-of-type(4) > div.export-settings:nth-of-type(2) > select:nth-of-type(1)`

21. **focus-hidden** (1440 px): Tab stop 8, "Select" is wholly under vite-error-overlay: a keyboard user cannot see where they are

   Target: `div.editor-body > nav.tool-rail > div.rail-main:nth-of-type(1) > button.rail-item.selected:nth-of-type(1) "Select"`

22. **focus-hidden** (1440 px): Tab stop 9, "Hand" is wholly under vite-error-overlay: a keyboard user cannot see where they are

   Target: `div.editor-body > nav.tool-rail > div.rail-main:nth-of-type(1) > button.rail-item:nth-of-type(2) "Hand"`

23. **focus-hidden** (1440 px): Tab stop 10, "Text" is wholly under vite-error-overlay: a keyboard user cannot see where they are

   Target: `div.editor-body > nav.tool-rail > div.rail-main:nth-of-type(1) > button.rail-item:nth-of-type(3) "Text"`

24. **moment-none** (1440 px): a software page (--type) deals no moment: every kind carries one, two on a long page (moments.md)

   Target: `(the page)`

25. **hero-screen** (1440 px): the hero ends at 121px on a 900px screen, 779px above the fold: it ends at the fold, 1px either way (SR-1)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.canvas-toolbar "SelectSnapping on"`

26. **hero-screen** (1440 px): 779px of the next section shows on the first screen (from 121px on a 900px screen): nothing below the hero shows at load (SR-1)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace "0100200300400500600700800900100011001200"`

27. **section-height** (1440 px): the section is 82px tall (0.1 screens), 818px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.artboard-bar "Artboards1Botanical poster01"`

28. **section-height** (1440 px): the section is 697px tall (0.8 screens), 203px short of one screen (900px): every section after the hero is one screen or two, 2px either way (SR-2)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace "0100200300400500600700800900100011001200"`

29. **section-height** (1440 px): the section starts at 68px, 68px below the screen grid (0 x 900px): sections start on whole screens (SR-2)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.canvas-toolbar "SelectSnapping on"`

30. **section-air** (1440 px): 34px of air between the content of these two sections: 128-480px (64-600px WARN) (SR-3)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace / div.app-shell > div.editor-body > main.main-editor > div.artboard-bar`

31. **one-section** (1440 px): the screen at scroll 0px (stride 0) shows 82px of section 3 and the content of 3 sections, over 24px each beside section 2: a screen shows one section (another may peek 8px, 24px WARN) (SR-4)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.artboard-bar "Artboards1Botanical poster01"`

32. **one-section** (1440 px): a <div> sits directly in <main>: every part of <main> is a <section> (SR-4)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.canvas-toolbar "SelectSnapping on"`

33. **one-section** (1440 px): a <div> sits directly in <main>: every part of <main> is a <section> (SR-4)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace "0100200300400500600700800900100011001200"`

34. **container-edges** (1440 px): the nav's content runs 24px from the left and 24px from the right (read from its outermost blocks: no .wrap): the page's container starts at 336px; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (SR-6)

   Target: `div#root > div.app-shell > header.app-header "framelab.Personal projectAll changes sav"`

35. **container-edges** (1440 px): the content of section 2 runs 338px from the left and 246px from the right (read from its outermost blocks: no .wrap): 338 and 246px are not one margin; the margin is 64-120px at 1440px (one container, equal margins, 2px either way) (and 2 more like it: "Artboards1Botanical post", "SelectSnapping on") (SR-6)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.workspace "0100200300400500600700800900100011001200"`

36. **container-edges** (1440 px): a <div> at the top of the page, outside header.nav, main, footer.closing and nav.actionbar (SR-6)

   Target: `div#root "framelab.Personal projectAll changes sav"`

37. **container-edges** (1440 px): the section needs exactly one in-flow child .wrap (it has 3 in-flow children, 0 .wrap) (and 7 more like it: "010020030040050060070080", div.editor-body > main.main-editor > div.workspace > div.ruler-corner, "010020030040050060070080") (SR-6)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.canvas-toolbar "SelectSnapping on"`

38. **container-edges** (1440 px): "framelab." runs 24-212px, outside the container lines of the nav at 336-1194px: full width is for background layers and grounds only (SR-6)

   Target: `div#root > div.app-shell > header.app-header > button.brand "framelab."`

39. **container-edges** (1440 px): "framelab." runs 60-126px, outside the container lines of the nav at 336-1194px: full width is for background layers and grounds only (and 21 more like it: "Export", "Export", "lab") (SR-6)

   Target: `div.app-shell > header.app-header > button.brand > span:nth-of-type(2) "framelab."`

40. **container-edges** (1440 px): 1 text block starts on a left line at x 570, 234px from the container's left: text starts on the container's left, or on one split line (x 704, 777, 851) (SR-6)

   Target: `div.artboard-position > div.artboard-label > div > span "01 — Botanical poster"`

41. **container-edges** (1440 px): 1 text block starts on a left line at x 358, 22px from the container's left: text starts on the container's left, or on one split line (x 704, 777, 851) (SR-6)

   Target: `main.main-editor > div.artboard-bar > div.pages-label > span:nth-of-type(1) "Artboards"`

42. **row-lines** (1440 px): a clipped carousel: 1 item cut at rest (SR-7)

   Target: `div.editor-body > main.main-editor > div.workspace > div.ruler-horizontal "0100200300400500600700800900100011001200"`

43. **hero-fill** (390 px): the next section shows on the first screen: it starts at 770px on a 844px screen (the hero ends at 770px)

   Target: `div.app-shell > div.editor-body > main.main-editor > div.artboard-bar "Botanical poster 01"`

44. **container** (1440, 390 px): no .wrap

   Target: `page`
