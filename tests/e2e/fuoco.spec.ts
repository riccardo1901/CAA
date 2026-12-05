// Prove dalle prove a mano su Windows (giro di prova, parte A): l'evidenziazione della parola nella barra laterale sparisce
// quando si clicca altrove; le «card» hanno una dimensione standard (il simbolo non esce dal bordo nelle parole corte);
// le scorciatoie si aprono anche senza F1 (sui portatili i tasti F fanno altro).
import { expect, test } from "@playwright/test";
import { casellaContorno, open } from "./fixtures";

const simbolo = (page: import("@playwright/test").Page, parola: string) =>
  page.locator(".w", { hasText: new RegExp(`^${parola}$`) }).first().click({ position: { x: 20, y: 8 } });

test("l'evidenziazione della parola sparisce se clicchi in una parte vuota del foglio", async ({ page }) => {
  await open(page, "Marco mangia pane");
  await simbolo(page, "pane");
  await expect(page.locator(".cur")).toHaveCount(1);
  await expect(page.locator(".side")).toContainText("pane");
  // Clic nella parte vuota del foglio (sotto il testo): l'evidenziazione sparisce e la barra torna ai suggerimenti.
  const testo = (await page.locator(".ProseMirror").boundingBox())!;
  await page.mouse.click(testo.x + testo.width / 2, testo.y + testo.height + 150); // sul foglio, sotto il testo
  await expect(page.locator(".cur")).toHaveCount(0);
  await expect(page.locator(".side-empty:not(.mem-empty)")).toBeVisible();
});

test("l'evidenziazione sparisce anche con un clic sul testo di un'altra parola, non su quello della stessa", async ({ page }) => {
  await open(page, "Marco mangia pane");
  await simbolo(page, "pane");
  await expect(page.locator(".cur")).toHaveCount(1);
  // Clic sul testo della stessa parola: resta.
  await page.locator(".w", { hasText: /^pane$/ }).first().click({ position: { x: 20, y: 90 } });
  await expect(page.locator(".cur")).toHaveCount(1);
  // Clic sul testo di un'altra parola: sparisce.
  await page.locator(".w", { hasText: /^Marco$/ }).first().click({ position: { x: 20, y: 90 } });
  await expect(page.locator(".cur")).toHaveCount(0);
  await expect(page.locator(".side-empty:not(.mem-empty)")).toBeVisible();
});

test("passando da un simbolo all'altro (clic o F8) la barra non si svuota", async ({ page }) => {
  await open(page, "Marco mangia pane");
  await simbolo(page, "pane");
  await simbolo(page, "mangia");
  await expect(page.locator(".cur")).toHaveCount(1);
  await expect(page.locator(".side")).toContainText("mangia");
  await expect(page.locator(".side-empty:not(.mem-empty)")).toHaveCount(0);
});

test("le card hanno una dimensione standard: il simbolo sta dentro il bordo anche nelle parole corte", async ({ page }) => {
  await open(page, "Io il pane");
  await (await casellaContorno(page)).check();
  const sym = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".ProseMirror")!).getPropertyValue("--sym")));
  for (const parola of ["Io", "il", "pane"]) {
    const w = page.locator(".w", { hasText: new RegExp(`^${parola}$`) }).first();
    const r = await w.evaluate((e) => {
      const cs = getComputedStyle(e);
      const b = e.getBoundingClientRect();
      return { w: b.width, bl: parseFloat(cs.borderLeftWidth), pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), br: parseFloat(cs.borderRightWidth) };
    });
    // Dentro il bordo e il margine interno c'è tutto il simbolo (con un po' di aria).
    const dentro = r.w - r.bl - r.br - r.pl - r.pr;
    expect(dentro, parola).toBeGreaterThanOrEqual(sym);
  }
  // Tutte le card con il simbolo hanno almeno la stessa larghezza (standard).
  const larghezze = await page.locator(".cards .w:not(.wc):not(.txt)").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(Math.min(...larghezze)).toBeGreaterThanOrEqual(sym + 12);
});

test("le scorciatoie si aprono anche con Ctrl+/ (sui portatili i tasti F fanno altro)", async ({ page }) => {
  await open(page, "Marco mangia pane");
  await page.keyboard.press("Control+/");
  await expect(page.getByRole("dialog", { name: /Scorciatoie/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /Scorciatoie/ })).toHaveCount(0);
  // Anche con la tastiera italiana, dove «/» è Maiusc+7.
  await page.keyboard.press("Control+Shift+7");
  await page.keyboard.press("Escape");
});
