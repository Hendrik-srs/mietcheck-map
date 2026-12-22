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
  await page.getByLabel("Adresse in Berlin").fill("Xyzstraße 999");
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

test("Vorschläge verdecken das nächste Feld nicht", async ({ page }) => {
  let answer = () => {};
  const waiting = new Promise<void>((resolve) => (answer = resolve));
  let slow = false;
  await page.route("**/api/adress-vorschlaege**", async (route) => {
    if (slow) await waiting;
    await route.fulfill({
      json: {
        suggestions: [
          { kind: "address", label: "Kantstraße 12, 10623 Berlin", context: null, lat: 52.505, lon: 13.324 },
        ],
      },
    });
  });
  await page.goto("/check");
  const address = page.getByLabel("Adresse in Berlin");
  const list = page.getByRole("listbox");

  await address.pressSequentially("Kantstraße 1");
  await expect(list).toBeVisible();
  await address.press("Tab");
  await expect(list).toBeHidden();

  // The answer comes only after the visitor has moved on.
  slow = true;
  const request = page.waitForRequest("**/api/adress-vorschlaege**");
  await address.press("End");
  await address.pressSequentially("2");
  await request;
  await page.getByRole("textbox", { name: "Wohnfläche" }).click();
  const response = page.waitForResponse("**/api/adress-vorschlaege**");
  answer();
  await (await response).finished();
  await page.waitForTimeout(300);
  await expect(list).toBeHidden();
});

test("Adresse mit Postleitzahl kommt aus dem amtlichen Verzeichnis", async ({ page }) => {
  await page.goto("/check");
  // Photon knows the street but not this house.
  await page.getByLabel("Adresse in Berlin").fill("Karl-Marx-Str. 12, 12043");
  await page.getByRole("textbox", { name: "Wohnfläche" }).fill("60");
  await page.getByRole("textbox", { name: "Kaltmiete pro Monat" }).fill("800");
  await page.getByRole("button", { name: "Miete prüfen" }).click();
  await expect(result(page)).toContainText("gefunden als Karl-Marx-Straße 12, 12043 Berlin");
  await expect(result(page)).toContainText("Neukölln");
});

test("fehlende Hausnummer: sagt, was fehlt", async ({ page }) => {
  await page.goto("/check");
  await page.getByLabel("Adresse in Berlin").fill("Sonnenallee");
  await page.getByRole("textbox", { name: "Wohnfläche" }).fill("60");
  await page.getByRole("textbox", { name: "Kaltmiete pro Monat" }).fill("800");
  await page.getByRole("button", { name: "Miete prüfen" }).click();
  // Brought back into view: the button that was pressed is far below.
  await expect(page.getByText("Bitte die Hausnummer ergänzen")).toBeInViewport();
  await expect(page.getByLabel("Adresse in Berlin")).toBeFocused();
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
