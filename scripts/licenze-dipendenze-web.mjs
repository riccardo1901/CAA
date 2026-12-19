// Elenco delle librerie che stanno nella VERSIONE WEB (sito) con la loro licenza: Rust compilato in WebAssembly (motore e PDF) e
// JavaScript dell'interfaccia, senza Tauri. Come scripts/licenze-dipendenze.mjs per l'app, ma per il sito.
// Uscita: docs/LICENZE-DIPENDENZE-WEB.txt (si pubblica in /licenze/) e ui/src/ui/licenze-dipendenze-web.json (schermata Informazioni).
// Uso: node scripts/licenze-dipendenze-web.mjs [--controlla]   (--controlla non scrive: esce con errore se i file non sono aggiornati)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

/** Le librerie del sito: Rust (WebAssembly) e JavaScript, come mappe «nome versione» → licenza. */
export function libreriePerWeb() {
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
  return { rust, npm };
}

/** Librerie il cui pacchetto non porta il file di licenza: si usa la copia presa dal loro repository (docs/licenze/). */
const TESTI_DEL_REPOSITORY = { krilla: ["krilla-LICENSE-MIT.txt", "krilla-NOTICE.txt"] };

const FILE_LICENZA = /^(licen[cs]e|copying|notice|unlicense|copyright)([-_.].*)?$/i;

/** I testi delle licenze e gli avvisi di copyright di tutte le librerie del sito, presi dai loro file (MIT, BSD, Unicode… chiedono di
 *  riportarli nelle copie distribuite: il modulo WebAssembly e i file JavaScript lo sono). Una libreria senza file di licenza nel suo
 *  pacchetto è segnalata con la licenza dichiarata. */
export function raccogliTestiLicenze({ rust, npm }) {
  const meta = JSON.parse(run("cargo", ["metadata", "--format-version", "1", "--filter-platform", "wasm32-unknown-unknown", "--locked"]));
  const cartelle = new Map(meta.packages.map((p) => [`${p.name} ${p.version}`, path.dirname(p.manifest_path)]));
  const out = ["TESTI DELLE LICENZE E AVVISI DI COPYRIGHT DELLE LIBRERIE DEL SITO", "=================================================================", "",
    "Raccolti dai file di licenza di ogni libreria (copie incluse nel sito: il modulo WebAssembly e i file JavaScript). Quando una libreria",
    "offre due licenze («MIT OR Apache-2.0») si usa quella che si preferisce.", ""];
  const aggiungi = (chiave, licenza, dir) => {
    out.push("=".repeat(100), `${chiave} — ${licenza}`, "=".repeat(100));
    const file = dir && existsSync(dir) ? readdirSync(dir).filter((f) => FILE_LICENZA.test(f)).sort() : [];
    const copie = TESTI_DEL_REPOSITORY[chiave.split(" ")[0]];
    if (!file.length && copie) {
      for (const f of copie) out.push(`--- ${f} (dal repository della libreria: il pacchetto non la include) ---`, readFileSync(path.join(root, "docs/licenze", f), "utf8").trimEnd(), "");
      return copie.length;
    }
    if (!file.length) out.push("(il pacchetto della libreria non contiene un file di licenza: vale la licenza dichiarata sopra)", "");
    for (const f of file) out.push(`--- ${f} ---`, readFileSync(path.join(dir, f), "utf8").trimEnd(), "");
    return file.length;
  };
  let senza = 0;
  for (const [chiave, lic] of [...rust].sort()) if (!aggiungi(chiave, lic, cartelle.get(chiave))) senza++;
  for (const [chiave, lic] of [...npm].sort()) if (!aggiungi(chiave, lic, path.join(root, "node_modules", chiave.split(" ")[0]))) senza++;
  return { testo: out.join("\n") + "\n", senza };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principale();

function principale() {

  const controlla = process.argv.includes("--controlla");
  const OUT_TXT = path.join(root, "docs/LICENZE-DIPENDENZE-WEB.txt");
  const OUT_JSON = path.join(root, "ui/src/ui/licenze-dipendenze-web.json");

  const { rust, npm } = libreriePerWeb();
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

}
