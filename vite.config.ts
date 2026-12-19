import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

/** Opening some PDFs needs character maps, standard fonts, and decoders. Browsers only load them when one does. */
function pdfFiles(): Plugin {
  // The decoders' WebAssembly versions are left out: the site's security rules do not allow them.
  const root = path.resolve("node_modules/pdfjs-dist"), folders = ["cmaps", "standard_fonts", "wasm"];
  return {
    name: "framelab-pdf-files",
    generateBundle() {
      for (const folder of folders) for (const name of fs.readdirSync(path.join(root, folder)).filter((file) => !file.endsWith(".wasm")))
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
const { version } = JSON.parse(fs.readFileSync("package.json", "utf8")) as { version: string };
// Link previews need full addresses. Vercel gives the production domain to each build.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = (process.env.SITE_URL ?? (host ? `https://${host}` : "")).replace(/\/+$/, "");

/** Add the address of the page and of its preview picture, once the domain is known. */
const sharing = (): Plugin => ({
  name: "framelab-sharing",
  transformIndexHtml: () => site ? [
    { tag: "link", attrs: { rel: "canonical", href: `${site}/` }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:url", content: `${site}/` }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image", content: `${site}/share.png` }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:width", content: "1200" }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:height", content: "630" }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:alt", content: "The FrameLab editor with a botanical poster" }, injectTo: "head" },
  ] : [],
});

/** Publish the license of every package and font that is part of the build. */
const licenses = (): Plugin => ({
  name: "framelab-licenses",
  apply: "build",
  generateBundle() {
    const folders = new Set<string>();
    for (const id of this.getModuleIds()) {
      const found = /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id);
      if (found) folders.add(path.normalize(found[1]));
    }
    const packages = [...folders].filter((folder) => fs.existsSync(path.join(folder, "package.json"))).map((folder) => {
      const { name, version, license } = JSON.parse(fs.readFileSync(path.join(folder, "package.json"), "utf8"));
      const file = fs.readdirSync(folder).find((item) => /^(licen[cs]e|copying)/i.test(item));
      return { title: `${name} ${version}`, license, text: file ? fs.readFileSync(path.join(folder, file), "utf8").trim() : "" };
    }).sort((a, b) => a.title.localeCompare(b.title, "en"))
      // The same version can be installed in more than one folder.
      .filter(({ title }, index, all) => title !== all[index - 1]?.title);
    const line = "=".repeat(72);
    this.emitFile({
      type: "asset", fileName: "licenses.txt",
      source: [
        "FrameLab uses the open source software and fonts below. Thank you to the people who make them.",
        ...packages.map(({ title, license, text }) => `${line}\n${title}\nLicense: ${license}\n${line}\n\n${text || "The package does not include a license text."}`),
      ].join("\n\n").replace(/\r\n/g, "\n") + "\n",
    });
  },
});

// https://vite.dev/config/
export default defineConfig({
  // Keep the development overlay from covering touch controls in the editor.
  devtools: process.env.FRAMELAB_DEVTOOLS === "1" ? { apply: "serve" } : false,
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), tailwindcss(), sharing(), licenses(), pdfFiles()],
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
