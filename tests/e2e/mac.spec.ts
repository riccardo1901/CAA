// Piano macOS, punto 5 · le scorciatoie si mostrano con ⌘ ⇧ ⌥ su Mac e restano «Ctrl» altrove.
// Chromium su Linux con la piattaforma simulata (navigator.platform); i tasti funzionano già con ⌘ (metaKey).
import { expect, test, type Page } from "@playwright/test";
import { apriCompleto } from "./schermi";

const comeMac = (page: Page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" }));

test("su Mac la finestra delle scorciatoie mostra ⌘, ⇧ e ⌥ e mai Ctrl", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  await page.keyboard.press("F1");
  const d = page.getByRole("dialog", { name: "Scorciatoie da tastiera" });
  await expect(d).toBeVisible();
  await expect(d.locator("kbd", { hasText: "⌘" }).first()).toBeVisible();
  await expect(d.locator("kbd", { hasText: "⇧" }).first()).toBeVisible();
  await expect(d.locator("kbd", { hasText: "⌥" }).first()).toBeVisible();
  const testo = (await d.textContent()) ?? "";
  expect(testo).not.toMatch(/Ctrl|Maiusc|\bAlt\b/);
  expect(testo).toContain("⌘+/");
});

test("su Mac i suggerimenti dicono ⌘ e aria-keyshortcuts usa Meta", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  const annulla = page.getByRole("button", { name: "Annulla", exact: true }).first();
  await expect(annulla).toHaveAttribute("data-tip", /⌘\+Z/);
  await expect(annulla).toHaveAttribute("aria-keyshortcuts", "Meta+Z");
  const ripeti = page.getByRole("button", { name: "Ripeti", exact: true }).first();
  await expect(ripeti).toHaveAttribute("aria-keyshortcuts", "Meta+Y Meta+Shift+Z");
  await annulla.hover({ force: true });
  await expect(page.getByRole("tooltip")).toContainText("⌘+Z");
  // Nessun controllo del programma mostra più «Ctrl» nei suggerimenti.
  const tutti = await page.locator("[data-tip], [title]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.tip ?? e.getAttribute("title") ?? ""));
  expect(tutti.filter((t) => /Ctrl|Maiusc\+/.test(t))).toEqual([]);
  const keys = await page.locator("[aria-keyshortcuts]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-keyshortcuts") ?? ""));
  expect(keys.length).toBeGreaterThan(5);
  expect(keys.filter((k) => /Control/.test(k))).toEqual([]);
});

test("fuori da Mac resta tutto «Ctrl» e aria-keyshortcuts usa Control", async ({ page }) => {
  await apriCompleto(page);
  const annulla = page.getByRole("button", { name: "Annulla", exact: true }).first();
  await expect(annulla).toHaveAttribute("data-tip", /Ctrl\+Z/);
  await expect(annulla).toHaveAttribute("aria-keyshortcuts", "Control+Z");
  await page.keyboard.press("F1");
  await expect(page.getByRole("dialog", { name: "Scorciatoie da tastiera" }).locator("kbd", { hasText: "Ctrl" }).first()).toBeVisible();
});

// Stampa su Mac: `window.print()` nella webview del Mac (WKWebView, dentro Tauri) non apre nulla. Strada principale: il
// comando `stampa_pdf` (il programma scrive un PDF e lo apre in Anteprima). Se non riesce: `stampa_nativa` (Webview::print
// di Tauri) e, se anche quello fallisce, `window.print()`. Fuori da Mac resta `window.print()`. La spia si installa DOPO
// l'avvio (prima, l'app crederebbe di girare dentro Tauri) e sostituisce solo `invoke`; `window.print` è sostituita per contare.
type Spia = { __chiamate: string[]; __doc?: unknown; __TAURI_INTERNALS__?: unknown };
type Fallisce = "niente" | "pdf" | "tutto";
const spiaStampa = (page: Page, fallisce: Fallisce = "niente") =>
  page.evaluate((modo) => {
    const w = window as unknown as Spia;
    w.__chiamate = [];
    window.print = () => void w.__chiamate.push("window.print");
    w.__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args?: { doc?: unknown }) => {
        w.__chiamate.push(cmd);
        if (cmd === "stampa_pdf") w.__doc = args?.doc;
        if (modo === "tutto" || (modo === "pdf" && cmd === "stampa_pdf")) throw new Error("non disponibile");
        return null;
      },
    };
  }, fallisce);
const chiamate = (page: Page) => page.evaluate(() => (window as unknown as Spia).__chiamate);
const stampa = async (page: Page) => {
  await page.getByRole("button", { name: "Stampa…" }).last().click();
};

test("su Mac «Stampa» scrive il PDF (stampa_pdf) e non usa né la stampa nativa né window.print", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  await spiaStampa(page);
  await page.keyboard.press("Meta+p");
  await stampa(page);
  await expect.poll(() => chiamate(page)).toEqual(["stampa_pdf"]);
  // Il documento che parte: A4, margine, almeno una pagina con qualcosa, e l'attribuzione ARASAAC nel piè di pagina.
  const doc = (await page.evaluate(() => (window as unknown as Spia).__doc)) as {
    orizzontale: boolean;
    margine_mm: number;
    carattere: string;
    piede: string[];
    pagine: Array<{ elementi: unknown[] }>;
  };
  expect(doc.orizzontale).toBe(false);
  expect(doc.margine_mm).toBe(15);
  expect(["atkinson", "lexend"]).toContain(doc.carattere);
  expect(doc.pagine.length).toBeGreaterThanOrEqual(1);
  expect(doc.pagine[0].elementi.length).toBeGreaterThan(0);
  expect(doc.piede.at(-1)).toContain("ARASAAC");
  // La stampa non lascia il foglio in uno stato diverso (niente classi provvisorie, niente pagine di ripiego).
  expect(await page.evaluate(() => document.documentElement.className)).not.toMatch(/pp-misura|pp-ready/);
});

test("su Mac un secondo clic subito dopo non apre una seconda stampa", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  await spiaStampa(page);
  await page.keyboard.press("Meta+p");
  await stampa(page);
  await stampa(page);
  await expect.poll(() => chiamate(page)).toEqual(["stampa_pdf"]);
  await page.waitForTimeout(300);
  expect(await chiamate(page)).toEqual(["stampa_pdf"]);
});

test("su Mac, se il PDF non riesce, si ripiega sulla stampa nativa", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  await spiaStampa(page, "pdf");
  await page.keyboard.press("Meta+p");
  await stampa(page);
  await expect.poll(() => chiamate(page)).toEqual(["stampa_pdf", "stampa_nativa"]);
});

test("su Mac, se non c'è né il PDF né la stampa nativa, si ripiega su window.print", async ({ page }) => {
  await comeMac(page);
  await apriCompleto(page);
  await spiaStampa(page, "tutto");
  await page.keyboard.press("Meta+p");
  await stampa(page);
  await expect.poll(() => chiamate(page)).toEqual(["stampa_pdf", "stampa_nativa", "window.print"]);
});

test("fuori da Mac «Stampa» resta window.print", async ({ page }) => {
  await apriCompleto(page);
  await spiaStampa(page);
  await page.keyboard.press("Control+p");
  await stampa(page);
  await expect.poll(() => chiamate(page)).toEqual(["window.print"]);
});
