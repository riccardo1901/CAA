// Uso senza rete e aggiornamento del service worker (W6). Si costruiscono DUE «versioni» del sito con lo script vero del pacchetto
// (interfaccia minima con file dal nome diverso per versione, come i file con l'impronta, e lessico di prova) e le si serve da una
// stessa porta con le regole di Cloudflare (inclusi i reindirizzamenti 307 di `/index.html` e `/pagina.html`), spostando un collegamento:
// si vede che cosa fa il browser quando esce una versione nuova.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { costruisci } from "../../scripts/web-pacchetto.mjs";
import { avvia } from "../../scripts/web-servi.mjs";

function interfaccia(base: string, nome: string): string {
  const ui = path.join(base, nome);
  mkdirSync(path.join(ui, "assets"), { recursive: true });
  writeFileSync(path.join(ui, "index.html"), `<!doctype html><html lang="it"><title>prova</title><body><p id="v">${nome}</p><script src="/assets/app-${nome}.js"></script></body></html>`);
  writeFileSync(path.join(ui, "assets", `app-${nome}.js`), `navigator.serviceWorker.register("/sw.js");`);
  // Un pezzo che si carica solo a richiesta (come il modulo del PDF): il suo nome cambia con la versione.
  writeFileSync(path.join(ui, "assets", `lazy-${nome}.js`), `window.__lazy = "${nome}";`);
  return ui;
}

test("una versione nuova aspetta che le schede vecchie si chiudano, le schede vecchie trovano i loro pezzi, e tutto funziona senza rete", async ({ page, context, browserName }) => {
  const dati = path.resolve(execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
  const base = mkdtempSync(path.join(tmpdir(), "caa-sw-"));
  const a = path.join(base, "sitoA");
  const b = path.join(base, "sitoB");
  await costruisci({ dati, ui: interfaccia(base, "versioneA"), out: a, pubblico: false });
  await costruisci({ dati, ui: interfaccia(base, "versioneB"), out: b, pubblico: false });
  const corrente = path.join(base, "corrente");
  symlinkSync(a, corrente);
  const server: Server = await avvia(corrente, 0);
  try {
    const url = `http://localhost:${(server.address() as AddressInfo).port}`;
    const versione = async (): Promise<string> => /const VERSIONE = "([0-9a-f]+)"/.exec(await (await page.request.get(`${url}/sw.js`)).text())![1];
    const nomiCache = (p = page): Promise<string[]> => p.evaluate(() => caches.keys());

    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const vA = await versione();
    await expect.poll(nomiCache, { timeout: 15_000 }).toContain(`caa-app-${vA}`);
    await expect(page.locator("#v")).toHaveText("versioneA");
    // Tutto quello che il service worker ha tenuto è del PROGRAMMA: pagina, script, lessico, icone; mai altro.
    const tenuti = await page.evaluate(async () => {
      const c = await caches.open((await caches.keys()).find((k) => k.startsWith("caa-app-"))!);
      return (await c.keys()).map((r) => new URL(r.url).pathname);
    });
    expect(tenuti).toEqual(expect.arrayContaining(["/", "/lessico/manifest.json", "/assets/app-versioneA.js", "/assets/lazy-versioneA.js", "/manifest.webmanifest"]));
    expect(tenuti).not.toContain("/index.html");
    expect(tenuti.every((u) => /^\/(manifest\.webmanifest|assets\/.+|lessico\/.+|icone\/.+)?$/.test(u))).toBe(true);
    // Una pagina diversa dall'app (l'informativa) non si scambia con l'app: né in cache né dopo.
    await page.goto(`${url}/informativa.html`);
    await expect(page.getByRole("heading", { name: "Informativa sulla privacy" })).toBeVisible();
    await page.goto(url);

    // Esce la versione B: il browser la scopre e la installa, ma NON la attiva finché la scheda con la versione A è aperta.
    unlinkSync(corrente);
    symlinkSync(b, corrente);
    const vB = await versione();
    expect(vB).not.toBe(vA);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting), { timeout: 15_000 }).toBe(true);
    expect(await nomiCache()).toEqual(expect.arrayContaining([`caa-app-${vA}`, `caa-app-${vB}`]));
    // La scheda vecchia, che ormai non ha più i suoi pezzi sul sito (404), li trova ancora: li carica solo ora, come il modulo del PDF.
    expect((await page.request.get(`${url}/assets/lazy-versioneA.js`)).status()).toBe(404);
    await page.evaluate((u) => import(/* @vite-ignore */ u), "/assets/lazy-versioneA.js");
    expect(await page.evaluate(() => (window as unknown as { __lazy: string }).__lazy)).toBe("versioneA");

    // Si chiude la scheda vecchia: la versione B si attiva, toglie la cache di A; una scheda nuova mostra B.
    await page.close();
    const nuova = await context.newPage();
    await nuova.goto(url);
    await expect(nuova.locator("#v")).toHaveText("versioneB");
    await expect.poll(() => nomiCache(nuova), { timeout: 20_000 }).not.toContain(`caa-app-${vA}`);
    expect(await nomiCache(nuova)).toContain(`caa-app-${vB}`);

    // Senza rete la versione B si apre dalla cache, e il lessico si legge. (WebKit di Playwright non sa ricaricare la pagina con la
    // rete spenta: «internal error»; il resto della prova vale per tutti e tre i motori.)
    if (browserName !== "webkit") {
      await nuova.evaluate(() => navigator.serviceWorker.ready);
      await expect.poll(() => nuova.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 15_000 }).toBe(true);
      // Si passa per un'altra pagina del sito (l'informativa) PRIMA di spegnere la rete: aprire «/» dopo non deve dare quella pagina.
      await nuova.goto(`${url}/informativa.html`);
      await expect(nuova.getByRole("heading", { name: "Informativa sulla privacy" })).toBeVisible();
      await context.setOffline(true);
      await nuova.goto(url);
      await expect(nuova.locator("#v")).toHaveText("versioneB");
      await nuova.reload();
      await expect(nuova.locator("#v")).toHaveText("versioneB");
      // Anche aprendo l'indirizzo con «/index.html» (che il sito rimanda a «/»).
      await nuova.goto(`${url}/index.html`);
      await expect(nuova.locator("#v")).toHaveText("versioneB");
      const manifesto = await nuova.evaluate(async () => (await (await fetch("/lessico/manifest.json")).json()) as { schema: number });
      expect(manifesto.schema).toBe(1);
      // Un file che non è mai stato tenuto non si inventa: errore di rete o «non trovato», mai un file finto.
      // (In Firefox il service worker non vede la rete spenta di Playwright: lì la risposta è un 404.)
      expect(await nuova.evaluate(() => fetch("/img/1.webp").then((r) => (r.ok ? "ok" : "non-ok"), () => "errore"))).not.toBe("ok");
      await context.setOffline(false);
    }
  } finally {
    await new Promise((ok) => server.close(ok));
  }
});
