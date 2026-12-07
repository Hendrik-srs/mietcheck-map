/**
 * Records the demo clip for the README.
 *
 *   node scripts/record-demo.mjs [baseUrl] [outDir]
 *
 * Drives Chrome with Playwright, collects every frame it draws through the
 * DevTools screencast, and lets ffmpeg turn them into demo.mp4 and demo.gif.
 * Re-run it after design changes so the clip never shows an old version.
 *
 * Needs ffmpeg and an installed Chrome.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3100";
const out = process.argv[3] ?? "docs";
const SIZE = { width: 1280, height: 800 };

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: SIZE,
  locale: "de-DE",
  colorScheme: "light",
  deviceScaleFactor: 1,
});

// The real pointer is not part of a screencast, so draw one.
await context.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.style.cssText =
      "position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;" +
      "background:rgb(18 21 32/.28);border:2px solid #fff;box-shadow:0 1px 6px rgb(0 0 0/.35);" +
      "pointer-events:none;transition:scale .15s;transform:translate(-100px,-100px)";
    document.documentElement.append(dot);
    addEventListener("mousemove", (e) => (dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
    addEventListener("mousedown", () => (dot.style.scale = "0.65"), true);
    addEventListener("mouseup", () => (dot.style.scale = "1"), true);
  });
});

const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const dir = mkdtempSync(join(tmpdir(), "demo-"));
const frames = [];
let recording = false;

cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  if (!recording) return;
  const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, at: metadata.timestamp });
});

const pause = (ms) => page.waitForTimeout(ms);
let mouse = { x: 640, y: 720 };

/** Moves like a hand: eased, over a duration that grows with the distance. */
async function moveTo(x, y) {
  const from = { ...mouse };
  const steps = Math.max(12, Math.round(Math.hypot(x - from.x, y - from.y) / 22));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = t * t * (3 - 2 * t);
    await page.mouse.move(from.x + (x - from.x) * ease, from.y + (y - from.y) * ease);
    await pause(14);
  }
  mouse = { x, y };
}

async function pointAt(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not on screen: ${locator}`);
  await moveTo(box.x + box.width / 2, box.y + box.height / 2);
}

async function click(locator) {
  await pointAt(locator);
  await pause(160);
  await page.mouse.down();
  await pause(90);
  await page.mouse.up();
}

async function scrollTo(y, ms = 900) {
  await page.evaluate(
    ([target, duration]) =>
      new Promise((done) => {
        document.documentElement.style.scrollBehavior = "auto";
        const from = window.scrollY;
        const start = performance.now();
        const step = (now) => {
          const t = Math.min(1, (now - start) / duration);
          window.scrollTo(0, from + (target - from) * (t * t * (3 - 2 * t)));
          if (t < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
    [y, ms],
  );
}

/** Loads a page off camera, so the clip has no loading gaps. */
async function cut(path, ready) {
  recording = false;
  await page.goto(base + path, { waitUntil: "load" });
  await ready?.();
  recording = true;
}

try {
  // Warm caches so the map tiles are there when the camera arrives.
  await page.goto(`${base}/karte`);
  await page.getByText("Ranking 2025").waitFor({ timeout: 30_000 });
  await pause(1500);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 });

  // 1 — thirteen years of rents
  await cut("/");
  await page.getByRole("button", { name: "Erneut abspielen" }).waitFor({ timeout: 30_000 });
  await pause(900);

  // 2 — the check
  await click(page.getByRole("main").getByRole("link", { name: "Miete prüfen" }).first());
  await page.getByRole("button", { name: "Beispiel ausfüllen" }).waitFor();
  await pause(500);
  await scrollTo(230, 600);
  await click(page.getByRole("button", { name: "Beispiel ausfüllen" }));
  await page.getByText("pro m²").first().waitFor();
  await pause(700);
  await scrollTo(560, 700);
  await click(page.getByRole("button", { name: "Miete prüfen" }));
  await page.getByTestId("check-result").waitFor();
  await pause(1300);
  await scrollTo(260, 500);
  await pause(1700);
  await scrollTo(800, 1000);
  await pause(1500);

  // 3 — the map
  await cut("/karte");
  await page.getByText("Ranking 2025").waitFor({ timeout: 30_000 });
  await pause(1700);
  await click(page.getByRole("button", { name: /Zeitreise/ }));
  await page.getByText("Ranking 2016").waitFor({ timeout: 30_000 });
  await click(page.getByRole("button", { name: "Berlin", exact: true }));
  await pause(350);
  await click(page.getByRole("menuitem", { name: "Regensburg" }));
  await page.getByText("Ranking 2022").waitFor({ timeout: 30_000 });
  await pause(2000);

  // 4 — Regensburg
  await cut("/regensburg");
  await pause(2000);
  await moveTo(905, 425);
  await moveTo(815, 455);
  await moveTo(900, 520);
  await pause(500);
  const lab = page.getByRole("slider", { name: /Wohnfläche/ });
  const top = await lab.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await scrollTo(top - 200, 1200);
  await pause(400);
  const track = await lab.boundingBox();
  const y = track.y + track.height / 2;
  const at = (sqm) => track.x + 8 + ((sqm - 20) / 140) * (track.width - 16);
  await moveTo(at(60), y);
  await page.mouse.down();
  await moveTo(at(24), y);
  await pause(300);
  await moveTo(at(95), y);
  await page.mouse.up();
  await click(page.getByText("Einbauküche", { exact: true }));
  await pause(1400);

  recording = false;
  await cdp.send("Page.stopScreencast");
} finally {
  await browser.close();
}

// A frame lasts until the next one arrives; cuts must not freeze the picture.
const MAX_HOLD_S = 1.2;
const list = frames.map(({ file, at }, i) => {
  const next = frames[i + 1]?.at ?? at + 0.5;
  return `file '${file}'\nduration ${Math.min(MAX_HOLD_S, Math.max(0.001, next - at)).toFixed(4)}`;
});
const listFile = join(dir, "frames.txt");
writeFileSync(listFile, `${list.join("\n")}\nfile '${frames[frames.length - 1].file}'\n`);

mkdirSync(out, { recursive: true });
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const mp4 = join(out, "demo.mp4");
ffmpeg("-f", "concat", "-safe", "0", "-i", listFile, "-vf", "setpts=PTS/1.25,fps=30,scale=1280:-2:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-movflags", "+faststart", mp4);
// GitHub shows GIFs inline in a README; videos only as a link.
ffmpeg("-i", mp4, "-vf", "setpts=PTS/1.5,fps=9,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", join(out, "demo.gif"));
rmSync(dir, { recursive: true, force: true });
console.log(`${frames.length} frames → ${mp4}, ${join(out, "demo.gif")}`);
