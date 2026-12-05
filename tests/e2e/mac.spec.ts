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
