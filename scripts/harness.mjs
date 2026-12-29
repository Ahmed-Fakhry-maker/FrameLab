// Small Chrome DevTools Protocol harness shared by the browser scripts.
// It launches an isolated headless profile and never touches the user's browser data.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const keyCodes = {
  Tab: 9, Enter: 13, Escape: 27, " ": 32, Delete: 46, Backspace: 8, End: 35, Home: 36,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
};

export function findChrome() {
  const chrome =
    process.env.CHROME_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].find((candidate) => fs.existsSync(candidate));
  if (!chrome) throw new Error("Set CHROME_PATH to an installed Chromium browser.");
  return chrome;
}

/** Read the port Chrome chose. Windows can lock the file, or show it empty, while Chrome is still writing it. */
export async function readPort(file, limit = 60000) {
  const deadline = Date.now() + limit;
  let reason = "the file is incomplete";
  while (Date.now() < deadline) {
    try {
      const [port, address] = fs.readFileSync(file, "utf8").split("\n");
      if (Number(port) && address) return port;
    } catch (error) {
      if (!["ENOENT", "EBUSY", "EPERM", "EACCES"].includes(error.code)) throw error;
      reason = error.code;
    }
    await sleep(100);
  }
  throw new Error(`Chrome did not start: ${reason}`);
}

export async function launch({ downloads, flags = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "framelab-check-"));
  const child = spawn(
    findChrome(),
    [
      "--headless=new",
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-gpu",
      "--window-size=1440,900",
      ...flags,
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const portFile = path.join(profile, "DevToolsActivePort");
  const port = await readPort(portFile);
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
    if (message.method === "Runtime.exceptionThrown")
      errors.push(
        message.params.exceptionDetails.exception?.description ||
          message.params.exceptionDetails.text,
      );
    // A feature the site's security rules block fails quietly in the page, so report it here.
    if (message.method === "Runtime.consoleAPICalled" && message.params.args[0]?.value === "blocked-by-policy")
      errors.push(`Blocked by the security policy: ${message.params.args[1]?.value}`);
  });
  const send = (method, params = {}, sessionId, limit = 120000) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out: ${method}`));
      }, limit);
      pending.set(id, (value) => {
        clearTimeout(timeout);
        if (value.error) reject(new Error(value.error.message));
        else resolve(value.result);
      });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  if (downloads) {
    fs.mkdirSync(downloads, { recursive: true });
    await send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: path.resolve(downloads),
    });
  }

  const openPage = async () => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const S = (method, params) => send(method, params, sessionId);
    await S("Page.enable");
    await S("Runtime.enable");
    await S("Page.addScriptToEvaluateOnNewDocument", { source:
      `addEventListener("securitypolicyviolation", (event) => console.error("blocked-by-policy", event.effectiveDirective + " " + event.blockedURI))` });
    const evaluate = async (expression) => {
      const result = await S("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails)
        throw new Error(
          result.exceptionDetails.exception?.description || result.exceptionDetails.text,
        );
      return result.result.value;
    };
    const until = async (expression, label = expression, attempts = 150) => {
      for (let i = 0; i < attempts; i++) {
        try {
          if (await evaluate(expression)) return;
        } catch (error) {
          // Chromium can replace the execution context between reload and polling.
          if (!/navigated or closed|context was destroyed|Cannot find context/.test(error.message))
            throw error;
        }
        await sleep(100);
      }
      throw new Error(`Not ready: ${label}`);
    };
    const viewport = (width, height, mobile = false) =>
      S("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    const goto = async (url) => {
      await S("Page.navigate", { url });
      await until(`document.readyState === 'complete' && location.href !== 'about:blank'`, url, 600);
    };
    const reload = async () => {
      await evaluate(`window.frameLabReloadPending = true`);
      await S("Page.reload");
      await until(`!window.frameLabReloadPending && document.readyState === 'complete'`, "reload", 600);
    };
    const screenshot = async (file) => {
      const { data } = await S("Page.captureScreenshot", { format: "png" });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, "base64"));
    };
    const click = async (selector) => {
      await evaluate(
        `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw Error('Missing control: ' + ${JSON.stringify(selector)}); el.click(); return true; })()`,
      );
      await sleep(130);
    };
    const clickText = async (text, scope = "document") => {
      await evaluate(
        `(() => { const el = [...${scope}.querySelectorAll('button')].find(e => e.textContent.trim() === ${JSON.stringify(text)}); if (!el) throw Error('Missing button: ' + ${JSON.stringify(text)}); el.click(); return true; })()`,
      );
      await sleep(130);
    };
    // Set a React-controlled field the way a user edit would.
    const fill = async (selector, value) => {
      await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) throw Error('Missing field: ' + ${JSON.stringify(selector)});
        const proto = el instanceof HTMLSelectElement ? HTMLSelectElement : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, ${JSON.stringify(String(value))});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await sleep(100);
    };
    const setFiles = async (selector, files) => {
      const { root } = await S("DOM.getDocument");
      const { nodeId } = await S("DOM.querySelector", { nodeId: root.nodeId, selector });
      await S("DOM.setFileInputFiles", { nodeId, files });
    };
    const key = async (value, modifiers = 0) => {
      await S("Input.dispatchKeyEvent", {
        type: "keyDown", key: value, modifiers,
        windowsVirtualKeyCode: keyCodes[value] ?? value.toUpperCase().charCodeAt(0),
      });
      await S("Input.dispatchKeyEvent", { type: "keyUp", key: value, modifiers });
      await sleep(130);
    };
    const close = () => send("Target.closeTarget", { targetId });
    return {
      S, evaluate, until, viewport, goto, reload, screenshot, click, clickText, fill, setFiles, key, close,
    };
  };

  const close = async () => {
    await send("Browser.close", {}, undefined, 3000).catch(() => {});
    ws.close();
    if (child.exitCode === null) {
      try {
        if (process.platform === "win32")
          execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
            stdio: "ignore", windowsHide: true,
          });
        else child.kill();
      } catch { child.kill(); }
    }
    await sleep(300);
    // Windows keeps the files locked for a moment after Chrome ends. Without retries, every run
    // left its 10 to 90 MB profile behind, and 365 of them once filled the disk.
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* Chrome may still hold a handle. */ }
  };
  return { openPage, close, errors };
}

/** The files in a folder and when each last changed, to compare with later. */
export const listDownloads = (directory) => new Map(fs.readdirSync(directory).map((name) =>
  [name, fs.statSync(path.join(directory, name), { throwIfNoEntry: false })?.mtimeMs]));

/** `before` is a set of names, or a list from `listDownloads` to also notice a reused name. */
export async function waitForDownload(directory, before, extension, limit = 120000) {
  const deadline = Date.now() + limit;
  const isNew = (name) => !before.has(name) || (before instanceof Map &&
    before.get(name) !== fs.statSync(path.join(directory, name), { throwIfNoEntry: false })?.mtimeMs);
  const sizeOf = (name) => fs.statSync(path.join(directory, name), { throwIfNoEntry: false })?.size;
  while (Date.now() < deadline) {
    // Skip empty files. When a check moves a download before Chrome marks it as coming from the internet,
    // Windows leaves an empty file with the old name, which would hide the next download.
    const file = fs
      .readdirSync(directory)
      .find((name) => name.endsWith(extension) && isNew(name) && sizeOf(name));
    if (file) {
      // Chrome creates the final name before it finishes writing.
      const size = sizeOf(file);
      await sleep(80);
      if (size && sizeOf(file) === size) return path.join(directory, file);
    }
    await sleep(100);
  }
  throw new Error(`${extension} download did not finish`);
}
