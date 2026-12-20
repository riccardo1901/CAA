import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Prove della versione web (W2…): l'editor con il motore VERO in WebAssembly, servito da `vite --mode web`.
// Dati: se c'è il lessico vero (`data/build`) si usa quello; altrimenti (CI senza i 14.000 pittogrammi) il lessico di prova
// dei test di `caa-lexicon-build` con immagini minime. Le prove che dipendono dal vocabolario vero si saltano senza dati.
//   npx playwright test -c playwright.web.config.ts
const PORTA = Number(process.env.CAA_PORTA_WEB ?? 1422);
const reali = existsSync("data/build/manifest.json");
const dati = process.env.CAA_WEB_DATA ?? (reali ? "data/build" : execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
process.env.CAA_WEB_REALI = path.resolve(dati) === path.resolve("data/build") ? "1" : "0";

// Con `CAA_WEB_SITO=web/sito` si prova il sito PREPARATO (scripts/web-pacchetto.mjs) con le sue intestazioni (CSP, cache),
// servito da scripts/web-servi.mjs, invece del server di sviluppo.
const sito = process.env.CAA_WEB_SITO;
if (sito) process.env.CAA_WEB_REALI = existsSync(`${sito}/img/5579.webp`) ? "1" : "0";

// Browser: di solito solo Chromium; `CAA_WEB_BROWSERS=chromium,firefox,webkit` li prova tutti (le prove di motore, stampa e PDF
// devono dare lo stesso risultato in ognuno: Firefox e Safari non sanno il piè di pagina nel margine, e per questo il PDF è
// scritto dal programma).
const browser = (process.env.CAA_WEB_BROWSERS ?? "chromium").split(",") as Array<"chromium" | "firefox" | "webkit">;

export default defineConfig({
  testDir: "tests/web",
  projects: browser.map((browserName) => ({ name: browserName, use: { browserName } })),
  timeout: 60_000,
  // Firefox (motore di Playwright) a volte non conclude `goto` con l'intestazione COOP same-origin (cambio di processo): non è
  // un difetto del sito (misurato: 2 blocchi su 40 con COOP, 0 senza). Un nuovo tentativo solo per lui.
  // In CI (computer lenti, lessico vero a freddo) alcune prove a tempo possono sforare una volta: un nuovo tentativo per tutti.
  retries: process.env.CI || process.env.CAA_WEB_BROWSERS?.includes("firefox") ? 1 : 0,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORTA}`, viewport: { width: 1280, height: 900 }, trace: "off" },
  webServer: {
    // Il modulo WebAssembly si costruisce prima (scripts/web-wasm.mjs); in CI lo fa un passo a parte.
    command: sito ? `node scripts/web-servi.mjs ${sito} ${PORTA}` : `npx vite --mode web --port ${PORTA} --strictPort`,
    env: { CAA_WEB_DATA: dati },
    url: `http://localhost:${PORTA}`,
    // Mai un server rimasto da prima: potrebbe servire altri dati.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
