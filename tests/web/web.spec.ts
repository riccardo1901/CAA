// Versione web (W2): l'editor con il motore vero in WebAssembly. Cosa si prova: il motore parte e mette i simboli (con le loro
// immagini), le alternative funzionano, le parti dell'app desktop che qui non ci sono (documenti, biblioteca, memoria,
// simboli personali) non compaiono, tutto resta sul sito stesso e un lessico irraggiungibile dà un avviso chiaro.
import { expect, test, type Page } from "@playwright/test";

const REALI = process.env.CAA_WEB_REALI === "1";
/** Con i dati veri una frase di scuola; con quelli di prova le sole parole che il lessico di prova conosce. */
const TESTO = REALI ? "Metti il sale nell'acqua. Ieri sono andato a scuola." : "L'ape e gli occhiali alla scuola media.";

async function apri(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".ProseMirror")).toBeVisible();
  await page.locator(".ProseMirror").click();
}

const simboli = (page: Page) => page.locator('.ProseMirror .w[style*="--img"]');

test("il motore parte, i simboli compaiono e le loro immagini arrivano dal sito", async ({ page }) => {
  const immagini: number[] = [];
  page.on("response", (r) => {
    if (/\/img\/\d+\.webp$/.test(r.url())) immagini.push(r.status());
  });
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => immagini.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  expect(immagini.every((s) => s === 200)).toBe(true);
  // Non è l'app desktop e non c'è codice di Tauri.
  expect(await page.evaluate(() => "__TAURI_INTERNALS__" in window)).toBe(false);
  // Il motore è quello vero: nessun avviso di motore spento.
  await expect(page.getByText("Il motore non è attivo")).toHaveCount(0);
});

test("la frase vera dà gli stessi simboli del desktop (solo con i dati veri)", async ({ page }) => {
  test.skip(!REALI, "serve il lessico vero (data/build)");
  await apri(page);
  await page.keyboard.type("Metti il sale nell'acqua.");
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBe(3);
  const stili = await simboli(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).style.getPropertyValue("--img")));
  // Parole con simbolo: «Metti» (espressione «mettere il sale»), «nell'», «acqua»; «il» e «sale» sono nascosti nell'espressione.
  expect(stili.join(" ")).toMatch(/5579\.webp.*7034\.webp.*6889\.webp/);
});

test("clic su un simbolo: «Nessun simbolo» e «Automatico» cambiano proprio quel simbolo", async ({ page }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  const n = await simboli(page).count();
  const parola = simboli(page).first();
  const testo = (await parola.textContent()) ?? "";
  await parola.click();
  const pannello = page.locator(".side-pane");
  await expect(pannello.locator(".pm-head")).toBeVisible();
  await pannello.getByRole("button", { name: "Nessun simbolo" }).click();
  // Quella parola non ha più il simbolo (le altre sì); «Automatico» lo riporta.
  await expect.poll(async () => simboli(page).count()).toBe(n - 1);
  await expect(page.locator(".ProseMirror .w", { hasText: testo }).first()).not.toHaveAttribute("style", /--img/);
  await page.locator(".ProseMirror .w", { hasText: testo }).first().click();
  await pannello.getByRole("button", { name: "Automatico" }).click();
  await expect.poll(async () => simboli(page).count()).toBe(n);
});

test("le alternative del motore si scelgono con un clic (solo con i dati veri)", async ({ page }) => {
  test.skip(!REALI, "serve il lessico vero (data/build)");
  await apri(page);
  await page.keyboard.type("Il pesce nuota nel mare.");
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.locator(".ProseMirror .w", { hasText: "pesce" }).click();
  const celle = page.locator(".side-pane .pm-sec-alt .pm-cell");
  await expect(celle.first()).toBeVisible({ timeout: 10_000 });
  const prima = await page.locator(".ProseMirror .w", { hasText: "pesce" }).getAttribute("style");
  await celle.first().click();
  await expect.poll(async () => page.locator(".ProseMirror .w", { hasText: "pesce" }).getAttribute("style")).not.toBe(prima);
});

test("la ricerca libera trova pittogrammi", async ({ page }) => {
  await apri(page);
  await page.keyboard.type(REALI ? "casa" : "ape");
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await simboli(page).first().click();
  const ricerca = page.getByRole("searchbox", { name: "Cerca un simbolo" });
  await ricerca.fill(REALI ? "gatto" : "ape");
  await expect(page.locator(".side-pane .pm-grid .pm-cell").first()).toBeVisible({ timeout: 10_000 });
});

test("nella versione web non ci sono documenti, biblioteca, memoria e simboli personali", async ({ page }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("button", { name: "Documenti" })).toHaveCount(0);
  await expect(page.getByText(/Biblioteca/)).toHaveCount(0);
  await simboli(page).first().click();
  await expect(page.locator(".side-pane .pm-head")).toBeVisible();
  await expect(page.getByText("ricorda per sempre")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Simbolo personale/ })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Memoria" })).toHaveCount(0);
  await expect(page.getByText("usa per tutto il testo")).toBeVisible();
});

test("tutto resta sul sito: nessuna richiesta a indirizzi esterni", async ({ page, baseURL }) => {
  const esterne: string[] = [];
  page.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(baseURL!) && !u.startsWith("blob:") && !u.startsWith("data:")) esterne.push(u);
  });
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  expect(esterne).toEqual([]);
});

test("il testo non viene mai spedito: le richieste sono solo file del sito (GET)", async ({ page }) => {
  const richieste: Array<{ metodo: string; corpo: string | null; url: string }> = [];
  page.on("request", (r) => richieste.push({ metodo: r.method(), corpo: r.postData(), url: r.url() }));
  await apri(page);
  await page.keyboard.type(`${TESTO} Frase segreta del bambino Marco.`);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await simboli(page).first().click();
  await page.getByRole("searchbox", { name: "Cerca un simbolo" }).fill("ape");
  await expect(page.locator(".side-pane .pm-grid .pm-cell").first()).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(500);
  expect(richieste.every((r) => r.metodo === "GET" && r.corpo === null)).toBe(true);
  // Nemmeno negli indirizzi: le richieste sono solo file del sito (lessico, immagini per numero), mai parole del testo.
  expect(richieste.some((r) => /segreta|bambino|Marco/i.test(decodeURIComponent(r.url)))).toBe(false);
});

test("se il lessico non è raggiungibile, un avviso chiaro e niente simboli finti", async ({ page }) => {
  await page.route("**/lessico/manifest.json", (r) => r.fulfill({ status: 503, body: "giù" }));
  await page.goto("/");
  await expect(page.getByText(/non riesco a caricare i simboli/)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".web-carico")).toHaveCount(0);
});

test("un'immagine che manca non rompe la pagina", async ({ page }) => {
  await page.route(/\/img\/\d+\.webp$/, (r) => r.fulfill({ status: 404, body: "" }));
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await expect(page.getByText("Il motore non è attivo")).toHaveCount(0);
});

test("nessun dato resta nel browser: niente localStorage, sessionStorage, IndexedDB, cookie, Cache", async ({ page }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  // Si usano le impostazioni che nell'app desktop si ricordano: dimensione dell'interfaccia e riquadro attorno ai simboli.
  await page.getByRole("button", { name: "Altro", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Molto grande" }).click();
  await page.locator(".app-header").getByRole("button", { name: "Stampa…" }).click();
  await page.locator(".page-panel").getByLabel("Riquadro attorno a simbolo e parola").check();
  await simboli(page).first().click();
  await page.waitForTimeout(500);
  const stato = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    db: (await indexedDB.databases()).map((d) => d.name),
    // Nel sito vero il service worker tiene i file del PROGRAMMA e i pittogrammi (cache «caa-…», controllate da offline.spec.ts): niente altro.
    cache: (await caches.keys()).filter((k) => !/^caa-(app-[0-9a-f]+|immagini)$/.test(k)),
    cookie: document.cookie,
  }));
  expect(stato).toEqual({ local: [], session: [], db: [], cache: [], cookie: "" });
});
