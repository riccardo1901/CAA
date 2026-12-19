// Prepara la cartella del sito (web/sito) da pubblicare su Cloudflare: interfaccia costruita con `vite build --mode web`,
// lessico con l'impronta nel nome, pittogrammi, licenze, intestazioni di sicurezza. Controlla i limiti del piano gratuito.
//   node scripts/web-pacchetto.mjs [--dati data/build] [--ui ui/dist-web] [--out web/sito] [--pubblico]
// Senza `--pubblico` il sito chiede ai motori di ricerca di non indicizzarlo (robots.txt e intestazione X-Robots-Tag): si
// toglie solo quando si decide di annunciarlo (vedi docs/VERSIONE-WEB.md, decisioni 2 e 10).
import { gzipSync } from "node:zlib";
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
    // I pittogrammi hanno un numero fisso (ARASAAC può correggerne uno): un mese.
    regola("/img/*", [["Cache-Control", "public, max-age=2592000"], ["Cross-Origin-Resource-Policy", "same-origin"]]),
    "",
  ].join("\n");
}

function copia(src, dst) {
  mkdirSync(path.dirname(dst), { recursive: true });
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

export function costruisci({ dati, ui, out, pubblico }) {
  if (!existsSync(path.join(dati, "manifest.json"))) throw new Error(`manca il lessico in ${dati} (cargo run --release -p caa-lexicon-build -- --treebank markit)`);
  if (!existsSync(path.join(ui, "index.html"))) throw new Error(`manca l'interfaccia in ${ui} (npm run web:build)`);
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

  // Licenze (testi completi) accanto al sito.
  const lic = path.resolve("docs/licenze");
  if (existsSync(lic)) copiaCartella(lic, path.join(out, "licenze"));
  for (const f of ["docs/LICENZE-TERZE-PARTI.txt", "docs/LICENZE-DIPENDENZE.txt"]) {
    if (existsSync(f)) copia(path.resolve(f), path.join(out, "licenze", path.basename(f)));
  }

  writeFileSync(path.join(out, "_headers"), intestazioni({ pubblico }));
  writeFileSync(path.join(out, "robots.txt"), pubblico ? "User-agent: *\nAllow: /\n" : "User-agent: *\nDisallow: /\n");
  return { manifesto, immagini: ids.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const dati = path.resolve(arg("--dati", "data/build"));
  const ui = path.resolve(arg("--ui", "ui/dist-web"));
  const out = path.resolve(arg("--out", "web/sito"));
  const pubblico = process.argv.includes("--pubblico");
  const r = costruisci({ dati, ui, out, pubblico });
  const c = controllaLimiti(out);
  console.log(`Sito in ${path.relative(process.cwd(), out)}: ${c.files} file (${(c.totale / 1e6).toFixed(1)} MB), ${r.immagini} pittogrammi, il più grosso ${c.piuGrande.file} (${(c.piuGrande.size / 1024).toFixed(0)} KB)`);
  console.log(`Lessico ${r.manifesto.build_id}; indicizzazione ${pubblico ? "consentita" : "vietata (robots.txt, X-Robots-Tag)"}`);
  for (const a of c.avvisi) console.warn(`attenzione: ${a}`);
  if (c.errori.length) {
    console.error(c.errori.join("\n"));
    process.exit(1);
  }
}
