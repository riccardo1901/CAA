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
// Decisione 9 (docs/VERSIONE-WEB.md): niente dati nel browser. Il pacchetto non deve nemmeno contenere il codice che li scrive.
const MEMORIE = ["localStorage", "sessionStorage", "indexedDB", "document.cookie", "caches.open", "openDatabase"];
// Altri modi di fare una richiesta: tutti devono passare per i file del sito (`connect-src 'self'` lo impone, ma meglio non averli).
const RETE = ["WebSocket(", "EventSource(", "XMLHttpRequest", "sendBeacon", "RTCPeerConnection"];
// Indirizzi che possono comparire come TESTO nell'interfaccia (schermata «Informazioni», licenze) e non vengono mai caricati.
// Qualsiasi altro nome di sito nei file è un errore: si controlla che sia davvero solo testo e poi si aggiunge qui.
const AMMESSI = new Set([
  "www.w3.org", "w3.org", "arasaac.org", "www.arasaac.org", "creativecommons.org", "sslmit.unibo.it",
  "universaldependencies.org", "lucide.dev", "medialab.di.unipi.it",
  "prosemirror.net", // messaggio di errore di ProseMirror (testo, mai caricato)
]);
for (const f of testuali) {
  const t = readFileSync(f, "utf8");
  const rel = path.relative(dir, f);
  // Il service worker (e solo lui) usa la Cache API per i file del PROGRAMMA: è l'unica eccezione alle «memorie».
  const eccezioni = rel === "sw.js" ? new Set(["caches.open"]) : new Set();
  for (const v of [...VIETATI, ...MEMORIE, ...RETE]) if (!eccezioni.has(v) && t.includes(v)) problemi.push(`${rel}: contiene «${v}»`);
  for (const m of t.matchAll(/(?:https?:)?\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?::\d+)?(?=[/"'`)\s?#]|$)/gi)) {
    const host = m[1].toLowerCase();
    if (!AMMESSI.has(host)) problemi.push(`${rel}: indirizzo esterno non ammesso: ${m[0]}`);
  }
}
if (!tutti.some((f) => /worker-.*\.js$/.test(f))) problemi.push("manca il worker del motore");
if (!tutti.some((f) => /caa_web_bg-.*\.wasm$/.test(f))) problemi.push("manca il modulo WebAssembly del motore");
if (problemi.length) {
  console.error(problemi.join("\n"));
  process.exit(1);
}
console.log(`Pacchetto web in regola: ${tutti.length} file, nessun codice Tauri, nessuna richiesta esterna.`);
