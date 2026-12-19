//! Lo strato per JavaScript (`wasm-bindgen`): solo conversioni, nessuna logica.

use wasm_bindgen::prelude::*;

use crate::{WebEngine, WebFiles};

#[wasm_bindgen]
pub struct Motore(WebEngine);

#[wasm_bindgen]
impl Motore {
    /// Costruisce il motore dai byte dei file del lessico (`mwe` e `tagger` vuoti se non ci sono) e dai tre file curati.
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        morph_fst: Vec<u8>,
        lemmas_fst: Vec<u8>,
        morph_feats: Vec<u8>,
        picto_index: Vec<u8>,
        mwe: Vec<u8>,
        tagger: Vec<u8>,
        lemma_picto: String,
        blocklist: String,
        priors: String,
        images: Vec<u8>,
    ) -> Result<Motore, JsError> {
        WebEngine::new(WebFiles {
            morph_fst,
            lemmas_fst,
            morph_feats,
            picto_index,
            mwe,
            tagger,
            lemma_picto,
            blocklist,
            priors,
            images,
        })
        .map(Motore)
        .map_err(|e| JsError::new(&e))
    }

    /// `{"tagger":bool,"expressions":bool,"lexicon":"…"}` in JSON.
    pub fn info(&self) -> String {
        let i = self.0.info();
        format!(
            "{{\"tagger\":{},\"expressions\":{},\"lexicon\":\"{}\"}}",
            i.tagger, i.expressions, i.lexicon
        )
    }

    pub fn symbolize(&self, paras: &str, policy: &str, locks: &str) -> Result<String, JsError> {
        self.0
            .symbolize(paras, policy, locks)
            .map_err(|e| JsError::new(&e))
    }

    pub fn alternatives(
        &self,
        para: &str,
        policy: &str,
        locks: &str,
        s: u32,
        e: u32,
    ) -> Result<String, JsError> {
        self.0
            .alternatives(para, policy, locks, s, e)
            .map_err(|e| JsError::new(&e))
    }

    pub fn search(&self, query: &str) -> Result<String, JsError> {
        self.0.search(query).map_err(|e| JsError::new(&e))
    }
}
