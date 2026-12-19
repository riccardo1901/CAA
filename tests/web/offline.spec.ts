// Uso senza rete con il sito VERO preparato (CAA_WEB_SITO=web/sito): dopo il primo caricamento il programma si apre e funziona
// anche senza rete, con i pittogrammi già visti; il browser non tiene testi.
import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.CAA_WEB_SITO, "serve CAA_WEB_SITO=web/sito (npm run web:pacchetto)");
const REALI = process.env.CAA_WEB_REALI === "1";
const TESTO = REALI ? "Metti il sale nell'acqua." : "L'ape e gli occhiali.";
const simboli = (page: Page) => page.locator('.ProseMirror .w[style*="--img"]');

test("dopo il primo caricamento il sito funziona senza rete", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "WebKit di Playwright non sa ricaricare la pagina con la rete spenta («internal error»): da provare a mano su Safari");
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  // Il service worker si installa, tiene i file del programma e prende il controllo della pagina.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith("caa-app-"))), { timeout: 20_000 }).toBe(true);
  // Si usano le parole una volta con la rete: i loro pittogrammi restano nella cache delle immagini.
  await page.locator(".ProseMirror").click();
  // Il testo si inserisce in un colpo solo (non lettera per lettera): così si chiedono solo le immagini delle parole intere, le stesse
  // anche dopo, senza rete (scrivendo lettera per lettera, ogni volta passano parole a metà diverse).
  await page.keyboard.insertText(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  const visti = await simboli(page).count();
  // Si aspetta che OGNI immagine dei simboli visibili sia nella cache (non basta contarle: durante la scrittura ne passano di
  // intermedie, per le parole a metà).
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const cache = await caches.open("caa-immagini");
          const url = [...document.querySelectorAll<HTMLElement>('.ProseMirror .w[style*="--img"]')].map((e) => /url\("?([^")]+)"?\)/.exec(e.style.getPropertyValue("--img"))![1]);
          const trovate = await Promise.all(url.map(async (u) => (await cache.match(u)) !== undefined));
          return url.length > 0 && trovate.every(Boolean);
        }),
      { timeout: 15_000 },
    )
    .toBe(true);

  await context.setOffline(true);
  const fallite: string[] = [];
  page.on("requestfailed", (r) => fallite.push(r.url()));
  await page.reload();
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText("Il motore non è attivo")).toHaveCount(0);
  await page.locator(".ProseMirror").click();
  await page.keyboard.insertText(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBe(visti);
  expect(fallite, "nessuna richiesta fallita per le parole già viste").toEqual([]);
  await context.setOffline(false);
});

test("il browser tiene solo file del programma e pittogrammi, mai testi", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 20_000 }).toBe(true);
  await page.locator(".ProseMirror").click();
  await page.keyboard.type(`${TESTO} Frase segreta del bambino Marco.`);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(800);
  const tutto = await page.evaluate(async () => {
    const out: string[] = [];
    for (const k of await caches.keys()) out.push(...(await (await caches.open(k)).keys()).map((r) => `${k} ${new URL(r.url).pathname}${new URL(r.url).search}`));
    return { out, local: Object.keys(localStorage), db: (await indexedDB.databases()).map((d) => d.name) };
  });
  expect(tutto.out.length).toBeGreaterThan(5);
  expect(tutto.out.every((r) => /^caa-(app-[0-9a-f]+|immagini) \/(index\.html|manifest\.webmanifest|assets\/[^?]+|lessico\/[^?]+|icone\/[^?]+|img\/\d+\.webp)?$/.test(r)), tutto.out.filter((r) => !/^caa-/.test(r)).join("\n")).toBe(true);
  expect(tutto.out.join(" ")).not.toMatch(/segreta|bambino|Marco/i);
  expect(tutto.local).toEqual([]);
  expect(tutto.db).toEqual([]);
});

test("«Cancella i file tenuti da questo sito» toglie service worker e cache", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith("caa-app-"))), { timeout: 20_000 }).toBe(true);
  await page.getByRole("button", { name: "Informazioni e crediti" }).click();
  await page.getByRole("button", { name: "Cancella i file tenuti da questo sito" }).click();
  await expect(page.getByText(/Fatto: la prossima volta/)).toBeVisible();
  const stato = (): Promise<{ cache: string[]; sw: number }> => page.evaluate(async () => ({ cache: await caches.keys(), sw: (await navigator.serviceWorker.getRegistrations()).length }));
  expect(await stato()).toEqual({ cache: [], sw: 0 });
  // La pagina aperta era controllata dal service worker: dopo «Cancella» non deve ricreare le copie (prima lo faceva) quando si usa ancora.
  await page.locator(".about-dialog").getByRole("button", { name: "Chiudi" }).click();
  await page.locator(".ProseMirror").click();
  await page.keyboard.insertText(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(800);
  expect(await stato(), "dopo aver usato ancora il programma").toEqual({ cache: [], sw: 0 });
});
