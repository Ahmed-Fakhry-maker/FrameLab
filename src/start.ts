// Opens what a link from the website asks for, such as a new CV in a chosen template.
import { addAsset } from "./assets.ts";
import { addBlankPage, addBoard, addDoc, addSheet, insertPages } from "./commands.ts";
import { newCv, writeCv } from "./cv.ts";
import { a4, cvDesign, letter } from "./cvDesigns.ts";
import type { Start } from "./cvStart.ts";
import { suggestUiLanguage } from "./i18n.ts";
import type { Page } from "./schema.ts";
import { useProject } from "./store.ts";

async function cvPages({ template, letterPaper, example, withLetter, arabic }: Extract<Start, { kind: "cv" }>): Promise<{ pages: Page[]; missing: boolean }> {
  const { id, name } = cvDesign(template);
  let cv = newCv(id), missing = false;
  // Everything the browser must fetch is optional, so a CV still opens without it.
  if (example) try {
    const { sampleCv, samplePhoto } = await import("./cvSamples.ts"), photo = arabic ? undefined : samplePhoto(id);
    cv = arabic ? { ...sampleCv("arabic"), look: cv.look } : sampleCv(id);
    if (photo) {
      const src = `asset:${await addAsset(`${import.meta.env.BASE_URL}templates/media/${photo}.jpg`)}`, picture = new Image();
      picture.src = `${import.meta.env.BASE_URL}templates/media/${photo}.jpg`;
      await picture.decode();
      cv.person.photo = { src, width: picture.naturalWidth, height: picture.naturalHeight };
    }
  } catch { missing = true; }
  if (arabic) { cv.language = "ar"; suggestUiLanguage("ar"); }
  if (withLetter) {
    const { newLetter } = await import("./cvLetter.ts"), sample = example ? (await import("./letterSamples.ts")).sampleLetter(arabic ? "arabic" : id) : undefined;
    cv.letters = [sample ? { ...sample, date: newLetter().date } : newLetter()];
  }
  const count = useProject.getState().pages.filter(({ type }) => type === "cv").length;
  return {
    pages: [{ id: crypto.randomUUID(), type: "cv", name: example ? `${name} example` : count ? `My CV ${count + 1}` : "My CV", ...(letterPaper ? letter : a4), json: writeCv(cv) }], missing,
  };
}

/** What the editor should show first, before it is on screen. */
export const opening = { importing: false };
/** Add what was asked for. With nothing saved yet, it becomes the whole project. */
export async function openStart(start: Start, fresh: boolean) {
  const { restore } = useProject.getState();
  let notice = "";
  if (start.kind === "import") {
    // The editor asks for the file. An empty CV waits behind it, for people who change their minds.
    if (fresh) { const [page] = (await cvPages({ kind: "cv", template: "cv-classic" })).pages; restore({ version: 2, name: page.name, activeId: page.id, pages: [page] }); }
    opening.importing = true;
    return;
  }
  if (start.kind === "shared") {
    const { unpackCv } = await import("./share.ts"), { cv, paper } = await unpackCv(start.code), name = cv.person.name.trim();
    const page: Page = { id: crypto.randomUUID(), type: "cv", name: name ? `${name.slice(0, 80)} (shared)` : "Shared CV", ...(paper === "letter" ? letter : a4), json: writeCv(cv) };
    if (fresh) { restore({ version: 2, name: page.name, activeId: page.id, pages: [page] }); return; }
    insertPages([page]);
    useProject.setState({ notice: "" });
    return;
  }
  if (start.kind === "cv") {
    const { pages, missing } = await cvPages(start);
    if (missing) notice = "Some of this template could not be downloaded. Check your connection, then try it again from the website.";
    if (fresh) { restore({ version: 2, name: pages[0].name, activeId: pages[0].id, pages }, notice); return; }
    insertPages(pages);
  } else {
    await { artboard: () => addBlankPage(), board: addBoard, doc: addDoc, sheet: () => addSheet() }[start.kind]();
    if (fresh) {
      const { pages, activeId } = useProject.getState(), page = pages.find(({ id }) => id === activeId)!;
      restore({ version: 2, name: "Untitled project", activeId, pages: [start.kind === "artboard" ? { ...page, name: "Artboard 1" } : page] });
      return;
    }
  }
  useProject.setState({ notice });
}
