// Il sito PREPARATO (web/sito) con le sue intestazioni, servito come lo serve Cloudflare: la CSP non blocca niente di quello
// che serve, le cache sono quelle giuste, il sito non si fa indicizzare. Si esegue solo con CAA_WEB_SITO=<cartella>.
import { expect, test } from "@playwright/test";

const SITO = process.env.CAA_WEB_SITO;
test.skip(!SITO, "serve CAA_WEB_SITO=web/sito (npm run web:pacchetto)");

test("intestazioni di sicurezza e di cache", async ({ request }) => {
  const home = await request.get("/");
  const h = home.headers();
  expect(h["content-security-policy"]).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-robots-tag"]).toContain("noindex");
  const manifest = await request.get("/lessico/manifest.json");
  expect(manifest.headers()["cache-control"]).toContain("must-revalidate");
  const m = (await manifest.json()) as { files: Record<string, string> };
  const file = await request.get(`/lessico/${m.files.morph_fst}`);
  expect(file.status()).toBe(200);
  expect(file.headers()["cache-control"]).toContain("immutable");
  expect((await request.get("/robots.txt")).status()).toBe(200);
  // Le intestazioni valgono per ogni file, non solo per la pagina: il worker prende la sua CSP dalla propria risposta.
  const worker = (await (await request.get("/")).text()).match(/assets\/index-[^"']+\.js/)?.[0];
  const js = await request.get(`/${worker}`);
  expect(js.headers()["content-security-policy"]).toContain("wasm-unsafe-eval");
  expect(js.headers()["cache-control"]).toContain("immutable");
  const img = await request.get(`/img/${process.env.CAA_WEB_REALI === "1" ? 5579 : 2239}.webp`);
  expect(img.status()).toBe(200);
  expect(img.headers()["x-robots-tag"]).toContain("noindex");
  expect(img.headers()["cross-origin-resource-policy"]).toBe("same-origin");
  // Il file con le regole non si deve poter scaricare dal sito.
  expect((await request.get("/_headers")).status()).toBe(404);
  expect((await request.get("/lessico/f/non-esiste.bin")).status()).toBe(404);
});

test("con la CSP vera l'editor funziona e nessuna regola viene violata", async ({ page }) => {
  const violazioni: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violazioni.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp = [...((window as unknown as { __csp?: string[] }).__csp ?? []), `${e.violatedDirective} ${e.blockedURI}`];
    });
  });
  await page.goto("/");
  await expect(page.locator(".web-carico")).toHaveCount(0, { timeout: 30_000 });
  await page.locator(".ProseMirror").click();
  await page.keyboard.type(process.env.CAA_WEB_REALI === "1" ? "Metti il sale nell'acqua." : "L'ape e gli occhiali alla scuola media.");
  await expect.poll(async () => page.locator('.ProseMirror .w[style*="--img"]').count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await page.locator('.ProseMirror .w[style*="--img"]').first().click();
  await expect(page.locator(".side-pane .pm-head")).toBeVisible();
  const dalPagina = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
  expect([...violazioni, ...dalPagina]).toEqual([]);
});
