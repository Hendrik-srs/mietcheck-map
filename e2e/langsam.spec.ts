import { expect, test, type Page } from "@playwright/test";

/**
 * The HTML is on screen before the scripts are. On a slow phone that gap is
 * long enough to start typing, and what is typed must not disappear.
 */
async function delayScripts(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

test("Eingaben vor dem Laden der Skripte gehen nicht verloren", async ({ page }) => {
  const release = await delayScripts(page);
  await page.goto("/check", { waitUntil: "commit" });
  await page.getByRole("textbox", { name: "Wohnfläche" }).fill("50");
  await page.getByRole("textbox", { name: "Kaltmiete pro Monat" }).fill("1.000");
  await page.getByRole("textbox", { name: /Baujahr/ }).fill("1980");
  await page.getByLabel("Adresse in Berlin").fill("Sonnenallee 100");
  release();

  await expect(page.getByText("Das sind 20,00 € pro m²")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Wohnfläche" })).toHaveValue("50");
  await expect(page.getByRole("textbox", { name: /Baujahr/ })).toHaveValue("1980");
  await expect(page.getByLabel("Adresse in Berlin")).toHaveValue("Sonnenallee 100");
});

test("Regler vor dem Laden der Skripte bewegt: Ergebnis passt dazu", async ({ page }) => {
  const release = await delayScripts(page);
  await page.goto("/regensburg", { waitUntil: "commit" });
  await page.getByRole("slider", { name: /Wohnfläche/ }).fill("30");
  release();
  await expect(page.getByText("Basismiete für 30 m²")).toBeVisible();
});
