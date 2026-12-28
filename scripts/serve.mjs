// Serve a production build without Vite, so checks exercise the files that ship.
// Usage: node scripts/serve.mjs [directory] [port]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fakeWriter } from "../server/fake.js";

const types = {
  ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".woff2": "font/woff2", ".ttf": "font/ttf", ".pdf": "application/pdf", ".wasm": "application/wasm",
};

// Use the headers the live site sends, so a security rule that breaks a feature fails the checks here first.
// Caching is left out, because every check needs the newest build.
const rules = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).headers
  .map(({ source, headers }) => ({ matches: new RegExp(`^${source}$`), headers: headers.filter(({ key }) => key !== "Cache-Control") }));

export function serve(directory = "dist", port = 0) {
  const root = path.resolve(directory), seen = [], write = fakeWriter();
  const server = http.createServer(async (request, response) => {
    // Every address asked for, so checks can show what the server never receives.
    seen.push(request.url);
    // AI writing help, answered by a stand-in for the model.
    if (await write(request, response)) return;
    const { pathname } = new URL(request.url, "http://localhost");
    let file = path.join(root, path.normalize(decodeURIComponent(pathname)));
    if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    const found = fs.existsSync(file);
    if (!found) file = path.join(root, "404.html");
    if (!fs.existsSync(file)) { response.writeHead(404).end(); return; }
    for (const { matches, headers } of rules) if (matches.test(pathname)) for (const { key, value } of headers) response.setHeader(key, value);
    response.writeHead(found ? 200 : 404, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({ url: `http://localhost:${server.address().port}/`, seen, close: () => server.close() }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve(process.argv[2], Number(process.argv[3] || 4173));
  console.log(`Serving ${process.argv[2] || "dist"} at ${url}`);
}
