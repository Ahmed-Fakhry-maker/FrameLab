// Document commands. Each one is a single undoable transaction.
import { ActiveSelection, Group } from "fabric";
import type { Canvas, FabricObject } from "fabric";
import { BOARD_BACKGROUND } from "./board.ts";
import { copyConnectors, shift, companions } from "./boardLayers.ts";
import { freshIds, named } from "./editor.ts";
import type { DesignObject } from "./editor.ts";
import { paperOf, paperSizes } from "./paper.ts";
import { canonical } from "./render.ts";
import { isUntouched, newCv, readCv, writeCv } from "./cv.ts";
import type { Cv } from "./cv.ts";
import { newDoc, writeDoc } from "./doc.ts";
import { isFlat, refreshIds } from "./schema.ts";
import type { Page, PageType } from "./schema.ts";
import { writeSheet } from "./sheet.ts";
import type { Sheet } from "./sheet.ts";
import { moveItem } from "./slides.ts";
import { useProject } from "./store.ts";

export const PAGE_LIMIT = 50;
const state = () => useProject.getState();
const clip = (name: string) => name.slice(0, 100);

export function roomFor(count: number) {
  if (state().pages.length + count > PAGE_LIMIT)
    throw new Error(`A project can hold ${PAGE_LIMIT} artboards. Remove some or start another project.`);
}

/** Insert finished artboards after `afterId` (or at the end) and open the first one. */
export function insertPages(added: Page[], afterId?: string) {
  roomFor(added.length);
  const { pages, commit } = state();
  const at = afterId ? pages.findIndex((page) => page.id === afterId) + 1 : pages.length;
  commit([...pages.slice(0, at), ...added, ...pages.slice(at)], added[0].id);
  return added[0].id;
}

/** Add an empty artboard. Paper sizes are white, and follow the artboard they continue. */
export async function addBlankPage(size?: { width: number; height: number }) {
  const { pages, activeId } = state();
  const current = pages.find((page) => page.id === activeId);
  const follows = !size && !!current && !!paperOf(current);
  const { width, height } = size ?? (follows ? current : { width: 540, height: 700 });
  const json = paperOf({ width, height })
    ? await canonical({ json: JSON.stringify({ objects: [], background: "#ffffff" }), width, height }) : null;
  return insertPages([{
    id: crypto.randomUUID(), name: `Artboard ${pages.length + 1}`, type: "artboard", json, width, height,
  }], follows ? activeId : undefined);
}

/** Add a whiteboard, which has no edges and stays out of presentations. */
export async function addBoard() {
  const size = { width: 1920, height: 1080 }, count = state().pages.filter((page) => page.type === "board").length;
  return insertPages([{
    id: crypto.randomUUID(), name: `Whiteboard${count ? ` ${count + 1}` : ""}`, type: "board", ...size,
    json: await canonical({ json: JSON.stringify({ objects: [], background: BOARD_BACKGROUND }), ...size }),
  }]);
}

const numbered = (name: string, type: PageType) => {
  const count = state().pages.filter((page) => page.type === type).length;
  return count ? `${name} ${count + 1}` : name;
};
/** Add an empty CV. */
export const addCv = () => insertPages([{ id: crypto.randomUUID(), name: numbered("CV", "cv"), type: "cv", width: paperSizes[0].width, height: paperSizes[0].height, json: writeCv(newCv()) }]);
/** Add a CV read from a file. An empty CV that nobody has typed in makes room for it. */
export function importCv(cv: Cv, paper: { width: number; height: number }, name: string) {
  const { pages, activeId, commit } = state(), at = pages.findIndex((page) => page.id === activeId && page.type === "cv" && isUntouched(readCv(page.json)));
  const page: Page = { id: crypto.randomUUID(), name: clip(name), type: "cv", width: paper.width, height: paper.height, json: writeCv(cv) };
  if (at < 0) return insertPages([page]);
  commit(pages.with(at, page), page.id);
  return page.id;
}
/** Add an empty document, on the same paper as the page it was started from. */
export function addDoc() {
  const { pages, activeId } = state(), current = pages.find((page) => page.id === activeId);
  const { width, height } = current && paperOf(current) && current.type !== "sheet" ? current : paperSizes[0];
  return insertPages([{ id: crypto.randomUUID(), name: numbered("Document", "doc"), type: "doc", width, height, json: writeDoc(newDoc()) }]);
}
export const addSheet = (sheet: Sheet = { rows: [] }, name = numbered("Spreadsheet", "sheet")) => insertPages([{
  id: crypto.randomUUID(), name: clip(name), type: "sheet", width: paperSizes[0].width, height: paperSizes[0].height, json: writeSheet(sheet),
}]);

export async function duplicatePage(id: string) {
  const source = state().pages.find((page) => page.id === id);
  if (!source) return;
  if (isFlat(source)) return insertPages([{ ...source, id: crypto.randomUUID(), name: clip(`${source.name} copy`) }], id);
  const copy = source.json ? refreshIds(source.json) : null;
  const review = source.meta?.review?.flatMap((flag) => {
    const objectId = copy?.ids.get(flag.objectId);
    return objectId ? [{ ...flag, objectId }] : [];
  });
  return insertPages([{
    ...source, id: crypto.randomUUID(), name: clip(`${source.name} copy`),
    json: copy ? await canonical({ ...source, json: copy.json }) : null,
    ...(source.meta ? { meta: { ...source.meta, review } } : {}),
  }], id);
}

export function removePage(id: string) {
  const { pages, activeId, commit } = state();
  if (pages.length < 2) return;
  const index = pages.findIndex((page) => page.id === id);
  const remaining = pages.filter((page) => page.id !== id);
  commit(remaining, activeId === id ? remaining[Math.max(0, index - 1)].id : activeId);
}

/** Delete any page. A project is never empty, so an empty CV takes the place of the last one. */
export function discardPage(id: string) {
  const { pages, commit } = state();
  if (pages.length > 1) { removePage(id); return; }
  if (pages[0]?.id !== id) return;
  const page: Page = { id: crypto.randomUUID(), name: "My CV", type: "cv", width: paperSizes[0].width, height: paperSizes[0].height, json: writeCv(newCv()) };
  commit([page], page.id);
}

/** Put an artboard in another place in the order, which is also the slide order. */
export function movePage(id: string, to: number) {
  const { pages, activeId, commit } = state(), from = pages.findIndex((page) => page.id === id);
  if (from >= 0 && from !== to) commit(moveItem(pages, from, to), activeId);
}

export function updatePage(id: string, values: Partial<Omit<Page, "id">>, mergeKey?: string) {
  const { pages, activeId, commit } = state();
  commit(pages.map((page) => (page.id === id ? { ...page, ...values } : page)), activeId,
    mergeKey && `page:${id}:${mergeKey}`);
}
export const setPageSize = (id: string, size: { width?: number; height?: number }) =>
  updatePage(id, size, Object.keys(size).join());

// Object commands change a live canvas. The caller commits the canvas afterwards.
export function insertObject(canvas: Canvas, object: FabricObject, at?: { x: number; y: number }) {
  if (at) object.set({ left: at.x, top: at.y });
  object.setCoords();
  canvas.add(object);
  canvas.setActiveObject(object);
  canvas.requestRenderAll();
}

/** Copy the selection, keeping multiple selected layers as separate layers. */
export async function pasteObject(canvas: Canvas, source: FabricObject, offset: number, name: string) {
  const copy = await source.clone();
  const identities = (object: FabricObject): string[] =>
    [(object as DesignObject).id ?? "", ...(object instanceof Group ? object.getObjects().flatMap(identities) : [])];
  const before = identities(source);
  copy.set({ left: copy.left + offset, top: copy.top + offset });
  if (copy instanceof ActiveSelection) {
    copy.canvas = canvas;
    copy.forEachObject((object) => {
      named(object, (object as DesignObject).layerName || "Element", (object as DesignObject).brand);
      canvas.add(freshIds(object));
    });
    copy.setCoords();
  } else {
    canvas.add(freshIds(named(copy, name, (copy as DesignObject).brand)));
  }
  const after = identities(copy);
  await copyConnectors(canvas, new Map(before.map((id, index) => [id, after[index]])));
  canvas.setActiveObject(copy);
  canvas.requestRenderAll();
}

/** Move the selection. A whiteboard section takes along what is in it. */
export function nudge(canvas: Canvas, x: number, y: number) {
  const object = canvas.getActiveObject();
  if (!object || (object as DesignObject).connector) return false;
  shift([object, ...companions(canvas, [object, ...canvas.getActiveObjects()])], x, y);
  canvas.requestRenderAll();
  return true;
}

export function toggleGroup(canvas: Canvas) {
  const object = canvas.getActiveObject();
  if (object instanceof ActiveSelection) {
    const items = object.getObjects();
    canvas.discardActiveObject();
    canvas.remove(...items);
    const grouped = named(new Group(items), "Group");
    canvas.add(grouped);
    canvas.setActiveObject(grouped);
    return true;
  }
  if (object instanceof Group) {
    const items = object.removeAll();
    canvas.remove(object);
    canvas.add(...items);
    canvas.setActiveObject(new ActiveSelection(items, { canvas }));
    return true;
  }
  return false;
}
