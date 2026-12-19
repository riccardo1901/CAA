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

test("clic su un simbolo: alternative e cambio del simbolo", async ({ page }) => {
  await apri(page);
  await page.keyboard.type(TESTO);
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  const prima = await simboli(page).first().evaluate((e) => (e as HTMLElement).style.getPropertyValue("--img"));
  await simboli(page).first().click();
  const pannello = page.locator(".side-pane");
  await expect(pannello.locator(".pm-head")).toBeVisible();
  // «Nessun simbolo» toglie il simbolo dalla parola scelta.
  await pannello.getByRole("button", { name: "Nessun simbolo" }).click();
  await expect.poll(async () => simboli(page).first().evaluate((e) => (e as HTMLElement).style.getPropertyValue("--img")).catch(() => "")).not.toBe(prima);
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
  await expect.poll(async () => simboli(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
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
