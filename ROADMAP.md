# FrameLab implementation roadmap

> **Since 22 December 2026, FrameLab focuses on professional CVs.** Current work follows the [CV plan](docs/CV-PLAN.md). The 16-category goal below is kept as a record of the design tools and is no longer the target.

Target **12 of 16 Canva feature categories (75%)**. This measures coverage of the agreed list. It does not measure parity with Canva’s depth. Each category gets one vote, including combined items like websites and email. Count it only when all its acceptance checks pass in a released build. Existing partial features and infrastructure earn no credit.

The proposed first release lets a designer choose an editable template, apply a brand, adjust photography, and produce several sizes without rebuilding the layout. Later releases add presentation, document, data, publishing, and team workflows.

## Delivery forecast

Assume two full-time engineers with frontend and backend experience, part-time design and QA support, and access to licensed content and provider accounts. Estimates are elapsed team weeks, including integration and testing. They are planning ranges, not measured velocity. Content production and provider approvals can extend the schedule.

| Phase | Work | Team weeks | Cumulative coverage |
| --- | --- | ---: | ---: |
| 0 | Project migration, media storage, editor boundaries | 2–3 | 0/16 |
| 1 | Templates, brand kits, automatic resizing | 4–6 | 3/16 |
| 2 | Photo editing and stock media | 5–8 | 5/16 |
| 3 | Presentations and whiteboards | 3–5 | 7/16 |
| 4 | Documents and PDFs, spreadsheets | 7–11 | 9/16 |
| 5 | Websites and email, app integrations | 6–9 | 11/16 |
| 6 | Team collaboration and shared templates | 6–10 | 12/16 |
| **Total** | **First usable release in weeks 6–9** | **33–52** | **75%** |

Start content design, provider access requests, and technical trials in phase 0. Re-estimate after the trials and each release. Eleven categories reach only 68.75%, so losing one requires a replacement or a later target date.

## Status

Updated 19 December 2026. **Accepted** means every acceptance check in this roadmap passes in a local production build. A category counts towards coverage only after it is **released**. Version 1.0.0 went live on 19 December 2026 at [frame-lab-gold.vercel.app](https://frame-lab-gold.vercel.app), built from commit `8dcf6b3`, so coverage is now 6 of 16. It becomes 8 of 16 once documents and spreadsheets ship too.

| Item | Status | Evidence | Release |
| --- | --- | --- | --- |
| Phase 0 · Protect existing projects | Released | [Validation](VALIDATION.md#roadmap-phases-0-and-1), [trials](docs/trials.md) | 1.0.0 · 19 December 2026 |
| 1 · Template library | Released | `acceptance.mjs templates`, build check | 1.0.0 · 19 December 2026 |
| 2 · Brand kits | Released | `acceptance.mjs brand fonts` | 1.0.0 · 19 December 2026 |
| 3 · Automatic design resizing | Released | `acceptance.mjs resize demo` | 1.0.0 · 19 December 2026 |
| 4 · Advanced photo editing | Released, with limits | Cropping, adjustments, filters, background removal, and object removal: `acceptance.mjs photo cutout`. Sheer materials keep the old background's color. See the [audit](ROADMAP-AUDIT.md#category-4-photo-editing). | 1.0.0 · 19 December 2026 |
| 6 · Animated presentations | Released, with limits | Slides, sorting, notes, transitions, entrances, sound, video, and handouts: `acceptance.mjs present`. Sound and video are uploaded files until category 5 exists. See the [audit](ROADMAP-AUDIT.md#category-6-presentations). | 1.0.0 · 19 December 2026 |
| 7 · Whiteboard brainstorming | Released, with limits | Notes, sections, connectors, drawing, and section exports: `acceptance.mjs whiteboard`. See the [audit](ROADMAP-AUDIT.md#category-7-whiteboards). | 1.0.0 · 19 December 2026 |
| 8 · Documents and PDFs | Accepted, with limits | Text that flows from page to page, PDF import, PDF pages as PNG, searchable PDFs, and CVs: `acceptance.mjs documents pdfimport pdf pdftemplates cv`. Scans stay pictures. See the [audit](ROADMAP-AUDIT.md#category-8-documents-and-pdfs). | Not released |
| 9 · Spreadsheets | Accepted, with limits | Formulas, CSV files, sorting, filters, and linked charts: `acceptance.mjs spreadsheets`. The formula engine is our own, not a vetted library. See the [audit](ROADMAP-AUDIT.md#category-9-spreadsheets). | Not released |
| 5, 10 to 12 | Planned | | |

Phase 0 measurements used an emulated phone, and version 1.0 shipped without a test on a real one. Repeat them on a real phone before the next release.

## Phase 0 · Protect existing projects

FrameLab stores Fabric canvas JSON per artboard. The Zustand store serializes the entire project for each of up to 60 history entries. Images embedded in those snapshots make large projects expensive. The editor currently exports one active artboard and has no account backend.

1. Save representative version 1 fixtures before refactoring. Include the botanical poster, grouped icons, uploaded images, and multiple artboards. Record load time, peak memory, undo latency, and export appearance on a laptop and phone.
2. Extract commands for inserting objects, duplicating pages, changing dimensions, and exporting from `src/App.tsx`. Keep Fabric rendering in `src/ArtboardCanvas.tsx` and reuse `src/geometry.ts` for coordinates. Route each user action through one undoable transaction.
3. Introduce a version 2 schema in `src/store.ts` with stable object IDs, page type, asset references, and validated feature metadata. Update parsing, commit, rename, navigation, restore, and history together. Retain the version 1 reader and preserve the original save until the migrated copy reopens successfully.
4. Store original media once in IndexedDB. Keep references in history, retain assets used by undo, and bundle dependencies in portable .framelab downloads. Handle quota failures with a visible recovery download. Load thumbnails for inactive pages where possible.
5. Prototype three risks with small fixtures. Test PDF text positioning and font substitutions, photo processing on a phone, and concurrent editing of two Fabric objects. Use the results to choose libraries and decide which work needs a server.

**Exit check.** Open a version 1 project, make changes, undo, redo, download, and reopen offline in a clean browser. Compare PNG, SVG, and PDF output with the originals. Simulate an interrupted migration and exhausted storage. The original project must remain recoverable.

## Phase 1 · Deliver the core design workflow

### 1. Template library

- Replace the single starter card with a searchable catalog. Define manifests with category, tags, dimensions, preview, editable project data, and asset credits. Generate thumbnails from the same files used for insertion.
- Produce 60 original layouts across six categories, with at least ten each for posts, stories, posters, invitations, business cards, and slides. Validate manifests during the build. Import with fresh IDs.
- **Accept when** all 60 open without missing assets, users can edit text and replace images, and adding a template to an existing project can be undone in one step.

### 2. Brand kits

- Add named local kits containing logos, palette roles, heading and body fonts. Let users assign roles to template elements and preview changes to a selection or the whole project. Preserve manual exceptions unless explicitly included.
- **Accept when** users can create two kits, switch between them across multiple artboards, undo the change, and reopen the result. Missing fonts trigger a substitution choice. Bundle only fonts permitted for redistribution.

### 3. Automatic design resizing

- Add a Resize and copy command with presets and custom dimensions. Store anchors, text size limits, and image focal points in templates. Infer defaults for older designs from object bounds. Reflow text, crop images proportionally, and flag overflow for review.
- **Accept when** a square design produces editable story and landscape copies in one operation, the original stays intact, and undo removes both copies. Test long headings, rotated groups, edge-aligned logos, and full-bleed images. Flag any clipping outside intentional crops.

**Release demo.** Pick a poster, apply a saved brand, create two social sizes, and export each. Start with this milestone because it delivers a complete workflow without accounts or hosted services.

## Phase 2 · Expand media tools

### 4. Advanced photo editing

- Add non-destructive cropping, exposure, contrast, saturation, sharpening, and filter presets. Save an edit recipe alongside the original. Render previews at reduced resolution and apply full-resolution edits at export.
- Add subject masking with a refine brush and object removal with a paintable selection and fill. Run processing in a worker where feasible. If hosted processing is needed, disclose uploads before sending and provide cancellation.
- **Accept when** a user can enhance a photo, remove its background, erase an unwanted object, undo each step, and reopen the edited result. Check hair, soft edges, transparency, and textured backgrounds against a reviewed fixture set. Confirm parity across preview and exported images.

### 5. Stock media library

- Build a common search interface for licensed photos, graphics, footage, and audio. Start with one or more providers that permit the intended uses. Keep credentials server-side. Store source, license, attribution, and download restrictions with each item.
- Add paginated results, previews, favorites, and project imports. Support playback of audio and footage in a media panel, then connect them to slides in phase 3. Mark online-only media and explain static export behavior.
- **Accept when** users can search and preview all four types, place photos and graphics, attach audio and footage, and reopen saved selections. Test expired links, unavailable providers, required credits, and offline use of permitted downloads.

## Phase 3 · Present and brainstorm

### 6. Animated presentations

- Treat ordered artboards as slides. Add slide sorting, speaker notes, fullscreen playback, keyboard and touch navigation, timed transitions, and object entrance effects. Use a separate playback view so animation cannot alter saved object positions.
- Extend the existing raster PDF exporter to append one page per slide for handouts. Phase 4 upgrades this pipeline for searchable text.
- **Accept when** a ten-slide deck plays with transitions, timed text, audio, and video. Pause, resume, navigate backward, and exit without changing the design. Respect reduced motion and provide static PDF handouts.

### 7. Whiteboard brainstorming

- Reuse workspace pan and zoom. Add an expandable board with editable sticky notes, freehand drawing, sections, and connectors bound to object IDs. Store board coordinates independently of the current 8,000-pixel artboard limit. Export selected sections.
- **Accept when** moving a note updates its connectors, grouped notes survive reload, and a user can navigate 200 notes on desktop and touch devices. Verify section exports exclude unrelated notes. Live coediting arrives in phase 6.

## Phase 4 · Build document and data tools

### 8. Documents, editable PDFs, and conversion

- Introduce structured blocks for headings, paragraphs, lists, images, and page breaks. Paginate flowing content separately from fixed-position artboards. Create a shared multipage export pipeline with selectable text.
- Map supported PDF text and images to editable objects. Preserve unsupported graphics as locked backgrounds and report substitutions before import. Support document to PDF, PDF to editable project, and PDF pages to PNG. Treat scanned pages as images and label them clearly.
- **Accept when** a three-page document reflows after an insertion, a digital PDF allows text correction and image replacement, and exported pages preserve order and searchable text. Test scans, missing fonts, protected files, and mixed page sizes.

### 9. Spreadsheets

- Add a grid backed by typed cells and a vetted formula engine. Start with CSV import and export, range editing, sorting, filtering, arithmetic, SUM, AVERAGE, and COUNT. Link chart objects to stable ranges.
- **Accept when** importing 1,000 rows, editing a value, and sorting data keep totals and linked charts correct after reload. Check circular references, quoted CSV fields, and formula-like text. Document that CSV carries values only.

## Phase 5 · Publish and connect

### 10. Website and email design

- Build a shared section editor for headings, text, images, links, and buttons. Use responsive HTML for websites and a separate email renderer with inline styles. Offer desktop and mobile previews, alt text, and link validation.
- Export a static website bundle and email HTML with hosted asset URLs. Add authenticated site publishing, revision history, and unpublishing on the same hosted service used for integrations.
- **Accept when** a user can publish and withdraw a responsive landing page, export a working offline site bundle, and open a test newsletter with working links and images in two email clients. Test keyboard navigation and narrow screens.

### 11. App integrations

- Establish optional accounts, private asset storage, scoped permissions, and a connector interface before hosted publishing. Pilot Google Drive and Dropbox for file import and export. Keep provider tokens encrypted on the server and support disconnect and revocation.
- **Accept when** each connector imports an image and exports a finished PDF. Verify cancellation, expired access, retries without duplicate files, and account isolation. Keep local editing available during outages.

## Phase 6 · Work together

### 12. Team collaboration and shared templates

- Extend phase 5 accounts with workspaces, invitations, owner/editor/viewer roles, and server-enforced access. Add opt-in upload of a local project, cloud revisions, shared brand kits, and publishable team templates.
- Synchronize changes by stable object ID over a live connection. Use a tested collaborative data model, presence indicators, anchored comments, and per-user undo. Define conflict handling for simultaneous text edits, moves, and deletions. Keep local recovery copies during disconnection.
- **Accept when** two editors can modify the same board, disconnect, reconnect, and converge without losing independent edits. Verify that undo affects only the initiating user's edits, viewers cannot write, revoked users lose access, and template copies leave the master intact.

## Release checks and scope control

- Run the existing build, lint, geometry, and browser checks at each release. Extend the current browser suite for each new workflow, including phone layouts, keyboard use, both themes, reload, and export. Keep old project fixtures in continuous integration.
- Track each category as planned, in development, accepted, or released. Store the acceptance evidence and release version beside each entry. Track provider fees, hosting, media licensing, and content production separately from engineering time.
- If a trial fails, revise the forecast before committing to that milestone. For example, flattening a PDF without editable text does not satisfy category 8. A mock provider does not qualify as a shipped integration.

## Four deferred categories

| Category | Reason to defer | Starting point after the target |
| --- | --- | --- |
| Video editing | Timeline editing and encoded export require a separate production workflow. | Extend slide playback with tracks, trimming, captions, and rendering. |
| Generative AI suite | Image, voice, writing, video, and deck generation need separate quality and cost controls. | Reuse the media service and template schema for a limited pilot. |
| Social scheduling | Reliable scheduled delivery requires platform approvals and background jobs. | Extend connectors with a calendar, publishing queue, and retry history. |
| Physical print ordering | Fulfillment introduces payments, shipping, and order support. | Validate print specifications with one supplier before adding checkout. |
