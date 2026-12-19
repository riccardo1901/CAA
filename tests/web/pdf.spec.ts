// Versione web (W5): stampa e PDF. Il PDF lo scrive `caa-pdf` in WebAssembly, uguale in ogni browser; l'attribuzione ARASAAC
// deve stare su OGNI pagina (obbligo di licenza). Si legge il file scaricato con gli strumenti di poppler, come le prove di M10.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const REALI = process.env.CAA_WEB_REALI === "1";
const TESTO = REALI ? "Metti il sale nell'acqua. Ieri sono andato a scuola." : "L'ape e gli occhiali alla scuola media.";
const ATTRIBUZIONE = "Sergio Palao per ARASAAC";
/** L'attribuzione intera, come la scrive il programma (spazi e a capo normalizzati). */
const ATTRIBUZIONE_INTERA = "Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA.";
const normalizza = (t: string): string => t.replace(/\s+/g, " ");
const simboli = (page: Page) => page.locator('.ProseMirror .w[style*="--img"]');

async function apri(page: Page, senzaPiedeNelMargine = false): Promise<void> {
  // Firefox e Safari non sanno il piè di pagina nel margine: si simula togliendo `CSSMarginRule` prima che parta la pagina.
  if (senzaPiedeNelMargine) await page.addInitScript(() => delete (window as unknown as { CSSMarginRule?: unknown }).CSSMarginRule);
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await page.locator(".ProseMirror").click();
}

async function apriSchedaPagina(page: Page): Promise<void> {
  if (!(await page.locator(".page-panel").isVisible())) await page.locator(".app-header").getByRole("button", { name: "Stampa…" }).click();
  await expect(page.locator(".page-panel")).toBeVisible();
}

/** Il pulsante che scrive il PDF: in Chromium «Salva come PDF» (accanto a «Stampa…»), altrove l'unico, «Crea il PDF». */
const nomePdf = (browserName: string): string => (browserName === "chromium" ? "Salva come PDF" : "Crea il PDF");

/** Clic sul pulsante e salvataggio del PDF scaricato; restituisce il percorso del file. */
async function scarica(page: Page, nome: string): Promise<string> {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(".page-panel").getByRole("button", { name: nome }).click()]);
  const file = path.join(mkdtempSync(path.join(tmpdir(), "caa-pdf-")), "uscita.pdf");
  await dl.saveAs(file);
  expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
  return file;
}

const pagine = (f: string): number => Number(/Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [f], { encoding: "utf8" }))![1]);
const testoPagina = (f: string, n: number): string => execFileSync("pdftotext", ["-f", String(n), "-l", String(n), "-layout", f, "-"], { encoding: "utf8" });
const immagini = (f: string): number => execFileSync("pdfimages", ["-list", f], { encoding: "utf8" }).split("\n").filter((r) => /^\s*\d+\s+\d+\s+image/.test(r)).length;

test("«Salva come PDF»: file valido con i simboli, il testo e l'attribuzione", async ({ page, browserName }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  const visibili = await simboli(page).count();
  await apriSchedaPagina(page);
  const f = await scarica(page, nomePdf(browserName));
  expect(readFileSync(f).subarray(0, 5).toString()).toBe("%PDF-");
  expect(pagine(f)).toBe(1);
  const t = testoPagina(f, 1);
  expect(t).toContain(ATTRIBUZIONE);
  expect(t).toContain("CC BY-NC-SA");
  expect(t).toMatch(REALI ? /Metti/ : /ape/);
  // Un'immagine nel PDF per ogni simbolo visibile.
  expect(immagini(f)).toBeGreaterThanOrEqual(visibili);
  await expect(page.getByText(/PDF pronto/)).toBeVisible();
});

test("più pagine: l'attribuzione è su OGNI pagina, e il numero di pagina se scelto", async ({ page, browserName }) => {
  await apri(page);
  const frase = REALI ? "Il gatto mangia il pane. " : "L'ape e gli occhiali. ";
  await page.keyboard.type(frase.repeat(90));
  await expect.poll(async () => simboli(page).count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(20);
  await apriSchedaPagina(page);
  await page.locator(".page-panel").getByLabel("il numero di pagina").check();
  const f = await scarica(page, nomePdf(browserName));
  const n = pagine(f);
  expect(n).toBeGreaterThanOrEqual(2);
  for (let i = 1; i <= n; i++) {
    const t = testoPagina(f, i);
    expect(normalizza(t), `pagina ${i}`).toContain(ATTRIBUZIONE_INTERA);
    expect(t, `pagina ${i}`).toContain(`pag. ${i}`);
  }
});

test("orizzontale: la carta è A4 per traverso", async ({ page, browserName }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  await page.locator(".page-panel").getByLabel("Orientamento").selectOption("landscape");
  const f = await scarica(page, nomePdf(browserName));
  const m = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(execFileSync("pdfinfo", [f], { encoding: "utf8" }))!;
  expect(Number(m[1])).toBeGreaterThan(Number(m[2]));
  expect(testoPagina(f, 1)).toContain(ATTRIBUZIONE);
});

test("browser senza piè di pagina nel margine: il pulsante principale crea il PDF", async ({ page }) => {
  await apri(page, true);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  // Qui «Stampa…» non c'è: c'è «Crea il PDF», e la nota dice che la stampa passa dal PDF.
  await expect(page.locator(".page-panel").getByRole("button", { name: "Stampa…" })).toHaveCount(0);
  await expect(page.locator(".page-panel").getByText(/la stampa passa da un PDF/)).toBeVisible();
  const f = await scarica(page, "Crea il PDF");
  expect(testoPagina(f, 1)).toContain(ATTRIBUZIONE);
  // La casella del nome non c'è nel web (niente impostazioni salvate).
  await expect(page.locator(".page-panel label", { hasText: /il tuo nome/ })).toBeHidden();
});

test("Chromium: «Stampa…» apre la stampa del browser", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "solo Chromium sa il piè di pagina nel margine");
  await apri(page);
  await page.evaluate(() => {
    (window as unknown as { __stampe: number }).__stampe = 0;
    window.print = () => void ((window as unknown as { __stampe: number }).__stampe++);
  });
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  await page.locator(".page-panel").getByRole("button", { name: "Stampa…" }).click();
  expect(await page.evaluate(() => (window as unknown as { __stampe: number }).__stampe)).toBe(1);
});

test("Firefox e Safari: senza simulazioni il pulsante principale è già «Crea il PDF»", async ({ page, browserName }) => {
  test.skip(browserName === "chromium", "in Chromium c'è la stampa con il piè di pagina nel margine");
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  const f = await scarica(page, "Crea il PDF");
  expect(testoPagina(f, 1)).toContain(ATTRIBUZIONE);
});

test("un'immagine che manca non impedisce il PDF", async ({ page, browserName }) => {
  await page.route(/\/img\/\d+\.webp$/, (r) => r.fulfill({ status: 404, body: "" }));
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => page.locator(".ProseMirror .w").count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  const f = await scarica(page, nomePdf(browserName));
  expect(testoPagina(f, 1)).toContain(ATTRIBUZIONE);
});

test("prima di chiudere la pagina con del testo non esportato il browser chiede conferma", async ({ page, browserName }) => {
  const chiede = (): Promise<boolean> =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  await apri(page);
  expect(await chiede(), "foglio vuoto").toBe(false);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  expect(await chiede(), "testo non esportato").toBe(true);
  await apriSchedaPagina(page);
  await scarica(page, nomePdf(browserName));
  await expect.poll(chiede, { message: "dopo il PDF" }).toBe(false);
  await page.locator(".ProseMirror").focus(); // non un clic al centro: con pochi simboli lì può esserci il pannello laterale
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Ancora.");
  expect(await chiede(), "testo nuovo dopo il PDF").toBe(true);
});

test.describe("tablet (810 × 1080, tocco)", () => {
  test.use({ viewport: { width: 810, height: 1080 }, hasTouch: true });
  test("si scrive, si corregge un simbolo e si crea il PDF come su un PC", async ({ page, browserName }) => {
    await apri(page);
    await page.keyboard.type(TESTO);
    await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    // Il pannello laterale si apre sopra il foglio (non c'è posto accanto): un tocco sul simbolo lo mostra.
    await simboli(page).first().tap();
    await expect(page.locator(".side-pane .pm-head")).toBeVisible();
    await page.locator(".side-pane").getByRole("button", { name: "Nessun simbolo" }).tap();
    await apriSchedaPagina(page);
    const f = await scarica(page, nomePdf(browserName));
    expect(testoPagina(f, 1)).toContain(ATTRIBUZIONE);
    // La carta resta A4 (595 × 842 pt) anche se lo schermo è più stretto del solito.
    expect(execFileSync("pdfinfo", [f], { encoding: "utf8" })).toMatch(/Page size:\s+595\.\d+ x 841\.\d+/);
  });
});

test("stampa dal MENU del browser senza piè di pagina nel margine: niente pittogrammi senza attribuzione", async ({ page }) => {
  // Firefox e Safari (iPad compreso) non sanno scrivere il piè di pagina su ogni pagina: in stampa esce solo l'avviso con
  // l'attribuzione, che manda a «Crea il PDF». Si prova simulando la stampa (stile `print`) senza `CSSMarginRule`.
  await apri(page, true);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.emulateMedia({ media: "print" });
  const avviso = page.locator(".web-stampa-avviso");
  await expect(avviso).toBeVisible();
  expect(normalizza((await avviso.textContent()) ?? "")).toContain(ATTRIBUZIONE_INTERA);
  await expect(page.locator(".sheet")).toBeHidden();
  await expect(page.locator(".ProseMirror")).toBeHidden();
  // Sullo schermo l'avviso non si vede e il foglio c'è.
  await page.emulateMedia({ media: "screen" });
  await expect(avviso).toBeHidden();
  await expect(page.locator(".sheet")).toBeVisible();
});

test("Chromium con piè di pagina nel margine: la stampa dal menu resta com'è (foglio, nessun avviso)", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "solo Chromium sa il piè di pagina nel margine");
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".web-stampa-avviso")).toHaveCount(0);
  await expect(page.locator(".sheet")).toBeVisible();
});

test("iPad (piattaforma «MacIntel» con tocco, niente piè di pagina nel margine): «Crea il PDF» funziona", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
  });
  await apri(page, true);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await apriSchedaPagina(page);
  const f = await scarica(page, "Crea il PDF");
  expect(normalizza(testoPagina(f, 1))).toContain(ATTRIBUZIONE_INTERA);
  // Il link «Scarica il PDF» (un nuovo tocco, dove il download automatico può essere rifiutato) compare.
  await expect(page.locator(".page-panel").getByRole("button", { name: "Scarica il PDF appena creato" })).toBeVisible();
});

test("l'avviso prima di chiudere: la stampa annullata non conta, il testo scritto mentre il PDF si prepara resta da esportare", async ({ page, browserName }) => {
  const chiede = (): Promise<boolean> =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  // Le immagini arrivano piano: il PDF ci mette un po' e c'è il tempo di scrivere ancora.
  await page.route(/\/img\/\d+\.webp$/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 1200));
    await r.continue();
  });
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  // Una stampa (anche annullata) emette `afterprint`: non vale come esportazione.
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  expect(await chiede(), "dopo una stampa annullata").toBe(true);
  await apriSchedaPagina(page);
  const download = page.waitForEvent("download");
  await page.locator(".page-panel").getByRole("button", { name: nomePdf(browserName) }).click();
  // Mentre il PDF si prepara si scrive ancora: quel testo non può essere nel PDF.
  await page.locator(".ProseMirror").focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Altro testo scritto dopo.");
  await (await download).path();
  await expect(page.getByText(/PDF pronto/)).toBeVisible({ timeout: 15_000 });
  expect(await chiede(), "testo scritto mentre il PDF si preparava").toBe(true);
});
