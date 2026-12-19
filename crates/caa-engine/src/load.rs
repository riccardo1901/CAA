//! Assemblaggio del motore dai byte dei file del lessico.
//!
//! Il motore non apre file: questa funzione riceve i byte già pronti (mappati in memoria dall'app desktop in
//! `caa-store`, scaricati dalla rete nel browser in `caa-web`), controlla che vengano tutti dalla stessa build del
//! lessico e costruisce il motore. Così la versione per il desktop e quella per il web usano **la stessa logica**
//! e non possono divergere. Nessun I/O qui.

use std::fmt;

use crate::curated::Curated;
use crate::engine::Engine;
use crate::lexicon::{LexiconError, MorphLexicon, PictoIndex};
use crate::mwe::MweIndex;
use crate::tagger::Tagger;

/// I file del lessico compilato (vedi `caa-lexicon-build`) e i tre file curati, già in memoria.
pub struct LexiconFiles<'a, D> {
    /// `morphit/morph.fst`, `morphit/lemmas.fst`, `morphit/morph_feats.bin`.
    pub morph_fst: D,
    pub lemmas_fst: D,
    pub morph_feats: D,
    /// `arasaac/picto_index.bin`.
    pub picto_index: D,
    /// `arasaac/mwe.bin` (facoltativo).
    pub mwe: Option<D>,
    /// `treebank/tagger.bin` (facoltativo).
    pub tagger: Option<D>,
    /// Contenuto di `overrides/lemma_picto.tsv`, `blocklist.tsv`, `ambiguity_priors.tsv` (vuoto se mancano).
    pub lemma_picto: &'a str,
    pub blocklist: &'a str,
    pub priors: &'a str,
}

/// Errore di assemblaggio.
#[derive(Debug)]
pub enum LoadError {
    Format(LexiconError),
    /// File curati non validi (una riga per errore).
    Curated(Vec<String>),
}

impl fmt::Display for LoadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            LoadError::Format(e) => write!(f, "{e}"),
            LoadError::Curated(e) => write!(f, "file curati non validi:\n  {}", e.join("\n  ")),
        }
    }
}

impl std::error::Error for LoadError {}

impl From<LexiconError> for LoadError {
    fn from(e: LexiconError) -> Self {
        LoadError::Format(e)
    }
}

/// Costruisce il motore completo. Morfologia, indice dei pittogrammi, espressioni e tagger devono venire dalla
/// stessa build (`build_id`), altrimenti errore.
pub fn build_engine<D: AsRef<[u8]>>(files: LexiconFiles<'_, D>) -> Result<Engine<D>, LoadError> {
    let morph = MorphLexicon::new(files.morph_fst, files.lemmas_fst, files.morph_feats)?;
    let picto = PictoIndex::new(files.picto_index)?;
    if morph.build_id() != picto.build_id() {
        return Err(LexiconError::BuildMismatch("le cartelle morphit/ e arasaac/").into());
    }
    let curated = Curated::parse(files.lemma_picto, files.blocklist)
        .and_then(|c| c.with_priors(files.priors))
        .map_err(LoadError::Curated)?;
    let build_id = morph.build_id();
    let mut engine = Engine::new(morph, picto, curated);
    if let Some(data) = files.mwe {
        let mwe = MweIndex::new(data)?;
        if mwe.build_id() != build_id {
            return Err(LexiconError::BuildMismatch("mwe.bin e il lessico").into());
        }
        engine = engine.with_mwe(mwe);
    }
    if let Some(data) = files.tagger {
        let tagger = Tagger::new(data)?;
        if tagger.build_id() != build_id {
            return Err(LexiconError::BuildMismatch("la cartella treebank/ e il lessico").into());
        }
        engine = engine.with_tagger(tagger);
    }
    Ok(engine)
}
