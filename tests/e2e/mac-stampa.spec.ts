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
const senzaPieNelMargine = async (page: Page) => {
  await page.addInitScript(() => {
    delete (window as unknown as { CSSMarginRule?: unknown }).CSSMarginRule;
    // Messo in fondo al <head> a ogni cambio, così vince sulla regola @page generata dal programma.
    const spegni = () => {
      let st = document.getElementById("test-senza-margine") as HTMLStyleElement | null;
      if (!st) {
        st = document.createElement("style");
        st.id = "test-senza-margine";
        st.textContent = "@page { @bottom-center { content: none !important; } }";
      }
      document.head.append(st);
    };
    new MutationObserver(() => {
      const ultimo = document.head.lastElementChild;
      if (ultimo && ultimo.id !== "test-senza-margine") spegni();
    }).observe(document, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", spegni);
  });
};
const comeWebKitSuMac = async (page: Page) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" }));
  await senzaPieNelMargine(page);
};

async function pagineDelPdf(page: Page): Promise<string[]> {
  await page.emulateMedia({ media: "print" });
  const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const file = join(mkdtempSync(join(tmpdir(), "caa-macstampa-")), "p.pdf");
  writeFileSync(file, buf);
  return execFileSync("pdftotext", ["-layout", file, "-"]).toString().split("\f").filter((t) => t.trim() !== "");
}

test("su Mac (senza piè di pagina nel margine) l'attribuzione è su ogni pagina", async ({ page }) => {
  await comeWebKitSuMac(page);
  await open(page, LUNGO);
  await page.keyboard.press("Meta+4"); // simboli molto grandi: più pagine
  const pagine = await pagineDelPdf(page);
  expect(pagine.length).toBeGreaterThanOrEqual(2);
  for (const [i, testo] of pagine.entries()) expect(testo, `pagina ${i + 1}`).toContain(ATTR);
  // L'attribuzione non compare due volte nella stessa pagina.
  for (const testo of pagine) expect(testo.split(ATTR).length - 1).toBe(1);
});

test("fuori da Mac, senza margini scrivibili, resta il ripiego di prima (una volta, in fondo)", async ({ page }) => {
  await senzaPieNelMargine(page);
  await open(page, LUNGO);
  await page.keyboard.press("Control+4");
  const pagine = await pagineDelPdf(page);
  expect(pagine.length).toBeGreaterThanOrEqual(2);
  expect(pagine.join("\n").split(ATTR).length - 1).toBe(1);
});
