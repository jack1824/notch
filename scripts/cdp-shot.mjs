// Browser check for Notch pages: screenshots of whole pages or sections, a width-overflow
// check and any console errors, through the Chrome DevTools Protocol with no dependencies.
// Uses Playwright's cached headless Chromium shell (~/Library/Caches/ms-playwright).
//
//   node scripts/cdp-shot.mjs <url> <width> <outPrefix> ["#section-id" | "text=Visible words" ...]
//
// With no selectors it captures the full page. A "text=" selector captures the block that
// contains that text, scrolled to the middle of the viewport (for scroll-triggered motion).
// Write output outside the repo (e.g. /tmp).
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, widthArg, outPrefix, ...selectors] = process.argv.slice(2);
const width = Number(widthArg);
const SHELL = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const profile = mkdtempSync(join(tmpdir(), "cdp-"));
const chrome = spawn(SHELL, [
  "--remote-debugging-port=0",
  `--user-data-dir=${profile}`,
  "--hide-scrollbars",
  `--window-size=${width},1000`,
  "about:blank",
]);

// Each run deletes its browser profile when it ends (left behind, they filled the disk), and
// Chrome picks a free debugging port (port 0, read back from DevToolsActivePort), so runs in
// parallel never attach to each other's browser.
const cleanup = () => {
  try { chrome.kill("SIGKILL"); } catch {}
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
};
process.on("exit", cleanup);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
let port = 0;
for (let i = 0; i < 100 && !port; i++) {
  await new Promise((r) => setTimeout(r, 100));
  try { port = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]) || 0; } catch {}
}
if (!port) throw new Error("Chrome did not report its debugging port");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    target = list.find((t) => t.type === "page");
  } catch {}
}
if (!target) throw new Error("no page target");

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map();
const events = [];
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method) events.push(msg);
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (msg) => (msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: width < 600,
});
await send("Page.navigate", { url });
for (let i = 0; i < 100 && !events.some((e) => e.method === "Page.loadEventFired"); i++) await sleep(100);
await sleep(2500);

async function evaluate(expression) {
  const { result } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return result.value;
}

async function capture(rect, file) {
  const { data } = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { ...rect, scale: 1 },
  });
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log("wrote", file, `${Math.round(rect.width)}x${Math.round(rect.height)}`);
}

const overflow = await evaluate(`(() => {
  const vw = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll("body *")]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.right > vw + 1 && getComputedStyle(e).position !== "fixed"; })
    .filter((e) => !e.closest("[data-allow-scroll], .overflow-x-auto, .overflow-auto"))
    .slice(0, 8)
    .map((e) => e.tagName.toLowerCase() + "." + String(e.className).split(" ").slice(0, 4).join(".") + " right=" + Math.round(e.getBoundingClientRect().right));
  return { page: document.documentElement.scrollWidth, viewport: vw, wide };
})()`);
console.log("width check", JSON.stringify(overflow));

if (selectors.length === 0) {
  const h = await evaluate("document.documentElement.scrollHeight");
  await capture({ x: 0, y: 0, width, height: h }, `${outPrefix}.png`);
} else {
  for (const [i, sel] of selectors.entries()) {
    // "text=Some words" finds the smallest element containing that text and captures its
    // parent block, scrolled to the middle of the viewport.
    const find = sel.startsWith("text=")
      ? `(() => { const t = ${JSON.stringify(sel.slice(5))}; const all = [...document.querySelectorAll("body *")].filter(e => e.children.length === 0 && e.textContent.includes(t)); return all[0]?.parentElement ?? null; })()`
      : `document.querySelector(${JSON.stringify(sel)})`;
    await evaluate(`(() => { const el = ${find}; if (el) el.scrollIntoView({ block: ${sel.startsWith("text=") ? '"center"' : '"start"'} }); })()`);
    await sleep(2200); // let scroll-triggered animations finish
    const box = await evaluate(`(() => {
      const el = ${find};
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height };
    })()`);
    if (!box) {
      console.log("missing", sel);
      continue;
    }
    await capture(box, `${outPrefix}-${i}.png`);
  }
}

const problems = events.filter(
  (e) =>
    e.method === "Runtime.exceptionThrown" ||
    (e.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(e.params.type)) ||
    (e.method === "Log.entryAdded" && ["error", "warning"].includes(e.params.entry.level)),
);
for (const p of problems) {
  const text =
    p.params.exceptionDetails?.exception?.description ??
    p.params.exceptionDetails?.text ??
    p.params.args?.map((a) => a.value ?? a.description).join(" ") ??
    p.params.entry?.text;
  console.log("PROBLEM", p.method, String(text).slice(0, 300));
}
console.log(problems.length ? `${problems.length} problems` : "no console errors or warnings");
ws.close();
chrome.kill();
process.exit(0);
