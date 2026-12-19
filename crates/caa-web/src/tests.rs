//! Prove di `WebEngine`: stesso risultato del motore dell'app (mappato da disco), errori chiari, e, con i dati veri
//! (`data/build`, fuori da git), parità su tutti i testi del corpus.

use std::path::{Path, PathBuf};

use caa_bridge::{to_dto, to_forced, to_locks, ForcedDto, LockDto};
use caa_engine::engine::{DocPrefs, Request, UserMemory};
use caa_lexicon_build::pipeline::{run, Config};

use crate::{WebEngine, WebFiles};

fn read(dir: &Path, name: &str) -> Vec<u8> {
    std::fs::read(dir.join(name)).unwrap_or_default()
}

fn text(dir: &Path, name: &str) -> String {
    String::from_utf8(read(dir, name)).unwrap()
}

fn files_from(dir: &Path, images: &[u32]) -> WebFiles {
    WebFiles {
        morph_fst: read(dir, "morphit/morph.fst"),
        lemmas_fst: read(dir, "morphit/lemmas.fst"),
        morph_feats: read(dir, "morphit/morph_feats.bin"),
        picto_index: read(dir, "arasaac/picto_index.bin"),
        mwe: read(dir, "arasaac/mwe.bin"),
        tagger: read(dir, "treebank/tagger.bin"),
        lemma_picto: text(dir, "overrides/lemma_picto.tsv"),
        blocklist: text(dir, "overrides/blocklist.tsv"),
        priors: text(dir, "overrides/ambiguity_priors.tsv"),
        images: images.iter().flat_map(|i| i.to_le_bytes()).collect(),
    }
}

fn fixture_dir() -> tempfile::TempDir {
    let fx = Path::new(env!("CARGO_MANIFEST_DIR")).join("../caa-lexicon-build/tests/fixtures");
    let tmp = tempfile::tempdir().unwrap();
    run(&Config {
        raw: fx.join("raw"),
        overrides: fx.join("overrides"),
        out: tmp.path().to_path_buf(),
        treebank: Default::default(),
    })
    .unwrap();
    tmp
}

/// La risposta attesa: il motore dell'app (file mappati) più la conversione di `caa-bridge`, in JSON.
fn expected(
    engine: &caa_store::MappedEngine,
    images: &[u32],
    paras: &[(&str, Vec<ForcedDto>)],
    policy: &str,
    locks: &[LockDto],
) -> String {
    let prefs = DocPrefs {
        function_policy: caa_bridge::parse_policy(policy),
    };
    let sense_locks = to_locks(locks);
    let memory = UserMemory::default();
    let has = |id: u32| images.contains(&id);
    let out: Vec<_> = paras
        .iter()
        .map(|(t, f)| {
            let forced = to_forced(f);
            to_dto(
                &engine.symbolize(&Request {
                    text: t,
                    prefs: &prefs,
                    forced: &forced,
                    sense_locks: &sense_locks,
                    memory: &memory,
                }),
                &has,
            )
        })
        .collect();
    serde_json::to_string(&out).unwrap()
}

fn paras_json(paras: &[(&str, Vec<ForcedDto>)]) -> String {
    let v: Vec<_> = paras
        .iter()
        .map(|(t, f)| {
            let forced: Vec<_> = f
                .iter()
                .map(|f| serde_json::json!({"s": f.s, "e": f.e, "picto": f.picto}))
                .collect();
            serde_json::json!({"text": t, "forced": forced})
        })
        .collect();
    serde_json::to_string(&v).unwrap()
}

#[test]
fn stesso_risultato_del_motore_dell_app() {
    let tmp = fixture_dir();
    let native = caa_store::open_engine(tmp.path()).unwrap();
    let images: Vec<u32> = (1..40).collect();
    let web = WebEngine::new(files_from(tmp.path(), &images)).unwrap();
    // Parole accentate, elisioni, punteggiatura, un'emoji (offset UTF-16), politica diversa.
    let paras: Vec<(&str, Vec<ForcedDto>)> = vec![
        ("La porta è aperta.", vec![]),
        ("Perché l'ape è già qui? 😀 Città!", vec![]),
        ("", vec![]),
        (
            "porta",
            vec![ForcedDto {
                s: 0,
                e: 5,
                picto: 2,
            }],
        ),
    ];
    for policy in ["complete", "essential", "custom:articles=hidden;preps=text"] {
        let got = web.symbolize(&paras_json(&paras), policy, "[]").unwrap();
        assert_eq!(
            got,
            expected(&native, &images, &paras, policy, &[]),
            "{policy}"
        );
    }
    // Con un blocco di senso.
    let locks = vec![LockDto {
        lemma: "porta".into(),
        cat: "NOUN".into(),
        picto: 3,
    }];
    let got = web
        .symbolize(
            &paras_json(&paras),
            "complete",
            r#"[{"lemma":"porta","cat":"NOUN","picto":3}]"#,
        )
        .unwrap();
    assert_eq!(got, expected(&native, &images, &paras, "complete", &locks));
}

#[test]
fn informazioni_alternative_e_ricerca() {
    let tmp = fixture_dir();
    let web = WebEngine::new(files_from(tmp.path(), &[])).unwrap();
    let info = web.info();
    assert_eq!(info.lexicon.len(), 16);
    let alts = web
        .alternatives(r#"{"text":"La porta è aperta."}"#, "complete", "[]", 3, 8)
        .unwrap();
    assert!(alts.starts_with('['));
    let found = web.search("ape").unwrap();
    assert!(found.contains("\"keyword\""), "{found}");
    // Nessuna immagine dichiarata: nessun risultato ha `image` vero.
    assert!(!found.contains("\"image\":true"), "{found}");
}

#[test]
fn gli_id_dei_simboli_personali_non_hanno_immagine() {
    let tmp = fixture_dir();
    // 2239 è un pittogramma vero della fixture; 0x8000_0001 è riservato ai simboli personali.
    let web = WebEngine::new(files_from(tmp.path(), &[2239, 0x8000_0001, u32::MAX])).unwrap();
    let json = web
        .symbolize(r#"[{"text":"ape"}]"#, "complete", "[]")
        .unwrap();
    assert!(
        json.contains("\"picto\":2239") && json.contains("\"image\":true"),
        "{json}"
    );
    let forzata = r#"[{"text":"ape","forced":[{"s":0,"e":3,"picto":2147483649}]}]"#;
    let json = web.symbolize(forzata, "complete", "[]").unwrap();
    assert!(json.contains("\"image\":false"), "{json}");
}

#[test]
fn errori_chiari() {
    let tmp = fixture_dir();
    let web = WebEngine::new(files_from(tmp.path(), &[])).unwrap();
    assert!(web
        .symbolize("non è json", "complete", "[]")
        .unwrap_err()
        .contains("richiesta non valida"));
    let many = format!(
        "[{}]",
        vec![r#"{"text":"a"}"#; caa_bridge::MAX_PARAGRAPHS + 1].join(",")
    );
    assert!(web
        .symbolize(&many, "complete", "[]")
        .unwrap_err()
        .contains("troppi paragrafi"));
    assert!(web
        .search(&"x".repeat(201))
        .unwrap_err()
        .contains("troppo lunga"));
    // Elenco delle immagini con lunghezza non multipla di 4.
    let mut f = files_from(tmp.path(), &[]);
    f.images = vec![1, 2, 3];
    assert!(WebEngine::new(f).is_err());
    // File di un'altra build: rifiutato.
    let mut f = files_from(tmp.path(), &[]);
    f.picto_index[8] ^= 0xff;
    assert!(WebEngine::new(f).is_err());
    // Dati mancanti.
    let mut f = files_from(tmp.path(), &[]);
    f.morph_fst.clear();
    assert!(WebEngine::new(f).is_err());
}

fn real_data() -> Option<PathBuf> {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/build");
    dir.join("manifest.json").is_file().then_some(dir)
}

/// Parità sui testi del corpus (tutti i paragrafi, tre politiche): serve `data/build`, altrimenti si salta.
#[test]
fn parita_sul_corpus_con_i_dati_veri() {
    let Some(dir) = real_data() else {
        eprintln!("data/build non presente: prova saltata");
        return;
    };
    let native = caa_store::open_engine(&dir).unwrap();
    let mut images: Vec<u32> = std::fs::read_dir(dir.join("arasaac/images"))
        .unwrap()
        .filter_map(|e| {
            e.ok()?
                .file_name()
                .to_str()?
                .strip_suffix(".webp")?
                .parse()
                .ok()
        })
        .collect();
    images.sort_unstable();
    let web = WebEngine::new(files_from(&dir, &images)).unwrap();
    let corpus = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../corpus/testi");
    let mut files: Vec<_> = std::fs::read_dir(corpus)
        .unwrap()
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "txt"))
        .collect();
    files.sort();
    assert!(files.len() >= 20, "corpus incompleto");
    let mut words = 0usize;
    for f in files {
        let t = std::fs::read_to_string(&f).unwrap();
        let paras: Vec<(&str, Vec<ForcedDto>)> = t
            .split('\n')
            .filter(|l| !l.trim().is_empty())
            .map(|l| (l, vec![]))
            .collect();
        words += t.split_whitespace().count();
        for policy in ["complete", "essential", "custom:articles=hidden;conj=text"] {
            let got = web.symbolize(&paras_json(&paras), policy, "[]").unwrap();
            assert_eq!(
                got,
                expected(&native, &images, &paras, policy, &[]),
                "{} ({policy})",
                f.display()
            );
        }
    }
    assert!(words > 2000, "{words} parole");
    let info = web.info();
    assert!(info.tagger && info.expressions);
}
