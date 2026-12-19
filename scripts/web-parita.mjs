// Parità fra il motore nativo e il motore WebAssembly: stesso testo, stessa risposta JSON, carattere per carattere.
//   node scripts/web-parita.mjs [data/build]
// Serve il lessico (data/build) e il corpus (corpus/testi). Compila il modulo «nodejs» in target/web-parita/.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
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
// Le richieste: ogni testo del corpus con tre politiche, con scelte del docente e blocchi di senso; le alternative per ogni
// parola dei primi paragrafi; alcune ricerche. Il motore nativo e quello WebAssembly rispondono alle stesse richieste.
const testi = readdirSync("corpus/testi").filter((f) => f.endsWith(".txt")).sort().map((f) => `corpus/testi/${f}`);
const MERGE = 4294967294, SPLIT = 4294967295;
const POLITICHE = ["complete", "essential", "custom:articles=hidden;conj=text;preps=reduced"];
const LOCKS = JSON.stringify([{ lemma: "casa", cat: "NOUN", picto: 2279 }, { lemma: "andare", cat: "VERB", picto: 6926 }]);
const paroleDi = (t) => [...t.matchAll(/[\p{L}\p{M}']+/gu)].map((m) => [m.index, m.index + m[0].length]);
const richieste = [];
const paragrafi = [];
for (const f of testi) {
  for (const riga of readFileSync(f, "utf8").split("\n").filter((l) => l.trim())) paragrafi.push(riga);
}
for (const [i, testo] of paragrafi.entries()) {
  const w = paroleDi(testo);
  for (const policy of POLITICHE) richieste.push({ op: "symbolize", paras: JSON.stringify([{ text: testo, forced: [] }]), policy, locks: "[]" });
  // Scelte del docente: un simbolo vero, «nessun simbolo», unione delle prime due parole, divisione della terza.
  const forced = [];
  if (w[0]) forced.push({ s: w[0][0], e: w[0][1], picto: 6889 });
  if (w[1]) forced.push({ s: w[1][0], e: w[1][1], picto: 0 });
  if (w[2] && w[3]) forced.push({ s: w[2][0], e: w[3][1], picto: MERGE });
  if (w[4]) forced.push({ s: w[4][0], e: w[4][1], picto: SPLIT });
  richieste.push({ op: "symbolize", paras: JSON.stringify([{ text: testo, forced }]), policy: "complete", locks: LOCKS });
  if (i < 40) {
    for (const [s0, e0] of w) richieste.push({ op: "alternatives", para: JSON.stringify({ text: testo, forced: [] }), policy: "complete", locks: "[]", s: s0, e: e0 });
  }
}
// Più paragrafi in una sola richiesta, come fa l'editor.
richieste.push({ op: "symbolize", paras: JSON.stringify(paragrafi.slice(0, 30).map((text) => ({ text, forced: [] }))), policy: "complete", locks: "[]" });
for (const query of ["casa", "gatto", "scuola media", "acqua", "mangiare", "ca", "è", "", "perché", "ferro da stiro", "😀", "città"]) richieste.push({ op: "search", query });
// Richieste sbagliate: lo stesso errore da entrambe le parti.
richieste.push({ op: "symbolize", paras: "non è json", policy: "complete", locks: "[]" });
richieste.push({ op: "search", query: "x".repeat(201) });

mkdirSync("target/web-parita", { recursive: true });
writeFileSync("target/web-parita/richieste.jsonl", richieste.map((r) => JSON.stringify(r)).join("\n") + "\n");
const nativo = sh("cargo", ["run", "--release", "-q", "-p", "caa-web", "--example", "dump", "--", dir, "target/web-parita/richieste.jsonl"]).split("\n");
nativo.pop();
if (nativo.length !== richieste.length) {
  console.error(`risposte native ${nativo.length}, richieste ${richieste.length}`);
  process.exit(1);
}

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
let msTot2 = 0;
const perOp = {};
for (const [i, r] of richieste.entries()) {
  const a = performance.now();
  let web;
  try {
    if (r.op === "symbolize") web = m.symbolize(r.paras, r.policy, r.locks);
    else if (r.op === "alternatives") web = m.alternatives(r.para, r.policy, r.locks, r.s, r.e);
    else web = m.search(r.query);
  } catch (e) {
    web = `ERRORE: ${e instanceof Error ? e.message : String(e)}`;
  }
  msTot += performance.now() - a;
  perOp[r.op] = (perOp[r.op] ?? 0) + 1;
  if (r.op === "symbolize") parole += (r.paras.match(/\S+/g) ?? []).length;
  const nat = nativo[i];
  const ok = nat.startsWith("ERRORE") || web.startsWith("ERRORE") ? nat === web : confronta(JSON.parse(nat), JSON.parse(web), "$");
  if (!ok) {
    diversi++;
    if (diversi <= 3) console.error(`DIVERSO (${r.op}): ${(r.paras ?? r.para ?? r.query).slice(0, 120)}\n  nativo: ${nat.slice(0, 200)}\n  web:    ${web.slice(0, 200)}`);
  }
}
console.log(`richieste ${richieste.length} (${Object.entries(perOp).map(([k, v]) => `${k} ${v}`).join(', ')}), diversi ${diversi}`);
console.log(`confidenza: ${confDiverse} valori con ultima cifra diversa, differenza massima ${maxDiff.toExponential(2)}, attraversamenti della soglia di dubbio ${soglia}`);
console.log(`avvio del motore dai byte: ${msAvvio.toFixed(1)} ms; tutte le richieste: ${msTot.toFixed(1)} ms`);
const info = JSON.parse(m.info());
console.log(`tagger ${info.tagger}, espressioni ${info.expressions}, lessico ${info.lexicon}`);
process.exit(diversi === 0 && soglia === 0 ? 0 : 1);
