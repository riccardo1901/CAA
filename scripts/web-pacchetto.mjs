// Prepara la cartella del sito (web/sito) da pubblicare su Cloudflare: interfaccia costruita con `vite build --mode web`,
// lessico con l'impronta nel nome, pittogrammi, licenze, intestazioni di sicurezza. Controlla i limiti del piano gratuito.
//   node scripts/web-pacchetto.mjs [--dati data/build] [--ui ui/dist-web] [--out web/sito] [--pubblico]
// Senza `--pubblico` il sito chiede ai motori di ricerca di non indicizzarlo (intestazione X-Robots-Tag: noindex): si
// toglie solo quando si decide di annunciarlo (vedi docs/VERSIONE-WEB.md, decisioni 2 e 10).
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { elencoImmagini, idImmagini, FILE_LESSICO, buildId, leggiFile, nomeConImpronta } from "./web-pacchetto-lib.mjs";

/** Limiti del piano gratuito di Cloudflare (file statici), consultati il 18/12/2026: vedi docs/VERSIONE-WEB.md, sezione 2.1. */
export const LIMITE_FILE = 20_000;
export const LIMITE_BYTE_PER_FILE = 25 * 1024 * 1024;
/** Si avvisa oltre questa quota: il margine serve se ARASAAC aggiunge pittogrammi. */
export const AVVISO_FILE = 18_000;

/** Intestazioni del sito. `_headers` di Cloudflare: massimo 100 regole, 2.000 caratteri per riga. */
export function intestazioni({ pubblico }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
  const base = [
    ["Content-Security-Policy", csp],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "no-referrer"],
    ["Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"],
    ["Cross-Origin-Opener-Policy", "same-origin"],
    ["X-Frame-Options", "DENY"],
    ...(pubblico ? [] : [["X-Robots-Tag", "noindex, nofollow"]]),
  ];
  const regola = (percorso, righe) => `${percorso}\n${righe.map(([k, v]) => `  ${k}: ${v}`).join("\n")}\n`;
  return [
    regola("/*", base),
    // I file con l'impronta nel nome non cambiano mai: cache per un anno.
    regola("/assets/*", [["Cache-Control", "public, max-age=31536000, immutable"]]),
    regola("/lessico/f/*", [["Cache-Control", "public, max-age=31536000, immutable"], ["Cross-Origin-Resource-Policy", "same-origin"]]),
    // L'elenco dei file del lessico si ricontrolla a ogni apertura: è così che arriva un aggiornamento.
    regola("/lessico/manifest.json", [["Cache-Control", "public, max-age=0, must-revalidate"]]),
    // Chi preme «Cancella i file tenuti da questo sito» chiede questo file: il browser svuota cache e dati del sito.
    regola("/cancella.txt", [["Clear-Site-Data", '"cache", "storage"'], ["Cache-Control", "no-store"]]),
    // Il service worker e l'elenco dell'app si ricontrollano sempre: è così che il browser scopre una versione nuova.
    regola("/sw.js", [["Cache-Control", "public, max-age=0, must-revalidate"]]),
    regola("/manifest.webmanifest", [["Cache-Control", "public, max-age=0, must-revalidate"]]),
    regola("/icone/*", [["Cache-Control", "public, max-age=86400"]]),
    // I pittogrammi hanno un numero fisso (ARASAAC può correggerne uno): un mese.
    regola("/img/*", [["Cache-Control", "public, max-age=2592000"], ["Cross-Origin-Resource-Policy", "same-origin"]]),
    "",
  ].join("\n");
}

function copia(src, dst) {
  mkdirSync(path.dirname(dst), { recursive: true });
  // Prima si toglie la destinazione: se fosse già un collegamento a un file sorgente, scriverci sopra modificherebbe il sorgente.
  rmSync(dst, { force: true });
  try {
    linkSync(src, dst);
  } catch {
    copyFileSync(src, dst);
  }
}

function copiaCartella(src, dst) {
  for (const f of readdirSync(src)) {
    const p = path.join(src, f);
    if (statSync(p).isDirectory()) copiaCartella(p, path.join(dst, f));
    else copia(p, path.join(dst, f));
  }
}

function elenco(dir) {
  const out = [];
  (function giro(d) {
    for (const f of readdirSync(d)) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) giro(p);
      else out.push(p);
    }
  })(dir);
  return out;
}

/** Controlla i limiti; restituisce `{files, piuGrande, totale, avvisi, errori}`. */
export function controllaLimiti(dir, { limiteFile = LIMITE_FILE, limiteByte = LIMITE_BYTE_PER_FILE } = {}) {
  const files = elenco(dir);
  let piuGrande = { size: 0, file: "" };
  let totale = 0;
  for (const f of files) {
    const size = statSync(f).size;
    totale += size;
    if (size > piuGrande.size) piuGrande = { size, file: path.relative(dir, f) };
  }
  const errori = [];
  const avvisi = [];
  if (files.length > limiteFile) errori.push(`troppi file: ${files.length} (massimo ${limiteFile} nel piano gratuito)`);
  else if (files.length > Math.min(AVVISO_FILE, limiteFile * 0.9)) avvisi.push(`file: ${files.length} su ${limiteFile}: poco margine per nuovi pittogrammi`);
  if (piuGrande.size > limiteByte) errori.push(`file troppo grosso: ${piuGrande.file} (${piuGrande.size} byte, massimo ${limiteByte})`);
  return { files: files.length, piuGrande, totale, avvisi, errori };
}

/** La cartella di uscita viene cancellata e riscritta: non può essere né contenere i dati, l'interfaccia o la cartella da cui si
 *  lancia (funzione pura sui percorsi, provata senza toccare il disco). Lancia un errore se non va bene. */
export function controllaUscita(out, { dati, ui, cwd }) {
  const dentro = (a, b) => a === b || b.startsWith(a.endsWith(path.sep) ? a : a + path.sep);
  for (const [nome, d] of [["i dati", dati], ["l'interfaccia", ui], ["la cartella corrente", cwd]]) {
    if (dentro(path.resolve(out), path.resolve(d))) throw new Error(`la cartella di uscita (${out}) non può essere o contenere ${nome} (${d})`);
  }
}

/** Il service worker: dal modello `web/sw.template.js`, con la versione (impronta di TUTTI i file che precarica: cambia a ogni
 *  modifica) e l'elenco dei file di base (pagina, script, caratteri, motore, PDF, lessico). Non precarica pittogrammi né licenze. */
export function scriviServiceWorker(out, radice) {
  const modello = path.join(radice, "web/sw.template.js");
  if (!existsSync(modello)) return;
  const url = [];
  const aggiungi = (dir, prefisso) => {
    for (const f of readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) aggiungi(p, `${prefisso}${f}/`);
      else url.push(`${prefisso}${f}`);
    }
  };
  for (const cartella of ["assets", "lessico", "icone"]) if (existsSync(path.join(out, cartella))) aggiungi(path.join(out, cartella), `/${cartella}/`);
  // «/» e non «/index.html»: Cloudflare risponde a `/index.html` con un reindirizzamento (307 verso «/»).
  const precarica = ["/", "/manifest.webmanifest", ...url];
  const h = createHash("sha256");
  for (const u of precarica) {
    const file = path.join(out, u === "/" ? "index.html" : u.slice(1));
    h.update(`${u}\0`).update(readFileSync(file)).update("\0");
  }
  const versione = h.digest("hex").slice(0, 16);
  const testo = readFileSync(modello, "utf8").replace("__VERSIONE__", versione).replace("__PRECACHE__", JSON.stringify(precarica, null, 1));
  writeFileSync(path.join(out, "sw.js"), testo);
  return { versione, file: precarica.length };
}

/** Il sito usa il tagger addestrato su MarkIT (CC BY 4.0), MAI su ISDT (la cui licenza dice «for research purposes only»): se i dati
 *  sono di un'altra origine, o se nel sito finisce quella frase, si ferma tutto. Controlla anche che le licenze pubblicate siano
 *  quelle giuste per i dati. */
export function controllaLicenzeDelTagger(dati, out) {
  const m = JSON.parse(readFileSync(path.join(dati, "manifest.json"), "utf8"));
  const lic = String(m.tagger?.license ?? "");
  if (!/MarkIT/.test(lic)) {
    throw new Error(`il tagger dei dati (${dati}) non è addestrato su MarkIT (licenza dichiarata: «${lic || "nessun tagger"}»): per il sito ricostruire con «caa-lexicon-build --treebank markit»`);
  }
  const terze = readFileSync(path.join(out, "licenze/LICENZE-TERZE-PARTI.txt"), "utf8");
  if (!existsSync(path.join(out, "licenze/MarkIT-LICENSE.txt"))) throw new Error("manca licenze/MarkIT-LICENSE.txt");
  if (!/MarkIT/.test(terze)) throw new Error("LICENZE-TERZE-PARTI.txt del sito non cita MarkIT");
  // ISDT non si usa nel sito: il suo testo non si pubblica e nessun file di licenza pubblicato deve dire «research purposes».
  rmSync(path.join(out, "licenze/ISDT-LICENSE.txt"), { force: true });
  for (const f of readdirSync(path.join(out, "licenze"))) {
    const t = readFileSync(path.join(out, "licenze", f), "utf8");
    if (/research purposes/i.test(t) && f !== "LICENZE-DIPENDENZE-TESTI.txt") throw new Error(`licenze/${f} contiene «research purposes»: è la clausola di ISDT, che il sito non usa`);
  }
}

/** Con segnaposto «DA COMPLETARE» nell'informativa il sito non può essere reso pubblico (indicizzabile). */
export function controllaInformativa(testo, pubblico) {
  if (pubblico && /DA COMPLETARE/.test(testo)) {
    throw new Error("web/informativa.html ha ancora parti «DA COMPLETARE» (chi pubblica, contatti): con --pubblico non si può");
  }
}

export async function costruisci({ dati, ui, out, pubblico, testiLicenze = false }) {
  if (!existsSync(path.join(dati, "manifest.json"))) throw new Error(`manca il lessico in ${dati} (cargo run --release -p caa-lexicon-build -- --treebank markit)`);
  if (!existsSync(path.join(ui, "index.html"))) throw new Error(`manca l'interfaccia in ${ui} (npm run web:build)`);
  controllaUscita(out, { dati, ui, cwd: process.cwd() });
  // Prima di toccare la cartella di uscita: dati col tagger sbagliato (ISDT) non devono lasciare un sito pubblicabile.
  const licTagger = String(JSON.parse(readFileSync(path.join(dati, "manifest.json"), "utf8")).tagger?.license ?? "");
  if (!/MarkIT/.test(licTagger)) {
    throw new Error(`il tagger dei dati (${dati}) non è addestrato su MarkIT (licenza dichiarata: «${licTagger || "nessun tagger"}»): per il sito ricostruire con «caa-lexicon-build --treebank markit»`);
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  copiaCartella(ui, out);

  // Lessico: file con l'impronta nel nome sotto /lessico/f/, e l'elenco (manifest.json) che li collega. Ogni file è già
  // compresso (gzip, estensione «.gz»; l'impronta è quella del contenuto vero) e il worker lo decomprime: Cloudflare non
  // comprime `application/octet-stream` (consultato il 19/12/2026), e così il lessico viaggia in 2,8 MB invece di 9,5.
  const files = {};
  for (const nome of [...Object.keys(FILE_LESSICO), "images"]) {
    const buf = leggiFile(dati, nome);
    if (!buf) continue;
    const rel = nome === "images" ? "immagini.bin" : FILE_LESSICO[nome];
    const finale = `f/${nomeConImpronta(rel, buf)}.gz`;
    mkdirSync(path.join(out, "lessico/f"), { recursive: true });
    writeFileSync(path.join(out, "lessico", finale), gzipSync(buf, { level: 9 }));
    files[nome] = finale;
  }
  // Senza espressioni multiparola e tagger il motore funziona ma peggio, e nessuno se ne accorgerebbe: nel sito vero sono obbligatori.
  for (const obbligatorio of ["morph_fst", "lemmas_fst", "morph_feats", "picto_index", "mwe", "tagger", "images"]) {
    if (!files[obbligatorio]) throw new Error(`nel lessico manca ${obbligatorio}`);
  }
  const manifesto = { schema: 1, build_id: buildId(dati), files };
  writeFileSync(path.join(out, "lessico/manifest.json"), JSON.stringify(manifesto, null, 1) + "\n");

  // Pittogrammi (solo quelli dell'elenco: lo stesso elenco che vede il motore).
  const ids = idImmagini(dati);
  for (const id of ids) copia(path.join(dati, "arasaac/images", `${id}.webp`), path.join(out, "img", `${id}.webp`));

  // Licenze (testi completi) accanto al sito: obbligatorie, cercate rispetto al progetto e non alla cartella da cui si lancia.
  const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const lic = path.join(radice, "docs/licenze");
  if (!existsSync(lic)) throw new Error(`mancano i testi delle licenze (${lic})`);
  copiaCartella(lic, path.join(out, "licenze"));
  // L'elenco delle risorse del SITO (non quello dell'app: lì il tagger è ISDT) col nome di sempre, più i testi del codice.
  const dacopiare = [
    ["docs/LICENZE-TERZE-PARTI-WEB.txt", "LICENZE-TERZE-PARTI.txt"],
    ["docs/LICENZE-DIPENDENZE-WEB.txt", "LICENZE-DIPENDENZE-WEB.txt"],
    ["LICENSE-MIT", "LICENSE-MIT.txt"],
    ["LICENSE-APACHE", "LICENSE-APACHE.txt"],
  ];
  for (const [da, a] of dacopiare) {
    if (!existsSync(path.join(radice, da))) throw new Error(`manca ${da}`);
    copia(path.join(radice, da), path.join(out, "licenze", a));
  }
  if (testiLicenze) {
    // I testi di licenza e gli avvisi di copyright di tutte le librerie (MIT, BSD, Unicode… chiedono di riportarli).
    const { libreriePerWeb, raccogliTestiLicenze } = await import("./licenze-dipendenze-web.mjs");
    const r = raccogliTestiLicenze(libreriePerWeb());
    writeFileSync(path.join(out, "licenze/LICENZE-DIPENDENZE-TESTI.txt"), r.testo);
  }
  // «Cancella i file tenuti da questo sito»: questa risposta chiede al browser (Chrome, Edge, Firefox) di svuotare anche la sua cache
  // normale e i dati del sito (vedi la regola in `_headers`); dove non è supportato (Safari) restano la cancellazione di service worker e cache.
  writeFileSync(path.join(out, "cancella.txt"), "Questa risposta chiede al browser di cancellare i dati del sito.\n");

  // App installabile e uso senza rete: manifesto, icone (l'icona del programma, di Prof. Riccardo Ceo) e service worker.
  if (existsSync(path.join(radice, "web/manifest.webmanifest"))) {
    copia(path.join(radice, "web/manifest.webmanifest"), path.join(out, "manifest.webmanifest"));
    copia(path.join(radice, "src-tauri/icons/128x128@2x.png"), path.join(out, "icone/icona-256.png"));
    copia(path.join(radice, "src-tauri/icons/icon.png"), path.join(out, "icone/icona-512.png"));
  }
  // Informativa sulla privacy. Con segnaposto «DA COMPLETARE» (chi pubblica, contatti) il sito non può essere reso pubblico.
  const informativa = path.join(radice, "web/informativa.html");
  if (!existsSync(informativa)) throw new Error("manca web/informativa.html");
  controllaInformativa(readFileSync(informativa, "utf8"), pubblico);
  copia(informativa, path.join(out, "informativa.html"));
  controllaLicenzeDelTagger(dati, out);
  scriviServiceWorker(out, radice);
  writeFileSync(path.join(out, "_headers"), intestazioni({ pubblico }));
  // Senza `--pubblico` l'indicizzazione si vieta con `X-Robots-Tag: noindex` su ogni file; il robots.txt resta permissivo perché un
  // `Disallow` impedirebbe ai motori di leggere proprio quell'intestazione.
  writeFileSync(path.join(out, "robots.txt"), "User-agent: *\nAllow: /\n");
  return { manifesto, immagini: ids.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const dati = path.resolve(arg("--dati", "data/build"));
  const ui = path.resolve(arg("--ui", "ui/dist-web"));
  const out = path.resolve(arg("--out", "web/sito"));
  const pubblico = process.argv.includes("--pubblico");
  const r = await costruisci({ dati, ui, out, pubblico, testiLicenze: true });
  const c = controllaLimiti(out);
  console.log(`Sito in ${path.relative(process.cwd(), out)}: ${c.files} file (${(c.totale / 1e6).toFixed(1)} MB), ${r.immagini} pittogrammi, il più grosso ${c.piuGrande.file} (${(c.piuGrande.size / 1024).toFixed(0)} KB)`);
  console.log(`Lessico ${r.manifesto.build_id}; indicizzazione ${pubblico ? "consentita" : "vietata (X-Robots-Tag: noindex)"}`);
  for (const a of c.avvisi) console.warn(`attenzione: ${a}`);
  if (c.errori.length) {
    console.error(c.errori.join("\n"));
    process.exit(1);
  }
}
