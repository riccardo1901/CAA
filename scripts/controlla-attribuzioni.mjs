#!/usr/bin/env node
// Controlla che ogni risorsa usata dal programma abbia l'attribuzione e la licenza ovunque servono.
//  1. ogni voce di docs/RISORSE.json compare in docs/LICENZE-TERZE-PARTI.txt, ui/src/about.ts e README.md,
//     con la licenza nominata e (se richiesto) il testo della licenza in docs/licenze/;
//  2. niente risorse «orfane»: font npm, script di scarico e file di caratteri/immagini/icone nel repository
//     devono essere registrati (o stare in una cartella esente, con motivo);
//  3. gli elenchi delle librerie (docs/LICENZE-DIPENDENZE.txt e ui/src/ui/licenze-dipendenze.json) sono aggiornati.
// Uscita 0 = tutto in regola; altrimenti elenca cosa manca. Si lancia anche in CI: npm run controlla:attribuzioni
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..");
const leggi = (p) => readFileSync(join(radice, p), "utf8");
const errori = [];
const reg = JSON.parse(leggi("docs/RISORSE.json"));
const luoghi = ["docs/LICENZE-TERZE-PARTI.txt", "ui/src/about.ts", "README.md"].map((p) => [p, leggi(p)]);

for (const r of reg.risorse) {
  for (const [p, testo] of luoghi) {
    for (const c of [r.cerca, ...(r.cercaAnche ?? [])]) if (!testo.includes(c)) errori.push(`${r.nome}: manca «${c}» in ${p}`);
  }
  const terze = luoghi[0][1];
  const lic = r.licenza.replace(/\s*[\d.]+$/, "");
  if (!terze.includes(lic)) errori.push(`${r.nome}: la licenza «${r.licenza}» non è nominata in docs/LICENZE-TERZE-PARTI.txt`);
  if (r.testoLicenza && !existsSync(join(radice, r.testoLicenza))) errori.push(`${r.nome}: manca il testo della licenza ${r.testoLicenza}`);
  for (const f of [...(r.file ?? []), ...(r.origine ?? [])]) if (!existsSync(join(radice, f))) errori.push(`${r.nome}: il file registrato ${f} non esiste più`);
}

// Risorse orfane
const pacchetti = JSON.parse(leggi("package.json"));
for (const n of Object.keys({ ...pacchetti.dependencies, ...pacchetti.devDependencies })) {
  if (n.startsWith("@fontsource/") && !(n in (reg.npmRisorse ?? {}))) errori.push(`font npm ${n} non registrato in docs/RISORSE.json (npmRisorse)`);
}
const registrati = new Set(reg.risorse.flatMap((r) => [...(r.file ?? []), ...(r.origine ?? [])]));
const tracciati = execFileSync("git", ["ls-files"], { cwd: radice, encoding: "utf8" }).split("\n").filter(Boolean);
const esenti = Object.keys(reg.cartelleEsenti ?? {});
for (const f of tracciati) {
  if (/^scripts\/fetch-.*\.mjs$/.test(f) && !registrati.has(f)) errori.push(`script di scarico ${f} non registrato come origine di una risorsa`);
  if (/\.(ttf|otf|woff2?|png|jpe?g|svg|webp|gif|ico|icns|wav|mp3)$/i.test(f) && !registrati.has(f) && !esenti.some((e) => f.startsWith(e))) {
    errori.push(`file ${f} (carattere/immagine/icona) non registrato in docs/RISORSE.json`);
  }
}
if (!existsSync(join(radice, "crates"))) errori.push("cartella crates non trovata");
void readdirSync;

// Librerie
try {
  execFileSync("node", [join(radice, "scripts/licenze-dipendenze.mjs"), "--controlla"], { cwd: radice, stdio: "pipe" });
} catch (e) {
  errori.push(`elenco delle librerie non aggiornato: ${String(e.stderr || e.stdout || e.message).trim()} (rilancia: node scripts/licenze-dipendenze.mjs)`);
}

// Librerie della versione web (sito)
try {
  execFileSync("node", [join(radice, "scripts/licenze-dipendenze-web.mjs"), "--controlla"], { cwd: radice, stdio: "pipe" });
} catch (e) {
  errori.push(`elenco delle librerie della versione web non aggiornato: ${String(e.stderr || e.stdout || e.message).trim()} (rilancia: node scripts/licenze-dipendenze-web.mjs)`);
}

if (errori.length) {
  console.error("Attribuzioni NON in regola:\n- " + errori.join("\n- "));
  process.exit(1);
}
console.log(`Attribuzioni in regola: ${reg.risorse.length} risorse registrate, librerie aggiornate.`);
