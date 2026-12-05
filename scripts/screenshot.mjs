/**
 * Screenshots via the Chrome DevTools Protocol — no Puppeteer, no extra
 * dependency (Node ≥ 22 ships WebSocket). Used for the README images and for
 * checking animations at real frame rate (the IDE preview throttles rAF).
 *
 *   node scripts/screenshot.mjs <url> <outPrefix> [width] [height] [scrollYs] [light|dark] [waitMs] [jsAction]
 *
 * Example — the check result with the demo example:
 *   node scripts/screenshot.mjs http://localhost:3000/check docs/screenshots/check 1440 900 0 light 3000 \
 *     'new Promise(r=>{[...document.querySelectorAll("button")].find(b=>b.innerText.includes("Beispiel")).click();
 *      setTimeout(()=>{document.querySelector("form button[type=submit]").click();setTimeout(r,6000)},3000)})'
 *
 * CHROME_PATH overrides the browser binary (defaults to macOS Chrome).
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, out, w = "1440", h = "900", ys = "0", scheme = "light", wait = "2500", action = ""] =
  process.argv.slice(2);
if (!url || !out) {
  console.error("usage: node scripts/screenshot.mjs <url> <outPrefix> [w] [h] [scrollYs] [light|dark] [waitMs] [jsAction]");
  process.exit(1);
}

const chromePath =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9300 + Math.floor(Math.random() * 600);
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), "cdp-"))}`,
    "--hide-scrollbars",
    "--no-first-run",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 50 && !targets; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  } catch {
    await sleep(200);
  }
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));

let seq = 0;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: Number(w),
  height: Number(h),
  deviceScaleFactor: 1,
  mobile: Number(w) < 600,
});
await send("Emulation.setEmulatedMedia", {
  features: [{ name: "prefers-color-scheme", value: scheme === "dark" ? "dark" : "light" }],
});
await send("Page.navigate", { url });
await sleep(Number(wait));

if (action) {
  const res = await send("Runtime.evaluate", { expression: action, awaitPromise: true });
  if (res.result?.exceptionDetails) console.error("action failed:", res.result.exceptionDetails.text);
}

let n = 0;
for (const y of ys.split(",")) {
  await send("Runtime.evaluate", { expression: `window.scrollTo({ top: ${Number(y)}, behavior: "instant" })` });
  await sleep(Number(wait));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const file = `${out}-${n++}.png`;
  writeFileSync(file, Buffer.from(shot.result.data, "base64"));
  console.log("wrote", file);
}

ws.close();
chrome.kill();
