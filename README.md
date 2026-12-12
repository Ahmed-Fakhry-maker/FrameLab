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

- Pan and zoom the workspace, fit an artboard to the screen, and add multiple named artboards.
- Add eight shapes, text, botanical photos, and uploaded images. Drag shapes, photos, or image files onto the workspace.
- Select, move, resize, and rotate objects using Fabric's interactive controls. Double-click text to edit it.
- Set dimensions, position, rotation, fill, opacity, font family, font size, weight, style, underline, and text alignment.
- Manage layers: reorder by dragging, toggle visibility, lock transformations, duplicate, group, ungroup, and delete.
- Align objects and snap to artboard center guides. Shift-click to select multiple layers.
- Undo and redo up to 60 project snapshots, including changes across artboards.
- Preview the design without editor controls.
- Export the active artboard to PNG (1×, 2×, 3×), SVG, or PDF. Images are embedded in SVG and project files.
- Automatically save the current project in browser storage. Download `.framelab` project files and open them again from the project menu.
- Use a bottom tool dock on phones, a compact rail on tablets and in landscape, and docked panels on wide screens.
- Open assets, layers, and properties in accessible drawers with focus handling, backdrop dismissal, and Escape support.
- Fit the canvas to the available workspace after resizing or rotating, and pan or pinch to zoom on touchscreens.
- Use larger touch controls, safe-area spacing, and reduced-motion support across device sizes.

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
```

The 41-check smoke test launches an isolated headless Chromium profile and checks 16 responsive viewport sizes, touch gestures, panel focus, reduced motion, editing, undo/redo, grouping, artboard persistence, preview, project import/export, and actual PNG/SVG/PDF downloads. It also checks canvas fitting, actual pointer targets, drawer focus and dismissal, and preview across 16 viewport sizes from 320px phones to 1920px desktops, including landscape. Touch gestures and reduced motion are verified separately. It uses installed Chrome or Edge; set `CHROME_PATH` for another Chromium executable and `TEST_URL` for another local server. Test results and screenshots go in the ignored `.taste-skill` directory.

## Project structure

- `src/App.tsx`: editor layout, interaction handlers, properties panels, and dialogs.
- `src/editor.ts`: Fabric object defaults, starter design, shape factory, embedded images, and SVG export.
- `src/store.ts`: validated project serialization, browser persistence, artboards, and bounded history.
- `scripts/smoke.mjs`: browser integration checks without an additional test framework.

Projects are stored locally; there is no account, cloud sync, or collaboration backend. Browser storage has a size limit, so use downloadable project files for image-heavy designs. Undo history lives in memory and resets on reload. PDF export embeds a raster rendering of the active artboard; SVG preserves vector text and shapes.

Demo photographs: [botanical plant](https://images.unsplash.com/photo-1501004318641-b39e6451bec6) and [gardening tools](https://images.unsplash.com/photo-1416879595882-3373a0480b5b), from Unsplash. The interface uses DM Sans, with a local system-font fallback; artwork uses system serif and sans-serif fonts.
