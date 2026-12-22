import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = [
  "/",
  "/check",
  "/regensburg",
  "/bezirke",
  "/bezirk/neukoelln",
  "/quellen",
  "/projekt",
  "/karte",
];

/** Scrolls through once so everything that fades in on scroll is on screen. */
async function revealAll(page: Page) {
  await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight * 0.6) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1500);
}

for (const path of PAGES) {
  test(`${path}: keine Skriptfehler, nichts ragt seitlich heraus`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // Anything the security policy blocks shows up here.
    page.on("console", (message) => {
      const text = message.text();
      // Playwright's Safari logs this for any <video controls>, even on an
      // otherwise empty page.
      if (text.startsWith("Button failed to load, iconName")) return;
      if (message.type() === "error") errors.push(text);
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.waitForLoadState("load");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`${path}: barrierefrei nach WCAG AA (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await revealAll(page);
      // The map's opening picture is mid-fade for a moment; judge the result.
      if (path === "/karte") {
        await expect(page.getByTestId("map-poster")).toHaveCount(0, { timeout: 20_000 });
      }
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => `${n.target} — ${n.any[0]?.message ?? ""}`).join(" | ")}`,
      );
      expect(summary).toEqual([]);
    });
  }
}

test("Zeitreise auf der Startseite läuft bis zum letzten Jahr", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("slider", { name: "Jahr wählen" }).scrollIntoViewIfNeeded();
  await expect(page.getByText("+119 % seit 2012")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Erneut abspielen" })).toBeVisible();
});

test("Regensburg: Regler verändert die Vergleichsmiete", async ({ page }) => {
  await page.goto("/regensburg");
  await page.getByRole("slider", { name: /Wohnfläche/ }).fill("30");
  // 14.05 € base rent, −11 % for 1961–1977, −3 % floor
  await expect(page.getByText("12,08", { exact: false }).first()).toBeVisible();
});

test("alle Städte sind auch auf schmalen Handys direkt erreichbar", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
  for (const name of ["Karte", "Check", "Berlin", "Regensburg"]) {
    await expect(nav.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
  }
});

test("nichts ragt heraus auf 320 Pixel Breite", async ({ page }) => {
  // The narrowest phones, and any laptop zoomed to 400 % (WCAG 1.4.10).
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of PAGES) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("unbekannte Adresse zeigt die 404-Seite mit Auswegen", async ({ page }) => {
  const response = await page.goto("/gibt-es-nicht");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("main").getByRole("link", { name: "Miete prüfen" })).toBeVisible();
});

test("Links zu allen Seiten im Fuß, Sitemap vollständig", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/karte", "/check", "/bezirke", "/regensburg", "/projekt", "/quellen"]) {
    expect(sitemap).toContain(path);
  }
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Regensburg" })).toBeVisible();
});

test.describe("ohne JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("bleibt der Inhalt lesbar", async ({ page }) => {
    await page.goto("/regensburg");
    const heading = page.getByRole("heading", { name: "Gezahlt, üblich, verlangt." });
    await expect(heading).toBeVisible();
    // Sections that fade in on scroll must not stay transparent.
    const opacity = await heading.evaluate((el) => {
      let o = 1;
      for (let node: Element | null = el; node; node = node.parentElement) {
        o *= Number(getComputedStyle(node).opacity);
      }
      return o;
    });
    expect(opacity).toBe(1);
  });
});
