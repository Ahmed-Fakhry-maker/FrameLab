import { useEffect, useState } from "react";
import { Redo2, Settings2, Undo2 } from "lucide-react";
import { CvDesignPanel } from "./CvDesignPanel";
import type { FlatProps } from "./DocEditor";
import { PageFields } from "./PageFields";
import { printPages } from "./print";
import { withSurface } from "./render";
import { ToolButton } from "./ToolButton";

/** Shows a CV's pages as they export, and changes how it looks. Its words are not edited here. */
export function CvView({ page, pages, onTravel, canUndo, canRedo, onPage, onCopy, onDelete, onExport, onChange, notify }: FlatProps) {
  const [sheets, setSheets] = useState<{ id: string; url: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState(false);
  const { json, width, height } = page;
  useEffect(() => {
    let current = true;
    const draw = async () => {
      const drawn = [];
      for (const sheet of await printPages({ id: "cv", name: "CV", type: "cv", json, width, height }))
        drawn.push({ id: sheet.id, url: await withSurface(sheet, (surface) => surface.toDataURL({ format: "png", multiplier: 1.5 })) });
      if (current) { setSheets(drawn); setFailed(false); }
    };
    draw().catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [json, width, height]);
  return <>
    <div className="flat-toolbar" role="toolbar" aria-label="CV tools">
      <ToolButton label="Undo (Ctrl Z)" icon={Undo2} onRun={() => onTravel(-1)} disabled={!canUndo} />
      <ToolButton label="Redo (Ctrl Shift Z)" icon={Redo2} onRun={() => onTravel(1)} disabled={!canRedo} />
      <span className="flat-space" />
      <ToolButton label="CV settings" icon={Settings2} onRun={() => setPanel(!panel)} active={panel} />
    </div>
    <div className="flat-body">
      <div className="doc-scroll cv-sheets" tabIndex={0} role="region" aria-label="CV pages">
        {failed ? <p role="alert">This CV could not be drawn.</p> : !sheets ? <p role="status">Drawing your CV…</p>
          : sheets.map(({ id, url }, index) => <img key={id} src={url} width={width} height={height} alt={`Page ${index + 1} of ${sheets.length}`} />)}
      </div>
      <aside className={`flat-panel ${panel ? "open" : ""}`} aria-label="CV settings">
        <PageFields page={page} kind="CV" onlyPage={pages.length < 2} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport} />
        <CvDesignPanel page={page} count={sheets?.length ?? null} onChange={onChange} notify={notify} />
      </aside>
    </div>
    <div className="flat-status">
      <span role="status">{sheets ? `${sheets.length} ${sheets.length === 1 ? "page" : "pages"}` : ""}</span>
    </div>
  </>;
}
