# FrameLab

FrameLab makes professional CVs and matching cover letters in the browser. New visitors reach an editable CV in two clicks and can pick from 22 CV templates, filtered by industry, career stage, and whether applicant tracking systems (ATS) can read them. Every CV has a matching cover letter. Posters, slides, whiteboards, documents, and spreadsheets are still there for everything else.

Built with React, TypeScript, Fabric.js 7, Zustand, Tailwind CSS, and Vite.

## CV templates

- **22 CVs and 22 matching cover letters**, in A4 and US Letter. Each letter shares its CV's name, header, colors, and fonts, and the **Matching letter** button under each CV adds it in one step.
- **Industries:** business and consulting, creative and design, education and research, engineering, finance, healthcare, hospitality, legal, operations, sales and marketing, and technology.
- **Career stages:** student and graduate, mid-career, senior, executive, and career change.
- **ATS-friendly templates** are marked in the library and can be shown on their own. The build checks that each one really is: a single column, no pictures or groups, section titles that tracking systems recognise (listed in `src/cvInfo.ts`), and both Experience and Education sections. The other CVs use sidebars, colour panels, and photos for applications that people read first.
- **Write a CV in a form** with **New CV** in the project menu. The form has four steps (Content, Design, Letters, Finish) beside the live page, and works on a phone and with only a keyboard. Click words on the page to jump to where they are typed. The page fits beside the form, or zooms from 50% to 200%, still sharp and clickable. Drag a zoomed page any way with the mouse, or zoom with Ctrl and the wheel; on a touch screen, scroll it with one finger and pinch it with two. Previous page and Next page in the status bar go straight to the start of each page, however far in you have scrolled. Drag the line between the form and the page to share the screen. On a phone, swipe left for the page and right for the form. Projects, publications, and your own sections can have tools or tags, typed with commas between them, and up to two links, such as the code and a demo, which open from the PDF.
- **Restyle a CV without retyping it:** 28 templates, color themes that stay readable, font pairs, text size, spacing, margins, and paper size. **Copy to the design editor** makes a separate copy you can move piece by piece.
- **Write a letter for each job.** Every letter takes its name, contact details, and look from the CV and follows their changes. Short prompts help with the opening, the evidence, and the ending.
- **Check it before sending.** The Finish step looks at the CV the way a tracking system would and shows the text inside the exported PDF. It points out weak openings, missing numbers, odd dates, gaps, and leftover example text, and compares the CV with a pasted job advert. Everything runs on the device, and there is no made-up score.
- **Download** a PDF, a Word file, plain text, JSON Resume, a web page, or PNG and JPG pictures, with the letter in the same file or its own. PDFs keep text as real, selectable text in reading order, with headings, lists, a language, and working links. The Word file is one plain column, not a copy of the template. Pictures come one for each page, at 200 dpi. The web page is one file to put on GitHub Pages, Netlify, or your own site: the template's colors and fonts are inside it, it has no scripts, and it tells search engines who the CV is about. The photo goes in only if you choose.
- **Share by link.** The Finish step copies a link that carries the CV after the `#`, which browsers never send to a server, so FrameLab never receives it. Whoever opens it sees the CV as designed, and can download its PDF or save a copy. The photo and letters stay on the device.
- **Import a CV** from a PDF, Word file, plain text, JSON Resume, or an older FrameLab CV. The result is shown beside the original, with uncertain parts marked. Photos and the old design are not imported, and scans have no text to read.
- **Write in English or Arabic.** Arabic CVs run from right to left in all 28 templates, with their own section titles, months, and fonts (Cairo, Tajawal, and Amiri), and real Arabic text in PDFs. The CV form can be used in either language; the rest of FrameLab is in English.

To add a CV, put its words in `src/cvSamples.ts` and its design in `src/cvDesigns.ts`, with its details (industry, career stage, ATS, and the ID of its letter), add the letter to `scripts/templates/letters.ts`, then run `npm run templates`. The build fails if a CV has no matching letter, if the names on the two differ, or if a CV marked ATS-friendly breaks one of the rules above.

## Website

| Address | Page |
| --- | --- |
| `/` | Landing page. People with saved work go straight to the editor, and `/?home` always shows it. |
| `/start/` | Asks for the kind of job, career stage, and country, then suggests three templates. |
| `/cv-templates/` | Gallery with filters, one page for each template, and one for each kind of job (`/cv-templates/for/…/`). |
| `/editor/` | The editor. |

The build writes the website's pages as plain HTML from `src/site/pages.ts`, so they load without the editor's code. A template added to the library gets its own page after you describe it in the `about` list there. `src/cvStart.ts` picks the suggestions and makes the links that open a template in the editor.

**My CVs** in the editor lists everything saved in the browser, and says when a backup is missing or out of date. Tools that are not for CVs are under **More tools** in the project menu.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The editor is at `/editor/`.

The floating Vite development overlay is off by default so it cannot cover the editor's touch controls. Set `FRAMELAB_DEVTOOLS=1` when starting Vite to enable it.

```sh
npm run build       # Type-check and build for production
npm run lint        # Run Oxlint
npm run preview     # Serve the production build
npm run images      # Redraw the icons, sharing pictures, and the website's picture of the editor, after a build
```

## Publish on Vercel

FrameLab is a static site, so it needs no server, database, or secret keys. `vercel.json` holds the build settings and security headers.

1. In Vercel, choose **Add New → Project** and import this repository. Keep the settings it finds.
2. Choose **Deploy**. Every push to `main` then updates the live site, and other branches get their own preview address.
3. To use your own domain, add it under **Settings → Domains**, then redeploy so shared links show the right address.

The addresses in the sitemap and in shared links come from Vercel's `VERCEL_PROJECT_PRODUCTION_URL`. Without an address, the build leaves them out. Set `SITE_URL` to override it or to publish somewhere else.

The security headers only allow files from the site itself. Adding analytics, stock photos, or any other outside service means adding it to `Content-Security-Policy` in `vercel.json`, and to `public/privacy.html`. The browser checks send the same headers and report anything they block.

## Editor features

- Edit multiple named artboards side by side on one infinite workspace. Pan, zoom, focus an artboard, or fit all artboards to the screen.
- Start from 104 editable templates: CVs, cover letters, posts, stories, posters, invitations, business cards, and slides. Search them or filter by category, and filter CVs by industry, career stage, and ATS. Adding one is a single undo step.
- Save brand kits with logos, five color roles, and heading and body fonts. Preview a kit on the selection, one artboard, or the whole project before applying it. Layers you styled by hand keep their look unless you include them.
- Use **Resize and copy** to turn one design into several sizes at once. Text rewraps, pictures crop around their focal point, and anything that needs attention is listed for review.
- Edit photos without changing the original: eight filters, sliders for exposure, contrast, saturation, warmth, and sharpness, and cropping with free or fixed shapes. Exports use the full-size picture.
- Remove a photo's background and correct the outline with a brush, or paint over an object to erase it. Both run on your device, so photos are never uploaded.
- Present artboards as slides, fullscreen, with transitions, entrance effects, timed slides, speaker notes, sound, and video. Move with the keyboard, a click, or a swipe. Sort slides by dragging, skip some, and print handouts.
- Brainstorm on whiteboards with no edges: sticky notes, sections, freehand drawing, and connectors that follow what they join. Export the whole board or one section.
- Write documents whose text flows from page to page, with headings, lists, links, pictures, page breaks, page numbers, and an outline. Exports have the same pages as the editor.
- Import PDF files. Text and pictures become layers you can change, and the rest stays behind them in a locked picture. Before importing, see which pages are editable or scanned and which fonts will be replaced. PDF pages can also be downloaded as PNG.
- Work with spreadsheets: formulas, sorting, filters, number formats, and CSV files. Put a chart on any artboard or document, and it follows its numbers. CSV files carry values only, without formulas, looks, or charts.
- Replace a picture while keeping its frame. Set its focal point, and choose how a layer is anchored when resized.
- Add eight shapes, text, botanical photos, and uploaded images. Drag shapes, text, photos, icons, or image files to an exact position on any artboard, including after panning and zooming.
- Build a CV from ready-made blocks: name and contact, profile, experience, education, skills, languages, and certificates. Blocks copy the style of the page they join.
- Make bulleted and numbered lists with hanging indents, and set line and letter spacing. Select words inside a text box to change only their weight, style, size, font, or color. Select several layers to restyle all of their text at once.
- On A4 and Letter pages, layers below a text box move as it grows or shrinks. Turn this off with **Keep spacing** in the artboard properties.
- Browse 52 editable Lucide vector icons, search by name or keyword, filter by category, and insert by clicking or dragging. Resize, rotate, and recolor inserted icons.
- Select, move, resize, and rotate objects using Fabric's interactive controls. Double-click text to edit it.
- Set dimensions, position, rotation, fill, opacity, font family, font size, weight, style, underline, and text alignment.
- Manage layers: reorder by dragging, toggle visibility, lock transformations, duplicate, group, ungroup, and delete.
- Align objects and snap to artboard edges and centers, other object edges and centers, and equal horizontal or vertical spacing. Live guides show alignments and gap measurements; snapping uses a consistent screen tolerance at every zoom. Shift-click to select multiple layers.
- Undo and redo up to 60 project snapshots, including changes across artboards.
- Preview the design without editor controls.
- Export the active artboard to PNG (1×, 2×, 3×) or SVG. Images are embedded in SVG and project files.
- Export PDFs at their true printed size with text people can select, search, and copy. Put one artboard, every page of the same size, or the whole project in a single file.
- Start A4 or Letter pages for documents such as a CV, and link any layer to a web, email, or phone address that opens from the PDF.
- Automatically save the current project in browser storage. Download `.framelab` project files and open them again from the project menu.
- Use a bottom tool dock on phones, a compact rail on tablets and in landscape, and docked panels on wide screens.
- Open assets, layers, and properties in accessible drawers with focus handling, backdrop dismissal, and Escape support.
- Fit the canvas to the available workspace after resizing or rotating, and pan or pinch to zoom on touchscreens.
- Use larger touch controls, safe-area spacing, and reduced-motion support across device sizes.
- Switch between light and dark themes using the header control or project menu. The editor follows your system preference until you choose a theme, and remembers your choice when browser storage is available.

## Keyboard shortcuts

| Action                        | Shortcut                        |
| ----------------------------- | ------------------------------- |
| Select / pan                  | V / H or Space                  |
| Add text / rectangle / circle | T / R / O                       |
| Image library                 | I                               |
| Search assets                 | Ctrl/⌘ K                        |
| Undo / redo                   | Ctrl/⌘ Z / Ctrl/⌘ Shift Z       |
| Duplicate                     | Ctrl/⌘ D                        |
| Copy / paste                  | Ctrl/⌘ C / Ctrl/⌘ V             |
| Select all layers             | Ctrl/⌘ A                        |
| Save to browser               | Ctrl/⌘ S                        |
| Bold / italic / underline while typing | Ctrl/⌘ B / I / U       |
| Delete                        | Delete or Backspace             |
| Move / move by 10 px          | Arrow keys / Shift + arrow keys |
| Zoom                          | Ctrl/⌘ + scroll                 |
| Present from this slide       | Ctrl/⌘ Enter                    |
| While presenting: next / back | → or Space / ←                  |
| While presenting: pause / notes | P / N                         |
| On a whiteboard: note / section | N / S                         |
| On a whiteboard: connect / draw | C / D                         |
| In a document: link / page break | Ctrl/⌘ K / Ctrl/⌘ Enter    |
| In a spreadsheet: edit cell / clear | F2 or Enter / Delete     |
| Deselect / close dialog       | Escape                          |
| View shortcuts                | ?                               |

## Browser verification

These checks run the production build in a clean headless browser, so build first:

```sh
npm run build
npm test                  # Geometry, saved files, brand kits, templates, CV checks, files, and translations
npm run test:cvs          # Every CV design with short, long, and awkward CVs, in a browser
npm run test:browser      # Editing, phones, touch, themes, and exports
npm run test:acceptance   # The website, old projects, recovery, PDFs, CVs in English and Arabic, letters, imports, documents, spreadsheets, photo editing, templates, brand kits, and resizing
npm run test:ui           # UI and UX with Playwright: accessibility, screen sizes, keyboard, touch, gestures, themes, Arabic, and loading
```

Run part of the acceptance suite by naming sections, for example `node scripts/acceptance.mjs brand resize`.

The UI and UX suite in `tests/ui` uses Playwright with the installed Chrome, so nothing else is downloaded. It opens the website and the CV editor as a computer (1440 × 900), a tablet (820 × 1180, touch), and a phone (Pixel 7), and checks:

- accessibility with axe (WCAG 2.2 A and AA, and best practices) in both themes, in Arabic, and in each step of the CV editor;
- that nothing reaches past the screen at eight widths from 320 to 1920 px, and that the editor shares the screen from 600 px;
- keyboard use: the skip link, a visible focus mark on every stop that nothing covers, steps that work like tabs, and dialogs that keep and return focus;
- touch: controls of at least 24 px or with room around them (WCAG 2.5.8), text of at least 12 px on the website and 10 px in the editor, and fields of at least 16 px so phones do not zoom in;
- the divider, dragging a zoomed page, Ctrl and the wheel, pinching, and swiping between the form and the page;
- mobile keyboards and autofill for contact fields, mistakes explained with their field, undo and redo, zoom, themes, and Arabic from right to left;
- wider text spacing (WCAG 1.4.12), reduced motion, and layout shift and paint time while pages load.

Run one file or one screen with `npx playwright test tests/ui/site.spec.ts --project=phone`. The report and screenshots go to `.taste-skill/ui-report`; open it with `npx playwright show-report .taste-skill/ui-report`. Set `TEST_URL` to check a deployed site, or `PW_CHANNEL=msedge` to use Edge.

The smoke test launches an isolated headless Chromium profile and checks 16 responsive viewport sizes, touch gestures, panel focus, reduced motion, editing, undo/redo, grouping, artboard persistence, preview, project import/export, and actual PNG/SVG/PDF downloads. Both themes are checked at five sizes from 320px to 1440px, including their controls and drawers. Theme checks cover system preferences, persistence across reloads, unavailable storage, and preservation of artwork colors. It uses installed Chrome or Edge; set `CHROME_PATH` for another Chromium executable and `TEST_URL` for a server that is already running.

`fixtures/v1` holds projects saved by the first version and the pictures it exported. The acceptance suite compares new exports with them, which needs Georgia and Arial. `node scripts/measure.mjs dist` records load time, memory, and undo speed.

## Project structure

- `src/schema.ts`: project format, validation, and the version 1 reader.
- `src/site/`: the website's pages, their style, and their small script. `src/start.ts` opens what a link from the website asks for, `src/MyCvs.tsx` is the list of saved work, and `src/backup.ts` its backup reminder.
- `src/assets.ts` and `src/files.ts`: media storage, startup, upgrades, backups, and project files.
- `src/bundle.ts`: writing portable project files and their size limit.
- `src/history.ts`, `src/commands.ts`: undo history and actions that make one undo step.
- `src/pdf.ts`, `src/paper.ts`: PDF files, and page sizes, reading order, and links.
- `src/text.ts`, `src/flow.ts`, `src/blocks.ts`: lists and word styling, spacing on document pages, and CV blocks.
- `src/render.ts`: offscreen drawing for exports and previews.
- `src/photo.ts`, `src/photoRender.ts`: photo edits, cropping, and drawing them at preview or full size.
- `src/cutout.ts`, `src/erase.ts`: finding a photo's subject, and filling erased areas. `src/photoTools.ts` runs them in `src/photoWorker.ts` and stores the results.
- `src/slides.ts`: what plays when. `src/slideView.ts` draws a separate copy of a slide, `src/slideShow.ts` runs the show, and `src/Presenter.tsx` is its screen.
- `src/board.ts`: whiteboard rules, such as what is in a section and how a connector runs. `src/boardLayers.ts` applies them to the canvas, `src/BoardCanvas.tsx` shows the board, and `src/BoardBar.tsx` is its toolbar.
- `src/doc.ts`, `src/docLayout.ts`, `src/docClipboard.ts`: document editing rules, breaking documents into pages, and copy and paste. `src/DocEditor.tsx` is the editor.
- `src/formula.ts`, `src/sheet.ts`: formulas, and cells, sorting, filters, and CSV files. `src/SheetEditor.tsx` is the editor.
- `src/chart.ts`, `src/chartLayers.ts`: drawing charts, and keeping them in step with their spreadsheet.
- `src/pdfRead.ts`, `src/pdfImport.ts`, `src/PdfDialog.tsx`: what in a PDF can be edited, turning it into artboards, and the report before importing.
- `src/cv.ts`, `src/cvSamples.ts`: what a CV says, kept apart from its look, and sample words. `src/cvDesigns.ts` describes every CV template as measurements and styles, and `src/cvLayout.ts` draws any CV in any of them, on as many pages as it needs. `src/CvEditor.tsx` is the form beside the live pages: `src/CvForm.tsx` and `src/CvFields.tsx` hold its fields, `src/RichText.tsx` its text box, `src/CvDesignPanel.tsx` its look, and `src/cvEdit.ts` what each change does. Next steps are in `docs/CV-PLAN.md`.
- `src/cvCheck.ts`, `src/cvMatch.ts`, `src/CvFinish.tsx`: checks on a CV, comparing it with a job advert, and the Finish step.
- `src/cvLetter.ts`, `src/letterSamples.ts`, `src/CvLetters.tsx`: cover letters, their examples, and their form.
- `src/cvExport.ts`, `src/docx.ts`, `src/cvFiles.ts`, `src/CvDownload.tsx`: a CV as text, JSON Resume, Word, and pictures, file names, and the download choices. `src/cvWeb.ts` makes the web page.
- `src/share.ts`, `src/CvShare.tsx`, `view/index.html`, `src/view/`: share links, which pack a CV after the `#`, the Finish step's share section, and the light page that shows a shared CV without the editor's code.
- `src/cvImport.ts`, `src/pdfLines.ts`, `src/docxRead.ts`, `src/CvImportDialog.tsx`: sorting lines into sections, reading lines from PDF and Word files, and the review step.
- `src/cvLanguage.ts`: the words FrameLab writes in a CV. `src/bidi.ts` puts mixed Arabic and English lines in order, `src/pdfShape.ts` writes joined Arabic letters in PDFs, and `src/arabicFonts.ts` chooses their fonts.
- `src/i18n.ts`, `src/i18nArabic.ts`: the CV form's own words. Write new ones as `t("English text")` and add the Arabic; `npm test` fails if one is missing.
- `src/print.ts`, `src/zip.ts`: the pages of a document, spreadsheet, or CV for exports, and several pictures in one file.
- `src/media.ts`, `src/handout.ts`: adding sound and video files, and printed handouts.
- `src/templates.ts`, `src/brand.ts`, `src/resize.ts`, `src/layout.ts`: templates, brand kits, and resizing. `src/cvInfo.ts` lists the CV industries, career stages, and the section titles ATS-friendly templates may use.
- `scripts/templates/`: source of the template library. Run `npm run templates` to redraw `public/templates`.
- `src/App.tsx`: editor layout, interaction handlers, properties panels, and dialogs.
- `src/editor.ts`: Fabric object defaults, starter design, shape factory, embedded images, and SVG export.
- `src/ArtboardCanvas.tsx`: persistent editable artboard surfaces within the shared workspace. `src/useLiveCanvas.ts` loads, saves, and restores both artboards and whiteboards.
- `src/geometry.ts`: document-coordinate snapping, equal spacing, and drop placement.
- `src/icons.ts`: searchable Lucide catalogue and editable vector icon construction.
- `src/store.ts`: project state and browser persistence.
- `scripts/smoke.mjs`: browser integration checks without an additional test framework.

Projects are stored locally; there is no account, cloud sync, or collaboration backend. Pictures are stored once in IndexedDB, and the project refers to them. If the browser runs out of space, the editor says so and offers a download that contains everything. Project files can be up to 200 MB; a larger project downloads as several files, each holding some of its artboards. If the project changes in another tab, saving pauses until you choose which version to keep. Brand kits belong to this browser; a project file includes the kits it uses.

Projects from the first version are upgraded when opened. The original save stays until the upgraded copy has reopened completely. It is then kept as a backup, available under **Download backup** in the project menu.

Undo history lives in memory and resets on reload. SVG preserves vector text and shapes.

PDFs keep text as text when it uses an included font, or Arial, Times New Roman, or Courier New, which use the matching fonts built into PDF viewers. Arabic CVs use the included Arabic fonts and are real text too. Other text, such as Georgia, or Arabic words inside an English page, is drawn as a picture with invisible words over it, so it can still be selected and searched. Photos, icons, and most shapes are pictures; plain bars and lines stay vector.

Demo photographs: [botanical plant](https://images.unsplash.com/photo-1501004318641-b39e6451bec6) and [gardening tools](https://images.unsplash.com/photo-1416879595882-3373a0480b5b), from Unsplash. The other template artwork was made for FrameLab. Thirteen font families are included under the SIL Open Font License and work offline. Ten cover Latin text and three cover Arabic; other scripts use fonts from the device. The interface uses DM Sans, with a local system-font fallback; artwork uses system serif and sans-serif fonts.
