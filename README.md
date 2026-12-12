# FrameLab

A browser design editor built with React, TypeScript, Fabric.js 7, Zustand, Tailwind CSS, and Vite. Start with an editable botanical poster or create a blank artboard.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

The floating Vite development overlay is off by default so it cannot cover the editor's touch controls. Set `FRAMELAB_DEVTOOLS=1` when starting Vite to enable it.

```sh
npm run build       # Type-check and build for production
npm run lint        # Run Oxlint
npm run preview     # Serve the production build
```

## Editor features

- Edit multiple named artboards side by side on one infinite workspace. Pan, zoom, focus an artboard, or fit all artboards to the screen.
- Add eight shapes, text, botanical photos, and uploaded images. Drag shapes, text, photos, icons, or image files to an exact position on any artboard, including after panning and zooming.
- Browse 40 editable Lucide vector icons, search by name or keyword, filter by category, and insert by clicking or dragging. Resize, rotate, and recolor inserted icons.
- Select, move, resize, and rotate objects using Fabric's interactive controls. Double-click text to edit it.
- Set dimensions, position, rotation, fill, opacity, font family, font size, weight, style, underline, and text alignment.
- Manage layers: reorder by dragging, toggle visibility, lock transformations, duplicate, group, ungroup, and delete.
- Align objects and snap to artboard edges and centers, other object edges and centers, and equal horizontal or vertical spacing. Live guides show alignments and gap measurements; snapping uses a consistent screen tolerance at every zoom. Shift-click to select multiple layers.
- Undo and redo up to 60 project snapshots, including changes across artboards.
- Preview the design without editor controls.
- Export the active artboard to PNG (1×, 2×, 3×), SVG, or PDF. Images are embedded in SVG and project files.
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
| Delete                        | Delete or Backspace             |
| Move / move by 10 px          | Arrow keys / Shift + arrow keys |
| Zoom                          | Ctrl/⌘ + scroll                 |
| Deselect / close dialog       | Escape                          |
| View shortcuts                | ?                               |

## Browser verification

With the dev server running:

```sh
npm run test:browser
npm run test:geometry
```

The smoke test launches an isolated headless Chromium profile and checks 16 responsive viewport sizes, touch gestures, panel focus, reduced motion, editing, undo/redo, grouping, artboard persistence, preview, project import/export, and actual PNG/SVG/PDF downloads. Both themes are checked at five sizes from 320px to 1440px, including their controls and drawers. Theme checks cover system preferences, persistence across reloads, unavailable storage, and preservation of artwork colors. It uses installed Chrome or Edge; set `CHROME_PATH` for another Chromium executable and `TEST_URL` for another local server. Test results and screenshots go in the ignored `.taste-skill` directory.

## Project structure

- `src/App.tsx`: editor layout, interaction handlers, properties panels, and dialogs.
- `src/editor.ts`: Fabric object defaults, starter design, shape factory, embedded images, and SVG export.
- `src/ArtboardCanvas.tsx`: persistent editable artboard surfaces within the shared workspace.
- `src/geometry.ts`: document-coordinate snapping, equal spacing, and drop placement.
- `src/icons.ts`: searchable Lucide catalogue and editable vector icon construction.
- `src/store.ts`: validated project serialization, browser persistence, artboards, and bounded history.
- `scripts/smoke.mjs`: browser integration checks without an additional test framework.

Projects are stored locally; there is no account, cloud sync, or collaboration backend. Browser storage has a size limit, so use downloadable project files for image-heavy designs. Undo history lives in memory and resets on reload. PDF export embeds a raster rendering of the active artboard; SVG preserves vector text and shapes.

Demo photographs: [botanical plant](https://images.unsplash.com/photo-1501004318641-b39e6451bec6) and [gardening tools](https://images.unsplash.com/photo-1416879595882-3373a0480b5b), from Unsplash. The interface uses DM Sans, with a local system-font fallback; artwork uses system serif and sans-serif fonts.
