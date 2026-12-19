// Uso senza rete e aggiornamento del service worker (W6). Si costruiscono DUE «versioni» del sito con lo script vero del
// pacchetto (interfaccia minima, lessico di prova) e le si serve da una stessa porta, spostando un collegamento: si vede che cosa
// fa il browser quando esce una versione nuova.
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
  writeFileSync(path.join(ui, "index.html"), `<!doctype html><html lang="it"><title>prova</title><body><p id="v">${nome}</p><script src="/assets/app.js"></script></body></html>`);
  writeFileSync(path.join(ui, "assets/app.js"), `navigator.serviceWorker.register("/sw.js");`);
  return ui;
}

test("una versione nuova sostituisce la vecchia, cancella le cache vecchie e funziona senza rete", async ({ page, context, browserName }) => {
  const dati = path.resolve(execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
  const base = mkdtempSync(path.join(tmpdir(), "caa-sw-"));
  const a = path.join(base, "sitoA");
  const b = path.join(base, "sitoB");
  costruisci({ dati, ui: interfaccia(base, "versioneA"), out: a, pubblico: false });
  costruisci({ dati, ui: interfaccia(base, "versioneB"), out: b, pubblico: false });
  const corrente = path.join(base, "corrente");
  symlinkSync(a, corrente);
  const server: Server = await avvia(corrente, 0);
  try {
    const url = `http://localhost:${(server.address() as AddressInfo).port}`;
    const versione = async (): Promise<string> => /const VERSIONE = "([0-9a-f]+)"/.exec(await (await page.request.get(`${url}/sw.js`)).text())![1];
    const nomiCache = (): Promise<string[]> => page.evaluate(() => caches.keys());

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
    expect(tenuti).toEqual(expect.arrayContaining(["/", "/index.html", "/lessico/manifest.json", "/assets/app.js", "/manifest.webmanifest"]));
    expect(tenuti.every((u) => /^\/(index\.html|manifest\.webmanifest|assets\/.+|lessico\/.+|icone\/.+)?$/.test(u))).toBe(true);

    // Esce la versione B: il browser la scopre (si forza il controllo), la installa, prende il controllo e toglie la cache di A.
    unlinkSync(corrente);
    symlinkSync(b, corrente);
    const vB = await versione();
    expect(vB).not.toBe(vA);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await expect.poll(nomiCache, { timeout: 15_000 }).toEqual(expect.arrayContaining([`caa-app-${vB}`]));
    await expect.poll(nomiCache, { timeout: 15_000 }).not.toContain(`caa-app-${vA}`);
    await page.reload();
    await expect(page.locator("#v")).toHaveText("versioneB");

    // Senza rete la versione B si apre dalla cache, e il lessico si legge. (WebKit di Playwright non sa ricaricare la pagina con la
    // rete spenta: «internal error»; il resto della prova vale per tutti e tre i motori.)
    if (browserName !== "webkit") {
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator("#v")).toHaveText("versioneB");
      const manifesto = await page.evaluate(async () => (await (await fetch("/lessico/manifest.json")).json()) as { schema: number });
      expect(manifesto.schema).toBe(1);
      // Un file che non è mai stato tenuto non si inventa: errore di rete o «non trovato», mai un file finto.
      // (In Firefox il service worker non vede la rete spenta di Playwright: lì la risposta è un 404.)
      expect(await page.evaluate(() => fetch("/img/1.webp").then((r) => (r.ok ? "ok" : "non-ok"), () => "errore"))).not.toBe("ok");
      await context.setOffline(false);
    }
  } finally {
    await new Promise((ok) => server.close(ok));
  }
});
