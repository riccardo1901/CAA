// Piano macOS · l'attribuzione ARASAAC su OGNI pagina anche dove il motore (WebKit, sul Mac) non sa scrivere il piè di
// pagina nel margine. Qui Chromium con la piattaforma simulata e senza CSSMarginRule: il meccanismo (piè di tabella che
// si ripete) è lo stesso che si usa su WebKit, ma la prova vera sul Mac resta quella a mano (docs/PROVE-MACOS.md).
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open } from "./fixtures";

const ATTR = "Sergio Palao per ARASAAC";
const PARAGRAFO = "Marco mangia il pane. La mamma beve il latte. Il gatto dorme sul divano. Anna legge un libro. Il cane corre nel parco.";
const LUNGO = Array.from({ length: 16 }, () => PARAGRAFO).join("\n");

/** WebKit non scrive il piè di pagina nel margine: qui il riquadro del margine si spegne davvero (Chromium lo scrive anche
 *  se si cancella CSSMarginRule) e CSSMarginRule non esiste. */
const senzaPieNelMargine = async (page: Page, menoAltezzaMm = 0) => {
  await page.addInitScript((menoMm) => {
    delete (window as unknown as { CSSMarginRule?: unknown }).CSSMarginRule;
    // Messo in fondo al <head> a ogni cambio, così vince sulla regola @page generata dal programma.
    const spegni = () => {
      let st = document.getElementById("test-senza-margine") as HTMLStyleElement | null;
      if (!st) {
        st = document.createElement("style");
        st.id = "test-senza-margine";
        // `menoAltezzaMm`: come sul Mac vero, dove la pagina utile è più bassa di quanto dicono carta e margini.
        st.textContent = `@page { @bottom-center { content: none !important; } ${menoMm ? `margin-bottom: calc(15mm + ${menoMm}mm) !important;` : ""} }`;
      }
      document.head.append(st);
    };
    new MutationObserver(() => {
      const ultimo = document.head.lastElementChild;
      if (ultimo && ultimo.id !== "test-senza-margine") spegni();
    }).observe(document, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", spegni);
  }, menoAltezzaMm);
};
const comeWebKitSuMac = async (page: Page, menoAltezzaMm = 0) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" }));
  await senzaPieNelMargine(page, menoAltezzaMm);
};

/** Ripiego su Mac (se il PDF del programma non riesce): le pagine si fanno quando si preme «Stampa…»; qui il comando nativo è una spia e il PDF lo fa Chromium. */
async function stampaEPrendiIlPdf(page: Page): Promise<{ pagine: string[]; file: string }> {
  await page.evaluate(() => {
    // Il PDF del programma non c'è: si prova il ripiego (pagine fatte dal programma), che è quello che questo file controlla.
    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: async (cmd: string) => {
        if (cmd === "stampa_pdf") throw new Error("prova del ripiego");
        return null;
      },
    };
  });
  await page.locator(".ProseMirror").click();
  await page.keyboard.press("Meta+p");
  await expect(page.locator(".page-panel")).toBeVisible();
  await page.locator(".page-panel").getByRole("button", { name: "Stampa…" }).click();
  await expect(page.locator("html")).toHaveClass(/pp-ready/);
  await page.emulateMedia({ media: "print" });
  const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const file = join(mkdtempSync(join(tmpdir(), "caa-macstampa-")), "p.pdf");
  writeFileSync(file, buf);
  const pagine = execFileSync("pdftotext", ["-layout", file, "-"]).toString().split("\f").filter((t) => t.trim() !== "");
  return { pagine, file };
}

test("su Mac (senza piè di pagina nel margine) l'attribuzione è su ogni pagina e il testo non si perde né si duplica", async ({ page }) => {
  await comeWebKitSuMac(page);
  await open(page, LUNGO);
  await page.keyboard.press("Meta+4"); // simboli molto grandi: più pagine
  const { pagine } = await stampaEPrendiIlPdf(page);
  expect(pagine.length).toBeGreaterThanOrEqual(3);
  for (const [i, testo] of pagine.entries()) {
    expect(testo.split(ATTR).length - 1, `attribuzione, pagina ${i + 1}`).toBe(1);
    expect(testo, `pagina ${i + 1}`).toMatch(/\w/);
  }
  // Ogni paragrafo compare una volta sola in tutto il PDF (le pagine sono finestre su copie del testo: niente doppioni).
  const tutto = pagine.join("\n");
  expect(tutto.match(/parco/g)?.length).toBe(16);
  expect(tutto.match(/Marco/g)?.length).toBe(16);
});

test("su Mac, con la pagina utile più bassa di 18 mm (come sul Mac vero), il piè resta nella sua pagina", async ({ page }) => {
  await comeWebKitSuMac(page, 18);
  await open(page, LUNGO);
  await page.keyboard.press("Meta+4");
  const { pagine } = await stampaEPrendiIlPdf(page);
  // Una pagina fatta dal programma per ogni pagina del PDF: nessuna trabocca sulla successiva (sarebbero il doppio).
  expect(pagine.length).toBe(await page.locator(".pp-page").count());
  for (const [i, testo] of pagine.entries()) expect(testo.split(ATTR).length - 1, `attribuzione, pagina ${i + 1}`).toBe(1);
});

test("su Mac, con titolo e numero di pagina, il piè dice «pag. N» su ogni pagina", async ({ page }) => {
  await comeWebKitSuMac(page);
  await open(page, LUNGO);
  await page.keyboard.press("Meta+4");
  await page.evaluate(() => {
    const p = (window as unknown as { caaProto: { setPrefs: (x: unknown) => void; getPrefs: () => { print: object } } }).caaProto;
    p.setPrefs({ print: { ...p.getPrefs().print, footerPage: true } });
  });
  const { pagine } = await stampaEPrendiIlPdf(page);
  for (const [i, testo] of pagine.entries()) expect(testo, `pagina ${i + 1}`).toContain(`pag. ${i + 1}`);
});

test("su Mac in orizzontale l'attribuzione è su ogni pagina", async ({ page }) => {
  await comeWebKitSuMac(page);
  await open(page, LUNGO);
  await page.keyboard.press("Meta+3");
  await page.evaluate(() => {
    const p = (window as unknown as { caaProto: { setPrefs: (x: unknown) => void; getPrefs: () => { print: object } } }).caaProto;
    p.setPrefs({ print: { ...p.getPrefs().print, orientation: "landscape" } });
  });
  const { pagine, file } = await stampaEPrendiIlPdf(page);
  expect(pagine.length).toBeGreaterThanOrEqual(2);
  for (const [i, testo] of pagine.entries()) expect(testo.split(ATTR).length - 1, `pagina ${i + 1}`).toBe(1);
  const size = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(execFileSync("pdfinfo", [file]).toString())!;
  expect(Number(size[1])).toBeGreaterThan(Number(size[2])); // orizzontale
});

test("fuori da Mac, senza margini scrivibili, resta il ripiego di prima (una volta, in fondo)", async ({ page }) => {
  await senzaPieNelMargine(page);
  await open(page, LUNGO);
  await page.keyboard.press("Control+4");
  await page.emulateMedia({ media: "print" });
  const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const file = join(mkdtempSync(join(tmpdir(), "caa-macstampa-")), "p.pdf");
  writeFileSync(file, buf);
  const pagine = execFileSync("pdftotext", ["-layout", file, "-"]).toString().split("\f").filter((t) => t.trim() !== "");
  expect(pagine.length).toBeGreaterThanOrEqual(2);
  expect(pagine.join("\n").split(ATTR).length - 1).toBe(1);
});
