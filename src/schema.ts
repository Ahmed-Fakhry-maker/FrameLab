// Project file formats. This module has no browser dependencies so that Node
// checks can exercise parsing and migration directly.
import { parseCv } from "./cv.ts";
import { parseDoc } from "./doc.ts";
import { linkAddress } from "./paper.ts";
import { parseSheet } from "./sheet.ts";

/** A board has no edges. Its width and height are only there for older versions. A document's or a CV's are its paper size. */
export type PageType = "artboard" | "slide" | "board" | "doc" | "sheet" | "cv";
/** Documents, spreadsheets, and CVs have their own contents instead of a canvas with layers. */
export const isFlat = ({ type }: { type: PageType }) => type === "doc" || type === "sheet" || type === "cv";
/** Pages that share the workspace and play as slides. */
export const isArtboard = ({ type }: { type: PageType }) => type === "artboard" || type === "slide";
export type PaletteRole = "primary" | "secondary" | "accent" | "background" | "text";
export type FontRole = "heading" | "body";
export const paletteRoles: PaletteRole[] = ["primary", "secondary", "accent", "background", "text"];
export const fontRoles: FontRole[] = ["heading", "body"];

/** Connects one object to a brand kit. `manual` lists properties the user styled by hand. */
export type BrandLink = {
  color?: PaletteRole;
  font?: FontRole;
  logo?: boolean;
  manual?: ("color" | "font" | "logo")[];
  /** The space reserved for a logo, kept so switching kits never shrinks it. */
  box?: { width: number; height: number };
};
export type HorizontalAnchor = "left" | "center" | "right";
export type VerticalAnchor = "top" | "middle" | "bottom";
/** Hints used by automatic resizing. Anything omitted is inferred from the object bounds. */
export type LayoutHints = {
  h?: HorizontalAnchor;
  v?: VerticalAnchor;
  minFont?: number;
  maxFont?: number;
  /** Image focal point as fractions of the original picture. */
  focal?: { x: number; y: number };
};
/** Photo edits from -100 to 100, where 0 or missing means unchanged. The original file is kept. */
export type PhotoAdjust = {
  exposure?: number; contrast?: number; saturation?: number; warmth?: number;
  /** From 0 to 100. */
  sharpness?: number;
};
/** The part of a picture that stays visible. Both files cover the whole original. */
export type PhotoCutout = {
  /** How visible each pixel is, as `asset:<id>`. */
  mask: string;
  /** Colors drawn over soft edges, so the removed background does not tint them. */
  edge?: string;
};
/** A repaired area, drawn over the original. Placed in pixels of the original. */
export type PhotoPatch = { src: string; x: number; y: number; width: number; height: number };
export const PATCH_LIMIT = 60;
/** How every line of a text layer is marked. */
export type ListKind = "bullet" | "number";
export type Transition = "none" | "fade" | "push" | "wipe" | "zoom";
export const transitions: Transition[] = ["none", "fade", "push", "wipe", "zoom"];
export type EntranceEffect = "appear" | "fade" | "rise" | "slide" | "grow" | "wipe";
export const entranceEffects: EntranceEffect[] = ["appear", "fade", "rise", "slide", "grow", "wipe"];
/** How a layer appears while presenting. Its saved position is where it ends up. */
export type Entrance = {
  effect: EntranceEffect;
  start: "click" | "with" | "after";
  /** Seconds to wait first. */
  delay?: number;
  seconds?: number;
  order?: number;
};
/** A video drawn in place of a picture layer while presenting. The picture is its first frame. */
export type LayerVideo = { src: string; name: string; loop?: boolean; muted?: boolean };
export type SlideAudio = {
  src: string; name: string; loop?: boolean;
  /** Continue on later slides until one has its own sound. */
  keep?: boolean;
};
export type SlideSettings = {
  transition?: Transition;
  /** Length of the transition in seconds. */
  seconds?: number;
  /** Move on by itself after this many seconds. */
  advance?: number;
  skip?: boolean;
  notes?: string;
  audio?: SlideAudio;
};
/** Text with a colored area behind it: a sticky note, or a section that holds other layers. */
export type Panel = { kind: "note" | "section"; /** The least height, for when the words need less. */ height: number };
/** A line that follows two other layers, wherever they go. */
export type ConnectorLink = { from: string; to: string; shape?: "straight"; ends?: "none" | "both" };
/** Draws this layer from a chart in a spreadsheet of the same project. */
export type ChartLink = { sheet: string; id: string };
/** Files with more layers than this on one artboard are refused. */
export const LAYER_LIMIT = 2000;
export const NOTES_LIMIT = 10_000;
export type ReviewFlag = {
  objectId: string;
  kind: "overflow" | "clipped" | "small-text" | "overlap";
  message: string;
};
export type PageMeta = {
  templateId?: string;
  /** The brand kit last applied to the whole artboard or part of it. */
  kitId?: string;
  /** The artboard this one was resized from. */
  sourceId?: string;
  background?: { color: PaletteRole; manual?: boolean };
  review?: ReviewFlag[];
  credits?: string[];
  /** False when layers below should stay put as text above them grows. */
  flow?: false;
  /** How this artboard behaves in a presentation. */
  slide?: SlideSettings;
};
export type Page = {
  id: string;
  name: string;
  type: PageType;
  /** Serialized Fabric canvas, or the contents of a document, spreadsheet, or CV. Images point at `asset:<id>`. */
  json: string | null;
  width: number;
  height: number;
  meta?: PageMeta;
};
export type Project = { version: 2; name: string; pages: Page[]; activeId: string };

export type BrandLogo = { assetId: string; name: string; width: number; height: number };
export type BrandKit = {
  id: string;
  name: string;
  colors: Record<PaletteRole, string>;
  fonts: Record<FontRole, string>;
  logos: BrandLogo[];
};

export type ProjectV1 = {
  version: 1;
  name: string;
  activeId: string;
  pages: {
    id: string; name: string; json: string | null; thumbnail?: string; width: number; height: number;
  }[];
};
/** A portable download: the project plus every file it depends on. */
export type Bundle = {
  project: Project;
  assets: Record<string, string>;
  brandKits: BrandKit[];
};

export type Layer = Record<string, unknown> & {
  type: string;
  id?: string;
  objects?: Layer[];
  src?: string;
  brand?: BrandLink;
  layout?: LayoutHints;
  adjust?: PhotoAdjust;
  cutout?: PhotoCutout;
  retouch?: PhotoPatch[];
  entrance?: Entrance;
  video?: LayerVideo;
  panel?: Panel;
  connector?: ConnectorLink;
  chart?: ChartLink;
  link?: string;
  list?: ListKind;
  listStart?: number;
};
export type CanvasJson = { objects: Layer[]; background?: unknown; version?: string };

export const ASSET = "asset:";
const supported = new Set([
  "rect", "circle", "textbox", "text", "i-text", "itext", "image", "polygon", "polyline",
  "ellipse", "line", "path", "group", "activeselection",
]);
const fail = (message: string): never => { throw new Error(message); };
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.includes(value as T) ? (value as T) : undefined;
const text = (value: unknown, limit: number) =>
  typeof value === "string" && value.length <= limit ? value : undefined;
const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
const fraction = (value: unknown) =>
  typeof value === "number" && value >= 0 && value <= 1 ? value : undefined;
const defined = <T extends object>(value: T): T | undefined => {
  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
};

export function walkLayers(layers: Layer[], visit: (layer: Layer, depth: number) => void, depth = 0) {
  for (const layer of layers) {
    visit(layer, depth);
    if (layer.objects) walkLayers(layer.objects, visit, depth + 1);
  }
}

export function parseBrandLink(value: unknown): BrandLink | undefined {
  if (!isObject(value)) return undefined;
  const manual = Array.isArray(value.manual)
    ? (["color", "font", "logo"] as const).filter((key) => (value.manual as unknown[]).includes(key))
    : [];
  const box = isObject(value.box) ? value.box : {};
  const width = positive(box.width), height = positive(box.height);
  return defined({
    color: oneOf(value.color, paletteRoles),
    font: oneOf(value.font, fontRoles),
    logo: value.logo === true ? true : undefined,
    manual: manual.length ? manual : undefined,
    box: width && height ? { width, height } : undefined,
  });
}
export function parseLayout(value: unknown): LayoutHints | undefined {
  if (!isObject(value)) return undefined;
  const focal = isObject(value.focal) ? value.focal : {};
  const x = fraction(focal.x), y = fraction(focal.y);
  return defined({
    h: oneOf(value.h, ["left", "center", "right"] as const),
    v: oneOf(value.v, ["top", "middle", "bottom"] as const),
    minFont: positive(value.minFont),
    maxFont: positive(value.maxFont),
    focal: x !== undefined && y !== undefined ? { x, y } : undefined,
  });
}
export function parseAdjust(value: unknown): PhotoAdjust | undefined {
  if (!isObject(value)) return undefined;
  const amount = (key: string, least = -100) => {
    const given = value[key];
    if (typeof given !== "number" || !Number.isFinite(given)) return undefined;
    return Math.round(Math.max(least, Math.min(100, given))) || undefined;
  };
  return defined({
    exposure: amount("exposure"), contrast: amount("contrast"), saturation: amount("saturation"),
    warmth: amount("warmth"), sharpness: amount("sharpness", 0),
  });
}
const reference = (value: unknown) =>
  typeof value === "string" && /^asset:[a-f0-9]{64}$/.test(value) ? value : undefined;
export function parseCutout(value: unknown): PhotoCutout | undefined {
  const mask = isObject(value) ? reference(value.mask) : undefined;
  if (!mask) return undefined;
  const edge = reference((value as PhotoCutout).edge);
  return edge ? { mask, edge } : { mask };
}
export function parseRetouch(value: unknown): PhotoPatch[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const patches = value.slice(0, PATCH_LIMIT).flatMap((patch): PhotoPatch[] => {
    if (!isObject(patch)) return [];
    const src = reference(patch.src), width = positive(patch.width), height = positive(patch.height);
    const { x, y } = patch;
    return src && width && height && Number.isFinite(x) && Number.isFinite(y)
      ? [{ src, x: x as number, y: y as number, width, height }] : [];
  });
  return patches.length ? patches : undefined;
}
const seconds = (value: unknown, least: number, most: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(least, Math.min(most, value)) : undefined;
const yes = (value: unknown) => value === true ? true : undefined;
export function parseEntrance(value: unknown): Entrance | undefined {
  if (!isObject(value)) return undefined;
  const effect = oneOf(value.effect, entranceEffects);
  return effect && defined({
    effect, start: oneOf(value.start, ["click", "with", "after"] as const) ?? "click",
    delay: seconds(value.delay, 0, 600), seconds: seconds(value.seconds, 0.1, 20),
    order: typeof value.order === "number" && Number.isFinite(value.order) ? value.order : undefined,
  }) as Entrance;
}
export function parseVideo(value: unknown): LayerVideo | undefined {
  const src = isObject(value) ? reference(value.src) : undefined;
  if (!src) return undefined;
  const { name, loop, muted } = value as LayerVideo;
  return defined({ src, name: text(name, 200) ?? "Video", loop: yes(loop), muted: yes(muted) });
}
export function parseSlide(value: unknown): SlideSettings | undefined {
  if (!isObject(value)) return undefined;
  const audio = isObject(value.audio) ? value.audio : {}, src = reference(audio.src);
  return defined({
    transition: oneOf(value.transition, transitions), seconds: seconds(value.seconds, 0.1, 5),
    advance: seconds(value.advance, 0.5, 3600), skip: yes(value.skip), notes: text(value.notes, NOTES_LIMIT) || undefined,
    audio: src ? defined({ src, name: text(audio.name, 200) ?? "Sound", loop: yes(audio.loop), keep: yes(audio.keep) }) : undefined,
  });
}
export function parsePanel(value: unknown): Panel | undefined {
  const kind = isObject(value) ? oneOf(value.kind, ["note", "section"] as const) : undefined;
  const height = kind && positive((value as Panel).height);
  return kind && height ? { kind, height } : undefined;
}
export function parseConnector(value: unknown): ConnectorLink | undefined {
  if (!isObject(value)) return undefined;
  const from = text(value.from, 100), to = text(value.to, 100);
  return from && to ? defined({ from, to, shape: oneOf(value.shape, ["straight"] as const), ends: oneOf(value.ends, ["none", "both"] as const) }) : undefined;
}
export function parseChartLink(value: unknown): ChartLink | undefined {
  if (!isObject(value)) return undefined;
  const sheet = text(value.sheet, 100), id = text(value.id, 100);
  return sheet && id ? { sheet, id } : undefined;
}
/** Keep only addresses that are safe to open: web, email, and phone. */
export const parseLink = (value: unknown) => {
  const link = text(value, 2000);
  return link && linkAddress(link) ? link : undefined;
};
export const parseList = (value: unknown) => oneOf(value, ["bullet", "number"] as const);
function parseMeta(value: unknown): PageMeta | undefined {
  if (!isObject(value)) return undefined;
  const background = isObject(value.background) ? value.background : {};
  const color = oneOf(background.color, paletteRoles);
  const review = Array.isArray(value.review)
    ? value.review.slice(0, 200).flatMap((flag): ReviewFlag[] => {
        const kind = isObject(flag)
          ? oneOf(flag.kind, ["overflow", "clipped", "small-text", "overlap"] as const) : undefined;
        const objectId = isObject(flag) ? text(flag.objectId, 100) : undefined;
        return kind && objectId
          ? [{ kind, objectId, message: text((flag as ReviewFlag).message, 300) ?? "Check this layer." }]
          : [];
      })
    : [];
  const credits = Array.isArray(value.credits)
    ? value.credits.filter((credit): credit is string => text(credit, 300) !== undefined).slice(0, 50) : [];
  return defined({
    templateId: text(value.templateId, 100),
    kitId: text(value.kitId, 100),
    sourceId: text(value.sourceId, 100),
    background: color ? { color, ...(background.manual === true ? { manual: true } : {}) } : undefined,
    review: review.length ? review : undefined,
    credits: credits.length ? credits : undefined,
    flow: value.flow === false ? false : undefined,
    slide: parseSlide(value.slide),
  });
}

function checkLayers(layers: unknown, depth = 0): asserts layers is Layer[] {
  if (!Array.isArray(layers) || layers.length > LAYER_LIMIT || depth > 12) fail("Invalid layers");
  for (const layer of layers as unknown[]) {
    if (!isObject(layer) || typeof layer.type !== "string" || !supported.has(layer.type.toLowerCase()))
      fail("Unsupported layer");
    const { objects } = layer as Layer;
    if (objects !== undefined) checkLayers(objects, depth + 1);
  }
}

/** Validate a canvas, give every object a unique stable ID, and clean feature metadata. */
export function normalizeCanvas(json: string, newId: () => string = () => crypto.randomUUID()) {
  const canvas = JSON.parse(json) as CanvasJson;
  if (!isObject(canvas)) fail("Invalid layers");
  checkLayers(canvas.objects);
  const seen = new Set<string>();
  let changed = false;
  walkLayers(canvas.objects, (layer) => {
    if (typeof layer.id !== "string" || !layer.id || seen.has(layer.id)) {
      layer.id = newId();
      changed = true;
    }
    seen.add(layer.id);
    for (const [key, parse] of [["brand", parseBrandLink], ["layout", parseLayout], ["adjust", parseAdjust], ["cutout", parseCutout], ["retouch", parseRetouch], ["entrance", parseEntrance], ["video", parseVideo], ["panel", parsePanel], ["connector", parseConnector], ["chart", parseChartLink], ["link", parseLink], ["list", parseList]] as const) {
      if (layer[key] === undefined) continue;
      const clean = parse(layer[key]);
      if (JSON.stringify(clean) === JSON.stringify(layer[key])) continue;
      if (clean) Object.assign(layer, { [key]: clean });
      else delete layer[key];
      changed = true;
    }
  });
  return { canvas, json: changed ? JSON.stringify(canvas) : json };
}

/** Give a canvas new object IDs, returning how old IDs map to new ones. */
export function refreshIds(json: string, newId: () => string = () => crypto.randomUUID()) {
  const canvas = JSON.parse(json) as CanvasJson;
  const ids = new Map<string, string>();
  walkLayers(canvas.objects, (layer) => {
    const id = newId();
    if (layer.id) ids.set(layer.id, id);
    layer.id = id;
  });
  walkLayers(canvas.objects, ({ connector }) => {
    if (connector) Object.assign(connector, { from: ids.get(connector.from) ?? connector.from, to: ids.get(connector.to) ?? connector.to });
  });
  return { json: JSON.stringify(canvas), ids };
}

function parsePages(candidate: Record<string, unknown>) {
  const { pages, name, activeId } = candidate;
  if (typeof name !== "string" || name.length > 100 || !Array.isArray(pages) ||
      !pages.length || pages.length > 50) fail("Invalid project");
  const ids = new Set<string>();
  const parsed = (pages as unknown[]).map((value) => {
    const page = value as Page;
    if (!isObject(value) || typeof page.id !== "string" || ids.has(page.id) ||
        typeof page.name !== "string" || page.name.length > 100 ||
        !Number.isFinite(page.width) || !Number.isFinite(page.height) ||
        page.width < 1 || page.height < 1 || page.width > 8000 || page.height > 8000 ||
        (page.json !== null && typeof page.json !== "string")) fail("Invalid artboard");
    ids.add(page.id);
    return page;
  });
  if (typeof activeId !== "string" || !ids.has(activeId)) fail("Invalid active artboard");
  return { name: name as string, activeId: activeId as string, pages: parsed };
}

/** Check the contents of a page according to its type, changing the text only when something was wrong. */
function checkJson(json: string, type: PageType) {
  if (!isFlat({ type })) return normalizeCanvas(json).json;
  const parse = type === "doc" ? parseDoc : type === "cv" ? parseCv : parseSheet;
  return JSON.stringify(parse(JSON.parse(json)));
}
export function parseProject(value: unknown): Project {
  if (!isObject(value) || value.version !== 2) fail("Invalid project");
  const { name, activeId, pages } = parsePages(value as Record<string, unknown>);
  return {
    version: 2, name, activeId,
    pages: pages.map((page) => {
      const meta = parseMeta(page.meta), type = oneOf(page.type, ["slide", "board", "doc", "sheet", "cv"] as const) ?? "artboard";
      return {
        id: page.id, name: page.name, type,
        width: page.width, height: page.height,
        json: page.json === null ? null : checkJson(page.json, type),
        ...(meta ? { meta } : {}),
      };
    }),
  };
}

export function parseProjectV1(value: unknown): ProjectV1 {
  if (!isObject(value) || value.version !== 1) fail("Invalid project");
  const parsed = parsePages(value as Record<string, unknown>);
  for (const page of parsed.pages) if (page.json !== null) normalizeCanvas(page.json);
  return { version: 1, ...parsed };
}

/** Upgrade a version 1 project, moving embedded media out through `store`. */
export async function migrateV1(
  value: unknown,
  store: (dataUrl: string) => Promise<string>,
): Promise<Project> {
  const source = parseProjectV1(value);
  const pages: Page[] = [];
  for (const page of source.pages) {
    let json = page.json;
    if (json !== null) {
      const { canvas } = normalizeCanvas(json);
      const media: Layer[] = [];
      walkLayers(canvas.objects, (layer) => {
        if (typeof layer.src === "string" && layer.src.startsWith("data:")) media.push(layer);
      });
      for (const layer of media) layer.src = ASSET + await store(layer.src!);
      json = JSON.stringify(canvas);
    }
    pages.push({ id: page.id, name: page.name, type: "artboard", width: page.width, height: page.height, json });
  }
  return parseProject({ version: 2, name: source.name, activeId: source.activeId, pages });
}

const assetPattern = /"asset:([a-f0-9]{64})"/g;
export const assetsIn = (json: string | null) =>
  json ? [...json.matchAll(assetPattern)].map((match) => match[1]) : [];
export const projectAssets = (pages: Page[]) => new Set(pages.flatMap((page) =>
  [...assetsIn(page.json), ...page.meta?.slide?.audio ? [page.meta.slide.audio.src.slice(ASSET.length)] : []]));

const color = /^#[0-9a-f]{6}$/i;
export function parseKit(value: unknown): BrandKit {
  if (!isObject(value) || !text(value.id, 100) || !text(value.name, 60)) fail("Invalid brand kit");
  const kit = value as BrandKit;
  if (!isObject(kit.colors) || paletteRoles.some((role) => !color.test(String(kit.colors[role]))))
    fail("Invalid brand colors");
  if (!isObject(kit.fonts) || fontRoles.some((role) => !text(kit.fonts[role], 80)?.trim()))
    fail("Invalid brand fonts");
  const logos = Array.isArray(kit.logos) ? kit.logos.slice(0, 12).filter((logo) =>
    isObject(logo) && /^[a-f0-9]{64}$/.test(String(logo.assetId)) &&
    !!positive(logo.width) && !!positive(logo.height)) : [];
  return {
    id: kit.id, name: kit.name,
    colors: Object.fromEntries(paletteRoles.map((role) => [role, kit.colors[role].toLowerCase()])) as BrandKit["colors"],
    fonts: { heading: kit.fonts.heading.trim(), body: kit.fonts.body.trim() },
    logos: logos.map(({ assetId, name, width, height }) => ({
      assetId, name: text(name, 100) ?? "Logo", width, height,
    })),
  };
}

const mediaData = /^data:(image|audio|video)\/[a-z0-9.+-]+(;[^,]*)?,/i;
/** Read a version 2 download. Version 1 files go through `migrateV1` instead. */
export function parseBundle(value: unknown): Bundle {
  const project = parseProject(value);
  const { assets, brandKits } = value as { assets?: unknown; brandKits?: unknown };
  const files: Record<string, string> = {};
  if (assets !== undefined) {
    if (!isObject(assets)) fail("Invalid project media");
    for (const [id, data] of Object.entries(assets as object)) {
      if (!/^[a-f0-9]{64}$/.test(id) || typeof data !== "string" || !mediaData.test(data))
        fail("Invalid project media");
      files[id] = data as string;
    }
  }
  return {
    project, assets: files,
    brandKits: Array.isArray(brandKits) ? brandKits.slice(0, 50).map(parseKit) : [],
  };
}
