//! `caa-web`: il motore di simbolizzazione per il browser.
//!
//! Questa libreria **non conosce il browser**: `WebEngine` è Rust puro (si prova con `cargo test`) e riceve i file del
//! lessico come byte; lo strato `wasm-bindgen` (modulo `wasm`, solo per `wasm32`) lo espone a JavaScript. Le richieste e le
//! risposte viaggiano come testo JSON, nello stesso formato dei comandi dell'app desktop (`caa-bridge`): l'interfaccia
//! non vede differenze fra i due motori. Nessun I/O, nessuna rete: i byte li porta il chiamante (il *web worker*).

use caa_bridge::{
    candidates_dto, check_choices, check_request, parse_policy, to_dto, to_forced, to_locks,
    LockDto, ParaDto, SEARCH_LIMIT,
};
use caa_engine::engine::{DocPrefs, Engine, Request, UserMemory};
use caa_engine::load::{build_engine, LexiconFiles};

#[cfg(target_arch = "wasm32")]
mod wasm;

/// Tetto di una richiesta nel browser: il tablet di una scuola non deve restare bloccato (o finire la memoria: in WebAssembly
/// un'allocazione fallita ferma il modulo) per un incolla enorme. 300 KB sono circa 50.000 parole, molto più di una scheda
/// di lavoro. Il tetto dell'app desktop (2 MB) resta in `caa-bridge`.
pub const WEB_MAX_BYTES: usize = 300_000;
/// Gli id da qui in su sono i simboli personali (`CUSTOM_BASE` dell'app): la versione web non li ha.
const CUSTOM_BASE: u32 = 0x8000_0000;

/// I file del lessico, già in memoria. `mwe` e `tagger` vuoti = assenti.
pub struct WebFiles {
    pub morph_fst: Vec<u8>,
    pub lemmas_fst: Vec<u8>,
    pub morph_feats: Vec<u8>,
    pub picto_index: Vec<u8>,
    pub mwe: Vec<u8>,
    pub tagger: Vec<u8>,
    pub lemma_picto: String,
    pub blocklist: String,
    pub priors: String,
    /// Elenco degli id di pittogramma che hanno l'immagine nel sito: interi `u32` little-endian, in qualsiasi ordine.
    pub images: Vec<u8>,
}

/// Il motore con i suoi dati. Non è `Sync` per scelta di nessuno: il browser lo usa da un solo worker.
pub struct WebEngine {
    engine: Engine<Vec<u8>>,
    /// Id dei pittogrammi con immagine, in ordine (ricerca binaria).
    images: Vec<u32>,
    memory: UserMemory,
}

/// Informazioni sul motore caricato (come `engine_info` dell'app).
pub struct Info {
    pub tagger: bool,
    pub expressions: bool,
    pub lexicon: String,
}

impl WebEngine {
    pub fn new(files: WebFiles) -> Result<Self, String> {
        let opt = |v: Vec<u8>| (!v.is_empty()).then_some(v);
        let engine = build_engine(LexiconFiles {
            morph_fst: files.morph_fst,
            lemmas_fst: files.lemmas_fst,
            morph_feats: files.morph_feats,
            picto_index: files.picto_index,
            mwe: opt(files.mwe),
            tagger: opt(files.tagger),
            lemma_picto: &files.lemma_picto,
            blocklist: &files.blocklist,
            priors: &files.priors,
        })
        .map_err(|e| e.to_string())?;
        if !files.images.len().is_multiple_of(4) {
            return Err("elenco delle immagini non valido".into());
        }
        let mut images: Vec<u32> = files
            .images
            .as_chunks::<4>()
            .0
            .iter()
            .map(|c| u32::from_le_bytes(*c))
            .filter(|id| *id < CUSTOM_BASE)
            .collect();
        images.sort_unstable();
        images.dedup();
        Ok(WebEngine {
            engine,
            images,
            memory: UserMemory::default(),
        })
    }

    pub fn info(&self) -> Info {
        Info {
            tagger: self.engine.tagger().is_some(),
            expressions: self.engine.mwe().is_some(),
            lexicon: format!("{:016x}", self.engine.morph().build_id()),
        }
    }

    fn has_image(&self, id: u32) -> bool {
        self.images.binary_search(&id).is_ok()
    }

    /// Simbolizza più paragrafi. `paras` è `[{text, forced:[{s,e,picto}]}]`, `locks` `[{lemma,cat,picto}]`.
    /// Risposta: `[[TokenDto…]…]` in JSON.
    pub fn symbolize(&self, paras: &str, policy: &str, locks: &str) -> Result<String, String> {
        let paras: Vec<ParaDto> = parse(paras)?;
        let locks: Vec<LockDto> = parse(locks)?;
        let texts: Vec<String> = paras.iter().map(|p| p.text.clone()).collect();
        check_request(&texts)?;
        check_web_size(&texts)?;
        check_choices(paras.iter().map(|p| p.forced.len()).sum(), locks.len())?;
        let prefs = DocPrefs {
            function_policy: parse_policy(policy),
        };
        let sense_locks = to_locks(&locks);
        let has = |id: u32| self.has_image(id);
        let out: Vec<_> = paras
            .iter()
            .map(|p| {
                let forced = to_forced(&p.forced);
                let tokens = self.engine.symbolize(&Request {
                    text: &p.text,
                    prefs: &prefs,
                    forced: &forced,
                    sense_locks: &sense_locks,
                    memory: &self.memory,
                });
                to_dto(&tokens, &has)
            })
            .collect();
        serde_json::to_string(&out).map_err(|e| e.to_string())
    }

    /// Le alternative per la parola `[s, e)` del paragrafo.
    pub fn alternatives(
        &self,
        para: &str,
        policy: &str,
        locks: &str,
        s: u32,
        e: u32,
    ) -> Result<String, String> {
        let para: ParaDto = parse(para)?;
        let locks: Vec<LockDto> = parse(locks)?;
        check_request(std::slice::from_ref(&para.text))?;
        check_web_size(std::slice::from_ref(&para.text))?;
        check_choices(para.forced.len(), locks.len())?;
        let prefs = DocPrefs {
            function_policy: parse_policy(policy),
        };
        let forced = to_forced(&para.forced);
        let found = self.engine.alternatives(
            &Request {
                text: &para.text,
                prefs: &prefs,
                forced: &forced,
                sense_locks: &to_locks(&locks),
                memory: &self.memory,
            },
            (s, e),
        );
        let dto = candidates_dto(&found, &|id| self.has_image(id));
        serde_json::to_string(&dto).map_err(|e| e.to_string())
    }

    /// Ricerca libera di un pittogramma («Cerca…» nel menu).
    pub fn search(&self, query: &str) -> Result<String, String> {
        if query.len() > 200 {
            return Err("ricerca troppo lunga".into());
        }
        let found = self.engine.search_pictos(query, SEARCH_LIMIT);
        let dto = candidates_dto(&found, &|id| self.has_image(id));
        serde_json::to_string(&dto).map_err(|e| e.to_string())
    }
}

fn check_web_size(texts: &[String]) -> Result<(), String> {
    let bytes: usize = texts.iter().map(|t| t.len()).sum();
    if bytes > WEB_MAX_BYTES {
        return Err(format!(
            "testo troppo lungo per la versione web ({bytes} byte, al massimo {WEB_MAX_BYTES}): dividilo in più parti"
        ));
    }
    Ok(())
}

fn parse<T: serde::de::DeserializeOwned>(s: &str) -> Result<T, String> {
    serde_json::from_str(s).map_err(|e| format!("richiesta non valida: {e}"))
}

#[cfg(test)]
mod tests;
