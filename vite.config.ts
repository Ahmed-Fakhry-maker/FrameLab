import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

/** Opening some PDFs needs character maps, standard fonts, and decoders. Browsers only load them when one does. */
function pdfFiles(): Plugin {
  const root = path.resolve("node_modules/pdfjs-dist"), folders = ["cmaps", "standard_fonts", "wasm", "iccs"];
  return {
    name: "framelab-pdf-files",
    generateBundle() {
      for (const folder of folders) for (const name of fs.readdirSync(path.join(root, folder)))
        this.emitFile({ type: "asset", fileName: `pdf/${folder}/${name}`, source: fs.readFileSync(path.join(root, folder, name)) });
    },
    configureServer(server) {
      server.middlewares.use("/pdf/", (request, response, next) => {
        const file = path.join(root, path.normalize(decodeURIComponent((request.url ?? "").split("?")[0])));
        if (!folders.some((folder) => file.startsWith(path.join(root, folder) + path.sep)) || !fs.existsSync(file)) { next(); return; }
        response.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : file.endsWith(".js") ? "text/javascript" : "application/octet-stream");
        fs.createReadStream(file).pipe(response);
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  // Keep the development overlay from covering touch controls in the editor.
  devtools: process.env.FRAMELAB_DEVTOOLS === "1" ? { apply: "serve" } : false,
  plugins: [react(), tailwindcss(), pdfFiles()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "canvas", test: /node_modules[\\/]fabric[\\/]/ },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
