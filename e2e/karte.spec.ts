import { expect, test } from "@playwright/test";

test.beforeEach(({ page, browserName }, { title }) => {
  // There the page shows its "no WebGL" notice, which has its own test.
  test.skip(
    browserName === "firefox" && Boolean(process.env.CI) && !title.startsWith("ohne WebGL"),
    "Firefox auf GitHubs Linux-Rechnern hat kein WebGL",
  );
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("fliegt nach Berlin, Ranking folgt dem Zeitregler", async ({ page }) => {
  await page.goto("/karte");
  // On screen before the map library has loaded.
  await expect(page.getByTestId("map-poster")).toBeVisible();

  await expect(page.getByText("Ranking 2025")).toBeVisible({ timeout: 20_000 });
  const first = page.locator("ol li").first();
  await expect(first).toContainText("Mitte");

  await page.getByRole("slider", { name: "Jahr der Mietdaten" }).fill("2012");
  await expect(page.getByText("Ranking 2012")).toBeVisible();
  await expect(first).toContainText("Charlottenburg-Wilmersdorf");
});

test("Bezirk anklicken zeigt Details mit Verlauf", async ({ page }) => {
  await page.goto("/karte");
  await page.getByRole("button", { name: /Neukölln/ }).click({ timeout: 20_000 });
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details.getByRole("heading", { name: "Neukölln" })).toBeVisible();
  await expect(details.getByRole("img", { name: /Angebotsmiete 2012/ })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
});

test("Wechsel nach Regensburg tauscht Daten und Beschriftung", async ({ page }) => {
  await page.goto("/karte");
  await expect(page.getByText("Ranking 2025")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Berlin", exact: true }).click();
  await page.getByRole("menuitem", { name: "Regensburg" }).click();

  await expect(page.getByText("Ranking 2022")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("ol li").first()).toContainText("Innenstadt");
  // Paid rents, not asking rents — the panel has to say so.
  await expect(page.getByText("Gezahlte Nettokaltmiete, € / m²")).toBeVisible();
  await expect(page.getByRole("slider")).toBeHidden();
});

test("?stadt=regensburg öffnet die Karte dort", async ({ page }) => {
  await page.goto("/karte?stadt=regensburg");
  await expect(page.getByText("Ranking 2022")).toBeVisible({ timeout: 20_000 });
});

test("funktioniert auch, wenn der Kartendienst gesperrt ist", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/karte");
  await expect(page.getByText("Ranking 2025")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /Neukölln/ }).click();
  await expect(page.getByRole("complementary", { name: "Details" })).toContainText("13,61");
});

test("ohne WebGL: Hinweis mit Wegen zu den Daten", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/karte");
  await expect(page.getByText("kann die Karte nicht zeichnen")).toBeVisible();
  await expect(page.getByText("Was Wohnen kostet")).toBeHidden();
  await page.getByRole("link", { name: "Regensburg" }).click();
  await expect(page).toHaveURL(/\/regensburg$/);
});
