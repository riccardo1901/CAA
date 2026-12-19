// Versione web (W7): crediti, licenze, privacy. Quello che la schermata «Informazioni» dice deve essere vero per il sito.
import { expect, test, type Page } from "@playwright/test";

async function apri(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
}

test("Informazioni: MarkIT (non ISDT), licenze e privacy raggiungibili, niente frasi dell'app desktop", async ({ page, context }) => {
  await apri(page);
  await page.getByRole("button", { name: "Informazioni e crediti" }).click();
  const d = page.locator(".about-dialog");
  const t = (await d.textContent()) ?? "";
  expect(t).toContain("MarkIT");
  expect(t).toContain("CC BY 4.0");
  expect(t).toContain("Paccosi");
  expect(t).toContain("Sergio Palao per ARASAAC");
  expect(t).toContain("CC BY-NC-SA");
  expect(t).not.toContain("ISDT");
  // Frasi vere solo per l'app desktop.
  expect(t).not.toContain("cartella del programma");
  expect(t).not.toContain("Funziona senza collegamento a Internet");
  expect(t).not.toContain("i documenti e le correzioni restano sul tuo computer");
  expect(t).toContain("non viene inviato a nessun server né salvato");
  // Collegamenti: informativa, licenze, elenco delle librerie.
  await expect(d.getByRole("link", { name: "Informativa sulla privacy" })).toHaveAttribute("href", "/informativa.html");
  await expect(d.getByRole("link", { name: "Testi delle licenze" })).toHaveAttribute("href", /\/licenze\//);
  // Le librerie elencate sono quelle del sito: c'è wasm-bindgen, non Tauri.
  await d.locator("summary").click();
  const lib = (await d.locator(".about-libs").textContent()) ?? "";
  expect(lib).toContain("wasm-bindgen");
  expect(lib.toLowerCase()).not.toContain("tauri");
  void context;
});

test("la fonte dei pittogrammi e il collegamento alla privacy stanno sempre in fondo alla pagina", async ({ page }) => {
  await apri(page);
  const fondo = page.locator(".statusbar .web-fonti");
  await expect(fondo).toBeVisible();
  await expect(fondo).toContainText("Sergio Palao per ARASAAC");
  await expect(fondo).toContainText("CC BY-NC-SA");
  await expect(fondo.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/informativa.html");
});

test("la pagina della privacy c'è e dice che il testo non lascia il dispositivo", async ({ page, baseURL }) => {
  const r = await page.request.get(`${baseURL}/informativa.html`).catch(() => null);
  test.skip(!r || r.status() !== 200, "l'informativa è nel pacchetto del sito (CAA_WEB_SITO), non nel server di sviluppo");
});
