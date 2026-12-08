import { expect, test, type Page } from "@playwright/test";

/** The path a first-time visitor takes: fill in the example, submit, read. */
async function runExample(page: Page) {
  await page.getByRole("button", { name: "Beispiel ausfüllen" }).click();
  await expect(page.getByRole("textbox", { name: "Wohnfläche" })).not.toHaveValue("");
}

const result = (page: Page) => page.getByTestId("check-result");

test("Berlin: Beispiel ergibt ein Urteil mit Tabellenzeile", async ({ page }) => {
  await page.goto("/check");
  await runExample(page);
  await expect(page.getByText("Das sind 13,71 € pro m²")).toBeVisible();

  await page.getByRole("button", { name: "Miete prüfen" }).click();
  await expect(result(page)).toContainText("Über der üblichen Spanne");
  // Location, year and size must lead to exactly this row of the table.
  await expect(result(page)).toContainText("Tabelle 9.1, Zeile 26");
  await expect(result(page)).toContainText("6,35 €");
  await expect(result(page)).toContainText("Neukölln");
});

test("Berlin: Merkmalgruppen verschieben die Vergleichsmiete", async ({ page }) => {
  await page.goto("/check");
  await runExample(page);
  await page.getByText("Ausstattung angeben").click();
  const kitchen = page.getByRole("group", { name: "Küche" });
  await kitchen.getByText("eher besser").click({ force: true });

  await page.getByRole("button", { name: "Miete prüfen" }).click();
  // 6.35 + 20 % of the way up to 7.55
  await expect(result(page)).toContainText("6,59 €");
  await expect(result(page)).toContainText("+20 % der oberen Spanne");
});

test("Regensburg: rechnet mit eigenem Mietspiegel und Ausstattung", async ({ page }) => {
  await page.goto("/check?stadt=regensburg");
  await expect(page.getByLabel("Adresse in Regensburg")).toBeVisible();
  await runExample(page);
  await page.getByText("Ausstattung angeben").click();
  await page.getByText("Einbauküche", { exact: true }).click();

  await page.getByRole("button", { name: "Miete prüfen" }).click();
  // 11.19 € base rent: −11 % age, +7 % old town, +8 % kitchen, −3 % floor
  await expect(result(page)).toContainText("Basismiete für 48 m²");
  await expect(result(page)).toContainText("Summe +1 %");
  await expect(result(page)).toContainText("11,30 €");
  await expect(result(page)).toContainText("Drei Maßstäbe");
});

test("Stadt wechseln setzt Adresse und Beispiel um", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("group", { name: "Stadt" }).getByText("Regensburg").click();
  await expect(page.getByLabel("Adresse in Regensburg")).toBeVisible();
});

test("unbekannte Adresse: Fehlermeldung, Eingaben bleiben erhalten", async ({ page }) => {
  await page.goto("/check");
  await page.getByLabel("Adresse in Berlin").fill("Xyzstraße 99999");
  await page.getByRole("textbox", { name: "Wohnfläche" }).fill("50");
  await page.getByRole("textbox", { name: "Kaltmiete pro Monat" }).fill("700");
  await page.getByRole("textbox", { name: /Baujahr/ }).fill("1980");
  await page.getByRole("button", { name: "Miete prüfen" }).click();

  await expect(page.getByText(/Adresse in Berlin nicht gefunden/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Wohnfläche" })).toHaveValue("50");
  await expect(page.getByRole("textbox", { name: /Baujahr/ })).toHaveValue("1980");
});

test("Vorschläge lassen sich mit der Tastatur wählen", async ({ page }) => {
  await page.goto("/check");
  const address = page.getByLabel("Adresse in Berlin");
  await address.pressSequentially("Sonnenallee 100", { delay: 30 });
  await expect(page.getByRole("option").first()).toBeVisible();
  await address.press("ArrowDown");
  await address.press("Enter");
  await expect(address).toHaveValue(/Sonnenallee 100.*Berlin/);
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("versteht deutsche Zahlen", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("textbox", { name: "Wohnfläche" }).fill("62,5");
  await page.getByRole("textbox", { name: "Kaltmiete pro Monat" }).fill("1.250");
  await expect(page.getByText("Das sind 20,00 € pro m²")).toBeVisible();
});

test("Beispiel funktioniert auch ohne Adressdienst", async ({ page }) => {
  await page.route("**/api/adress-vorschlaege**", (route) => route.abort());
  await page.goto("/check");
  await runExample(page);
  await page.getByRole("button", { name: "Miete prüfen" }).click();
  await expect(result(page)).toContainText("Neukölln");
});

test("Druckansicht enthält das Ergebnis und sonst nichts", async ({ page }) => {
  await page.goto("/check");
  await runExample(page);
  await page.getByRole("button", { name: "Miete prüfen" }).click();
  await expect(result(page)).toBeVisible();

  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await expect(page.getByText("Mietvergleich Berlin")).toBeVisible();
  await expect(page.getByText("Tabelle 9.1, Zeile 26", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Neue Prüfung" })).toBeHidden();
  await expect(page.getByRole("navigation")).toBeHidden();
});
