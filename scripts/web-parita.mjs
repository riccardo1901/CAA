// Parità fra il motore nativo e il motore WebAssembly: stesso testo, stessa risposta JSON, carattere per carattere.
//   node scripts/web-parita.mjs [data/build]
// Serve il lessico (data/build) e il corpus (corpus/testi). Compila il modulo «nodejs» in target/web-parita/.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const dir = resolve(process.argv[2] ?? "data/build");
if (!existsSync(`${dir}/manifest.json`)) {
  console.error(`manca il lessico in ${dir}`);
  process.exit(2);
}
const sh = (cmd, argv, opts = {}) => {
  const r = spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 1 << 30, ...opts });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(1);
  }
  return r.stdout;
};

sh("node", ["scripts/web-wasm.mjs", "--nodejs", "target/web-parita"], { stdio: "inherit" });
const testi = readdirSync("corpus/testi").filter((f) => f.endsWith(".txt")).sort().map((f) => `corpus/testi/${f}`);
const nativo = sh("cargo", ["run", "--release", "-q", "-p", "caa-web", "--example", "dump", "--", dir, ...testi])
  .split("\n").filter(Boolean);

const require = createRequire(import.meta.url);
const { Motore } = require(resolve("target/web-parita/caa_web.js"));
const r = (f) => new Uint8Array(readFileSync(`${dir}/${f}`));
const t = (f) => (existsSync(`${dir}/${f}`) ? readFileSync(`${dir}/${f}`, "utf8") : "");
const immagini = Uint32Array.from(readdirSync(`${dir}/arasaac/images`).map((f) => parseInt(f)).filter((n) => Number.isFinite(n)));
const avvio = performance.now();
const m = new Motore(
  r("morphit/morph.fst"), r("morphit/lemmas.fst"), r("morphit/morph_feats.bin"), r("arasaac/picto_index.bin"),
  r("arasaac/mwe.bin"), r("treebank/tagger.bin"),
  t("overrides/lemma_picto.tsv"), t("overrides/blocklist.tsv"), t("overrides/ambiguity_priors.tsv"),
  new Uint8Array(immagini.buffer),
);
const msAvvio = performance.now() - avvio;

// Il confronto è esatto su tutto tranne `confidence` (f32): l'esponenziale e il logaritmo di WebAssembly e del
// sistema nativo possono differire nell'ultima cifra. Si tollera 1e-5 e si segnala la differenza massima.
const TOLLERANZA = 1e-5;
let diversi = 0, parole = 0, msTot = 0, maxDiff = 0, confDiverse = 0, soglia = 0;
const SOGLIA_DUBBIO = 0.6;
function confronta(a, b, percorso) {
  if (typeof a === "number" && typeof b === "number" && percorso.endsWith(".confidence")) {
    const d = Math.abs(a - b);
    if (d > 0) confDiverse++;
    maxDiff = Math.max(maxDiff, d);
    if ((a < SOGLIA_DUBBIO) !== (b < SOGLIA_DUBBIO)) soglia++;
    return d <= TOLLERANZA;
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => confronta(x, b[i], `${percorso}[${i}]`));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && confronta(a[k], b[k], `${percorso}.${k}`));
  }
  return a === b;
}
for (const riga of nativo) {
  const [testo, json] = [riga.slice(0, riga.indexOf("\t")), riga.slice(riga.indexOf("\t") + 1)];
  const paragrafo = JSON.parse(testo);
  parole += paragrafo.split(/\s+/).filter(Boolean).length;
  const a = performance.now();
  const web = m.symbolize(JSON.stringify([{ text: paragrafo, forced: [] }]), "complete", "[]");
  msTot += performance.now() - a;
  if (!confronta(JSON.parse(`[${json}]`), JSON.parse(web), "$")) {
    diversi++;
    if (diversi <= 3) console.error(`DIVERSO: ${paragrafo}`);
  }
}
console.log(`paragrafi ${nativo.length}, parole ${parole}, diversi ${diversi}`);
console.log(`confidenza: ${confDiverse} valori con ultima cifra diversa, differenza massima ${maxDiff.toExponential(2)}, attraversamenti della soglia di dubbio ${soglia}`);
console.log(`avvio del motore dai byte: ${msAvvio.toFixed(1)} ms; simbolizzazione di tutto il corpus: ${msTot.toFixed(1)} ms`);
const info = JSON.parse(m.info());
console.log(`tagger ${info.tagger}, espressioni ${info.expressions}, lessico ${info.lexicon}`);
process.exit(diversi === 0 && soglia === 0 ? 0 : 1);
