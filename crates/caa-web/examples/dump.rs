//! Risponde, con il motore NATIVO, alle richieste di un file (una per riga, in JSON) e scrive le risposte:
//! serve a confrontarle con quelle del modulo WebAssembly (`scripts/web-parita.mjs`).
//!
//! Richiesta: `{"op":"symbolize","paras":"…","policy":"…","locks":"…"}`, `{"op":"alternatives","para":"…","policy":"…",
//! "locks":"…","s":0,"e":3}` oppure `{"op":"search","query":"…"}` (i campi `paras`, `para`, `locks` sono JSON in testo,
//! come li riceve il modulo). Risposta: la riga JSON del risultato, oppure `ERRORE: …`.
//! Uso: `cargo run --release -p caa-web --example dump -- data/build richieste.jsonl > risposte.txt`

use std::path::Path;

use caa_web::{WebEngine, WebFiles};

fn bytes(dir: &Path, name: &str) -> Vec<u8> {
    std::fs::read(dir.join(name)).unwrap_or_default()
}

fn text(dir: &Path, name: &str) -> String {
    String::from_utf8(bytes(dir, name)).unwrap_or_default()
}

fn main() {
    let mut args = std::env::args().skip(1);
    let dir = std::path::PathBuf::from(args.next().expect("cartella dei dati"));
    let richieste =
        std::fs::read_to_string(args.next().expect("file delle richieste")).expect("richieste");
    let images: Vec<u8> = std::fs::read_dir(dir.join("arasaac/images"))
        .expect("immagini")
        .filter_map(|e| {
            let id: u32 = e
                .ok()?
                .file_name()
                .to_str()?
                .strip_suffix(".webp")?
                .parse()
                .ok()?;
            Some(id.to_le_bytes())
        })
        .flatten()
        .collect();
    let web = WebEngine::new(WebFiles {
        morph_fst: bytes(&dir, "morphit/morph.fst"),
        lemmas_fst: bytes(&dir, "morphit/lemmas.fst"),
        morph_feats: bytes(&dir, "morphit/morph_feats.bin"),
        picto_index: bytes(&dir, "arasaac/picto_index.bin"),
        mwe: bytes(&dir, "arasaac/mwe.bin"),
        tagger: bytes(&dir, "treebank/tagger.bin"),
        lemma_picto: text(&dir, "overrides/lemma_picto.tsv"),
        blocklist: text(&dir, "overrides/blocklist.tsv"),
        priors: text(&dir, "overrides/ambiguity_priors.tsv"),
        images,
    })
    .expect("lessico");
    for riga in richieste.lines().filter(|l| !l.trim().is_empty()) {
        let r: serde_json::Value = serde_json::from_str(riga).expect("richiesta");
        let s = |k: &str| r[k].as_str().unwrap_or("").to_string();
        let n = |k: &str| r[k].as_u64().unwrap_or(0) as u32;
        let out = match r["op"].as_str().unwrap_or("") {
            "symbolize" => web.symbolize(&s("paras"), &s("policy"), &s("locks")),
            "alternatives" => {
                web.alternatives(&s("para"), &s("policy"), &s("locks"), n("s"), n("e"))
            }
            "search" => web.search(&s("query")),
            altro => Err(format!("operazione sconosciuta: {altro}")),
        };
        match out {
            Ok(json) => println!("{json}"),
            Err(e) => println!("ERRORE: {e}"),
        }
    }
}
