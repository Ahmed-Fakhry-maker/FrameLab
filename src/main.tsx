import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "./index.css";
import App from "./App.tsx";
import { arabicFonts } from "./arabicFonts.ts";
import { boot } from "./files.ts";
import { bundledFonts, loadFonts } from "./fonts.ts";
import { idle } from "./render.ts";
import { useProject } from "./store.ts";

/** Fetch what exporting and reopening files need while idle, so both still work offline. */
function prepareForOffline() {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  setTimeout(async () => {
    // Arabic fonts are larger, and are fetched when a page uses them.
    for (const font of bundledFonts.filter((name) => !arabicFonts.includes(name))) {
      await idle(2000);
      await loadFonts([font]);
    }
    await idle(2000);
    await import("./pdf.ts").then((pdf) => pdf.prepare()).catch(() => {});
  }, 1500);
}

/** Once there is work to lose, ask the browser not to clear it when the disk fills up. */
function keepWork() {
  const stop = useProject.subscribe((now, before) => {
    if (now.pages === before.pages) return;
    stop();
    void navigator.storage?.persist?.().catch(() => {});
  });
}

const root = createRoot(document.getElementById("root")!);
// Most projects open before anyone would notice a loading message.
const slow = setTimeout(
  () => root.render(<div className="app-loading" role="status">Opening your project…</div>), 250);
void boot().finally(() => clearTimeout(slow)).then(
  () => { root.render(<App />); prepareForOffline(); keepWork(); },
  () => root.render(
    <div className="app-loading" role="alert">
      FrameLab could not start. Your saved project has not been changed. Reload the page to try again.
    </div>,
  ),
);
