//! Scrive, per ogni paragrafo dei file indicati, la risposta JSON del motore nativo (politica «complete»):
//! serve a confrontarla con quella del modulo WebAssembly (`scripts/web-parita.mjs`).
//! Uso: `cargo run --release -p caa-web --example dump -- data/build corpus/testi/*.txt > nativo.jsonl`

use caa_bridge::{parse_policy, to_dto, to_forced, to_locks};
use caa_engine::engine::{DocPrefs, Request, UserMemory};

fn main() {
    let mut args = std::env::args().skip(1);
    let dir = args.next().expect("cartella dei dati");
    let engine = caa_store::open_engine(std::path::Path::new(&dir)).expect("lessico");
    let images: std::collections::HashSet<u32> = std::fs::read_dir(format!("{dir}/arasaac/images"))
        .expect("immagini")
        .filter_map(|e| {
            e.ok()?
                .file_name()
                .to_str()?
                .strip_suffix(".webp")?
                .parse()
                .ok()
        })
        .collect();
    let has = |id: u32| images.contains(&id);
    let memory = UserMemory::default();
    let prefs = DocPrefs {
        function_policy: parse_policy("complete"),
    };
    let locks = to_locks(&[]);
    let forced = to_forced(&[]);
    for path in args {
        let text = std::fs::read_to_string(&path).expect("testo");
        for line in text.split('\n').filter(|l| !l.trim().is_empty()) {
            let tokens = engine.symbolize(&Request {
                text: line,
                prefs: &prefs,
                forced: &forced,
                sense_locks: &locks,
                memory: &memory,
            });
            let json = serde_json::to_string(&to_dto(&tokens, &has)).unwrap();
            println!("{}\t{json}", serde_json::to_string(line).unwrap());
        }
    }
}
