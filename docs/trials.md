# Technical trials

Phase 0 of the [roadmap](../ROADMAP.md) asks for three small prototypes before later phases choose their libraries. They ran on 12 December 2026 on one Windows laptop. The "phone" is Chrome with a phone-sized window and a 4× CPU slowdown, so repeat the photo trial on a real phone before phase 2 is planned in detail. The prototypes were throwaway scripts and are not part of this repository.

## 1. PDF text position and missing fonts

Three sentences were written in each of five bundled fonts with `pdf-lib` and `fontkit`, then read back with `pdf.js`. The widths were compared with the same text on a canvas.

| Approach | Widest error | Text reads back correctly |
| --- | ---: | --- |
| One string per line | 4.24% too wide | Yes |
| Short runs placed at positions measured on the canvas | 0.51% | Yes |

The simple approach ignores kerning. Pairs such as "AV" and "To" spread out, so a line can wrap differently or leave its box.

Replacing a missing font with Arial changed line widths by −11% to +33% (the largest change was the handwriting font).

**Decision for phase 4.** Write live text with embedded fonts in measured runs. Use `pdf.js` to read PDFs. An import must list replaced fonts and remeasure text boxes before the user accepts it. No server is needed for digital PDFs. The embedded fonts cover Latin text only, so other scripts need more font files first.

## 2. Photo processing on a phone

A brightness, contrast, and saturation adjustment ran on a 4,000 × 3,000 photo.

| Work | Time | Longest freeze |
| --- | ---: | ---: |
| Full size on the page itself | 920 ms | 920 ms |
| Full size in a worker | 576 ms | 226 ms |
| 1,280 px preview on the page itself | 103 ms | 103 ms |
| 1,280 px preview in a worker | 147 ms | 124 ms |

One decoded photo of this size takes 46 MB of memory.

**Decision for phase 2.** Edit a reduced preview and process the full photo in a worker at export, one photo at a time. Use WebGL for live sliders, because about 100 ms per step is too slow to follow a finger. This trial did not measure WebGL, background removal, or object removal. Those need their own trial, which also decides whether hosted processing is necessary.

## 3. Two people editing two objects

Two copies of the botanical poster were edited offline with `yjs` and then merged. Each Fabric object was a map of properties, keyed by the stable object ID that version 2 projects now have.

| Situation | Result |
| --- | --- |
| Different objects, or different properties of one object | Both edits survive |
| The same property | Both copies agree on one winner |
| One person deletes an object the other is editing | It stays deleted in both copies |
| One person undoes | Only that person's edit is undone |
| Both edit the same sentence | Both edits survive |
| Both move the same layer to the top | **The layer appears twice in the order list** |

A drag step costs about 43 bytes. The poster took 74 KB, and 91 KB after 1,000 drag steps.

**Decision for phase 6.** Use `yjs` with one map per object. Store layer order as a sortable position on each object, not as a list, which avoids the duplicate. Media stays outside the shared document, as it does now. A server is required to relay changes and enforce roles.

## 4. Background and object removal

Ran on 15 December 2026 on the same laptop. The question was whether both can run in the browser, or need a hosted service that receives people's photos.

**Background.** The subject is found by comparing colors with the rim of the photo, then separated along the cheapest outline. Soft edges are measured from the colors on each side. Four drawn photos have known true edges:

| Photo | Overlap with the true subject | Average error along the edge |
| --- | ---: | ---: |
| Fine hair on a plain wall | 98.0% | 13.1% |
| Person in front of leaves | 99.9% | 2.7% |
| Blurred edge on bricks | 97.1% | 14.5% |
| Sheer fabric on a plain wall | 65.9%, or over 97% after two brush strokes | 47.3% before the strokes |

**Objects.** The painted area is filled with matching pieces of the surrounding photo, from a small copy up to full size. Plain walls, leaves, and the two real photographs looked right. Bricks showed a small break in the pattern.

On a 12 megapixel photo, finding the subject took 2.9 seconds and erasing a small object 5.8 seconds. The page never froze for longer than 301 ms, because the work runs in a worker.

**Decision.** No hosted processing and no downloaded model. People correct the outline with a brush. A trained model would recognize subjects in cluttered photos better, at the cost of a download of several megabytes and a license to check. Reconsider it if testing with real portraits shows the brush is needed too often.

Run `node scripts/review-photos.mjs` to draw every result on one sheet.

## Effect on the forecast

Nothing here rules out a later milestone, so the ranges are unchanged. The open risks are cutouts of cluttered photos and real portraits in phase 2, and PDF files with unusual fonts or layouts in phase 4.
