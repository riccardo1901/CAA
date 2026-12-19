// Elenco delle librerie che stanno nella VERSIONE WEB (sito) con la loro licenza: Rust compilato in WebAssembly (motore e PDF) e
// JavaScript dell'interfaccia, senza Tauri. Come scripts/licenze-dipendenze.mjs per l'app, ma per il sito.
// Uscita: docs/LICENZE-DIPENDENZE-WEB.txt (si pubblica in /licenze/) e ui/src/ui/licenze-dipendenze-web.json (schermata Informazioni).
// Uso: node scripts/licenze-dipendenze-web.mjs [--controlla]   (--controlla non scrive: esce con errore se i file non sono aggiornati)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const controlla = process.argv.includes("--controlla");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT_TXT = path.join(root, "docs/LICENZE-DIPENDENZE-WEB.txt");
const OUT_JSON = path.join(root, "ui/src/ui/licenze-dipendenze-web.json");
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const rust = new Map();
for (const line of run("cargo", ["tree", "-p", "caa-web", "-p", "caa-web-pdf", "-e", "normal", "--target", "wasm32-unknown-unknown", "--prefix", "none", "-f", "{p}|{l}"]).split("\n")) {
  if (!line.includes("|")) continue;
  const [p, l] = line.split("|");
  const m = /^(\S+) v(\S+)/.exec(p);
  if (!m || m[1].startsWith("caa-")) continue;
  rust.set(`${m[1]} ${m[2]}`, l.replace(/\s*\(\*\)\s*$/, "").trim() || "(nessuna licenza dichiarata)");
}

// JavaScript: le dipendenze di produzione dell'interfaccia, senza quelle dell'app desktop (Tauri) e senza gli strumenti di sviluppo.
const npm = new Map();
const albero = JSON.parse(run("npm", ["ls", "--omit=dev", "--omit=optional", "--all", "--json"]));
(function giro(d) {
  for (const [nome, v] of Object.entries(d.dependencies ?? {})) {
    if (nome.startsWith("@img/") || nome === "sharp" || nome.startsWith("@tauri-apps/")) continue;
    try {
      const j = JSON.parse(readFileSync(path.join(root, "node_modules", nome, "package.json"), "utf8"));
      npm.set(`${nome} ${j.version}`, String(j.license ?? j.licenses ?? "(nessuna licenza dichiarata)"));
    } catch {
      /* non installato: si salta */
    }
    giro(v);
  }
})(albero);

const gruppi = (m) => {
  const per = new Map();
  for (const [k, l] of [...m].sort()) per.set(l, [...(per.get(l) ?? []), k]);
  return [...per].sort((a, b) => b[1].length - a[1].length);
};
const out = ["LIBRERIE DI TERZI NELLA VERSIONE WEB", "====================================", ""];
out.push("Elenco generato da scripts/licenze-dipendenze-web.mjs. Ogni libreria è usata secondo la sua licenza; quando una libreria");
out.push("offre due licenze («MIT OR Apache-2.0») si usa quella che si preferisce. I testi completi sono nei siti dei rispettivi");
out.push("progetti (crates.io e npmjs.com) e nel codice sorgente di ciascuna libreria. Non ci sono librerie GPL o AGPL.");
out.push("");
for (const [titolo, m] of [["RUST (compilato in WebAssembly: motore e PDF)", rust], ["JAVASCRIPT (interfaccia)", npm]]) {
  out.push(`${titolo}: ${m.size} librerie`, "-".repeat(titolo.length + 20));
  for (const [lic, nomi] of gruppi(m)) {
    out.push("", `${lic}  (${nomi.length})`);
    let riga = "  ";
    const righe = [];
    for (const n of nomi) {
      if ((riga + n + ", ").length > 118) {
        righe.push(riga.trimEnd());
        riga = "  ";
      }
      riga += n + ", ";
    }
    righe.push(riga.replace(/, $/, ""));
    out.push(...righe);
  }
  out.push("");
}
const testo = out.join("\n") + "\n";
const lista = (m, lingua) => [...m].sort().map(([k, l]) => { const [n, v] = k.split(" "); return { n, v, l, lingua }; });
const json = JSON.stringify([...lista(rust, "Rust"), ...lista(npm, "JavaScript")]) + "\n";
const letto = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
if (controlla) {
  const chiavi = (j) => new Set(JSON.parse(j || "[]").map((x) => `${x.n} ${x.v}`));
  const prima = chiavi(letto(OUT_JSON));
  const ora = chiavi(json);
  const piu = [...ora].filter((x) => !prima.has(x));
  const meno = [...prima].filter((x) => !ora.has(x));
  if (piu.length || meno.length || !existsSync(OUT_TXT)) {
    console.error(`Elenco delle librerie della versione web NON aggiornato. Nuove: ${piu.join(", ") || "-"}; non più usate: ${meno.join(", ") || "-"}.\\nRigenera con: node scripts/licenze-dipendenze-web.mjs`);
    process.exit(1);
  }
  console.log(`Elenco delle librerie web aggiornato (Rust ${rust.size}, JavaScript ${npm.size}).`);
} else {
  writeFileSync(OUT_TXT, testo);
  writeFileSync(OUT_JSON, json);
  console.log(`Rust: ${rust.size}, JavaScript: ${npm.size} -> ${OUT_TXT}, ${OUT_JSON}`);
}
