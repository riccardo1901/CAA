import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// Prove della versione web (W2…): l'editor con il motore VERO in WebAssembly, servito da `vite --mode web`.
// Dati: se c'è il lessico vero (`data/build`) si usa quello; altrimenti (CI senza i 14.000 pittogrammi) il lessico di prova
// dei test di `caa-lexicon-build` con immagini minime. Le prove che dipendono dal vocabolario vero si saltano senza dati.
//   npx playwright test -c playwright.web.config.ts
const PORTA = Number(process.env.CAA_PORTA_WEB ?? 1422);
const reali = existsSync("data/build/manifest.json");
const dati = process.env.CAA_WEB_DATA ?? (reali ? "data/build" : execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
process.env.CAA_WEB_REALI = dati === "data/build" ? "1" : "0";

export default defineConfig({
  testDir: "tests/web",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORTA}`, viewport: { width: 1280, height: 900 }, trace: "off" },
  webServer: {
    // Il modulo WebAssembly si costruisce prima (scripts/web-wasm.mjs); in CI lo fa un passo a parte.
    command: `npx vite --mode web --port ${PORTA} --strictPort`,
    env: { CAA_WEB_DATA: dati },
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
