import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, Textbox, FabricImage, ActiveSelection, Group, Line, Path } from "fabric";
import type { FabricObject } from "fabric";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Underline,
  ChevronDown,
  ChevronRight,
  Check,
  CheckCheck,
  CircleHelp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Files,
  FolderOpen,
  IdCard,
  Frame,
  GripVertical,
  Group as GroupIcon,
  Hand,
  Image,
  LayoutTemplate,
  Layers,
  Leaf,
  Link2,
  LockKeyhole,
  Maximize,
  Minus,
  MoreHorizontal,
  MousePointer2,
  PanelLeftClose,
  Plus,
  Redo2,
  Search,
  Settings2,
  Shapes,
  Square,
  StickyNote,
  Table2,
  Type,
  Undo2,
  UnlockKeyhole,
  Upload,
  X,
  Keyboard,
  Trash2,
  TriangleAlert,
  Scaling,
  RotateCw,
  Palette,
  Play,
  Grid2X2,
  Moon,
  Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { rememberBackup } from "./backup";
import { MyCvs } from "./MyCvs";
import { latestBackup } from "./assets";
import { CHART_FONT, CHART_SIZE } from "./chart";
import { chartLayer, drawChart, refreshCharts } from "./chartLayers";
import { readDoc, textOf, writeDoc, parseDoc } from "./doc";
import { CvEditor } from "./CvEditor";
import { DocEditor } from "./DocEditor";
import { SheetEditor } from "./SheetEditor";
import { readSheet, sheetFromCsv } from "./sheet";
import type { Chart } from "./sheet";
import { PdfDialog } from "./PdfDialog";
import { CvImportDialog } from "./CvImportDialog";
import { opening } from "./start";
import { t, uiLanguage } from "./i18n";
import { cvArtboards, firstPage, printPages } from "./print";
import { zip } from "./zip";
import { markManual, paint, replaceFonts } from "./brand";
import {
  addBlankPage, addBoard, addCv, addDoc, addSheet, discardPage, duplicatePage, insertObject, insertPages, movePage, nudge, pasteObject, PAGE_LIMIT, setPageSize,
  toggleGroup, updatePage,
  importCv,
} from "./commands";
import { defaultFonts, loadDesignImage, makeElement, named, palette } from "./editor";
import type { DesignObject } from "./editor";
import { ProjectFileError } from "./bundle";
import { bundleProject, legacyCopy, openOtherVersion, readProjectFile } from "./files";
import { bundledFonts, loadFont, loadFonts, missingFonts, systemFonts } from "./fonts";
import { paperOf, paperSizes } from "./paper";
import type { Paper } from "./paper";
import { canonical, exportPage, exportPdf, serialize, thumbnail, idle, withSurface } from "./render";
import type { HandoutLayout } from "./handout";
import type { ExportFormat } from "./render";
import type { Layer, ListKind, Page } from "./schema";
import { setThumbnail, useProject, useThumbnails } from "./store";
import { useTheme } from "./useTheme";
import { About } from "./About";
import { ArtboardCanvas, ArtboardPreview } from "./ArtboardCanvas";
import { BoardBar } from "./BoardBar";
import { BoardCanvas } from "./BoardCanvas";
import type { BoardMode, Pen } from "./BoardCanvas";
import { boardBounds, boardPage, sectionsIn } from "./board";
import { addPanel, BOARD_FONT, connect, routeConnectors, withoutConnectors } from "./boardLayers";
import { BrandDialog } from "./BrandDialog";
import { BrandPanel } from "./BrandPanel";
import type { BrandTarget } from "./BrandPanel";
import { CropDialog } from "./CropDialog";
import { CutoutDialog } from "./CutoutDialog";
import { EraseDialog } from "./EraseDialog";
import { addSound, addVideo, isVideo, MediaError } from "./media";
import { Pencil } from "./pencil";
import { Presenter } from "./Presenter";
import { SlidePanel } from "./SlidePanel";
import { SlideSorter } from "./SlideSorter";
import { playable, slideOf, withSlide } from "./slides";
import { NumberField } from "./Fields";
import { TextSettings } from "./TextSettings";
import { BlockPanel } from "./BlockPanel";
import { addBlock } from "./blocks";
import { PAGE_FULL, flows, reflow } from "./flow";
import { isBold as heavy, setList, styleLayer, styleOf } from "./text";
import { FontDialog } from "./FontDialog";
import { LayerSettings } from "./LayerSettings";
import { cropPhoto, renderPhoto } from "./photoRender";
import { isArtboard, isFlat, LAYER_LIMIT, parseAdjust } from "./schema";
import type { CanvasJson, PhotoAdjust } from "./schema";
import { coverImage } from "./resize";
import { ResizeDialog } from "./ResizeDialog";
import { ReviewList } from "./ReviewList";
import { TemplatePanel } from "./TemplatePanel";
import { iconLibrary, makeIcon } from "./icons";
import { dropPoint } from "./geometry";
import { TooltipButton } from "./TooltipButton";
import "./App.css";
import "./features.css";

type Tool = "select" | "hand" | "text" | "shapes" | "images" | "templates" | "brand";
type PdfPages = "one" | "same" | "all";
type Placement = { x: number; y: number; canvas: Canvas; pageId: string };
type Modal = "export" | "about" | "shortcuts" | "projects" | "preview" | "resize" | "brand" | "fonts" | "crop" | "cutout" | "erase" | "sort" | "replace" | "pdf" | "import" | null;
/** Artboards beyond this many stay on screen as pictures until they are selected. */
const LIVE_ARTBOARDS = 6;
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(
    () => window.matchMedia(query).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
/** Room for the whiteboard toolbar above a fitted board, in screen pixels. */
const BOARD_BAR = 64;
function fittedZoom(
  element: HTMLElement,
  width: number,
  height: number,
  max: number,
  reserved = 0,
) {
  const style = getComputedStyle(element);
  return Math.max(
    0.01,
    Math.min(
      max,
      (element.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)) /
        width,
      (element.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom) -
        reserved) /
        height,
    ),
  );
}
function IconButton({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
  className = "",
  expanded,
  controls,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  expanded?: boolean;
  controls?: string;
}) {
  return (
    <TooltipButton
      className={`icon-button ${active ? "active" : ""} ${className}`}
      title={label}
      aria-label={label}
      aria-pressed={active}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={17} />
    </TooltipButton>
  );
}
const panelOf = (object: FabricObject) => (object as DesignObject).panel;
/** Whether a layer is only a line: a straight one, a drawing, or a connector. */
const isOutline = (object: FabricObject) => object instanceof Line || (object instanceof Path && !object.fill);
/** Forget the stroke a finger started when a second finger joins to move the view. */
function dropStroke(canvas: Canvas) {
  if (canvas.freeDrawingBrush instanceof Pencil) canvas.freeDrawingBrush.drop();
}
/** Recolor a vector icon or group through the same rules a brand kit uses. */
function recolorGroup(group: Group, color: string) {
  const visit = (object: FabricObject) => {
    if (object instanceof Group) { object.getObjects().forEach(visit); return; }
    const layer = { type: object.type, fill: object.fill, stroke: object.stroke } as unknown as Layer;
    paint(layer, color);
    object.set({ fill: layer.fill as string, stroke: layer.stroke as string, dirty: true });
  };
  visit(group);
}
function Flower({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse
          key={i}
          cx="16"
          cy="7.5"
          rx="3.3"
          ry="7"
          transform={`rotate(${i * 45} 16 16)`}
        />
      ))}
      <circle cx="16" cy="16" r="4" />
    </svg>
  );
}
function App() {
  const { theme, toggleTheme } = useTheme();
  const project = useProject();
  const canvases = useRef(new Map<string, Canvas>());
  const canvas = useRef<Canvas | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const importing = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  /** Saves typing in a document or spreadsheet that has not reached the project yet. */
  const pending = useRef<(() => void) | null>(null);
  const clipboard = useRef<FabricObject | null>(null);
  const busyCanvases = useRef(new Set<Canvas>());
  const thumbnails = useThumbnails();
  const [recent, setRecent] = useState<string[]>([]);
  const [brandTarget, setBrandTarget] = useState<(BrandTarget & { selectedIds: string[] }) | null>(null);
  const [backup, setBackup] = useState<string | null>(null);
  const [recoveryHidden, setRecoveryHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [tab, setTab] = useState("assets");
  const [assetTab, setAssetTab] = useState("All");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<DesignObject | null>(null);
  const [objects, setObjects] = useState<DesignObject[]>([]);
  const [, redraw] = useState(0);
  const [zoom, setZoom] = useState(0.78);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [boardTool, setBoardTool] = useState<{ page: string; mode: BoardMode; from: string | null }>({ page: "", mode: "select", from: null });
  const [pen, setPen] = useState<Pen>({ color: "#26302b", width: 6 });
  const [exportSection, setExportSection] = useState<{ page: string; id: string } | null>(null);
  const [snap, setSnap] = useState(true);
  const [iconCategory, setIconCategory] = useState("All icons");
  const [menu, setMenu] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("PNG");
  const [exportScale, setExportScale] = useState("2");
  const [exporting, setExporting] = useState(false);
  const [pdfPages, setPdfPages] = useState<PdfPages | null>(null);
  const [pdfLayout, setPdfLayout] = useState<HandoutLayout | "full">("full");
  const [presenting, setPresenting] = useState<{ slides: Page[]; from: number } | null>(null);
  const [incoming, setIncoming] = useState<Awaited<ReturnType<typeof readProjectFile>> | null>(null);
  // A message from startup stays until it is dismissed.
  const [toast, setToast] = useState(() => useProject.getState().notice);
  const [inspectorTab, setInspectorTab] = useState("Design");
  const [rightOpen, setRightOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(false);
  const compact = useMediaQuery("(max-width: 899px)");
  const propertiesDrawer = useMediaQuery("(max-width: 1279px)");
  const assetDrawerOpen = compact && leftOpen;
  const propertiesDrawerOpen = propertiesDrawer && rightOpen;
  const activeDrawer = assetDrawerOpen
    ? "assets-panel"
    : propertiesDrawerOpen
      ? "properties-panel"
      : null;
  const [background, setBackgroundState] = useState("#f6f3e9");
  const [previewUrl, setPreviewUrl] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activePage =
    project.pages.find((p) => p.id === project.activeId) || project.pages[0];
  const board = activePage.type === "board";
  // Documents and spreadsheets bring their own tools instead of a canvas.
  const flat = isFlat(activePage);
  const boardMode = board && boardTool.page === activePage.id ? boardTool.mode : "select";
  const connectFrom = boardMode === "connect" ? boardTool.from : null;
  // Artboards share one workspace. A whiteboard has one to itself.
  const artboards = project.pages.filter(isArtboard);
  const boardLayout = artboards.map((page, index) => ({
    page, x: artboards.slice(0, index).reduce((x, p) => x + p.width + 80, 0), y: 0,
  }));
  const live = new Set(
    [project.activeId, ...recent, ...project.pages.map((page) => page.id)]
      .filter((id, index, ids) => ids.indexOf(id) === index && artboards.some((page) => page.id === id))
      .slice(0, LIVE_ARTBOARDS),
  );
  const [keptFonts, setKeptFonts] = useState<string[]>([]);
  const lostFonts = useMemo(
    () => missingFonts(project.pages).filter((font) => !keptFonts.includes(font)), [project.pages, keptFonts]);
  const fontsKey = lostFonts.join("|");
  const [fontsDismissed, setFontsDismissed] = useState("");
  const [openModal, setOpenModal] = useState<Modal>(() => (opening.importing ? "import" : null));
  // Unavailable fonts ask for a decision once, whenever no other dialog is open.
  const modal: Modal = openModal ?? (fontsKey && fontsKey !== fontsDismissed ? "fonts" : null);
  const setModal = useCallback((next: Modal) => {
    if (!next) setFontsDismissed(fontsKey);
    // A passing message would cover the dialog's buttons. Startup messages stay.
    else if (toastTimer.current) setToast("");
    setOpenModal(next);
  }, [fontsKey]);
  const keepFonts = (fonts: string[]) => setKeptFonts((kept) => [...kept, ...fonts]);
  const boardWidth = artboards.reduce((width, p) => width + p.width + 80, -80);
  const focusBoard = useCallback((id: string, scale: number) => {
    const all = useProject.getState().pages, page = all.find((item) => item.id === id), pages = all.filter(isArtboard);
    if (page?.type === "board") {
      const box = boardBounds(page);
      setPan(box ? { x: -(box.left + box.width / 2) * scale, y: -(box.top + box.height / 2) * scale + BOARD_BAR / 2 } : { x: 0, y: 0 });
      return;
    }
    let x = 0;
    for (const page of pages) {
      if (page.id === id) {
        setPan({ x: -(x + page.width / 2 - pages[0].width / 2) * scale,
          y: -(page.height / 2 - pages[0].height / 2) * scale });
        break;
      }
      x += page.width + 80;
    }
  }, []);
  const fitBoard = useCallback((id: string) => {
    const el = workspace.current, page = useProject.getState().pages.find((item) => item.id === id);
    if (!el || !page) return;
    const box = boardBounds(page), scale = box ? fittedZoom(el, box.width, box.height, 1, BOARD_BAR) : 1;
    setZoom(scale);
    focusBoard(id, scale);
  }, [focusBoard]);
  const boardId = board ? activePage.id : "";
  useEffect(() => {
    if (!modal && !activeDrawer) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = modal
      ? document.querySelector<HTMLElement>('.modal[role="dialog"]')
      : document.getElementById(activeDrawer!);
    const controls = () =>
      [
        ...(dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]',
        ) || []),
      ].filter((item) => item.getClientRects().length > 0);
    controls()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (modal) setModal(null);
        else {
          setLeftOpen(false);
          setRightOpen(false);
        }
        return;
      }
      if (event.key !== "Tab") return;
      const items = controls();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap, true);
    return () => {
      document.removeEventListener("keydown", trap, true);
      if (previous?.isConnected && previous !== document.body) previous.focus();
      // A dialog opened from the project menu outlives the menu, so go back to the menu's button,
      // unless what the dialog did has put focus somewhere already.
      else if (modal && (!document.activeElement || document.activeElement === document.body)) document.querySelector<HTMLElement>('[aria-controls="project-menu"]')?.focus();
    };
  }, [modal, activeDrawer, setModal]);
  useEffect(() => {
    const breakpoints = [
      window.matchMedia("(max-width: 899px)"),
      window.matchMedia("(max-width: 1279px)"),
    ];
    const close = () => {
      setLeftOpen(false);
      setRightOpen(false);
    };
    breakpoints.forEach((media) => media.addEventListener("change", close));
    return () =>
      breakpoints.forEach((media) =>
        media.removeEventListener("change", close),
      );
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (
        !(event.target as HTMLElement).closest(
          '.project-menu, [aria-label="Project menu"]',
        )
      )
        setMenu(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(false);
        document
          .querySelector<HTMLButtonElement>('[aria-label="Project menu"]')
          ?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  useEffect(() => {
    const el = workspace.current;
    if (!el || !ready) return;
    let opened = false;
    const resize = new ResizeObserver(() => {
      if (boardId) {
        // A board opens showing everything on it. After that it stays where it was left.
        if (!opened) fitBoard(boardId);
        opened = true;
        return;
      }
      const scale = fittedZoom(el, activePage.width, activePage.height, 0.9);
      setZoom(scale);
      focusBoard(useProject.getState().activeId, scale);
    });
    resize.observe(el);
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) event.preventDefault();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      resize.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, [ready, boardId, flat, activePage.width, activePage.height, focusBoard, fitBoard]);
  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    // Longer messages stay long enough to read.
    toastTimer.current = setTimeout(() => setToast(""), Math.max(3200, text.length * 60));
  }, []);
  const sync = useCallback(() => {
    const c = canvas.current;
    if (!c) {
      setObjects([]);
      setSelection(null);
      return;
    }
    setObjects([...c.getObjects()] as DesignObject[]);
    setSelection((c.getActiveObject() as DesignObject) || null);
    setBackgroundState(String(c.backgroundColor || "#f6f3e9"));
    redraw((n) => n + 1);
  }, []);
  const commitCanvas = useCallback((id: string, c: Canvas, mergeKey?: string, changes?: Partial<Page>) => {
    const s = useProject.getState();
    const page = s.pages.find((p) => p.id === id);
    // A canvas that is still loading holds an older state, never an edit.
    if (!page || canvases.current.get(id) !== c || busyCanvases.current.has(c)) return;
    if (page.type === "board") routeConnectors(c, true);
    const extra = c.getObjects().slice(LAYER_LIMIT);
    if (extra.length) {
      // A file with more layers than this would not open again.
      c.discardActiveObject();
      c.remove(...extra);
      notify(`One artboard can hold ${LAYER_LIMIT.toLocaleString("en")} layers. Continue on another one.`);
    }
    const json = serialize(c);
    const untouchedBlank = page.json === null && !c.getObjects().length && c.backgroundColor === "#f6f3e9";
    if ((json !== page.json && !untouchedBlank) || changes)
      s.commit(s.pages.map((p) => p.id === id ? { ...p, ...changes, json } : p), undefined, mergeKey);
    if (canvas.current === c) sync();
  }, [sync, notify]);
  const commit = useCallback((mergeKey?: string, changes?: Partial<Page>) => {
    pending.current?.();
    const s = useProject.getState();
    const c = canvases.current.get(s.activeId);
    if (c) commitCanvas(s.activeId, c, mergeKey, changes);
  }, [commitCanvas]);
  const changeFlat = useCallback((id: string, json: string, mergeKey?: string) => {
    const s = useProject.getState(), page = s.pages.find((item) => item.id === id);
    if (!page || page.json === json) return;
    const next = { ...page, json }, pages = s.pages.map((item) => item === page ? next : item);
    // Charts on other pages change together with their numbers, as one step to undo.
    s.commit(page.type === "sheet" ? refreshCharts(pages, next) : pages, undefined, mergeKey && `${mergeKey}:${id}`);
  }, []);
  const travel = useCallback((direction: number) => { pending.current?.(); useProject.getState().travel(direction); }, []);
  const markBusy = useCallback((c: Canvas, value: boolean) => {
    if (value) busyCanvases.current.add(c);
    else busyCanvases.current.delete(c);
  }, []);
  const activateCanvas = useCallback((id: string, c: Canvas) => {
    if (canvas.current !== c) {
      canvas.current?.discardActiveObject();
      canvas.current?.requestRenderAll();
    }
    canvas.current = c;
    if (useProject.getState().activeId !== id) useProject.getState().navigate(id);
    setRecent((ids) => ids[0] === id ? ids : [id, ...ids.filter((other) => other !== id)].slice(0, LIVE_ARTBOARDS));
    setReady(true);
    sync();
  }, [sync]);
  const registerCanvas = useCallback((id: string, c: Canvas | null) => {
    if (c) canvases.current.set(id, c);
    else {
      if (canvas.current === canvases.current.get(id)) canvas.current = null;
      canvases.current.delete(id);
    }
  }, []);
  useEffect(() => {
    const c = canvases.current.get(activePage.id);
    if (c && canvas.current !== c) activateCanvas(activePage.id, c);
    if (!c && canvas.current) {
      // The selected artboard is still opening. Nothing may edit the previous one meanwhile.
      canvas.current.discardActiveObject();
      canvas.current.requestRenderAll();
      canvas.current = null;
      sync();
    }
  }, [activePage.id, activateCanvas, sync]);
  // Keep artboard pictures current after edits, undo, templates, and brand changes.
  useEffect(() => {
    const stale = project.pages.filter((page) => {
      const saved = useThumbnails.getState()[page.id];
      return !saved || saved.json !== page.json || saved.width !== page.width || saved.height !== page.height;
    });
    if (!stale.length) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const page of stale) {
        await idle();
        if (cancelled) return;
        try { setThumbnail(page, await withSurface(await firstPage(page), thumbnail)); }
        catch { /* The artboard itself reports anything it cannot open. */ }
      }
    // Laying out a long document again for every few letters would slow typing down.
    }, stale.some(isFlat) ? 900 : 120);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [project.pages]);
  // Hiding the warning covers one failure. A later one has to be seen again.
  if (recoveryHidden && project.savedLocally) setRecoveryHidden(false);
  useEffect(() => {
    if (menu) void latestBackup().then((saved) => setBackup(saved?.raw ?? legacyCopy()));
  }, [menu]);

  /** Change layers one at a time, letting documents make room for text that grows. */
  const makeRoom = (c: Canvas, targets: FabricObject[], change: (target: DesignObject) => void) => {
    // Layers in a multiple selection are placed relative to it, so let go of them while others move.
    const together = c.getActiveObject() instanceof ActiveSelection && flows(activePage) &&
      targets.some((target) => target instanceof Textbox);
    const selected = c.getActiveObjects();
    if (together) c.discardActiveObject();
    let full = false;
    for (const target of together ? [...targets].sort((a, b) => a.top - b.top) : targets) {
      const before = target.getScaledHeight();
      change(target as DesignObject);
      target.setCoords();
      if (flows(activePage)) full = reflow(c, target, activePage, before) || full;
    }
    if (together) c.setActiveObject(new ActiveSelection(selected, { canvas: c }));
    if (full) notify(PAGE_FULL);
  };
  const toggleStyle = useRef<(key: "fontWeight" | "fontStyle" | "underline") => void>(() => {});
  const patch = (values: Record<string, unknown>) => {
    const c = canvas.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    const geometry = ["left", "top", "angle", "scaleX", "scaleY"].some((key) => key in values);
    const words = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "underline", "textAlign", "lineHeight", "charSpacing"].some((key) => key in values);
    const targets = obj instanceof ActiveSelection && !geometry
      ? obj.getObjects().filter((item) => !words || item instanceof Textbox) : [obj];
    const change = (target: DesignObject) => {
      if (typeof values.fill === "string") {
        if ((target as FabricObject) instanceof Group) recolorGroup(target as unknown as Group, values.fill);
        target.brand = markManual(target.brand, "color");
      }
      if ("fontFamily" in values) target.brand = markManual(target.brand, "font");
      // Lines and drawings have no inside to fill, so their color is their stroke.
      const outline = typeof values.fill === "string" && isOutline(target);
      styleLayer(target, outline ? { ...values, fill: target.fill, stroke: values.fill } : values);
    };
    if (geometry) targets.forEach((target) => { change(target as DesignObject); target.setCoords(); });
    else makeRoom(c, targets, change);
    obj.set("dirty", true);
    // Keep typing where you were after styling a word.
    if (obj instanceof Textbox && obj.isEditing && Object.keys(values).some((key) => ["fontWeight", "fontStyle", "underline"].includes(key))) obj.hiddenTextarea?.focus();
    c.requestRenderAll();
    commit(`${Object.keys(values).join()}:${(targets as DesignObject[]).map((item) => item.id).join()}`);
  };
  const changeList = (list: ListKind | undefined) => {
    const c = canvas.current;
    if (!c) return;
    const targets = c.getActiveObjects().filter((item) => item instanceof Textbox);
    makeRoom(c, targets, (target) => setList(target as unknown as Textbox, list));
    c.requestRenderAll();
    commit();
  };
  const insertBlock = async (id: string) => {
    const c = canvas.current;
    if (!c) return;
    const { id: pageId, width, height } = activePage;
    try {
      const added = await addBlock(c, id, { width, height });
      if (canvases.current.get(pageId) !== c) return;
      if (!added) { notify("There is no room left in this column. Shorten some text, or add another page with +."); return; }
      c.setActiveObject(added.length > 1 ? new ActiveSelection(added, { canvas: c }) : added[0]);
      c.requestRenderAll();
      setTool("select");
      setLeftOpen(false);
      commitCanvas(pageId, c);
    } catch { notify("This block could not be added. Please try again."); }
  };
  /** New things on a whiteboard appear in the part that is on screen. */
  const spot = useCallback(() => {
    const c = canvas.current, { pages, activeId } = useProject.getState();
    if (!c || pages.find((page) => page.id === activeId)?.type !== "board") return undefined;
    const { x, y } = c.getVpCenter();
    return { x: x - 120, y: y - 60 };
  }, []);
  const add = useCallback(
    (kind: string, placement?: Placement) => {
      const c = placement?.canvas || canvas.current;
      if (!c) return;
      insertObject(c, makeElement(kind), placement ?? spot());
      setTool("select");
      setLeftOpen(false);
      commitCanvas(placement?.pageId || useProject.getState().activeId, c);
    },
    [commitCanvas, spot],
  );
  const addText = useCallback(
    async (kind = "heading", placement?: Placement) => {
      const c = placement?.canvas || canvas.current;
      const pageId = placement?.pageId || useProject.getState().activeId;
      const page = useProject.getState().pages.find(({ id }) => id === pageId);
      if (!c) return;
      const fonts = defaultFonts();
      if (page && paperOf(page)) {
        // Included fonts can go inside a PDF, which keeps document text sharp.
        Object.assign(fonts, { heading: "Lora", body: "DM Sans" });
        await loadFonts(Object.values(fonts));
        if (canvases.current.get(pageId) !== c) return;
      }
      const obj = named(
        new Textbox(
          kind === "heading"
            ? "Your next big idea"
            : kind === "subheading"
              ? "A little inspiration goes a long way."
              : "Add a little more to your story.",
          {
            left: 65,
            top: 180,
            width: 410,
            fontSize: kind === "heading" ? 48 : kind === "subheading" ? 25 : 16,
            fontFamily: fonts[kind === "heading" ? "heading" : "body"],
            fill: "#294836",
            lineHeight: 1.1,
          },
        ),
        kind === "heading"
          ? "Heading"
          : kind === "subheading"
            ? "Subheading"
            : "Body text",
      );
      insertObject(c, obj, placement ?? spot());
      setTool("select");
      setLeftOpen(false);
      commitCanvas(pageId, c);
    },
    [commitCanvas, spot],
  );
  const addImage = async (source: Blob | string, placement?: Placement) => {
    try {
      const c = placement?.canvas || canvas.current;
      const pageId = placement?.pageId || useProject.getState().activeId;
      if (!c) return;
      const img = await loadDesignImage(source);
      if (canvases.current.get(pageId) !== c) return;
      img.scaleToWidth(330);
      insertObject(c, named(img, "Image"), placement ?? spot() ?? { x: 100, y: 230 });
      setTool("select");
      setLeftOpen(false);
      commitCanvas(pageId, c);
      notify("Image added to your canvas");
    } catch {
      notify("This image could not be opened. Try another file.");
    }
  };
  const replaceImage = async (file: File) => {
    const c = canvas.current;
    const image = c?.getActiveObject();
    if (!c || !(image instanceof FabricImage)) return;
    try {
      const next = await loadDesignImage(file);
      if (canvas.current !== c) return;
      const frame = { left: image.left, top: image.top, width: image.getScaledWidth(), height: image.getScaledHeight() };
      const logo = (image as DesignObject).brand?.logo;
      // Swap only the picture, so its place, effects, and links stay the same.
      image.setElement(next.getElement() as HTMLImageElement);
      const size = image.getOriginalSize();
      image.set({ cropX: 0, cropY: 0, width: size.width, height: size.height });
      // The cutout and repairs were made for the old picture.
      Object.assign(image, { cutout: undefined, retouch: undefined, video: undefined });
      if (logo) {
        const scale = Math.min(frame.width / size.width, frame.height / size.height);
        image.set({ scaleX: scale, scaleY: scale,
          left: frame.left + (frame.width - size.width * scale) / 2, top: frame.top + (frame.height - size.height * scale) / 2 });
        (image as DesignObject).brand = markManual({ ...(image as DesignObject).brand, box: undefined }, "logo");
      } else {
        coverImage(image, frame);
        // The old picture's focal point says nothing about the new one.
        const { focal: _, ...layout } = (image as DesignObject).layout ?? {};
        (image as DesignObject).layout = Object.keys(layout).length ? layout : undefined;
      }
      await renderPhoto(image);
      if (canvas.current !== c) return;
      image.set("dirty", true);
      image.setCoords();
      c.requestRenderAll();
      commit();
      notify("Image replaced");
    } catch { notify("This image could not be opened. Try another file."); }
  };
  const settlePhoto = useRef<ReturnType<typeof setTimeout> | null>(null);
  const adjustPhoto = (adjust: PhotoAdjust, key?: string) => {
    const image = canvas.current?.getActiveObject();
    if (!(image instanceof FabricImage)) return;
    (image as DesignObject).adjust = parseAdjust(adjust);
    if (settlePhoto.current) clearTimeout(settlePhoto.current);
    const failed = () => notify("This picture is too large to edit in this browser.");
    // Follow the slider with a small preview, then sharpen it once the slider rests.
    renderPhoto(image, key ? "draft" : "preview").catch(failed);
    if (key) settlePhoto.current = setTimeout(() => void renderPhoto(image).catch(failed), 180);
    commit(key && `adjust-${key}:${(image as DesignObject).id}`);
  };
  const editPhoto = (change: Pick<DesignObject, "cutout" | "retouch">, message: string) => {
    const image = canvas.current?.getActiveObject();
    if (!(image instanceof FabricImage)) return;
    Object.assign(image, change);
    renderPhoto(image).catch(() => notify("This picture is too large to edit in this browser."));
    commit();
    notify(message);
  };
  const addIcon = async (id: string, placement?: Placement) => {
    const c = placement?.canvas || canvas.current;
    const pageId = placement?.pageId || useProject.getState().activeId;
    if (!c) return;
    try {
      const obj = await makeIcon(id);
      if (canvases.current.get(pageId) !== c) return;
      insertObject(c, obj, placement ?? spot());
      setTool("select");
      setLeftOpen(false);
      commitCanvas(pageId, c);
    } catch { notify("This icon could not be inserted. Please try again."); }
  };
  const remove = useCallback(() => {
    const c = canvas.current;
    if (!c || !c.getActiveObjects().length) return;
    c.remove(...c.getActiveObjects());
    c.discardActiveObject();
    commit();
  }, [commit]);
  const duplicate = useCallback(async () => {
    const c = canvas.current;
    const obj = c?.getActiveObject();
    if (!c || !obj) return;
    await pasteObject(c, obj, 18, `${(obj as DesignObject).layerName || "Element"} copy`);
    commit();
  }, [commit]);
  const group = () => {
    const c = canvas.current;
    if (!c) return;
    if (toggleGroup(c)) commit();
    else notify("Select multiple layers with Shift, then group them");
  };
  const fit = useCallback(() => {
    const el = workspace.current;
    if (!el) return;
    if (boardId) { fitBoard(boardId); return; }
    const scale = fittedZoom(el, activePage.width, activePage.height, 1);
    setZoom(scale);
    focusBoard(activePage.id, scale);
  }, [activePage.id, activePage.width, activePage.height, focusBoard, boardId, fitBoard]);
  const fitAll = () => {
    const el = workspace.current;
    if (!el) return;
    const width = boardWidth;
    const height = Math.max(...artboards.map((p) => p.height));
    const scale = fittedZoom(el, width, height, 1);
    setZoom(scale);
    setPan({ x: -(width / 2 - artboards[0].width / 2) * scale,
      y: -(height / 2 - artboards[0].height / 2) * scale });
  };
  const changeZoom = (next: number, origin?: { x: number; y: number }) => {
    const scale = Math.max(0.01, Math.min(2.5, next));
    const ratio = scale / zoom;
    const scene = workspace.current?.querySelector(board ? ".board" : ".canvas-scene")?.getBoundingClientRect();
    setPan((p) => origin && scene
      ? { x: p.x + (origin.x - scene.left - scene.width / 2 - (board ? p.x : 0)) * (1 - ratio),
          y: p.y + (origin.y - scene.top - scene.height / 2 - (board ? p.y : 0)) * (1 - ratio) }
      : { x: p.x * ratio, y: p.y * ratio });
    setZoom(scale);
  };
  const saveFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    // Browsers can ask before saving several files, so keep the address until that is answered.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const openCvs = () => { commit(); setModal("projects"); };
  const downloadProject = async () => {
    commit();
    try {
      const { files, missing } = await bundleProject();
      const name = useProject.getState().name || "Untitled project";
      files.forEach((file, index) =>
        saveFile(file, `${name}${files.length > 1 ? ` (${index + 1} of ${files.length})` : ""}.framelab`));
      const done = files.length > 1
        ? `This project is too large for one file, so its artboards were saved in ${files.length} files. Keep all of them.`
        : "Project downloaded";
      rememberBackup(useProject.getState().pages);
      notify(missing
        ? `${done}${files.length > 1 ? "" : "."} ${missing} image${missing === 1 ? " is" : "s are"} no longer in this browser and could not be included.`
        : done);
    } catch (error) {
      notify(error instanceof ProjectFileError ? error.message : "The project could not be downloaded. Please try again.");
      return;
    }
    setMenu(false);
  };
  const downloadBackup = () => {
    if (backup) saveFile(new Blob([backup], { type: "application/json" }), "framelab-backup.framelab");
    setMenu(false);
  };
  /** Add a note or a section where the person is looking. A mouse user can start typing at once. */
  const addToBoard = async (kind: "note" | "section") => {
    const c = canvas.current;
    if (!c) return;
    await loadFont(BOARD_FONT);
    if (canvas.current !== c) return;
    const panel = addPanel(c, kind);
    setTool("select");
    setBoardTool({ page: activePage.id, mode: "select", from: null });
    commit();
    if (matchMedia("(pointer: coarse)").matches) return;
    panel.enterEditing();
    panel.selectAll();
    c.requestRenderAll();
  };
  const setBoardMode = (mode: BoardMode, from: string | null = null) => {
    if (mode !== "select") { canvas.current?.discardActiveObject(); canvas.current?.requestRenderAll(); sync(); setTool("select"); }
    setBoardTool({ page: activePage.id, mode, from });
  };
  /** Connect two selected layers, or ask for the ones that are missing. */
  const startConnecting = () => {
    const c = canvas.current;
    if (!c) return;
    if (boardMode === "connect") { setBoardMode("select"); return; }
    const chosen = withoutConnectors(c.getActiveObjects()) as DesignObject[];
    if (chosen.length !== 2) { setBoardMode("connect", chosen.length === 1 ? chosen[0].id : null); return; }
    connect(c, chosen[0].id!, chosen[1].id!);
    c.requestRenderAll();
    commit();
  };
  const boardKeys = useRef<Record<string, () => void>>({});
  useEffect(() => {
    boardKeys.current = board ? {
      n: () => void addToBoard("note"), s: () => void addToBoard("section"), c: startConnecting,
      d: () => setBoardMode(boardMode === "draw" ? "select" : "draw"),
      ...(boardMode !== "select" ? { Escape: () => setBoardMode("select") } : {}),
    } : {};
  });
  const changeLayers = (layers: DesignObject[], change: (layer: DesignObject) => void) => {
    layers.forEach((layer) => { change(layer); layer.set("dirty", true); });
    canvas.current?.requestRenderAll();
    commit();
  };
  const boardSections = board && modal === "export" ? sectionsIn(activePage) : [];
  const sectionToExport = boardSections.find(({ id }) =>
    id === (exportSection?.page === activePage.id ? exportSection.id : selection?.id))?.id;
  const sameSize = flat ? [] : artboards.filter((page) => page.width === activePage.width && page.height === activePage.height);
  // The pages of a printed document belong together, unless someone chooses otherwise.
  const wanted: PdfPages = pdfPages ?? (!flat && paperOf(activePage) ? "same" : "one");
  const pdfChoice: PdfPages = wanted !== "same" ? wanted
    : sameSize.length < 2 ? "one" : sameSize.length === project.pages.length ? "all" : "same";
  const chosenPages = pdfChoice === "all" ? project.pages : pdfChoice === "same" ? sameSize : [activePage];
  /** Play the artboards as slides, starting at `id` or at the next one that is not skipped. */
  const present = (id?: string) => {
    const c = canvas.current;
    // Leaving a text box saves it, and the selection should not show on the way back.
    c?.discardActiveObject();
    c?.requestRenderAll();
    commit();
    const { pages } = useProject.getState(), slides = playable(pages);
    if (!pages.some(isArtboard)) { notify("Only artboards are slides. Add one to present."); return; }
    if (!slides.length) { notify("Every slide is skipped. Turn off “Skip when presenting” on one of them."); return; }
    const start = Math.max(0, pages.findIndex((page) => page.id === id));
    const from = slides.findIndex((slide) => pages.indexOf(slide) >= start);
    setMenu(false);
    setModal(null);
    setToast("");
    setPresenting({ slides, from: Math.max(0, from) });
  };
  const closePresenter = useCallback(() => setPresenting(null), []);
  const presentNow = useRef(present);
  useEffect(() => { presentNow.current = present; });
  const changeSlide = (page: Page, change: Parameters<typeof withSlide>[1], key?: string) =>
    updatePage(page.id, { meta: withSlide(page, change) }, key && `slide-${key}`);
  const mediaProblem = (error: unknown) => notify(error instanceof MediaError ? error.message : "This file could not be added. Try another one.");
  const addVideoLayer = async (file: File, placement?: Placement) => {
    const c = placement?.canvas ?? canvas.current, pageId = placement?.pageId ?? activePage.id;
    const page = project.pages.find(({ id }) => id === pageId);
    if (!c || !page) return;
    notify("Opening the video…");
    try {
      const { still, video } = await addVideo(file), layer = await loadDesignImage(still);
      if (canvases.current.get(pageId) !== c) return;
      const scale = Math.min(page.width * 0.6 / layer.width, page.height * 0.6 / layer.height);
      layer.set({ scaleX: scale, scaleY: scale });
      Object.assign(layer, { video });
      insertObject(c, named(layer, "Video"), placement ?? spot() ?? { x: (page.width - layer.width * scale) / 2, y: (page.height - layer.height * scale) / 2 });
      commitCanvas(pageId, c);
      notify("Video added. It plays while presenting.");
    } catch (error) { mediaProblem(error); }
  };
  const addSlideSound = async (file: File) => {
    const { id } = activePage;
    try {
      const sound = await addSound(file), page = useProject.getState().pages.find((item) => item.id === id);
      if (page) changeSlide(page, { audio: { ...slideOf(page).audio, ...sound } });
      notify("Sound added. It plays while presenting.");
    } catch (error) { mediaProblem(error); }
  };
  const exportDesign = async () => {
    commit();
    const s = useProject.getState();
    const page = s.pages.find((p) => p.id === s.activeId);
    if (!page) return;
    setExporting(true);
    const drawn = async (item: Page) => board && item.id === page.id ? [boardPage(item, sectionToExport)] : printPages(item);
    try {
      const slug = (text: string) => text.toLowerCase().replace(/[\s/\\]+/g, "-");
      const pages = format === "PDF" ? chosenPages : [page];
      const sheets = [];
      // A document can have many pages of its own.
      for (const { id } of pages) sheets.push(...await drawn(s.pages.find((item) => item.id === id) ?? page));
      const title = `${slug(s.name)}${pages.length > 1 ? "" : `-${slug(flat ? page.name : sheets[0].name)}`}`;
      if (format === "PDF" && pages.length === 1 && page.type === "cv") {
        const { blob, name } = await (await import("./cvFiles")).cvFile(page, "cv", undefined, "pdf");
        saveFile(blob, name);
      } else if (format === "PDF") saveFile(await exportPdf(sheets, Number(exportScale), s.name, flat || pdfLayout === "full" ? undefined : pdfLayout), `${title}.pdf`);
      else {
        const files: Blob[] = [];
        // Browsers cannot draw pictures much over 16,000 pixels, which a large whiteboard reaches.
        for (const sheet of sheets) files.push(await exportPage(sheet, format, board ? Math.min(Number(exportScale), 16_000 / Math.max(sheet.width, sheet.height)) : Number(exportScale)));
        const ending = format.toLowerCase();
        if (files.length === 1) saveFile(files[0], `${title}.${ending}`);
        else saveFile(zip(await Promise.all(files.map(async (file, index) => ({ name: `${title}-${index + 1}.${ending}`, data: new Uint8Array(await file.arrayBuffer()) })))), `${title}.zip`);
      }
      setModal(null);
      notify(`${format} exported successfully`);
    } catch {
      notify("Export failed. Please try a smaller export size.");
    } finally {
      setExporting(false);
    }
  };
  const showPage = (id: string | undefined, message: string) => {
    if (!id) return;
    setTool("select");
    setLeftOpen(false);
    focusBoard(id, zoom);
    notify(message);
  };
  const tryCommand = async (run: () => Promise<void> | void) => {
    commit();
    try { await run(); }
    catch (error) { notify(error instanceof Error ? error.message : "That did not work. Please try again."); }
  };
  const newPage = (size?: Paper) => tryCommand(async () => showPage(await addBlankPage(size), "New artboard created"));
  const newBoard = () => tryCommand(async () => {
    await addBoard();
    setTool("select");
    setLeftOpen(false);
    notify("New whiteboard. Add a note with N.");
  });
  const pageKind = board ? "Whiteboard" : activePage.type === "doc" ? "Document" : activePage.type === "sheet" ? "Spreadsheet" : activePage.type === "cv" ? "CV" : "Artboard";
  /** Delete a page from the bar of pages, whichever one is open. */
  const deleteTab = (page: Page) => tryCommand(() => {
    const kinds: Record<Page["type"], string> = { cv: "CV", artboard: "Artboard", slide: "Slide", board: "Whiteboard", doc: "Document", sheet: "Spreadsheet" };
    discardPage(page.id);
    const { activeId } = useProject.getState();
    focusBoard(activeId, zoom);
    notify(`${page.name || kinds[page.type]} deleted. Undo brings it back.`);
    // The button that had the keyboard's focus is gone, so it moves to the page that is open now.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(".page-tab.selected .page-open")?.focus());
  });
  const startCv = () => tryCommand(() => {
    addCv();
    notify("New CV. Start with your name.");
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-field="name"]')?.focus());
  });
  /** Copies a CV's pages to artboards, where every layer can be moved. */
  const customizeCv = () => tryCommand(async () => {
    const page = useProject.getState().pages.find(({ id }) => id === activePage.id);
    if (!page) return;
    insertPages(await cvArtboards(page), page.id);
    notify("This is a separate copy. Your CV and its form are still on the page before it.");
  });
  const startDoc = () => tryCommand(() => { addDoc(); notify("New document. Start typing."); });
  const startSheet = () => tryCommand(() => { addSheet(); notify("New spreadsheet. Choose a cell and type."); });
  const openCsv = (file: File) => tryCommand(async () => {
    if (file.size > 20 * 1024 * 1024) throw new Error("This file is too large. Choose a CSV file under 20 MB.");
    const bytes = await file.arrayBuffer();
    let text: string;
    // Older programs save CSV files in another encoding than UTF-8.
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = new TextDecoder("windows-1252").decode(bytes); }
    if (text.includes("\0")) throw new Error("This file is not a CSV file. Save it as CSV first.");
    const { sheet, dropped } = sheetFromCsv(text);
    if (!sheet.rows.length) throw new Error("This file has no cells in it.");
    addSheet(sheet, file.name.replace(/\.[a-z]+$/i, "") || "Spreadsheet");
    notify(`${sheet.rows.length.toLocaleString("en")} rows opened in a new spreadsheet.${dropped ? ` ${dropped.toLocaleString("en")} more did not fit.` : ""}`);
  });
  const openPdfFile = (file: File) => { commit(); setPdfFile(file); setModal("pdf"); };
  /** Put a chart on another page. It keeps following its spreadsheet. */
  const placeChart = (chart: Chart, target: string) => tryCommand(async () => {
    await loadFont(CHART_FONT);
    const s = useProject.getState(), source = s.pages.find(({ id }) => id === activePage.id), page = s.pages.find(({ id }) => id === target);
    if (!source || !page) return;
    const shapes = drawChart(readSheet(source.json), chart), link = { sheet: source.id, id: chart.id };
    let json: string;
    if (page.type === "doc") {
      const doc = readDoc(page.json), last = doc.blocks.length - 1, at = textOf(doc.blocks[last]) ? last + 1 : last;
      const block = { id: crypto.randomUUID(), kind: "chart", sheet: link.sheet, chart: link.id, ...CHART_SIZE, shapes };
      json = writeDoc(parseDoc({ ...doc, blocks: [...doc.blocks.slice(0, at), block, ...doc.blocks.slice(at)] }));
    } else {
      const canvasJson: CanvasJson = page.json ? JSON.parse(page.json) : { objects: [], background: "#f6f3e9" }, box = page.type === "board" ? boardBounds(page) : null;
      const scale = box || page.type === "board" ? 1 : Math.min(1.5, page.width * 0.84 / CHART_SIZE.width, page.height * 0.84 / CHART_SIZE.height);
      const layer = chartLayer(shapes, chart.title || "Chart", link, box ? { left: box.left, top: box.top + box.height + 40, scaleX: scale, scaleY: scale }
        : { left: (page.width - CHART_SIZE.width * scale) / 2, top: (page.height - CHART_SIZE.height * scale) / 2, scaleX: scale, scaleY: scale });
      json = await canonical({ ...page, json: JSON.stringify({ ...canvasJson, objects: [...canvasJson.objects, layer] }) });
    }
    s.commit(s.pages.map((item) => item.id === target ? { ...item, json } : item), target);
    notify("Chart added. It follows the numbers in its spreadsheet.");
  });
  const openExport = () => { commit(); if (flat) setFormat("PDF"); setModal("export"); };
  const copyPage = () => tryCommand(async () =>
    showPage(await duplicatePage(useProject.getState().activeId), `${pageKind} duplicated`));
  const deletePage = () => tryCommand(() => {
    // The last page makes way for an empty CV, so a project is never empty.
    discardPage(useProject.getState().activeId);
    focusBoard(useProject.getState().activeId, zoom);
    notify(`${pageKind} deleted. Undo brings it back.`);
  });
  const pickTemplate = (build: () => Promise<Page>) => tryCommand(async () =>
    showPage(insertPages([await build()]), "Template added. Make it yours."));
  const addResized = (pages: Page[]) => {
    const id = insertPages(pages, useProject.getState().activeId);
    setModal(null);
    const review = pages.filter((page) => page.meta?.review?.length).length;
    showPage(id, review
      ? `${pages.length} resized. ${review} need${review === 1 ? "s" : ""} a quick review.`
      : `${pages.length} resized ${pages.length === 1 ? "copy" : "copies"} added`);
  };
  const replacePages = (changed: Page[]) => {
    const s = useProject.getState();
    s.commit(s.pages.map((page) => changed.find((next) => next.id === page.id) ?? page));
  };
  const selectLayer = (id: string) => {
    const c = canvas.current;
    const object = c?.getObjects().find((item) => (item as DesignObject).id === id);
    if (!c || !object) return;
    c.setActiveObject(object);
    c.requestRenderAll();
    sync();
  };
  useEffect(() => {
    const key = async (e: KeyboardEvent) => {
      if (modal) {
        if (e.key === "Escape") setModal(null);
        return;
      }
      if (activeDrawer) return;
      if (flat) {
        const field = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]"), letter = e.key.toLowerCase();
        if (!(e.ctrlKey || e.metaKey) || (field && letter !== "s")) return;
        if (letter === "z" || letter === "y") { e.preventDefault(); travel(letter === "y" || e.shiftKey ? 1 : -1); }
        else if (letter === "s") { e.preventDefault(); commit(); notify("All changes saved to this browser"); }
        return;
      }
      const target = e.target as HTMLElement;
      const typing = canvas.current?.getActiveObject();
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && typing instanceof Textbox && target === typing.hiddenTextarea) {
        const style = ({ b: "fontWeight", i: "fontStyle", u: "underline" } as const)[e.key.toLowerCase()];
        if (style) {
          e.preventDefault();
          toggleStyle.current(style);
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setTab("assets");
        setAssetTab("All");
        setLeftOpen(true);
        setRightOpen(false);
        setTimeout(
          () =>
            document
              .querySelector<HTMLInputElement>('[aria-label="Search assets"]')
              ?.focus(),
          0,
        );
        return;
      }
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable ||
        (canvas.current?.getActiveObject() as Textbox)?.isEditing
      )
        return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        useProject.getState().travel(e.shiftKey ? 1 : -1);
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        useProject.getState().travel(1);
      } else if (mod && e.key === "Enter") {
        e.preventDefault();
        presentNow.current(useProject.getState().activeId);
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        void duplicate();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        commit();
        notify("All changes saved to this browser");
      } else if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        const c = canvas.current;
        if (c) {
          c.setActiveObject(new ActiveSelection(withoutConnectors(c.getObjects()), { canvas: c }));
          sync();
        }
      } else if (mod && e.key.toLowerCase() === "c") {
        const obj = canvas.current?.getActiveObject();
        if (obj) clipboard.current = await obj.clone();
      } else if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        const c = canvas.current;
        if (c) {
          await pasteObject(c, clipboard.current, 20, "Pasted element");
          commit();
        }
      } else if (!mod && boardKeys.current[e.key]) {
        e.preventDefault();
        boardKeys.current[e.key]();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      } else if (e.key === "Escape") {
        canvas.current?.discardActiveObject();
        canvas.current?.requestRenderAll();
        setModal(null);
        setMenu(false);
        setLeftOpen(false);
        setRightOpen(false);
        sync();
      } else if (e.key === "v") { setTool("select"); boardKeys.current.Escape?.(); }
      else if (e.key === "h" || e.code === "Space") {
        e.preventDefault();
        setTool("hand");
      } else if (e.key === "t") void addText();
      else if (e.key === "i") {
        setTool("images");
        setTab("assets");
        setAssetTab("Photos");
        setLeftOpen(true);
        setRightOpen(false);
      } else if (e.key === "r") add("rectangle");
      else if (e.key === "o") add("circle");
      else if (e.key === "?") setModal("shortcuts");
      else if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        const obj = canvas.current?.getActiveObject();
        if (obj) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const [x, y] = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
          if (nudge(canvas.current!, x, y))
            commit(`nudge:${(obj as DesignObject).id}`);
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [
    commit,
    duplicate,
    notify,
    remove,
    sync,
    add,
    addText,
    modal,
    setModal,
    activeDrawer,
    flat,
    travel,
  ]);
  const setBackground = (color: string) => {
    if (!canvas.current) return;
    canvas.current.backgroundColor = color;
    const linked = activePage.meta?.background;
    commit("background", linked ? { meta: { ...activePage.meta, background: { ...linked, manual: true } } } : undefined);
  };
  const changeTool = (value: Tool) => {
    setTool(value);
    setBoardTool({ page: activePage.id, mode: "select", from: null });
    setLeftOpen(
      value !== "select" && value !== "hand" && !(tool === value && leftOpen),
    );
    setRightOpen(false);
    if (value === "text") {
      setTab("assets");
      setAssetTab("Text");
    }
    if (value === "shapes") {
      setTab("assets");
      setAssetTab("Shapes");
    }
    if (value === "images") {
      setTab("assets");
      setAssetTab("Photos");
    }
    if (value === "templates" || value === "brand") setTab(value);
  };
  const inputProject = async (file: File) => {
    try {
      setIncoming(await readProjectFile(file));
      setModal("replace");
    } catch (error) {
      notify(error instanceof ProjectFileError ? error.message : "Choose a valid FrameLab project file");
    }
  };
  const openIncoming = async () => {
    if (!incoming) return;
    commit();
    try {
      await incoming.open();
      notify(useProject.getState().notice || "Project opened");
    } catch { notify("This project could not be opened. Your current project has not changed."); }
    setIncoming(null);
    setModal(null);
  };
  // Whiteboards have no slide settings.
  const shownTab = board && inspectorTab === "Slide" ? "Design" : inspectorTab;
  const isText = selection instanceof Textbox;
  /** The text whose settings are shown. With several layers selected, changes reach all of their text. */
  const textLayer = isText ? selection : (selection as FabricObject | null) instanceof ActiveSelection
    ? (selection as unknown as ActiveSelection).getObjects().find((item) => item instanceof Textbox) : undefined;
  const isBold = !!textLayer && heavy(styleOf(textLayer, "fontWeight"));
  const isItalic = !!textLayer && styleOf(textLayer, "fontStyle") === "italic";
  const isUnderlined = !!textLayer && !!styleOf(textLayer, "underline");
  const switchStyle = (key: "fontWeight" | "fontStyle" | "underline") => patch(
    key === "fontWeight" ? { fontWeight: isBold ? "normal" : "bold" }
      : key === "fontStyle" ? { fontStyle: isItalic ? "normal" : "italic" } : { underline: !isUnderlined });
  useEffect(() => { toggleStyle.current = switchStyle; });
  const paint = (selection as FabricObject | null) && isOutline(selection!) ? selection?.stroke
    : isText ? styleOf(selection, "fill") : selection?.fill;
  const fill = typeof paint === "string" ? paint : "#294836";
  const shapeItems = [
    ["rectangle", "Square"],
    ["circle", "Circle"],
    ["rounded", "Rounded"],
    ["triangle", "Triangle"],
    ["star", "Starburst"],
    ["arch", "Arch"],
    ["line", "Line"],
    ["heart", "Heart"],
  ];
  const filteredShapes = shapeItems.filter(([kind, label]) =>
    `${kind} ${label}`.toLowerCase().includes(query.toLowerCase()),
  );
  /** Names used by several layers, such as "Job title" in a CV, which need their words beside them. */
  const sharedNames = new Set(objects.map((item) => item.layerName ?? "").filter((name, index, all) => all.indexOf(name) !== index));
  const filteredIcons = iconLibrary.filter((entry) =>
    (iconCategory === "All icons" || entry.category === iconCategory) &&
    `${entry.name} ${entry.category} ${entry.tags}`.toLowerCase().includes(query.toLowerCase()),
  );
  const flatProps = {
    pages: project.pages, pendingRef: pending, notify, onTravel: travel, onExport: openExport, onCopy: () => void copyPage(), onDelete: () => void deletePage(),
    canUndo: project.history.index > 0, canRedo: project.history.index < project.history.entries.length - 1,
    onChange: (json: string, key?: string) => changeFlat(activePage.id, json, key),
    onPage: (change: Partial<Page>, key?: string) => updatePage(activePage.id, change, key),
  };
  const dragStart = useRef({ x: 0, y: 0, px: 0, py: 0, active: false });
  const touchPoints = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number; x: number; y: number } | null>(null);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#editor">
        Skip to editor
      </a>
      <header className="app-header" inert={!!activeDrawer || !!modal}>
        <a className="brand" href="/?home" onClick={() => commit()} aria-label="FrameLab home page">
          <span className="brand-symbol">
            <Flower size={27} />
          </span>
          <span>
            frame<span className="brand-light">lab</span>
            <span className="brand-dot">.</span>
          </span>
        </a>
        <div className="header-divider" />
        <button type="button" className="outline-button cvs-button" onClick={openCvs}>
          <Files size={15} />
          <span>My CVs</span>
        </button>
        <div className="project-title">
          <input
            aria-label="Project name"
            maxLength={100}
            value={project.name}
            onChange={(e) => project.rename(e.target.value)}
            // In characters, so the name still fits where touch screens show it larger.
            style={{ width: `max(100px, ${project.name.length + 1}ch)` }}
          />
          <button
            aria-label="Project menu"
            aria-expanded={menu}
            aria-controls="project-menu"
            onClick={() => setMenu(!menu)}
          >
            <ChevronDown size={14} />
          </button>
        </div>
        <div className="header-utilities">
          <div
            className={`header-save ${project.savedLocally ? "" : "storage-warning"}`}
            title={
              project.savedLocally
                ? "All changes saved in this browser"
                : "Not saved in this browser. Download your project."
            }
            role="status"
            aria-label={project.savedLocally ? "All changes saved in this browser" : "Not saved in this browser. Download your project."}
          >
            <CheckCheck size={16} />
            <span>
              {project.savedLocally
                ? "All changes saved"
                : "Not saved · Download project"}
            </span>
          </div>
          <IconButton
            icon={theme === "dark" ? Sun : Moon}
            label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            onClick={toggleTheme}
            className="theme-toggle"
          />
        </div>
        <div className="header-actions">
          <button
            className="outline-button preview-button"
            aria-label="Preview design"
            onClick={() => {
              if (flat) {
                commit();
                void firstPage(useProject.getState().pages.find(({ id }) => id === activePage.id)!)
                  .then((page) => withSurface(page, (surface) => surface.toDataURL({ format: "png", multiplier: 1 })))
                  .then((url) => { setPreviewUrl(url); setModal("preview"); }, () => notify("This page could not be previewed."));
                return;
              }
              const c = canvas.current;
              if (!c) return;
              c.discardActiveObject();
              c.renderAll();
              if (board) {
                commit();
                const page = boardPage(useProject.getState().pages.find(({ id }) => id === activePage.id)!);
                void withSurface(page, (surface) => surface.toDataURL({ format: "png", multiplier: Math.min(1, 2400 / Math.max(page.width, page.height)) }))
                  .then((url) => { setPreviewUrl(url); setModal("preview"); }, () => notify("This whiteboard could not be previewed."));
                sync();
                return;
              }
              setPreviewUrl(
                c.toDataURL({ format: "png", multiplier: 1 / c.getZoom() }),
              );
              sync();
              setModal("preview");
            }}
          >
            <Eye size={15} />
            <span>Preview</span>
          </button>
          {activePage.type !== "cv" && <button className="outline-button present-button" aria-label="Present from the first slide" onClick={() => present()}>
            <Play size={15} />
            <span>Present</span>
          </button>}
          <button className="primary-button" onClick={openExport}>
            <ArrowUpFromLine size={15} />
            <span>Export</span>
            <ChevronDown size={13} />
          </button>
        </div>
        {menu && (
          <div className="project-menu" id="project-menu">
            <button onClick={() => { openCvs(); setMenu(false); }}>
              <Files size={15} />
              My CVs
            </button>
            <button onClick={() => { setMenu(false); void startCv(); }}>
              <IdCard size={15} />
              New CV
            </button>
            <button onClick={() => { commit(); setModal("import"); setMenu(false); }}>
              <FileUp size={15} />
              Import a CV
            </button>
            <button onClick={() => void downloadProject()}>
              <Download size={15} />
              Download project
            </button>
            <button
              onClick={() => {
                importing.current?.click();
                setMenu(false);
              }}
            >
              <Upload size={15} />
              Open project
            </button>
            {backup && (
              <button onClick={downloadBackup}>
                <Download size={15} />
                Download backup
              </button>
            )}
            <button
              onClick={() => {
                setModal("shortcuts");
                setMenu(false);
              }}
            >
              <Keyboard size={15} />
              Keyboard shortcuts
            </button>
            <button onClick={() => { setModal("about"); setMenu(false); }}>
              <CircleHelp size={15} />
              About FrameLab
            </button>
            <button onClick={toggleTheme}>
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              Switch to {theme === "dark" ? "light" : "dark"} theme
            </button>
            <details className="more-tools" open={activePage.type !== "cv"}>
              <summary><Shapes size={15} />More tools<ChevronDown size={14} /></summary>
              <button onClick={() => { setMenu(false); void newPage(); }}>
                <Frame size={15} />
                New poster or design
              </button>
              <button onClick={() => { setMenu(false); void newBoard(); }}>
                <StickyNote size={15} />
                New whiteboard
              </button>
              <button onClick={() => { setMenu(false); void startDoc(); }}>
                <FileText size={15} />
                New document
              </button>
              <button onClick={() => { setMenu(false); void startSheet(); }}>
                <Table2 size={15} />
                New spreadsheet
              </button>
              <button onClick={() => { setMenu(false); pdfInput.current?.click(); }}>
                <FileUp size={15} />
                Import a PDF or CSV
              </button>
              <button onClick={() => present()}>
                <Play size={15} />
                Present
              </button>
              <button onClick={() => { setModal("sort"); setMenu(false); }}>
                <Grid2X2 size={15} />
                Sort slides
              </button>
            </details>
          </div>
        )}
      </header>
      {project.conflict && (
        <div className="recovery-banner" role="alert">
          <TriangleAlert size={17} />
          <p><strong>This project was changed in another tab.</strong> Saving is paused here until you choose which version to keep.</p>
          <button className="small-button primary" onClick={() => void openOtherVersion()
            .then(() => notify("Opened the version from the other tab"))
            .catch(() => notify("The other version could not be opened. This one is still here."))}>Open other version</button>
          <button className="small-button" onClick={() => { project.setConflict(false); notify("Kept the version in this tab"); }}>Keep this version</button>
        </div>
      )}
      {!project.savedLocally && !project.conflict && !recoveryHidden && (
        <div className="recovery-banner" role="alert">
          <TriangleAlert size={17} />
          <p><strong>This browser could not save your latest changes.</strong> Download the project to keep them.</p>
          <button className="small-button primary" onClick={() => void downloadProject()}>Download project</button>
          <button className="small-button" onClick={() => void project.retrySave().then((saved) =>
            notify(saved ? "Saved in this browser" : "Still not enough space. Download your project to keep it."))}>Try again</button>
          <button className="icon-button" aria-label="Hide this message" onClick={() => setRecoveryHidden(true)}><X size={16} /></button>
        </div>
      )}
      <div className="editor-body" inert={!!modal}>
        {!flat && <nav
          className="tool-rail"
          aria-label="Editor tools"
          inert={!!activeDrawer}
        >
          <div className="rail-main">
            {(
              [
                {
                  id: "select",
                  icon: MousePointer2,
                  label: "Select",
                  key: "V",
                },
                { id: "hand", icon: Hand, label: "Hand", key: "H" },
                { id: "text", icon: Type, label: "Text", key: "T" },
                { id: "shapes", icon: Shapes, label: "Shapes", key: "R" },
                { id: "images", icon: Image, label: "Images", key: "I" },
                {
                  id: "templates",
                  icon: LayoutTemplate,
                  label: "Templates",
                  key: "",
                },
                { id: "brand", icon: Palette, label: "Brand", key: "" },
              ] as const
            ).map((item) => (
              <TooltipButton
                key={item.id}
                className={`rail-item ${tool === item.id ? "selected" : ""}`}
                title={`${item.label}${item.key ? ` (${item.key})` : ""}`}
                aria-label={item.label}
                aria-pressed={tool === item.id}
                aria-expanded={
                  item.id !== "select" && item.id !== "hand"
                    ? assetDrawerOpen && tool === item.id
                    : undefined
                }
                aria-controls={
                  item.id !== "select" && item.id !== "hand"
                    ? "assets-panel"
                    : undefined
                }
                onClick={() => changeTool(item.id)}
              >
                <item.icon size={21} />
                <span>{item.label}</span>
              </TooltipButton>
            ))}
          </div>
          <div className="rail-bottom">
            <IconButton
              icon={Keyboard}
              label="Keyboard shortcuts (?)"
              onClick={() => setModal("shortcuts")}
            />
            <IconButton
              icon={CircleHelp}
              label="About FrameLab"
              onClick={() => setModal("about")}
            />
          </div>
        </nav>}
        {activeDrawer && (
          <button
            className="drawer-backdrop"
            aria-label="Close panel"
            tabIndex={-1}
            onClick={() => {
              setLeftOpen(false);
              setRightOpen(false);
            }}
          />
        )}
        {!flat && <aside
          id="assets-panel"
          className={`asset-panel ${assetDrawerOpen ? "mobile-open" : ""}`}
          role={assetDrawerOpen ? "dialog" : undefined}
          aria-modal={assetDrawerOpen || undefined}
          aria-label="Assets and layers"
          inert={!assetDrawerOpen && (compact || !!activeDrawer)}
        >
          <div className="panel-tabs">
            <button
              className={
                tab !== "layers" ? "selected" : ""
              }
              onClick={() => setTab("assets")}
            >
              Assets
            </button>
            <button
              className={tab === "layers" ? "selected" : ""}
              onClick={() => setTab("layers")}
            >
              Layers <span>{objects.length}</span>
            </button>
            <IconButton
              icon={compact ? X : PanelLeftClose}
              label={
                compact ? "Close assets and layers" : "Toggle layers and assets"
              }
              onClick={() => {
                if (compact) setLeftOpen(false);
                else setTab(tab === "layers" ? "assets" : "layers");
              }}
            />
          </div>
          {tab === "layers" ? (
            <div className="layers-panel">
              <div className="section-heading">
                <h2>Artboard layers</h2>
                <IconButton
                  icon={GroupIcon}
                  label="Group selected layers"
                  onClick={group}
                />
              </div>
              <p className="panel-note">
                Shift + click to select multiple layers
              </p>
              <div className="layer-list">
                {[...objects].reverse().map((o) => (
                  <div
                    key={o.id}
                    className={`layer-row ${selection === o ? "selected" : ""}`}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("layer", o.id || "")
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const c = canvas.current;
                      const target = objects.find(
                        (item) => item.id === e.dataTransfer.getData("layer"),
                      );
                      if (c && target) {
                        c.moveObjectTo(target, objects.indexOf(o));
                        commit();
                      }
                    }}
                  >
                    <button
                      className="layer-select"
                      onClick={(e) => {
                        const c = canvas.current;
                        if (!c) return;
                        if (e.shiftKey && c.getActiveObject()) {
                          const current = c.getActiveObjects();
                          c.discardActiveObject();
                          c.setActiveObject(
                            new ActiveSelection([...new Set([...current, o])], {
                              canvas: c,
                            }),
                          );
                        } else c.setActiveObject(o);
                        c.renderAll();
                        sync();
                      }}
                    >
                      <GripVertical size={12} />
                      {o instanceof Textbox ? (
                        <Type size={14} />
                      ) : o instanceof FabricImage ? (
                        <Image size={14} />
                      ) : o instanceof Group ? (
                        <GroupIcon size={14} />
                      ) : (
                        <Square size={14} />
                      )}
                      <span>{o.layerName || o.type}
                        {o instanceof Textbox && sharedNames.has((o as DesignObject).layerName ?? "") &&
                          <span className="layer-words">: {o.text.slice(0, 40).replace(/\s+/g, " ")}</span>}
                      </span>
                    </button>
                    <IconButton
                      icon={o.visible ? Eye : EyeOff}
                      label={o.visible ? "Hide layer" : "Show layer"}
                      onClick={() => {
                        o.set("visible", !o.visible);
                        canvas.current?.renderAll();
                        commit();
                      }}
                    />
                    <IconButton
                      icon={o.lockMovementX ? LockKeyhole : UnlockKeyhole}
                      label="Toggle layer lock"
                      onClick={() => {
                        const locked = !o.lockMovementX;
                        o.set({
                          lockMovementX: locked,
                          lockMovementY: locked,
                          lockScalingX: locked,
                          lockScalingY: locked,
                          lockRotation: locked,
                        });
                        commit();
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {tab !== "brand" && <div className="asset-search">
                <Search size={15} />
                <input
                  placeholder={tab === "templates" ? "Search templates" : "Search your inspiration"}
                  aria-label={tab === "templates" ? "Search templates" : "Search assets"}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd>⌘ K</kbd>
              </div>}
              {tab === "assets" && <div className="asset-categories">
                {["All", "Shapes", "Text", "Photos", "Icons"].map((t) => (
                  <button
                    key={t}
                    className={assetTab === t ? "selected" : ""}
                    onClick={() => setAssetTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>}
              <div className="asset-scroll">
                {tab === "brand" ? (
                  <BrandPanel notify={notify} onApply={(target) => {
                    commit();
                    const selected = (canvas.current?.getActiveObjects() ?? []) as DesignObject[];
                    setBrandTarget({ ...target, selectedIds: selected.flatMap((item) => item.id ?? []) });
                    setLeftOpen(false);
                    setModal("brand");
                  }} />
                ) : tab === "templates" ? (
                  <TemplatePanel query={query} onPick={pickTemplate} onBlank={(size) => void newPage(size)} />
                ) : (
                  <>
                    {(assetTab === "All" || assetTab === "Shapes") && (
                      <section className="asset-section">
                        <div className="section-heading">
                          <h2>Simple shapes</h2>
                          <button
                            onClick={() =>
                              setAssetTab(
                                assetTab === "Shapes" ? "All" : "Shapes",
                              )
                            }
                          >
                            {assetTab === "Shapes" ? "Show all" : "See all"}
                            <ChevronRight size={12} />
                          </button>
                        </div>
                        <div className="shape-grid">
                          {filteredShapes.map(([kind, label]) => (
                            <TooltipButton
                              key={kind}
                              title={`Add ${label.toLowerCase()}`}
                              aria-label={`Add ${label.toLowerCase()}`}
                              draggable
                              onDragStart={(e) =>
                                e.dataTransfer.setData("shape", kind)
                              }
                              onClick={() => add(kind)}
                            >
                              <span className={`shape shape-${kind}`} />
                            </TooltipButton>
                          ))}
                        </div>
                        {!filteredShapes.length && (
                          <p className="panel-note">
                            No matching shapes. Try “circle” or “star”.
                          </p>
                        )}
                      </section>
                    )}
                    {(assetTab === "All" || assetTab === "Icons") && (
                      <section className="asset-section icon-library">
                        <div className="section-heading"><h2>Icon library</h2><span>{iconLibrary.length} icons</span></div>
                        <label className="icon-category-label">Category
                          <select aria-label="Icon category" value={iconCategory} onChange={(e) => setIconCategory(e.target.value)}>
                            {["All icons", "Career", "Nature", "Symbols", "Arrows", "Interface", "Media"].map((category) => <option key={category}>{category}</option>)}
                          </select>
                        </label>
                        <div className="icon-grid">
                          {filteredIcons.map(({ id, name, icon: Icon }) =>
                            <TooltipButton key={id} title={`Add ${name.toLowerCase()} icon`} aria-label={`Add ${name.toLowerCase()} icon`}
                              draggable onDragStart={(e) => e.dataTransfer.setData("icon", id)} onClick={() => void addIcon(id)}>
                              <Icon size={25} strokeWidth={1.5} /><span>{name}</span>
                            </TooltipButton>)}
                        </div>
                        {!filteredIcons.length &&
                          <p className="panel-note">No matching icons. Try another search or category.</p>}
                      </section>
                    )}
                    {(assetTab === "All" || assetTab === "Text") && (
                      <section className="asset-section text-section">
                        <div className="section-heading">
                          <h2>Typography</h2>
                          <Type size={14} />
                        </div>
                        <button
                          className="text-asset heading-asset"
                          draggable onDragStart={(e) => e.dataTransfer.setData("text-kind", "heading")}
                          onClick={() => void addText()}
                        >
                          Add a heading<span>H1</span>
                        </button>
                        <button
                          className="text-asset subheading-asset"
                          draggable onDragStart={(e) => e.dataTransfer.setData("text-kind", "subheading")}
                          onClick={() => void addText("subheading")}
                        >
                          Add a subheading<span>H2</span>
                        </button>
                        <button
                          className="text-asset body-asset"
                          draggable onDragStart={(e) => e.dataTransfer.setData("text-kind", "body")}
                          onClick={() => void addText("body")}
                        >
                          Add a little body text<span>Body</span>
                        </button>
                      </section>
                    )}
                    {(assetTab === "Text" || (assetTab === "All" && !!paperOf(activePage))) &&
                      <BlockPanel query={query} onAdd={insertBlock} />}
                    {(assetTab === "All" || assetTab === "Photos") && (
                      <section className="asset-section">
                        <div className="section-heading">
                          <h2>Photos</h2>
                          <button onClick={() => imageInput.current?.click()}>
                            Upload
                            <ArrowUpFromLine size={12} />
                          </button>
                        </div>
                        <div className="photo-grid">
                          <TooltipButton
                            title="Add botanical photograph"
                            onClick={() =>
                              void addImage("/images/botanical.jpg")
                            }
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData(
                                "image",
                                "/images/botanical.jpg",
                              )
                            }
                          >
                            <img
                              src="/images/botanical.jpg"
                              alt="Fresh green rubber plant leaves"
                            />
                          </TooltipButton>
                          <TooltipButton
                            title="Add gardening photograph"
                            draggable onDragStart={(e) => e.dataTransfer.setData("image", "/images/garden.jpg")}
                            onClick={() => void addImage("/images/garden.jpg")}
                          >
                            <img
                              className="photo-detail"
                              src="/images/garden.jpg"
                              alt="Garden tools and fresh potting soil"
                            />
                          </TooltipButton>
                        </div>
                        <button
                          className="upload-button"
                          onClick={() => imageInput.current?.click()}
                        >
                          <Upload size={14} />
                          Upload an image<span>↑</span>
                        </button>
                      </section>
                    )}
                    {(assetTab === "All" || assetTab === "Shapes") && (
                      <section className="asset-section palette-section">
                        <div className="section-heading">
                          <h2>Document colors</h2>
                          <Palette size={14} />
                        </div>
                        <div className="palette-grid">
                          {palette.map((color) => (
                            <TooltipButton
                              key={color}
                              style={{ background: color }}
                              title={`Use ${color}`}
                              aria-label={`Use color ${color}`}
                              onClick={() =>
                                selection
                                  ? patch({ fill: color })
                                  : setBackground(color)
                              }
                            />
                          ))}
                        </div>
                        <p>Earthy essentials</p>
                      </section>
                    )}
                  </>
                )}
              </div>
              <div className="asset-footer">
                <span className="tiny-flower">
                  <Flower size={15} />
                </span>
                <span>A little space for your next big idea.</span>
              </div>
            </>
          )}
        </aside>}
        <main
          className="main-editor"
          id="editor"
          tabIndex={-1}
          inert={!!activeDrawer}
          aria-label={activePage.type === "cv" ? "CV editor" : "Design editor"}
        >
          {activePage.type === "doc" ? <DocEditor key={activePage.id} page={activePage} {...flatProps} />
            : activePage.type === "sheet" ? <SheetEditor key={activePage.id} page={activePage} {...flatProps} onImport={(file) => void openCsv(file)} onPlace={(chart, page) => void placeChart(chart, page)} save={saveFile} />
            : activePage.type === "cv" ? <CvEditor key={activePage.id} page={activePage} {...flatProps} onCustomize={() => void customizeCv()} save={saveFile} />
            : <>
          <div className="canvas-toolbar">
            <div className="toolbar-group">
              <IconButton
                icon={Undo2}
                label="Undo (Ctrl Z)"
                onClick={() => project.travel(-1)}
                disabled={project.history.index === 0}
              />
              <IconButton
                icon={Redo2}
                label="Redo (Ctrl Shift Z)"
                onClick={() => project.travel(1)}
                disabled={project.history.index >= project.history.entries.length - 1}
              />
              <span className="toolbar-divider" />
              <button
                className="toolbar-select"
                aria-label="Open assets and layers"
                aria-expanded={compact ? assetDrawerOpen : undefined}
                aria-controls="assets-panel"
                onClick={() => {
                  setTab("layers");
                  setLeftOpen(true);
                  setRightOpen(false);
                }}
              >
                <Layers size={16} />
                <span>Layers</span>
              </button>
            </div>
            <div className="toolbar-group center-toolbar">
              <IconButton
                icon={AlignLeft}
                label="Align left"
                onClick={() => patch({ left: 32 })}
              />
              <IconButton
                icon={AlignCenter}
                label="Align center"
                onClick={() => {
                  if (selection)
                    patch({
                      left: (activePage.width - selection.getScaledWidth()) / 2,
                    });
                }}
              />
              <IconButton
                icon={AlignRight}
                label="Align right"
                onClick={() => {
                  if (selection)
                    patch({
                      left: activePage.width - selection.getScaledWidth() - 32,
                    });
                }}
              />
              <span className="toolbar-divider" />
              <IconButton
                icon={GroupIcon}
                label="Group or ungroup selection"
                onClick={group}
              />
              <IconButton
                icon={Copy}
                label="Duplicate (Ctrl D)"
                onClick={() => void duplicate()}
              />
            </div>
            <div className="toolbar-group">
              <TooltipButton
                className={`snapping-button ${snap ? "enabled" : ""}`}
                onClick={() => setSnap(!snap)}
                title="Toggle snapping"
                aria-label="Toggle snapping"
                aria-pressed={snap}
              >
                <span className="status-dot" />
                <span>{snap ? "Snapping on" : "Snapping off"}</span>
              </TooltipButton>
              <IconButton
                icon={Settings2}
                label="Open properties"
                className="inspector-toggle"
                expanded={propertiesDrawerOpen}
                controls="properties-panel"
                onClick={() => {
                  setRightOpen(!rightOpen);
                  setLeftOpen(false);
                }}
                active={rightOpen}
              />
            </div>
          </div>
          <div
            className={`workspace ${tool === "hand" ? "hand-tool" : ""}`}
            ref={workspace}
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                changeZoom(zoom - e.deltaY * 0.002, { x: e.clientX, y: e.clientY });
              } else {
                setPan((p) => ({ x: p.x - (e.shiftKey ? e.deltaY : e.deltaX), y: p.y - (e.shiftKey ? 0 : e.deltaY) }));
              }
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const target = (e.target as HTMLElement).closest<HTMLElement>("[data-artboard-id]");
              const pageId = target?.dataset.artboardId || useProject.getState().activeId;
              const page = useProject.getState().pages.find((p) => p.id === pageId);
              const c = canvases.current.get(pageId);
              const surface = target?.querySelector(".upper-canvas") || c?.upperCanvasEl;
              if (!c || !page || !surface) return;
              const box = surface.getBoundingClientRect();
              const point = page.type === "board"
                ? { x: (e.clientX - box.left - c.viewportTransform[4]) / c.getZoom(), y: (e.clientY - box.top - c.viewportTransform[5]) / c.getZoom() }
                : dropPoint({ x: e.clientX, y: e.clientY }, box, page);
              const placement = { ...point, canvas: c, pageId };
              activateCanvas(pageId, c);
              const kind = e.dataTransfer.getData("shape");
              const image = e.dataTransfer.getData("image");
              const icon = e.dataTransfer.getData("icon");
              const text = e.dataTransfer.getData("text-kind");
              if (kind) add(kind, placement);
              else if (icon) void addIcon(icon, placement);
              else if (text) void addText(text, placement);
              else if (image) void addImage(image, placement);
              else {
                for (const file of e.dataTransfer.files) {
                  if (/\.pdf$/i.test(file.name)) { openPdfFile(file); continue; }
                  if (/\.(csv|tsv)$/i.test(file.name)) { void openCsv(file); continue; }
                  if (isVideo(file)) { void addVideoLayer(file, placement); continue; }
                  if (!file.type.startsWith("image/")) continue;
                  void addImage(file, placement);
                }
              }
            }}
            onPointerDownCapture={(e) => {
              if (
                e.pointerType !== "touch" ||
                (e.target as HTMLElement).closest("button")
              )
                return;
              touchPoints.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });
              if (touchPoints.current.size === 2) {
                const [a, b] = [...touchPoints.current.values()];
                pinch.current = {
                  distance: Math.hypot(a.x - b.x, a.y - b.y),
                  zoom,
                  x: (a.x + b.x) / 2,
                  y: (a.y + b.y) / 2,
                };
                dragStart.current.active = false;
                if (canvas.current && boardMode === "draw") dropStroke(canvas.current);
                canvas.current?.discardActiveObject();
                canvas.current?.requestRenderAll();
                e.currentTarget.setPointerCapture(e.pointerId);
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onPointerMoveCapture={(e) => {
              if (!touchPoints.current.has(e.pointerId)) return;
              touchPoints.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });
              if (touchPoints.current.size === 2 && pinch.current) {
                const [a, b] = [...touchPoints.current.values()];
                const distance = Math.hypot(a.x - b.x, a.y - b.y);
                changeZoom(
                  Math.max(
                    0.01,
                    Math.min(
                      2.5,
                      (pinch.current.zoom * distance) /
                        Math.max(1, pinch.current.distance),
                    ),
                  ),
                  { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
                );
                // Two fingers also move the view.
                const { x, y } = pinch.current, next = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                setPan((p) => ({ x: p.x + next.x - x, y: p.y + next.y - y }));
                Object.assign(pinch.current, next);
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button") || pinch.current)
                return;
              const c = canvas.current;
              const emptyBoard = board && e.pointerType === "touch" && boardMode === "select" && !!c && !c.findTarget(e.nativeEvent).target;
              if (tool === "hand" || e.button === 1 || emptyBoard) {
                dragStart.current = {
                  x: e.clientX,
                  y: e.clientY,
                  px: pan.x,
                  py: pan.y,
                  active: true,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              if (dragStart.current.active)
                setPan({
                  x: dragStart.current.px + e.clientX - dragStart.current.x,
                  y: dragStart.current.py + e.clientY - dragStart.current.y,
                });
            }}
            onPointerUpCapture={(e) => {
              touchPoints.current.delete(e.pointerId);
              if (touchPoints.current.size < 2) pinch.current = null;
            }}
            onPointerUp={() => {
              dragStart.current.active = false;
            }}
            onPointerCancel={(e) => {
              touchPoints.current.delete(e.pointerId);
              pinch.current = null;
              dragStart.current.active = false;
            }}
            onLostPointerCapture={() => {
              dragStart.current.active = false;
            }}
          >
            {board ? <>
              <BoardCanvas key={activePage.id} page={activePage} active zoom={zoom} pan={pan} hand={tool === "hand"} snap={snap}
                mode={boardMode} pen={pen} from={connectFrom} onFrom={(id) => setBoardTool({ page: activePage.id, mode: id || !connectFrom ? "connect" : "select", from: id })}
                register={registerCanvas} activate={activateCanvas} busy={markBusy} change={commitCanvas} refresh={sync} error={notify} />
              <BoardBar mode={boardMode} pen={pen} from={connectFrom} onPen={setPen} onAdd={(kind) => void addToBoard(kind)}
                selected={(selection instanceof ActiveSelection ? selection.getObjects() : selection ? [selection] : []) as DesignObject[]}
                onMode={setBoardMode} onConnect={startConnecting}
                onColor={(color) => changeLayers((canvas.current?.getActiveObjects() ?? []) as DesignObject[], (layer) => { if (layer.panel) layer.set({ backgroundColor: color }); })}
                onConnector={(change) => changeLayers((canvas.current?.getActiveObjects() ?? []) as DesignObject[], (layer) => {
                  if (layer.connector) layer.connector = { ...layer.connector, ...change };
                })} />
            </> : <>
            <div className="ruler-corner" />
            <div className="ruler-horizontal">
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i}>{i * 100}</span>
              ))}
            </div>
            <div className="ruler-vertical">
              {Array.from({ length: 16 }, (_, i) => (
                <span key={i}>{i * 100}</span>
              ))}
            </div>
            <div className="canvas-scene" style={{
              width: artboards[0].width * zoom,
              height: artboards[0].height * zoom,
              transform: `translate(${pan.x}px,${pan.y}px)`,
            }}>
              {boardLayout.map(({ page, x, y }, index) => live.has(page.id) ? <ArtboardCanvas
                key={page.id} page={page} index={index} x={x} y={y}
                active={page.id === project.activeId} zoom={zoom} hand={tool === "hand"}
                snap={snap} register={registerCanvas} activate={activateCanvas} busy={markBusy}
                change={commitCanvas} refresh={sync} error={notify}
              /> : <ArtboardPreview key={page.id} page={page} index={index} x={x} y={y} zoom={zoom} />)}
            </div>
            </>}
            <div className="workspace-hint">
              <MousePointer2 size={12} />
              <span>
                {tool === "hand"
                  ? "Drag to move around your canvas"
                  : "Space to pan · Ctrl / ⌘ + scroll to zoom"}
              </span>
            </div>
            <div className="zoom-controls">
              <IconButton
                className="tooltip-up"
                icon={Minus}
                label="Zoom out"
                onClick={() => changeZoom(zoom - 0.1)}
              />
              <TooltipButton
                className="zoom-value"
                onClick={() => changeZoom(1)}
                title="Reset to 100%"
              >
                {Math.round(zoom * 100)}%<ChevronDown size={11} />
              </TooltipButton>
              <IconButton
                className="tooltip-up"
                icon={Plus}
                label="Zoom in"
                onClick={() => changeZoom(zoom + 0.1)}
              />
              <span />
              <IconButton
                className="tooltip-up"
                icon={Maximize}
                label={board ? "Show the whole whiteboard" : "Fit artboard to screen"}
                onClick={fit}
              />
              {!board && <IconButton icon={Grid2X2} label="Fit all artboards" onClick={fitAll} />}
            </div>
          </div>
          </>}
          <div className="artboard-bar">
            <div className="pages-label">
              <Layers size={15} />
              <span>{activePage.type === "cv" ? "Pages" : "Artboards"}</span>
              <span className="count-badge">{project.pages.length}</span>
            </div>
            <div className="page-list">
              {project.pages.map((page, index) => (
                <div key={page.id} className={`page-tab ${page.id === project.activeId ? "selected" : ""}`}>
                <button
                  type="button"
                  className="page-open"
                  aria-current={
                    page.id === project.activeId ? "page" : undefined
                  }
                  onClick={() => {
                    commit();
                    project.navigate(page.id);
                    focusBoard(page.id, zoom);
                  }}
                  onKeyDown={(event) => { if (event.key === "Delete") { event.preventDefault(); event.stopPropagation(); void deleteTab(page); } }}
                >
                  <div className="page-thumbnail">
                    {thumbnails[page.id] ? (
                      <img src={thumbnails[page.id].url} alt="" />
                    ) : (
                      <Frame size={16} />
                    )}
                  </div>
                  <div>
                    <span>{page.name}</span>
                    <small>{String(index + 1).padStart(2, "0")}{page.meta?.review?.length ? " · Review" : ""}</small>
                  </div>
                </button>
                <button type="button" className="page-delete" title="Delete" aria-label={`Delete ${page.name || "this page"}`}
                  onClick={() => void deleteTab(page)}><X size={13} /></button>
                </div>
              ))}
              {activePage.type !== "cv" && <TooltipButton
                className="add-artboard"
                onClick={() => void newPage()}
                title="Add artboard"
                aria-label="Add artboard"
              >
                <Plus size={17} />
              </TooltipButton>}
              <TooltipButton className="add-artboard" onClick={() => void startCv()} title="Add CV" aria-label="Add CV">
                <IdCard size={16} />
              </TooltipButton>
              {/* On a CV, the other kinds of pages are in the project menu, under More tools. */}
              {activePage.type !== "cv" && <>
              <TooltipButton className="add-artboard" onClick={() => void newBoard()} title="Add whiteboard" aria-label="Add whiteboard">
                <StickyNote size={16} />
              </TooltipButton>
              <TooltipButton className="add-artboard" onClick={() => void startDoc()} title="Add document" aria-label="Add document">
                <FileText size={16} />
              </TooltipButton>
              <TooltipButton className="add-artboard" onClick={() => void startSheet()} title="Add spreadsheet" aria-label="Add spreadsheet">
                <Table2 size={16} />
              </TooltipButton>
              <TooltipButton className="add-artboard" onClick={() => pdfInput.current?.click()} title="Import a PDF or CSV" aria-label="Import a PDF or CSV">
                <FileUp size={16} />
              </TooltipButton>
              </>}
            </div>
            {activePage.type !== "cv" && <IconButton className="tooltip-up" icon={Grid2X2} label="Sort slides" onClick={() => { commit(); setModal("sort"); }} />}
            {!flat && <IconButton
              className="tooltip-up"
              icon={MoreHorizontal}
              label="Artboard options"
              onClick={() => {
                setRightOpen(true);
                setLeftOpen(false);
                notify(
                  "Edit the artboard name, dimensions, and background in the properties panel",
                );
              }}
            />}
          </div>
        </main>
        {!flat && <aside
          id="properties-panel"
          className={`properties-panel ${propertiesDrawerOpen ? "mobile-open" : ""}`}
          role={propertiesDrawerOpen ? "dialog" : undefined}
          aria-modal={propertiesDrawerOpen || undefined}
          aria-label="Design properties"
          inert={!propertiesDrawerOpen && (propertiesDrawer || !!activeDrawer)}
        >
          <div className="properties-tabs">
            {(board ? ["Design", "Arrange"] : ["Design", "Arrange", "Slide"]).map((t) => (
              <button
                key={t}
                className={shownTab === t ? "selected" : ""}
                onClick={() => setInspectorTab(t)}
              >
                {t}
              </button>
            ))}
            <IconButton
              icon={X}
              label="Close properties"
              className="drawer-close"
              onClick={() => setRightOpen(false)}
            />
            <IconButton
              icon={MoreHorizontal}
              label="More design options"
              onClick={() => setModal("shortcuts")}
            />
          </div>
          <div className="properties-scroll">
            {shownTab === "Slide" ? (
              <SlidePanel page={activePage} pageCount={project.pages.length} layers={objects} selection={selection}
                onSlide={(change, key) => changeSlide(activePage, change, key)}
                onAll={() => {
                  const { transition, seconds, advance } = slideOf(activePage);
                  replacePages(project.pages.map((page) => ({ ...page, meta: withSlide(page, { transition, seconds, advance }) })));
                  notify("Every slide now uses this transition and timing");
                }}
                onEntrance={(entrance, key) => {
                  if (!selection) return;
                  Object.assign(selection, { entrance });
                  commit(key && `entrance-${key}:${selection.id}`);
                }}
                onOrder={(ids) => {
                  for (const layer of (canvas.current?.getObjects() ?? []) as DesignObject[])
                    if (layer.entrance) layer.entrance = { ...layer.entrance, order: ids.indexOf(layer.id!) };
                  commit();
                }}
                onSelect={selectLayer}
                onVideo={(file) => void addVideoLayer(file)}
                onVideoChange={(change) => {
                  if (!selection?.video) return;
                  Object.assign(selection, { video: { ...selection.video, ...change } });
                  commit();
                }}
                onSound={(file) => void addSlideSound(file)}
                onPlay={() => present(activePage.id)} />
            ) : shownTab === "Arrange" ? (
              <>
                <div className="properties-section">
                  <div className="section-heading">
                    <h2>Layer order</h2>
                    <Layers size={14} />
                  </div>
                  <div className="arrange-buttons">
                    <button
                      onClick={() => {
                        if (selection) {
                          canvas.current?.bringObjectForward(selection);
                          commit();
                        }
                      }}
                    >
                      <ArrowUpFromLine size={16} />
                      Bring forward
                    </button>
                    <button
                      onClick={() => {
                        if (selection) {
                          canvas.current?.sendObjectBackwards(selection);
                          commit();
                        }
                      }}
                    >
                      <ArrowDownToLine size={16} />
                      Send backward
                    </button>
                    <button onClick={group}>
                      <GroupIcon size={16} />
                      Group / ungroup
                    </button>
                    <button onClick={() => void duplicate()}>
                      <Copy size={16} />
                      Duplicate selection
                    </button>
                    <button onClick={remove}>
                      <Trash2 size={16} />
                      Delete selection
                    </button>
                  </div>
                </div>
                {!board && <div className="properties-section">
                  <h2>Align to artboard</h2>
                  <div className="alignment-options">
                    <IconButton
                      icon={AlignLeft}
                      label="Align left"
                      onClick={() => patch({ left: 0 })}
                    />
                    <IconButton
                      icon={AlignCenter}
                      label="Center horizontally"
                      onClick={() => {
                        if (selection)
                          patch({
                            left:
                              (activePage.width - selection.getScaledWidth()) /
                              2,
                          });
                      }}
                    />
                    <IconButton
                      icon={AlignRight}
                      label="Align right"
                      onClick={() => {
                        if (selection)
                          patch({
                            left: activePage.width - selection.getScaledWidth(),
                          });
                      }}
                    />
                  </div>
                </div>}
              </>
            ) : (
              <>
                <div className="properties-section object-properties">
                  <div className="section-heading">
                    <h2>
                      {selection
                        ? selection instanceof Textbox
                          ? "Text"
                          : selection instanceof FabricImage
                            ? "Image"
                            : selection instanceof Group
                              ? "Group"
                              : selection.connector ? "Connector" : "Shape"
                        : board ? "Whiteboard" : "Artboard"}
                    </h2>
                    {selection ? (
                      <IconButton
                        icon={Trash2}
                        label="Delete selected element"
                        onClick={remove}
                      />
                    ) : (
                      <Frame size={15} />
                    )}
                  </div>
                  <input
                    className="name-input"
                    maxLength={100}
                    aria-label={selection ? "Layer name" : board ? "Whiteboard name" : "Artboard name"}
                    value={selection?.layerName || activePage.name}
                    onChange={(e) => {
                      if (selection) {
                        Object.assign(selection, { layerName: e.target.value });
                        commit(`name:${selection.id}`);
                      } else updatePage(activePage.id, { name: e.target.value }, "name");
                    }}
                  />
                  {(selection ? !selection.connector : !board) && <div className="property-grid">
                    <label>
                      <span>W</span>
                      <NumberField key={selection?.id ?? activePage.id} label="Width"
                        value={Math.round(selection?.getScaledWidth() || activePage.width)}
                        onChange={(n) => {
                          // Text rewraps to a new width. Stretching it would distort the letters.
                          if (isText) patch({ width: n / selection.scaleX });
                          else if (selection)
                            patch({ scaleX: (selection.scaleX * n) / selection.getScaledWidth() });
                          else setPageSize(activePage.id, { width: n });
                        }} />
                    </label>
                    <label>
                      <span>H</span>
                      <NumberField key={selection?.id ?? activePage.id} label="Height"
                        disabled={isText && !panelOf(selection)} title={isText && !panelOf(selection) ? "Text sets its own height" : undefined}
                        value={Math.round(selection?.getScaledHeight() || activePage.height)}
                        onChange={(n) => {
                          if (selection?.panel) patch({ panel: { ...selection.panel, height: n / selection.scaleY } });
                          else if (selection) patch({ scaleY: (selection.scaleY * n) / selection.getScaledHeight() });
                          else setPageSize(activePage.id, { height: n });
                        }} />
                    </label>
                  </div>}
                  {selection && !selection.connector && (
                    <div className="property-grid">
                      <label>
                        <span>X</span>
                        <input
                          aria-label="X position"
                          type="number"
                          value={Math.round(selection.left)}
                          onChange={(e) =>
                            patch({ left: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label>
                        <span>Y</span>
                        <input
                          aria-label="Y position"
                          type="number"
                          value={Math.round(selection.top)}
                          onChange={(e) =>
                            patch({ top: Number(e.target.value) })
                          }
                        />
                      </label>
                    </div>
                  )}
                  {(selection ? !selection.connector : !board) && <div className="property-grid">
                    <label>
                      <RotateCw size={13} />
                      <input
                        aria-label="Rotation"
                        type="number"
                        value={Math.round(selection?.angle || 0)}
                        onChange={(e) =>
                          patch({ angle: Number(e.target.value) })
                        }
                      />
                      <span>°</span>
                    </label>
                    <label className="lock-ratio">
                      <Link2 size={13} />
                      <span>{selection ? "Transform" : "Custom size"}</span>
                      <LockKeyhole size={11} />
                    </label>
                  </div>}
                  {!selection && (
                    <div className="page-actions">
                      {!board && <label className="stacked-field">
                        Page size
                        <select aria-label="Page size" value={paperOf(activePage)?.id ?? ""}
                          onChange={(e) => {
                            const paper = paperSizes.find(({ id }) => id === e.target.value);
                            if (paper) setPageSize(activePage.id, { width: paper.width, height: paper.height });
                          }}>
                          <option value="" disabled>Custom</option>
                          {paperSizes.map((paper) => <option key={paper.id} value={paper.id}>{paper.name} ({paper.note})</option>)}
                        </select>
                      </label>}
                      {paperOf(activePage) && (
                        <label className="check-field">
                          <input type="checkbox" checked={activePage.meta?.flow !== false}
                            onChange={(e) => updatePage(activePage.id, { meta: { ...activePage.meta, flow: e.target.checked ? undefined : false } })} />
                          <span>Keep spacing<small>Layers below move when text grows</small></span>
                        </label>
                      )}
                      {!board && <button className="panel-export-button" onClick={() => { commit(); setModal("resize"); }}>
                        <Scaling size={14} />
                        Resize and copy
                      </button>}
                      <div>
                        <button className="small-button" onClick={() => void copyPage()}><Copy size={14} />Duplicate</button>
                        <button className="small-button"
                          aria-label="Delete artboard" onClick={() => void deletePage()}><Trash2 size={14} />Delete</button>
                      </div>
                    </div>
                  )}
                </div>
                <ReviewList page={activePage} onSelect={selectLayer}
                  layerName={(id) => objects.find((item) => item.id === id)?.layerName || "Layer"}
                  onResolve={(id) => {
                    const review = activePage.meta?.review?.filter((flag) => flag.objectId !== id);
                    updatePage(activePage.id, { meta: { ...activePage.meta, review: review?.length ? review : undefined } });
                  }} />
                {textLayer && (
                  <div className="properties-section">
                    <div className="section-heading">
                      <h2>Typography</h2>
                      <Type size={14} />
                    </div>
                    <select
                      className="full-select"
                      aria-label="Font family"
                      value={styleOf(textLayer, "fontFamily")}
                      onChange={(e) => {
                        const fontFamily = e.target.value;
                        void loadFont(fontFamily).then(() => patch({ fontFamily }),
                          () => notify("This font could not be loaded. Please try again."));
                      }}
                    >
                      {![...bundledFonts, ...systemFonts].includes(textLayer.fontFamily) && (
                        <option>{textLayer.fontFamily}</option>
                      )}
                      {[...bundledFonts, ...systemFonts].sort().map((font) => (
                        <option key={font}>{font}</option>
                      ))}
                    </select>
                    <div className="property-grid">
                      <select
                        aria-label="Font weight"
                        value={isBold ? "bold" : "normal"}
                        onChange={(e) => patch({ fontWeight: e.target.value })}
                      >
                        <option value="normal">Regular</option>
                        <option value="bold">Bold</option>
                      </select>
                      <label>
                        <Type size={13} />
                        <input
                          aria-label="Font size"
                          type="number"
                          value={styleOf(textLayer, "fontSize")}
                          onChange={(e) =>
                            patch({
                              fontSize: Math.max(1, Number(e.target.value)),
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="text-options">
                      <IconButton
                        icon={Bold}
                        label="Bold text"
                        active={isBold}
                        onClick={() =>
                          switchStyle("fontWeight")
                        }
                      />
                      <IconButton
                        icon={Italic}
                        label="Italic text"
                        active={isItalic}
                        onClick={() =>
                          switchStyle("fontStyle")
                        }
                      />
                      <IconButton
                        icon={Underline}
                        label="Underline text"
                        active={isUnderlined}
                        onClick={() =>
                          switchStyle("underline")
                        }
                      />
                      <span className="toolbar-divider" />
                      <IconButton
                        icon={AlignLeft}
                        label="Text align left"
                        active={textLayer.textAlign === "left"}
                        onClick={() => patch({ textAlign: "left" })}
                      />
                      <IconButton
                        icon={AlignCenter}
                        label="Text align center"
                        active={textLayer.textAlign === "center"}
                        onClick={() => patch({ textAlign: "center" })}
                      />
                      <IconButton
                        icon={AlignRight}
                        label="Text align right"
                        active={textLayer.textAlign === "right"}
                        onClick={() => patch({ textAlign: "right" })}
                      />
                    </div>
                    <TextSettings text={textLayer} onChange={patch} onList={changeList} />
                  </div>
                )}
                <div className="properties-section">
                  <div className="section-heading">
                    <h2>{selection ? "Fill" : "Background"}</h2>
                    <button
                      aria-label="Reset color"
                      onClick={() =>
                        selection
                          ? patch({ fill: "#294836" })
                          : setBackground("#f6f3e9")
                      }
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                  <div className="color-field">
                    <input
                      type="color"
                      aria-label={
                        selection ? "Fill color" : "Artboard background color"
                      }
                      value={selection ? fill : background}
                      onChange={(e) =>
                        selection
                          ? patch({ fill: e.target.value })
                          : setBackground(e.target.value)
                      }
                    />
                    <span>
                      {(selection ? fill : background)
                        .replace("#", "")
                        .toUpperCase()}
                    </span>
                    <span className="color-opacity">100%</span>
                    <Eye size={14} />
                  </div>
                  <div className="recent-swatches">
                    {palette.slice(0, 6).map((color) => (
                      <TooltipButton
                        key={color}
                        title={`Apply ${color}`}
                        aria-label={`Apply color ${color}`}
                        style={{ background: color }}
                        onClick={() =>
                          selection
                            ? patch({ fill: color })
                            : setBackground(color)
                        }
                      />
                    ))}
                  </div>
                </div>
                <div className="properties-section">
                  <div className="section-heading">
                    <h2>Appearance</h2>
                    <Eye size={14} />
                  </div>
                  <div className="appearance-label">
                    <span>Opacity</span>
                    <span>{Math.round((selection?.opacity ?? 1) * 100)}%</span>
                  </div>
                  <input
                    className="opacity-slider"
                    aria-label="Opacity"
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((selection?.opacity ?? 1) * 100)}
                    onChange={(e) =>
                      patch({ opacity: Number(e.target.value) / 100 })
                    }
                  />
                </div>
                {selection && (
                  <LayerSettings
                    objects={(selection instanceof ActiveSelection ? selection.getObjects() : [selection]) as DesignObject[]}
                    onReplaceImage={(file) => void replaceImage(file)}
                    onAdjust={adjustPhoto}
                    onCrop={() => setModal("crop")}
                    onTool={setModal}
                    onRestore={() => editPhoto({ retouch: undefined }, "Erased objects are back")}
                    onChange={(change, key) => {
                      const items = (canvas.current?.getActiveObjects() ?? []) as DesignObject[];
                      items.forEach(change);
                      commit(`${key}:${items.map((item) => item.id).join()}`);
                    }}
                  />
                )}
                <div className="properties-section export-section">
                  <div className="section-heading">
                    <h2>Export</h2>
                    <Plus size={15} />
                  </div>
                  <div className="export-settings">
                    <select
                      aria-label="Export scale"
                      value={exportScale}
                      onChange={(e) => setExportScale(e.target.value)}
                    >
                      <option value="1">1×</option>
                      <option value="2">2×</option>
                      <option value="3">3×</option>
                    </select>
                    <select
                      aria-label="Export format"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as ExportFormat)}
                    >
                      <option>PNG</option>
                      <option>SVG</option>
                      <option>PDF</option>
                    </select>
                    <IconButton
                      icon={Settings2}
                      label="Export settings"
                      onClick={() => setModal("export")}
                    />
                  </div>
                  <button
                    className="panel-export-button"
                    onClick={() => setModal("export")}
                  >
                    <Download size={14} />
                    Export {selection ? "design" : board ? "whiteboard" : "artboard"}
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="inspector-footer">
            <span className="status-dot" />
            <span>FrameLab design workspace</span>
            <Leaf size={13} />
          </div>
        </aside>}
      </div>
      <input
        type="file"
        className="hidden-input"
        ref={imageInput}
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void addImage(file);
          e.target.value = "";
        }}
      />
      <input
        type="file"
        className="hidden-input"
        ref={pdfInput}
        aria-label="Choose a PDF or CSV file"
        accept=".pdf,application/pdf,.csv,.tsv,text/csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) { if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") openPdfFile(file); else void openCsv(file); }
          e.target.value = "";
        }}
      />
      <input
        type="file"
        className="hidden-input"
        ref={importing}
        accept=".framelab,.json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void inputProject(file);
          e.target.value = "";
        }}
      />
      {toast && (
        <div className="toast" role="status">
          <CheckCheck size={17} />
          <span dir="auto">{toast}</span>
          <button
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className={`modal ${modal === "shortcuts" ? "shortcuts-modal" : modal === "preview" ? "preview-modal" : modal === "brand" ? "brand-modal" : modal === "sort" ? "sort-modal" : modal === "pdf" ? "pdf-modal" : modal === "projects" ? "cvs-modal" : modal === "import" ? "import-modal" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "export"
                ? "Export your design"
                : modal === "about"
                  ? "About FrameLab"
                : modal === "projects"
                  ? "My CVs"
                  : modal === "preview"
                    ? "Design preview"
                    : modal === "resize"
                      ? "Resize and copy"
                      : modal === "brand"
                        ? "Apply brand kit"
                        : modal === "fonts"
                          ? "Missing fonts"
                          : modal === "crop"
                          ? "Crop picture"
                          : modal === "sort"
                          ? "Sort slides"
                          : modal === "cutout"
                          ? "Remove background"
                          : modal === "erase"
                          ? "Erase an object"
                          : modal === "pdf"
                          ? "Import a PDF"
                          : modal === "import"
                          ? "Import a CV"
                          : modal === "replace"
                          ? "Open another project"
                          : "Keyboard shortcuts"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setModal(null)}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            {modal === "resize" ? (
              <ResizeDialog page={activePage} pageCount={project.pages.length} onDone={addResized} />
            ) : modal === "brand" && brandTarget ? (
              <BrandDialog kit={brandTarget.kit} pages={project.pages.filter((page) => !isFlat(page))} activeId={project.activeId}
                selectedIds={brandTarget.selectedIds}
                onApply={(pages, kept) => {
                  keepFonts(kept);
                  replacePages(pages);
                  setModal(null);
                  notify(`${brandTarget.kit.name} applied. Undo brings back the previous look.`);
                }} />
            ) : modal === "fonts" ? (
              <FontDialog fonts={lostFonts} onApply={(choices) => {
                keepFonts(lostFonts.filter((font) => !choices[font]));
                setModal(null);
                void tryCommand(async () => {
                  const changed = replaceFonts(project.pages, choices).filter((page, i) => page !== project.pages[i]);
                  if (!changed.length) return;
                  const pages: Page[] = [];
                  for (const page of changed) pages.push(isFlat(page) ? page : { ...page, json: await canonical(page) });
                  replacePages(pages);
                  notify("Fonts replaced");
                });
              }} />
            ) : modal === "crop" && selection instanceof FabricImage ? (
              <CropDialog image={selection} onApply={(box) => {
                cropPhoto(selection, box);
                void renderPhoto(selection).catch(() => {});
                canvas.current?.requestRenderAll();
                commit();
                setModal(null);
                notify("Picture cropped");
              }} />
            ) : modal === "sort" ? (
              <SlideSorter pages={project.pages} activeId={project.activeId} onMove={movePage}
                onSkip={(page) => changeSlide(page, { skip: slideOf(page).skip ? undefined : true })}
                onOpen={(id) => { setModal(null); project.navigate(id); focusBoard(id, zoom); }} />
            ) : modal === "cutout" && selection instanceof FabricImage ? (
              <CutoutDialog image={selection} onApply={(cutout) => {
                setModal(null);
                editPhoto({ cutout }, cutout ? "Background removed" : "The background is back");
              }} />
            ) : modal === "erase" && selection instanceof FabricImage ? (
              <EraseDialog image={selection} onApply={(retouch) => {
                setModal(null);
                editPhoto({ retouch }, "Object erased");
              }} />
            ) : modal === "pdf" && pdfFile ? (
              <PdfDialog file={pdfFile} room={PAGE_LIMIT - project.pages.length} save={saveFile} notify={notify} onImport={(pages, kept) => {
                keepFonts(kept);
                setModal(null);
                showPage(insertPages(pages), `${pages.length} ${pages.length === 1 ? "page" : "pages"} imported. Double-click text to change it.`);
              }} />
            ) : modal === "import" ? (
              <div className="cv-side" lang={uiLanguage()} dir={uiLanguage() === "ar" ? "rtl" : "ltr"}><CvImportDialog pages={project.pages} onCreate={(cv, paper, name, unsure) => {
                setModal(null);
                importCv(cv, paper, name);
                notify(unsure ? t("Your CV is in the form. Check the parts that were marked.") : t("Your CV is in the form. Read it once, then choose a template under Design."));
              }} /></div>
            ) : modal === "replace" && incoming ? (
              <>
                <div className="modal-icon"><FolderOpen size={23} /></div>
                <h2>Open “{incoming.name}”?</h2>
                <p>It will replace “{project.name}”, the project saved in this browser. Download that first if you want to keep it.</p>
                <button className="panel-export-button" onClick={() => void downloadProject()}>
                  <Download size={14} />
                  Download current project
                </button>
                <button className="primary-button modal-primary" data-replace-project onClick={() => void openIncoming()}>
                  <FolderOpen size={16} />
                  Open and replace
                </button>
              </>
            ) : modal === "preview" ? (
              <img
                className="design-preview-image"
                src={previewUrl}
                alt={`Preview of ${activePage.name}`}
              />
            ) : modal === "export" ? (
              <>
                <div className="modal-icon">
                  <ArrowUpFromLine size={23} />
                </div>
                <h2>Ready to go out into the world.</h2>
                <p>Export your design, just the way you made it.</p>
                <div className="export-preview">
                  {thumbnails[activePage.id] && (
                    <img
                      src={thumbnails[activePage.id].url}
                      alt="Preview of the design to export"
                    />
                  )}
                  <div>
                    <strong>{activePage.name}</strong>
                    <span>
                      {flat ? pageKind : board ? boardSections.length ? "Whiteboard, or one of its sections" : "Whiteboard" : `${activePage.width} × ${activePage.height} px`}
                    </span>
                  </div>
                  <Check size={17} />
                </div>
                <label className="modal-field">
                  File format
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as ExportFormat)}
                  >
                    <option value="PNG">PNG — High-quality image</option>
                    <option value="SVG">SVG — Scalable vector</option>
                    <option value="PDF">PDF — Print, or send with selectable text</option>
                  </select>
                </label>
                {!!boardSections.length && (
                  <label className="modal-field modal-field-section">
                    Area
                    <select aria-label="Area" value={sectionToExport ?? ""} onChange={(e) => setExportSection({ page: activePage.id, id: e.target.value })}>
                      <option value="">Whole whiteboard</option>
                      {boardSections.map(({ id, name }) => <option key={id} value={id}>Section: {name}</option>)}
                    </select>
                  </label>
                )}
                {format === "PDF" && project.pages.length > 1 && (
                  <label className="modal-field modal-field-pages">
                    Pages
                    <select aria-label="Pages" value={pdfChoice} onChange={(e) => setPdfPages(e.target.value as PdfPages)}>
                      <option value="one">{flat ? `This ${pageKind === "CV" ? pageKind : pageKind.toLowerCase()} only` : "This artboard only"}</option>
                      {sameSize.length > 1 && sameSize.length < project.pages.length &&
                        <option value="same">
                          {paperOf(activePage) ? `All ${paperOf(activePage)!.name} pages` : "All artboards this size"} ({sameSize.length})
                        </option>}
                      <option value="all">All artboards ({project.pages.length})</option>
                    </select>
                  </label>
                )}
                {format === "PDF" && !flat && (
                  <label className="modal-field modal-field-layout">
                    Layout
                    <select aria-label="Layout" value={pdfLayout} onChange={(e) => setPdfLayout(e.target.value as HandoutLayout | "full")}>
                      <option value="full">One artboard per page</option>
                      <option value="notes">Handout: one slide with speaker notes</option>
                      <option value="three">Handout: three slides with lines for writing</option>
                      <option value="six">Handout: six slides per page</option>
                    </select>
                  </label>
                )}
                <label className="modal-field">
                  {format === "PDF" ? "Picture detail" : "Resolution"}
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(e.target.value)}
                  >
                    <option value="1">1× — Original size</option>
                    <option value="2">2× — Extra crisp</option>
                    <option value="3">3× — Maximum detail</option>
                  </select>
                </label>
                <button
                  className="primary-button modal-primary"
                  onClick={() => void exportDesign()}
                  disabled={exporting}
                >
                  <Download size={16} />
                  {exporting ? "Preparing your file…" : `Download ${format}`}
                </button>
                <span className="modal-footnote">
                  A little idea, ready for something bigger.
                </span>
              </>
            ) : modal === "about" ? (
              <About onDownload={() => void downloadProject()} onShortcuts={() => setModal("shortcuts")} />
            ) : modal === "shortcuts" ? (
              <>
                <div className="modal-icon">
                  <Keyboard size={24} />
                </div>
                <h2>A few handy shortcuts.</h2>
                <p>Less clicking. More creating.</p>
                <div className="shortcut-list">
                  {[
                    ["Select tool", "V"],
                    ["Pan around the canvas", "H / Space"],
                    ["Add text", "T"],
                    ["Add rectangle / circle", "R / O"],
                    ["Undo", "Ctrl / ⌘ Z"],
                    ["Redo", "Ctrl / ⌘ Shift Z"],
                    ["Duplicate selection", "Ctrl / ⌘ D"],
                    ["Copy / paste", "Ctrl / ⌘ C / V"],
                    ["Select all layers", "Ctrl / ⌘ A"],
                    ["Bold, italic, underline while typing", "Ctrl / ⌘ B, I, U"],
                    ["Present from this slide", "Ctrl / ⌘ Enter"],
                    ["While presenting: next, back", "→ ←"],
                    ["While presenting: pause, notes", "P, N"],
                    ["On a whiteboard: note, section", "N, S"],
                    ["On a whiteboard: connect, draw", "C, D"],
                    ["In a document: link, page break", "Ctrl / ⌘ K, Enter"],
                    ["In a spreadsheet: edit a cell, fill down", "F2, Ctrl / ⌘ D"],
                    ["Save project", "Ctrl / ⌘ S"],
                    ["Delete selection", "Delete"],
                    ["Move selection", "↑ ↓ ← →"],
                    ["Move by 10 pixels", "Shift + arrows"],
                    ["Zoom canvas", "Ctrl + scroll"],
                    ["Select multiple layers", "Shift + click"],
                    ["Deselect / close", "Esc"],
                  ].map(([name, key]) => (
                    <div key={name}>
                      <span>{name}</span>
                      <kbd>{key}</kbd>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <MyCvs pages={project.pages} activeId={project.activeId} thumbnails={thumbnails} onTravel={travel} onError={notify}
                onOpen={(id) => { setModal(null); project.navigate(id); focusBoard(id, zoom); }}
                onNew={() => { setModal(null); void startCv(); }} onImport={() => setModal("import")} onBackup={downloadProject} onOpenFile={() => importing.current?.click()} />
            )}
          </div>
        </div>
      )}
      {presenting && <Presenter pages={presenting.slides} from={presenting.from} onClose={closePresenter} />}
    </div>
  );
}
export default App;
