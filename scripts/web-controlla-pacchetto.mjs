// Controlla il pacchetto della versione web (ui/dist-web, o la cartella indicata) PRIMA di pubblicarlo:
//   - niente codice dell'app desktop (Tauri) dentro;
//   - il worker e i moduli WebAssembly ci sono;
//   - nessun riferimento a indirizzi esterni nei file JavaScript e CSS (tutto resta sul sito).
// Uso: node scripts/web-controlla-pacchetto.mjs [cartella]
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] ?? "ui/dist-web");
const tutti = [];
(function giro(d) {
  for (const f of readdirSync(d)) {
    const p = path.join(d, f);
    if (statSync(p).isDirectory()) giro(p);
    else tutti.push(p);
  }
})(dir);
const problemi = [];
const testuali = tutti.filter((f) => /\.(js|css|html|json|webmanifest)$/.test(f));
const VIETATI = ["__TAURI_INTERNALS__", "stampa_pdf", "stampa_nativa", "tauri.localhost", "ipc.localhost", "picto://", "plugin:event|", "convertFileSrc"];
for (const f of testuali) {
  const t = readFileSync(f, "utf8");
  for (const v of VIETATI) if (t.includes(v)) problemi.push(`${path.relative(dir, f)}: contiene «${v}» (codice dell'app desktop)`);
  // Indirizzi assoluti: solo quelli di documentazione che compaiono nei testi delle licenze o nelle librerie (commenti) sono
  // ammessi se non sono caricati; qui si cercano gli usi veri in fetch/import/src.
  for (const m of t.matchAll(/(?:fetch|import|importScripts|src=|href=|url)\s*\(?\s*["'`](https?:)?\/\/[^"'`\s)]+/g)) {
    if (/w3\.org\/(1999|2000)/.test(m[0])) continue;
    problemi.push(`${path.relative(dir, f)}: possibile richiesta esterna: ${m[0].slice(0, 80)}`);
  }
}
if (!tutti.some((f) => /worker-.*\.js$/.test(f))) problemi.push("manca il worker del motore");
if (!tutti.some((f) => /caa_web_bg-.*\.wasm$/.test(f))) problemi.push("manca il modulo WebAssembly del motore");
if (problemi.length) {
  console.error(problemi.join("\n"));
  process.exit(1);
}
console.log(`Pacchetto web in regola: ${tutti.length} file, nessun codice Tauri, nessuna richiesta esterna.`);
