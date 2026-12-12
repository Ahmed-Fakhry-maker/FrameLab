import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, Textbox, FabricImage, ActiveSelection, Group } from "fabric";
import type { FabricObject } from "fabric";
import {
  ArrowLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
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
  FilePlus2,
  FolderOpen,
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
  Sparkles,
  Square,
  Type,
  Undo2,
  UnlockKeyhole,
  Upload,
  X,
  Keyboard,
  Trash2,
  RotateCw,
  Palette,
  Grid2X2,
  Moon,
  Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  exportSVG,
  loadDesignImage,
  makeElement,
  named,
  palette,
  seedCanvas,
} from "./editor";
import type { DesignObject } from "./editor";
import { parseProject, useProject } from "./store";
import { useTheme } from "./useTheme";
import { ArtboardCanvas } from "./ArtboardCanvas";
import { iconLibrary, makeIcon } from "./icons";
import { dropPoint } from "./geometry";
import { TooltipButton } from "./TooltipButton";
import "./App.css";

type Tool = "select" | "hand" | "text" | "shapes" | "images" | "templates";
type Placement = { x: number; y: number; canvas: Canvas; pageId: string };
type Modal = "export" | "shortcuts" | "projects" | "preview" | null;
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
function fittedZoom(
  element: HTMLElement,
  width: number,
  height: number,
  max: number,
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
        parseFloat(style.paddingBottom)) /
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
  const clipboard = useRef<FabricObject | null>(null);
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
  const [snap, setSnap] = useState(true);
  const [iconCategory, setIconCategory] = useState("All icons");
  const [modal, setModal] = useState<Modal>(null);
  const [menu, setMenu] = useState(false);
  const [format, setFormat] = useState("PNG");
  const [exportScale, setExportScale] = useState("2");
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState("");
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
  const boardLayout = project.pages.map((page, index) => ({
    page, x: project.pages.slice(0, index).reduce((x, p) => x + p.width + 80, 0), y: 0,
  }));
  const boardWidth = project.pages.reduce((width, p) => width + p.width + 80, -80);
  const focusBoard = useCallback((id: string, scale: number) => {
    const pages = useProject.getState().pages;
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
  useEffect(() => {
    if (!modal && !activeDrawer) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = modal
      ? document.querySelector<HTMLElement>('.modal[role="dialog"]')
      : document.getElementById(activeDrawer!);
    const controls = () =>
      [
        ...(dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input, select, [tabindex="0"]',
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
      if (previous?.isConnected) previous.focus();
    };
  }, [modal, activeDrawer]);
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
    const resize = new ResizeObserver(() => {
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
  }, [ready, activePage.width, activePage.height, focusBoard]);
  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }, []);
  const sync = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    setObjects([...c.getObjects()] as DesignObject[]);
    setSelection((c.getActiveObject() as DesignObject) || null);
    setBackgroundState(String(c.backgroundColor || "#f6f3e9"));
    redraw((n) => n + 1);
  }, []);
  const commitCanvas = useCallback((id: string, c: Canvas) => {
    const s = useProject.getState();
    if (!s.pages.some((p) => p.id === id)) return;
    const json = JSON.stringify(c.toJSON());
    let thumbnail = "";
    try {
      thumbnail = c.toDataURL({ format: "png", multiplier: 0.18 / c.getZoom() });
    } catch { /* Serialization remains available. */ }
    s.commit(s.pages.map((p) => p.id === id ? { ...p, json, thumbnail } : p));
    if (canvas.current === c) sync();
  }, [sync]);
  const commit = useCallback(() => {
    const s = useProject.getState();
    const c = canvases.current.get(s.activeId);
    if (c) commitCanvas(s.activeId, c);
  }, [commitCanvas]);
  const activateCanvas = useCallback((id: string, c: Canvas) => {
    if (canvas.current !== c) {
      canvas.current?.discardActiveObject();
      canvas.current?.requestRenderAll();
    }
    canvas.current = c;
    if (useProject.getState().activeId !== id) useProject.getState().navigate(id);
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
  }, [activePage.id, activateCanvas]);
  const patch = (values: Record<string, unknown>) => {
    const c = canvas.current;
    if (!c) return;
    const obj = c.getActiveObject();
    if (!obj) return;
    if (obj instanceof Group && (obj as DesignObject).iconName && typeof values.fill === "string") {
      const color = values.fill;
      const recolor = (o: FabricObject) => {
        if (o.stroke && o.stroke !== "none") o.set("stroke", color);
        if (o.fill && o.fill !== "none" && o.fill !== "transparent") o.set("fill", color);
        if (o instanceof Group) o.getObjects().forEach(recolor);
        o.set("dirty", true);
      };
      obj.getObjects().forEach(recolor);
    }
    obj.set(values);
    obj.setCoords();
    c.requestRenderAll();
    commit();
  };
  const add = useCallback(
    (kind: string, placement?: Placement) => {
      const c = placement?.canvas || canvas.current;
      if (!c) return;
      const obj = makeElement(kind);
      if (placement) obj.set({ left: placement.x, top: placement.y });
      c.add(obj);
      c.setActiveObject(obj);
      setTool("select");
      setLeftOpen(false);
      commitCanvas(placement?.pageId || useProject.getState().activeId, c);
    },
    [commitCanvas],
  );
  const addText = useCallback(
    (kind = "heading", placement?: Placement) => {
      const c = placement?.canvas || canvas.current;
      if (!c) return;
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
            fontFamily: kind === "heading" ? "Georgia" : "Arial",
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
      if (placement) obj.set({ left: placement.x, top: placement.y });
      c.add(obj);
      c.setActiveObject(obj);
      setTool("select");
      setLeftOpen(false);
      commitCanvas(placement?.pageId || useProject.getState().activeId, c);
    },
    [commitCanvas],
  );
  const addImage = async (url: string, placement?: Placement) => {
    try {
      const c = placement?.canvas || canvas.current;
      const pageId = placement?.pageId || useProject.getState().activeId;
      if (!c) return;
      const img = await loadDesignImage(url);
      if (canvases.current.get(pageId) !== c) return;
      img.scaleToWidth(330);
      img.set({ left: placement?.x ?? 100, top: placement?.y ?? 230 });
      c.add(named(img, "Image"));
      c.setActiveObject(img);
      setTool("select");
      setLeftOpen(false);
      commitCanvas(pageId, c);
      notify("Image added to your canvas");
    } catch {
      notify("This image could not be opened. Try another file.");
    }
  };
  const addIcon = async (id: string, placement?: Placement) => {
    const c = placement?.canvas || canvas.current;
    const pageId = placement?.pageId || useProject.getState().activeId;
    if (!c) return;
    try {
      const obj = await makeIcon(id);
      if (canvases.current.get(pageId) !== c) return;
      if (placement) obj.set({ left: placement.x, top: placement.y });
      c.add(obj);
      c.setActiveObject(obj);
      c.requestRenderAll();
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
    const copy = await obj.clone();
    copy.set({ left: obj.left + 18, top: obj.top + 18 });
    c.add(named(copy, `${(obj as DesignObject).layerName || "Element"} copy`));
    c.setActiveObject(copy);
    commit();
  }, [commit]);
  const group = () => {
    const c = canvas.current;
    if (!c) return;
    const obj = c.getActiveObject();
    if (obj instanceof ActiveSelection) {
      const items = obj.getObjects();
      c.discardActiveObject();
      c.remove(...items);
      const grouped = named(new Group(items), "Group");
      c.add(grouped);
      c.setActiveObject(grouped);
      commit();
    } else if (obj instanceof Group) {
      const items = obj.removeAll();
      c.remove(obj);
      c.add(...items);
      c.setActiveObject(new ActiveSelection(items, { canvas: c }));
      commit();
    } else notify("Select multiple layers with Shift, then group them");
  };
  const fit = useCallback(() => {
    const el = workspace.current;
    if (!el) return;
    const scale = fittedZoom(el, activePage.width, activePage.height, 1);
    setZoom(scale);
    focusBoard(activePage.id, scale);
  }, [activePage.id, activePage.width, activePage.height, focusBoard]);
  const fitAll = () => {
    const el = workspace.current;
    if (!el) return;
    const width = boardWidth;
    const height = Math.max(...project.pages.map((p) => p.height));
    const scale = fittedZoom(el, width, height, 1);
    setZoom(scale);
    setPan({ x: -(width / 2 - project.pages[0].width / 2) * scale,
      y: -(height / 2 - project.pages[0].height / 2) * scale });
  };
  const changeZoom = (next: number, origin?: { x: number; y: number }) => {
    const scale = Math.max(0.01, Math.min(2.5, next));
    const ratio = scale / zoom;
    const scene = workspace.current?.querySelector(".canvas-scene")?.getBoundingClientRect();
    setPan((p) => origin && scene
      ? { x: p.x + (origin.x - scene.left - scene.width / 2) * (1 - ratio),
          y: p.y + (origin.y - scene.top - scene.height / 2) * (1 - ratio) }
      : { x: p.x * ratio, y: p.y * ratio });
    setZoom(scale);
  };
  const saveFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadProject = () => {
    commit();
    const s = useProject.getState();
    saveFile(
      new Blob(
        [
          JSON.stringify(
            { version: 1, name: s.name, pages: s.pages, activeId: s.activeId },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      `${s.name}.framelab`,
    );
    notify("Project downloaded");
    setMenu(false);
  };
  const exportDesign = async () => {
    const c = canvas.current;
    if (!c) return;
    setExporting(true);
    try {
      c.discardActiveObject();
      const oldZoom = c.getZoom();
      const oldWidth = c.width;
      const oldHeight = c.height;
      c.setDimensions({ width: activePage.width, height: activePage.height });
      c.setZoom(1);
      c.renderAll();
      try {
        const filename = `${project.name.toLowerCase().replaceAll(" ", "-")}-${activePage.name.toLowerCase().replaceAll(" ", "-")}`;
        if (format === "SVG") {
          saveFile(
            new Blob([exportSVG(c)], { type: "image/svg+xml" }),
            `${filename}.svg`,
          );
        } else {
          const data = c.toDataURL({
            format: "png",
            multiplier: Number(exportScale),
          });
          if (format === "PDF") {
            const { jsPDF } = await import("jspdf");
            const pdf = new jsPDF({
              orientation:
                activePage.width > activePage.height ? "landscape" : "portrait",
              unit: "px",
              format: [activePage.width, activePage.height],
            });
            pdf.addImage(
              data,
              "PNG",
              0,
              0,
              activePage.width,
              activePage.height,
            );
            pdf.save(`${filename}.pdf`);
          } else {
            const response = await fetch(data);
            saveFile(await response.blob(), `${filename}.png`);
          }
        }
      } finally {
        c.setDimensions({ width: oldWidth, height: oldHeight });
        c.setZoom(oldZoom);
        c.renderAll();
      }
      setModal(null);
      notify(`${format} exported successfully`);
    } catch {
      notify("Export failed. Please try a smaller export size.");
    } finally {
      setExporting(false);
    }
  };
  const newPage = () => {
    commit();
    const s = useProject.getState();
    const id = crypto.randomUUID();
    s.commit(
      [
        ...s.pages,
        {
          id,
          name: `Artboard ${s.pages.length + 1}`,
          json: null,
          width: 540,
          height: 700,
        },
      ],
      id,
    );
    focusBoard(id, zoom);
    notify("New artboard created");
  };
  const createTemplate = async () => {
    commit();
    const template = new Canvas(document.createElement("canvas"), {
      width: 540,
      height: 700,
    });
    try {
      await seedCanvas(template);
      const heading = template
        .getObjects()
        .find(
          (object) =>
            (object as DesignObject).layerName === "Let good things grow.",
        ) as Textbox;
      heading.set({ text: "Room\nto grow.", fontSize: 88 });
      Object.assign(heading, { layerName: "Room to grow." });
      template.renderAll();
      const state = useProject.getState();
      const id = crypto.randomUUID();
      state.commit(
        [
          ...state.pages,
          {
            id,
            name: "Room to grow",
            width: 540,
            height: 700,
            json: JSON.stringify(template.toJSON()),
            thumbnail: template.toDataURL({ format: "png", multiplier: 0.18 }),
          },
        ],
        id,
      );
      setTool("select");
      setLeftOpen(false);
      focusBoard(id, zoom);
      notify("Template added. Make it yours.");
    } catch {
      notify("This template could not be opened. Please try again.");
    } finally {
      void template.dispose();
    }
  };
  useEffect(() => {
    const key = async (e: KeyboardEvent) => {
      if (modal) {
        if (e.key === "Escape") setModal(null);
        return;
      }
      if (activeDrawer) return;
      const target = e.target as HTMLElement;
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
          c.setActiveObject(new ActiveSelection(c.getObjects(), { canvas: c }));
          sync();
        }
      } else if (mod && e.key.toLowerCase() === "c") {
        const obj = canvas.current?.getActiveObject();
        if (obj) clipboard.current = await obj.clone();
      } else if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        const c = canvas.current;
        if (c) {
          const obj = await clipboard.current.clone();
          obj.set({ left: obj.left + 20, top: obj.top + 20 });
          c.add(named(obj, "Pasted element"));
          c.setActiveObject(obj);
          commit();
        }
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      } else if (e.key === "Escape") {
        canvas.current?.discardActiveObject();
        setModal(null);
        setMenu(false);
        setLeftOpen(false);
        setRightOpen(false);
        sync();
      } else if (e.key === "v") setTool("select");
      else if (e.key === "h" || e.code === "Space") {
        e.preventDefault();
        setTool("hand");
      } else if (e.key === "t") addText();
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
          obj.set({
            left:
              obj.left +
              (e.key === "ArrowLeft"
                ? -step
                : e.key === "ArrowRight"
                  ? step
                  : 0),
            top:
              obj.top +
              (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0),
          });
          obj.setCoords();
          canvas.current?.requestRenderAll();
          commit();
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
    activeDrawer,
  ]);
  const setBackground = (color: string) => {
    if (!canvas.current) return;
    canvas.current.backgroundColor = color;
    commit();
  };
  const changeTool = (value: Tool) => {
    setTool(value);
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
    if (value === "templates") setTab("templates");
  };
  const inputProject = async (file: File) => {
    try {
      if (file.size > 20 * 1024 * 1024)
        throw new Error("Project file is too large");
      const data = parseProject(JSON.parse(await file.text()));
      project.restore(data);
      setModal(null);
      notify("Project opened");
    } catch {
      notify("Choose a valid FrameLab project file");
    }
  };
  const isText = selection instanceof Textbox;
  const fill = typeof selection?.fill === "string" ? selection.fill : "#294836";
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
  const filteredIcons = iconLibrary.filter((entry) =>
    (iconCategory === "All icons" || entry.category === iconCategory) &&
    `${entry.name} ${entry.category} ${entry.tags}`.toLowerCase().includes(query.toLowerCase()),
  );
  const dragStart = useRef({ x: 0, y: 0, px: 0, py: 0, active: false });
  const touchPoints = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#editor">
        Skip to editor
      </a>
      <header className="app-header" inert={!!activeDrawer || !!modal}>
        <button
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setModal("projects");
          }}
          aria-label="FrameLab projects"
        >
          <span className="brand-symbol">
            <Flower size={27} />
          </span>
          <span>
            frame<span className="brand-light">lab</span>
            <span className="brand-dot">.</span>
          </span>
        </button>
        <div className="header-divider" />
        <TooltipButton
          className="back-button"
          onClick={() => setModal("projects")}
          title="Back to projects"
          aria-label="Back to projects"
        >
          <ArrowLeft size={16} />
        </TooltipButton>
        <div className="project-title">
          <input
            aria-label="Project name"
            maxLength={100}
            value={project.name}
            onChange={(e) => project.rename(e.target.value)}
            style={{ width: Math.max(100, project.name.length * 7.5) }}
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
        <span className="project-tag">Personal project</span>
        <div className="header-utilities">
          <div
            className={`header-save ${project.savedLocally ? "" : "storage-warning"}`}
            title={
              project.savedLocally
                ? "All changes saved in this browser"
                : "Storage full. Download your project."
            }
            role="status"
            aria-label={project.savedLocally ? "All changes saved in this browser" : "Storage full. Download your project."}
          >
            <CheckCheck size={16} />
            <span>
              {project.savedLocally
                ? "All changes saved"
                : "Storage full · Download project"}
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
          <TooltipButton
            className="avatar"
            onClick={() =>
              notify(
                "Your personal workspace. Projects are saved in this browser.",
              )
            }
            title="Your workspace"
          >
            JD
          </TooltipButton>
          <button
            className="outline-button preview-button"
            aria-label="Preview design"
            onClick={() => {
              const c = canvas.current;
              if (!c) return;
              c.discardActiveObject();
              c.renderAll();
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
          <button className="primary-button" onClick={() => setModal("export")}>
            <ArrowUpFromLine size={15} />
            <span>Export</span>
            <ChevronDown size={13} />
          </button>
        </div>
        {menu && (
          <div className="project-menu" id="project-menu">
            <button
              onClick={() => {
                setModal("projects");
                setMenu(false);
              }}
            >
              <FolderOpen size={15} />
              Your projects
            </button>
            <button onClick={downloadProject}>
              <Download size={15} />
              Download project <kbd>⌘ S</kbd>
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
            <button
              onClick={() => {
                setModal("shortcuts");
                setMenu(false);
              }}
            >
              <Keyboard size={15} />
              Keyboard shortcuts
            </button>
            <button onClick={toggleTheme}>
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              Switch to {theme === "dark" ? "light" : "dark"} theme
            </button>
          </div>
        )}
      </header>
      <div className="editor-body" inert={!!modal}>
        <nav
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
              label="Editor help"
              onClick={() => setModal("shortcuts")}
            />
            <button
              className="rail-avatar"
              aria-label="Your projects"
              onClick={() => setModal("projects")}
            >
              JD
            </button>
          </div>
        </nav>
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
        <aside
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
                tab === "assets" || tab === "templates" ? "selected" : ""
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
                      <span>{o.layerName || o.type}</span>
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
              <div className="asset-search">
                <Search size={15} />
                <input
                  placeholder="Search your inspiration"
                  aria-label="Search assets"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd>⌘ K</kbd>
              </div>
              <div className="asset-categories">
                {["All", "Shapes", "Text", "Photos", "Icons"].map((t) => (
                  <button
                    key={t}
                    className={assetTab === t ? "selected" : ""}
                    onClick={() => {
                      setAssetTab(t);
                      setTab("assets");
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="asset-scroll">
                {tab === "templates" ? (
                  <>
                    <div className="section-heading">
                      <h2>Made for a fresh start</h2>
                      <Sparkles size={15} />
                    </div>
                    <button
                      className="template-preview"
                      onClick={() => {
                        void createTemplate();
                      }}
                    >
                      <div className="template-art">
                        <span>
                          Room
                          <br />
                          to grow.
                        </span>
                        <Leaf size={50} />
                      </div>
                      <span>
                        Botanical collection <ArrowUpRight size={14} />
                      </span>
                    </button>
                    <button className="upload-button" onClick={newPage}>
                      <Plus size={16} />
                      Start with a blank canvas
                    </button>
                  </>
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
                            {["All icons", "Nature", "Symbols", "Arrows", "Interface", "Media"].map((category) => <option key={category}>{category}</option>)}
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
                          onClick={() => addText()}
                        >
                          Add a heading<span>H1</span>
                        </button>
                        <button
                          className="text-asset subheading-asset"
                          draggable onDragStart={(e) => e.dataTransfer.setData("text-kind", "subheading")}
                          onClick={() => addText("subheading")}
                        >
                          Add a subheading<span>H2</span>
                        </button>
                        <button
                          className="text-asset body-asset"
                          draggable onDragStart={(e) => e.dataTransfer.setData("text-kind", "body")}
                          onClick={() => addText("body")}
                        >
                          Add a little body text<span>Body</span>
                        </button>
                      </section>
                    )}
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
        </aside>
        <main
          className="main-editor"
          id="editor"
          tabIndex={-1}
          inert={!!activeDrawer}
          aria-label="Design editor"
        >
          <div className="canvas-toolbar">
            <div className="toolbar-group">
              <IconButton
                icon={Undo2}
                label="Undo (Ctrl Z)"
                onClick={() => project.travel(-1)}
                disabled={project.historyIndex === 0}
              />
              <IconButton
                icon={Redo2}
                label="Redo (Ctrl Shift Z)"
                onClick={() => project.travel(1)}
                disabled={project.historyIndex >= project.history.length - 1}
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
              const point = dropPoint({ x: e.clientX, y: e.clientY }, surface.getBoundingClientRect(), page);
              const placement = { ...point, canvas: c, pageId };
              activateCanvas(pageId, c);
              const kind = e.dataTransfer.getData("shape");
              const image = e.dataTransfer.getData("image");
              const icon = e.dataTransfer.getData("icon");
              const text = e.dataTransfer.getData("text-kind");
              if (kind) add(kind, placement);
              else if (icon) void addIcon(icon, placement);
              else if (text) addText(text, placement);
              else if (image) void addImage(image, placement);
              else {
                for (const file of e.dataTransfer.files) {
                  if (!file.type.startsWith("image/")) continue;
                  const reader = new FileReader();
                  reader.onload = () => void addImage(reader.result as string, placement);
                  reader.readAsDataURL(file);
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
                };
                dragStart.current.active = false;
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
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button") || pinch.current)
                return;
              if (tool === "hand" || e.button === 1) {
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
              width: project.pages[0].width * zoom,
              height: project.pages[0].height * zoom,
              transform: `translate(${pan.x}px,${pan.y}px)`,
            }}>
              {boardLayout.map(({ page, x, y }, index) => <ArtboardCanvas
                key={page.id} page={page} index={index} x={x} y={y}
                active={page.id === project.activeId} zoom={zoom} hand={tool === "hand"}
                snap={snap} register={registerCanvas} activate={activateCanvas}
                change={commitCanvas} refresh={sync} error={notify}
              />)}
            </div>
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
                label="Fit artboard to screen"
                onClick={fit}
              />
              <IconButton icon={Grid2X2} label="Fit all artboards" onClick={fitAll} />
            </div>
          </div>
          <div className="artboard-bar">
            <div className="pages-label">
              <Layers size={15} />
              <span>Artboards</span>
              <span className="count-badge">{project.pages.length}</span>
            </div>
            <div className="page-list">
              {project.pages.map((page, index) => (
                <button
                  key={page.id}
                  className={`page-tab ${page.id === project.activeId ? "selected" : ""}`}
                  aria-current={
                    page.id === project.activeId ? "page" : undefined
                  }
                  onClick={() => {
                    commit();
                    project.navigate(page.id);
                    focusBoard(page.id, zoom);
                  }}
                >
                  <div className="page-thumbnail">
                    {page.thumbnail ? (
                      <img src={page.thumbnail} alt="" />
                    ) : (
                      <Frame size={16} />
                    )}
                  </div>
                  <div>
                    <span>{page.name}</span>
                    <small>{String(index + 1).padStart(2, "0")}</small>
                  </div>
                </button>
              ))}
              <TooltipButton
                className="add-artboard"
                onClick={newPage}
                title="Add artboard"
                aria-label="Add artboard"
              >
                <Plus size={17} />
              </TooltipButton>
            </div>
            <IconButton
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
            />
          </div>
        </main>
        <aside
          id="properties-panel"
          className={`properties-panel ${propertiesDrawerOpen ? "mobile-open" : ""}`}
          role={propertiesDrawerOpen ? "dialog" : undefined}
          aria-modal={propertiesDrawerOpen || undefined}
          aria-label="Design properties"
          inert={!propertiesDrawerOpen && (propertiesDrawer || !!activeDrawer)}
        >
          <div className="properties-tabs">
            {["Design", "Arrange"].map((t) => (
              <button
                key={t}
                className={inspectorTab === t ? "selected" : ""}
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
            {inspectorTab === "Arrange" ? (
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
                <div className="properties-section">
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
                </div>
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
                              : "Shape"
                        : "Artboard"}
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
                    aria-label={selection ? "Layer name" : "Artboard name"}
                    value={selection?.layerName || activePage.name}
                    onChange={(e) => {
                      if (selection) {
                        Object.assign(selection, { layerName: e.target.value });
                        commit();
                      } else
                        project.commit(
                          project.pages.map((p) =>
                            p.id === activePage.id
                              ? { ...p, name: e.target.value }
                              : p,
                          ),
                        );
                    }}
                  />
                  <div className="property-grid">
                    <label>
                      <span>W</span>
                      <input
                        aria-label="Width"
                        type="number"
                        value={Math.round(
                          selection?.getScaledWidth() || activePage.width,
                        )}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (!Number.isFinite(n) || n < 1 || n > 8000) return;
                          if (selection)
                            patch({
                              scaleX:
                                (selection.scaleX * n) /
                                selection.getScaledWidth(),
                            });
                          else
                            project.commit(
                              project.pages.map((p) =>
                                p.id === activePage.id ? { ...p, width: n } : p,
                              ),
                            );
                        }}
                      />
                    </label>
                    <label>
                      <span>H</span>
                      <input
                        aria-label="Height"
                        type="number"
                        value={Math.round(
                          selection?.getScaledHeight() || activePage.height,
                        )}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (!Number.isFinite(n) || n < 1 || n > 8000) return;
                          if (selection)
                            patch({
                              scaleY:
                                (selection.scaleY * n) /
                                selection.getScaledHeight(),
                            });
                          else
                            project.commit(
                              project.pages.map((p) =>
                                p.id === activePage.id
                                  ? { ...p, height: n }
                                  : p,
                              ),
                            );
                        }}
                      />
                    </label>
                  </div>
                  {selection && (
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
                  <div className="property-grid">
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
                  </div>
                </div>
                {isText && (
                  <div className="properties-section">
                    <div className="section-heading">
                      <h2>Typography</h2>
                      <Type size={14} />
                    </div>
                    <select
                      className="full-select"
                      aria-label="Font family"
                      value={selection.fontFamily}
                      onChange={(e) => patch({ fontFamily: e.target.value })}
                    >
                      {[
                        "Georgia",
                        "Arial",
                        "Times New Roman",
                        "Verdana",
                        "Courier New",
                      ].map((font) => (
                        <option key={font}>{font}</option>
                      ))}
                    </select>
                    <div className="property-grid">
                      <select
                        aria-label="Font weight"
                        value={String(selection.fontWeight)}
                        onChange={(e) => patch({ fontWeight: e.target.value })}
                      >
                        <option value="normal">Regular</option>
                        <option value="bold">Bold</option>
                        <option value="400">Regular</option>
                        <option value="700">Bold</option>
                      </select>
                      <label>
                        <Type size={13} />
                        <input
                          aria-label="Font size"
                          type="number"
                          value={selection.fontSize}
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
                        active={selection.fontWeight === "bold"}
                        onClick={() =>
                          patch({
                            fontWeight:
                              selection.fontWeight === "bold"
                                ? "normal"
                                : "bold",
                          })
                        }
                      />
                      <IconButton
                        icon={Italic}
                        label="Italic text"
                        active={selection.fontStyle === "italic"}
                        onClick={() =>
                          patch({
                            fontStyle:
                              selection.fontStyle === "italic"
                                ? "normal"
                                : "italic",
                          })
                        }
                      />
                      <IconButton
                        icon={Underline}
                        label="Underline text"
                        active={selection.underline}
                        onClick={() =>
                          patch({ underline: !selection.underline })
                        }
                      />
                      <span className="toolbar-divider" />
                      <IconButton
                        icon={AlignLeft}
                        label="Text align left"
                        active={selection.textAlign === "left"}
                        onClick={() => patch({ textAlign: "left" })}
                      />
                      <IconButton
                        icon={AlignCenter}
                        label="Text align center"
                        active={selection.textAlign === "center"}
                        onClick={() => patch({ textAlign: "center" })}
                      />
                      <IconButton
                        icon={AlignRight}
                        label="Text align right"
                        active={selection.textAlign === "right"}
                        onClick={() => patch({ textAlign: "right" })}
                      />
                    </div>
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
                      onChange={(e) => setFormat(e.target.value)}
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
                    Export {selection ? "design" : "artboard"}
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
        </aside>
      </div>
      <input
        type="file"
        className="hidden-input"
        ref={imageInput}
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            const reader = new FileReader();
            reader.onload = () => void addImage(reader.result as string);
            reader.readAsDataURL(file);
          }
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
          {toast}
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
            className={`modal ${modal === "shortcuts" ? "shortcuts-modal" : modal === "preview" ? "preview-modal" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "export"
                ? "Export your design"
                : modal === "projects"
                  ? "Your projects"
                  : modal === "preview"
                    ? "Design preview"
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
            {modal === "preview" ? (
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
                  {activePage.thumbnail && (
                    <img
                      src={activePage.thumbnail}
                      alt="Preview of the design to export"
                    />
                  )}
                  <div>
                    <strong>{activePage.name}</strong>
                    <span>
                      {activePage.width} × {activePage.height} px
                    </span>
                  </div>
                  <Check size={17} />
                </div>
                <label className="modal-field">
                  File format
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    <option value="PNG">PNG — High-quality image</option>
                    <option value="SVG">SVG — Scalable vector</option>
                    <option value="PDF">PDF — Ready to print</option>
                  </select>
                </label>
                <label className="modal-field">
                  Resolution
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
              <>
                <div className="modal-icon">
                  <Flower size={26} />
                </div>
                <h2>Your little creative corner.</h2>
                <p>
                  Your current project is saved automatically in this browser.
                </p>
                <button className="project-card" onClick={() => setModal(null)}>
                  {activePage.thumbnail && (
                    <img
                      src={activePage.thumbnail}
                      alt="Current project thumbnail"
                    />
                  )}
                  <div>
                    <strong>{project.name}</strong>
                    <span>
                      {project.pages.length} artboard
                      {project.pages.length !== 1 ? "s" : ""} · Saved locally
                    </span>
                  </div>
                  <ChevronRight size={18} />
                </button>
                <button
                  className="primary-button modal-primary"
                  onClick={() => {
                    setModal(null);
                    newPage();
                  }}
                >
                  <FilePlus2 size={16} />
                  Add a blank artboard
                </button>
                <div className="project-file-actions">
                  <button onClick={() => importing.current?.click()}>
                    <FolderOpen size={16} />
                    Open a project
                  </button>
                  <button onClick={downloadProject}>
                    <Download size={16} />
                    Save a project file
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
