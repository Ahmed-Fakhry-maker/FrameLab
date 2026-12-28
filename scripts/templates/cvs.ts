import { sampleCv, samplePhoto } from "../../src/cvSamples.ts";
import { cvDesigns } from "../../src/cvDesigns.ts";
import { layoutCv } from "../../src/cvLayout.ts";
import type { Definition } from "./dsl.ts";

// The CVs in the library: each design in src/cvDesigns.ts that has a matching letter in letters.ts,
// filled with its own words from src/cvSamples.ts. Layer names match the parts in src/blocks.ts, so
// blocks added later copy the template's own style. Templates marked `ats` must pass the applicant
// tracking checks in scripts/check-templates.mjs.
export const cvs: Definition[] = cvDesigns.flatMap(({ id, name, tags, size, theme, info: { pair, ...info } }) => pair ? [{
  id, name, tags, size, theme, cv: { ...info, pair },
  async draw(s) {
    const photo = samplePhoto(id), pages = await layoutCv(sampleCv(id), size, { photo: photo ? s.use(photo).element : undefined, layerLinks: true });
    if (pages.length > 1) throw new Error("The sample words need more than one page");
    s.adopt(pages[0].objects);
  },
}] : []);
