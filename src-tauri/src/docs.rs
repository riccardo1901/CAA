//! I documenti personali (M9a): file `.caa` nella cartella `Documenti\CAA` dell'utente. Il salvataggio
//! automatico scrive solo qui, mai nel Drive condiviso della biblioteca (M9b).

use std::path::{Path, PathBuf};

use caa_doc::{Document, Manifest, Origin};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::custom::CustomStore;

/// Cartella dei documenti personali: la variabile `CAA_DOCS`; altrimenti `Documenti\CAA` (Windows) o
/// `~/Documents/CAA`; come ultima possibilità accanto al programma.
pub fn docs_dir(
    env: Option<&str>,
    known_documents: Option<&Path>,
    userprofile: Option<&str>,
    home: Option<&str>,
    exe_dir: Option<&Path>,
) -> PathBuf {
    if let Some(e) = env.filter(|e| !e.is_empty()) {
        return PathBuf::from(e);
    }
    // La vecchia posizione, `<profilo>\Documents\CAA`: quella usata finché non si leggeva la cartella vera.
    let legacy = [userprofile, home]
        .into_iter()
        .flatten()
        .find(|b| !b.is_empty())
        .map(|b| Path::new(b).join("Documents").join("CAA"));
    // La cartella «Documenti» di Windows, che può essere spostata (OneDrive): lì l'utente guarda in Esplora file.
    let modern = known_documents
        .filter(|k| !k.as_os_str().is_empty())
        .map(|k| k.join("CAA"));
    match (modern, legacy) {
        (Some(m), Some(l)) if m != l => {
            // Chi aveva già i documenti nella vecchia posizione non li perde.
            if !m.exists() && has_documents(&l) {
                l
            } else {
                m
            }
        }
        (Some(m), _) => m,
        (None, Some(l)) => l,
        (None, None) => exe_dir.unwrap_or_else(|| Path::new(".")).join("documenti"),
    }
}

/// La cartella contiene almeno un documento `.caa`.
fn has_documents(dir: &Path) -> bool {
    std::fs::read_dir(dir).is_ok_and(|rd| {
        rd.flatten()
            .any(|e| e.path().extension().is_some_and(|x| x == "caa"))
    })
}

/// Un nome di file semplice: niente cartelle né `..`, estensione `.caa`.
pub fn safe_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.chars().count() <= 120
        && name.ends_with(".caa")
        && name.len() > ".caa".len()
        && !name.starts_with('.')
        && !name
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
        && !name.ends_with(" .caa")
}

/// Un nome di file dal titolo: i caratteri che Windows non ammette diventano trattini.
pub fn file_stem_from_title(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '-'
            } else {
                c
            }
        })
        .collect();
    let cleaned: String = cleaned
        .trim()
        .trim_matches('.')
        .trim()
        .chars()
        .take(80)
        .collect();
    let cleaned = cleaned.trim().to_string();
    // Nomi riservati di Windows.
    let reserved = ["con", "prn", "aux", "nul"].contains(&cleaned.to_lowercase().as_str())
        || (cleaned.len() == 4
            && (cleaned.to_lowercase().starts_with("com")
                || cleaned.to_lowercase().starts_with("lpt"))
            && cleaned.as_bytes()[3].is_ascii_digit());
    if cleaned.is_empty() || reserved {
        "Senza titolo".into()
    } else {
        cleaned
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct DocEntry {
    pub file: String,
    pub id: String,
    pub title: String,
    pub modified: String,
    pub rev: u32,
    pub author: String,
    pub origin: Option<Origin>,
    /// Il file era stato cambiato da un'altra copia del programma: questo documento è stato salvato come nuovo.
    pub conflict: bool,
    /// La revisione che il documento ha in biblioteca, se è stato pubblicato.
    pub published_rev: Option<u32>,
}

fn entry_of(file: &str, m: &Manifest) -> DocEntry {
    DocEntry {
        file: file.to_string(),
        id: m.id.clone(),
        title: m.title.clone(),
        modified: m.modified.clone(),
        rev: m.rev,
        author: m.author.clone(),
        origin: m.origin.clone(),
        conflict: false,
        published_rev: m.published_rev,
    }
}

/// Quello che la pagina manda per salvare.
#[derive(Debug, Deserialize)]
pub struct SavePayload {
    /// Il file di questo documento, se è già stato salvato.
    pub file: Option<String>,
    pub id: Option<String>,
    pub rev: Option<u32>,
    pub title: String,
    pub created: Option<String>,
    pub origin: Option<Origin>,
    #[serde(default)]
    pub prefs: Value,
    #[serde(default)]
    pub sense_locks: Value,
    pub document: Value,
    #[serde(default)]
    pub render: Value,
    /// Gli `uuid` dei simboli personali usati dal documento.
    #[serde(default)]
    pub media: Vec<String>,
    /// La versione del lessico con cui si è risolto `render`.
    #[serde(default)]
    pub lexicon: String,
}

#[derive(Debug, Serialize)]
pub struct MediaMap {
    pub uuid: String,
    /// L'id numerico che il simbolo ha su questo computer.
    pub id: u32,
}

#[derive(Debug, Serialize)]
pub struct Opened {
    pub entry: DocEntry,
    pub document: Value,
    pub render: Value,
    pub prefs: Value,
    pub sense_locks: Value,
    pub lexicon: String,
    pub created: String,
    pub read_only: bool,
    pub media: Vec<MediaMap>,
}

pub struct DocStore {
    dir: PathBuf,
    /// Salvataggio automatico, pubblicazione e adattamento scrivono gli stessi file da thread diversi:
    /// uno alla volta, altrimenti un ricordo (`published_rev`) o un nome libero si perdono.
    write_lock: std::sync::Mutex<()>,
}

impl DocStore {
    pub fn new(dir: PathBuf) -> DocStore {
        DocStore {
            dir,
            write_lock: std::sync::Mutex::new(()),
        }
    }

    fn exclusive(&self) -> std::sync::MutexGuard<'_, ()> {
        self.write_lock.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn path(&self, file: &str) -> Result<PathBuf, String> {
        if !safe_file_name(file) {
            return Err("nome di file non valido".into());
        }
        Ok(self.dir.join(file))
    }

    /// I documenti della cartella, i più recenti per primi, e quanti file `.caa` non si leggono (rovinati
    /// o incompleti). I temporanei `.tmp` non contano.
    pub fn list(&self) -> (Vec<DocEntry>, usize) {
        let mut entries = Vec::new();
        let mut broken = 0;
        let Ok(rd) = std::fs::read_dir(&self.dir) else {
            return (entries, 0);
        };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if !safe_file_name(&name) {
                continue;
            }
            match caa_doc::read_manifest(&e.path()) {
                Ok(m) => entries.push(entry_of(&name, &m)),
                Err(_) => broken += 1,
            }
        }
        entries.sort_by(|a, b| {
            b.modified
                .cmp(&a.modified)
                .then_with(|| a.file.cmp(&b.file))
        });
        (entries, broken)
    }

    /// Il primo nome libero per un titolo: `Titolo.caa`, poi `Titolo (2).caa`…
    fn free_name(&self, title: &str) -> String {
        let stem = file_stem_from_title(title);
        let mut n = 1;
        loop {
            let name = if n == 1 {
                format!("{stem}.caa")
            } else {
                format!("{stem} ({n}).caa")
            };
            if !self.dir.join(&name).exists() {
                return name;
            }
            n += 1;
        }
    }

    pub fn save(
        &self,
        p: SavePayload,
        custom: &CustomStore,
        author: &str,
        app_version: &str,
    ) -> Result<DocEntry, String> {
        let _w = self.exclusive();
        std::fs::create_dir_all(&self.dir).map_err(|e| format!("cartella non disponibile: {e}"))?;
        let file = match &p.file {
            Some(f) => {
                self.path(f)?;
                f.clone()
            }
            None => self.free_name(&p.title),
        };
        let mut path = self.dir.join(&file);
        // Il documento di questo file, se c'è già: l'identificativo e la data di creazione restano.
        let mut existing = caa_doc::read_manifest(&path).ok();
        if let Some(old) = &existing {
            if old.schema > caa_doc::SCHEMA {
                return Err(
                    "il file è di una versione più recente del programma: non lo riscrivo".into(),
                );
            }
        }
        // Se il file non è più quello che questa copia del programma aveva letto (un'altra copia l'ha
        // riscritto, o c'è un altro documento), non lo si sovrascrive: si salva come documento nuovo.
        let mut conflict = false;
        if let Some(old) = &existing {
            let other_id = p.id.as_deref().is_some_and(|id| id != old.id);
            let other_rev = p.rev.is_some_and(|r| r != old.rev);
            if other_id || other_rev {
                conflict = true;
                let copy = self.free_name(&format!("{} (copia)", p.title));
                path = self.dir.join(&copy);
                existing = None;
            }
        }
        let file = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or(file);
        let mut manifest = Manifest::new(&p.title, author, app_version, &p.lexicon);
        if let Some(old) = &existing {
            manifest.id = old.id.clone();
            manifest.created = old.created.clone();
            manifest.subject = old.subject.clone();
            manifest.level = old.level.clone();
            manifest.tags = old.tags.clone();
            manifest.author = old.author.clone();
            // Il ricordo della pubblicazione resta (il salvataggio automatico non lo deve perdere).
            manifest.published_rev = old.published_rev;
        } else if let Some(id) =
            p.id.as_deref()
                .filter(|i| !conflict && caa_doc::valid_media_name(&format!("{i}.webp")))
        {
            manifest.id = id.to_string();
        }
        if let Some(c) = p.created.as_deref().filter(|_| existing.is_none()) {
            manifest.created = c.to_string();
        }
        manifest.rev = if conflict {
            1
        } else {
            existing.as_ref().map_or(p.rev.unwrap_or(0), |m| m.rev) + 1
        };
        manifest.origin = p.origin.or_else(|| existing.and_then(|m| m.origin));
        manifest.prefs = p.prefs;
        manifest.sense_locks = p.sense_locks;
        let mut media = std::collections::BTreeMap::new();
        for uuid in &p.media {
            if let Some(bytes) = custom.bytes_of_uuid(uuid) {
                media.insert(format!("{uuid}.webp"), bytes);
            }
        }
        let doc = Document {
            manifest,
            document: p.document,
            render: p.render,
            media,
        };
        caa_doc::write(&path, &doc).map_err(|e| e.to_string())?;
        let mut entry = entry_of(&file, &doc.manifest);
        entry.conflict = conflict;
        Ok(entry)
    }

    /// Scrive un documento intero (una copia da adattare) con un nome libero preso dal titolo.
    pub fn write_document(&self, doc: &Document) -> Result<DocEntry, String> {
        let _w = self.exclusive();
        std::fs::create_dir_all(&self.dir).map_err(|e| format!("cartella non disponibile: {e}"))?;
        let file = self.free_name(&doc.manifest.title);
        caa_doc::write(&self.dir.join(&file), doc).map_err(|e| e.to_string())?;
        Ok(entry_of(&file, &doc.manifest))
    }

    pub fn open(&self, file: &str, custom: &CustomStore) -> Result<Opened, String> {
        let path = self.path(file)?;
        let loaded = caa_doc::read(&path).map_err(|e| e.to_string())?;
        Ok(opened_from(file, loaded, custom, false))
    }

    /// Un documento letto per intero, per cambiarne i metadati o per pubblicarlo.
    pub fn read(&self, file: &str) -> Result<caa_doc::Loaded, String> {
        caa_doc::read(&self.path(file)?).map_err(|e| e.to_string())
    }

    /// Cambia i metadati di un documento (non la revisione né la data di modifica del contenuto, salvo che lo
    /// faccia `f`): il salvataggio automatico non lo scambia per un cambiamento di un'altra copia.
    pub fn update_manifest(
        &self,
        file: &str,
        f: impl FnOnce(&mut Manifest),
    ) -> Result<DocEntry, String> {
        let _w = self.exclusive();
        let path = self.path(file)?;
        let mut loaded = caa_doc::read(&path).map_err(|e| e.to_string())?;
        if loaded.read_only {
            return Err("il documento è di una versione più recente del programma".into());
        }
        f(&mut loaded.doc.manifest);
        caa_doc::write(&path, &loaded.doc).map_err(|e| e.to_string())?;
        Ok(entry_of(file, &loaded.doc.manifest))
    }

    pub fn delete(&self, file: &str) -> Result<(), String> {
        let path = self.path(file)?;
        std::fs::remove_file(path).map_err(|e| format!("non riesco a eliminare il documento: {e}"))
    }
}

/// Dal documento letto a quello che si manda alla pagina: i simboli personali si importano e si danno
/// gli id di questo computer. `force_read_only`: per l'originale della biblioteca (non si modifica).
pub fn opened_from(
    file: &str,
    loaded: caa_doc::Loaded,
    custom: &CustomStore,
    force_read_only: bool,
) -> Opened {
    {
        let mut media = Vec::new();
        for (name, bytes) in &loaded.doc.media {
            let uuid = name.trim_end_matches(".webp");
            // Un simbolo che non si importa (immagine rovinata, raccolta piena) non deve rendere
            // illeggibile tutto il documento: le sue scelte tornano automatiche.
            if let Ok(symbol) = custom.import_uuid(uuid, bytes, "") {
                media.push(MediaMap {
                    uuid: symbol.uuid,
                    id: symbol.id,
                });
            }
        }
        let m = &loaded.doc.manifest;
        Opened {
            entry: entry_of(file, m),
            document: loaded.doc.document.clone(),
            render: loaded.doc.render.clone(),
            prefs: m.prefs.clone(),
            sense_locks: m.sense_locks.clone(),
            lexicon: m.lexicon_version.clone(),
            created: m.created.clone(),
            read_only: loaded.read_only || force_read_only,
            media,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("caa-docs-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    fn webp(n: usize) -> Vec<u8> {
        let mut v = b"RIFF\0\0\0\0WEBPVP8 ".to_vec();
        v.resize(n.max(20), 3);
        v
    }

    fn payload(title: &str) -> SavePayload {
        SavePayload {
            file: None,
            id: None,
            rev: None,
            title: title.into(),
            created: None,
            origin: None,
            prefs: json!({"size": 68}),
            sense_locks: json!([]),
            document: json!({"type":"doc","content":[]}),
            render: json!([]),
            media: vec![],
            lexicon: "lex-1".into(),
        }
    }

    #[test]
    fn nomi_di_file_sicuri() {
        for ok in ["storia.caa", "La storia di è (2).caa", "a b.caa"] {
            assert!(safe_file_name(ok), "{ok}");
        }
        for bad in [
            "",
            ".caa",
            "x.txt",
            "../x.caa",
            "a/b.caa",
            "a\\b.caa",
            "C:x.caa",
            ".nascosto.caa",
            "a\u{0}.caa",
            "x.caa.tmp",
            &format!("{}.caa", "x".repeat(130)),
        ] {
            assert!(!safe_file_name(bad), "{bad:?}");
        }
        assert_eq!(
            file_stem_from_title("Il gatto: storia?"),
            "Il gatto- storia-"
        );
        assert_eq!(file_stem_from_title("  ..  "), "Senza titolo");
        assert_eq!(file_stem_from_title("CON"), "Senza titolo");
        assert_eq!(file_stem_from_title("com1"), "Senza titolo");
        assert_eq!(file_stem_from_title(""), "Senza titolo");
        assert_eq!(file_stem_from_title(&"a".repeat(200)).chars().count(), 80);
        assert!(safe_file_name(&format!(
            "{}.caa",
            file_stem_from_title("a<b>c|d")
        )));
    }

    #[test]
    fn dove_stanno_i_documenti() {
        let exe = Path::new("/app");
        assert_eq!(
            docs_dir(Some("/x"), None, Some("/u"), Some("/h"), Some(exe)),
            PathBuf::from("/x")
        );
        assert_eq!(
            docs_dir(None, None, Some("/u"), Some("/h"), Some(exe)),
            Path::new("/u").join("Documents").join("CAA")
        );
        assert_eq!(
            docs_dir(Some(""), None, None, Some("/h"), Some(exe)),
            Path::new("/h").join("Documents").join("CAA")
        );
        assert_eq!(
            docs_dir(None, None, None, None, Some(exe)),
            PathBuf::from("/app/documenti")
        );
    }

    #[test]
    fn la_cartella_documenti_segue_quella_di_windows_anche_spostata_in_onedrive() {
        let t = std::env::temp_dir().join(format!("caa-docsdir-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&t);
        let profilo = t.join("utente");
        let onedrive = t.join("utente/OneDrive/Documenti");
        std::fs::create_dir_all(&onedrive).unwrap();
        let exe = Path::new("/app");
        let (p, k) = (profilo.to_str().unwrap(), onedrive.as_path());
        // «Documenti» spostata in OneDrive: i documenti vanno lì (dove li vede l'utente in Esplora file).
        assert_eq!(
            docs_dir(None, Some(k), Some(p), None, Some(exe)),
            onedrive.join("CAA")
        );
        // Chi usava già la vecchia cartella (profilo\Documents\CAA, con documenti dentro) non li perde.
        let vecchia = profilo.join("Documents/CAA");
        std::fs::create_dir_all(&vecchia).unwrap();
        std::fs::write(vecchia.join("Storia.caa"), b"x").unwrap();
        assert_eq!(docs_dir(None, Some(k), Some(p), None, Some(exe)), vecchia);
        // Se la nuova esiste già, vale la nuova.
        std::fs::create_dir_all(onedrive.join("CAA")).unwrap();
        assert_eq!(
            docs_dir(None, Some(k), Some(p), None, Some(exe)),
            onedrive.join("CAA")
        );
        // La variabile CAA_DOCS vince su tutto; senza cartella di Windows vale il profilo.
        assert_eq!(
            docs_dir(Some("/x"), Some(k), Some(p), None, Some(exe)),
            PathBuf::from("/x")
        );
        assert_eq!(docs_dir(None, None, Some(p), None, Some(exe)), vecchia);
        std::fs::remove_dir_all(&t).unwrap();
    }

    #[test]
    fn salva_riapre_e_il_salvataggio_automatico_sovrascrive() {
        let (dd, cd) = (tmp("doc"), tmp("cust"));
        let (store, custom) = (DocStore::new(dd.clone()), CustomStore::open(cd.clone()));
        let first = store
            .save(payload("La mia storia"), &custom, "Maria", "0.1.0")
            .unwrap();
        assert_eq!(first.file, "La mia storia.caa");
        assert_eq!((first.rev, first.author.as_str()), (1, "Maria"));
        // Salvare di nuovo lo stesso file (salvataggio automatico): stesso documento, revisione avanti.
        let mut again = payload("La mia storia (titolo cambiato)");
        again.file = Some(first.file.clone());
        again.rev = Some(first.rev);
        let second = store.save(again, &custom, "Altro", "0.1.0").unwrap();
        assert_eq!(
            (second.file.as_str(), second.id.as_str()),
            (first.file.as_str(), first.id.as_str())
        );
        assert_eq!(
            (second.rev, second.title.as_str()),
            (2, "La mia storia (titolo cambiato)")
        );
        assert_eq!(second.author, "Maria"); // l'autore resta quello del primo salvataggio
                                            // Un secondo documento con lo stesso titolo non sovrascrive il primo.
        let other = store
            .save(payload("La mia storia"), &custom, "Maria", "0.1.0")
            .unwrap();
        assert_eq!(other.file, "La mia storia (2).caa");
        assert_ne!(other.id, first.id);
        let (list, broken) = store.list();
        assert_eq!((list.len(), broken), (2, 0));
        let opened = store.open(&first.file, &custom).unwrap();
        assert_eq!(
            (opened.entry.id.as_str(), opened.read_only),
            (first.id.as_str(), false)
        );
        assert_eq!(opened.prefs, json!({"size": 68}));
        assert_eq!(opened.lexicon, "lex-1");
        store.delete(&other.file).unwrap();
        assert_eq!(store.list().0.len(), 1);
        std::fs::remove_dir_all(&dd).unwrap();
        let _ = std::fs::remove_dir_all(&cd);
    }

    #[test]
    fn i_simboli_personali_viaggiano_nel_documento_da_un_pc_all_altro() {
        let (dd, ca, cb) = (tmp("viaggio"), tmp("pc-a"), tmp("pc-b"));
        let (store, pc_a, pc_b) = (
            DocStore::new(dd.clone()),
            CustomStore::open(ca.clone()),
            CustomStore::open(cb.clone()),
        );
        let sym = pc_a.save(&webp(80), "mamma").unwrap();
        let mut p = payload("Con immagine");
        p.media = vec![sym.uuid.clone(), "non-esiste-qui".into()];
        let saved = store.save(p, &pc_a, "Maria", "0.1.0").unwrap();
        // Sull'altro PC (raccolta vuota) il documento si apre e il simbolo compare nella raccolta.
        let opened = store.open(&saved.file, &pc_b).unwrap();
        assert_eq!(opened.media.len(), 1);
        assert_eq!(opened.media[0].uuid, sym.uuid);
        assert_eq!(
            std::fs::read(pc_b.path_of(opened.media[0].id).unwrap()).unwrap(),
            webp(80)
        );
        // Riaprirlo non lo duplica.
        store.open(&saved.file, &pc_b).unwrap();
        assert_eq!(pc_b.list().len(), 1);
        for d in [&dd, &ca, &cb] {
            std::fs::remove_dir_all(d).unwrap();
        }
    }

    #[test]
    fn un_salvataggio_su_un_file_cambiato_da_altri_non_lo_sovrascrive() {
        let (dd, cd) = (tmp("conflitto"), tmp("conflitto-c"));
        let (store, custom) = (DocStore::new(dd.clone()), CustomStore::open(cd.clone()));
        let a = store
            .save(payload("Storia"), &custom, "M", "0.1.0")
            .unwrap();
        assert!(!a.conflict);
        // Questa copia del programma legge la revisione 1 e salva: va avanti a 2.
        let mut mine = payload("Storia mia");
        (mine.file, mine.id, mine.rev) = (Some(a.file.clone()), Some(a.id.clone()), Some(1));
        let b = store.save(mine, &custom, "M", "0.1.0").unwrap();
        assert_eq!((b.rev, b.conflict), (2, false));
        // Un'altra copia del programma, ferma alla revisione 1, salva lo stesso file: non lo sovrascrive.
        let mut other = payload("Storia dell'altra copia");
        (other.file, other.id, other.rev) = (Some(a.file.clone()), Some(a.id.clone()), Some(1));
        let c = store.save(other, &custom, "M", "0.1.0").unwrap();
        assert!(c.conflict);
        assert_ne!(
            (c.file.as_str(), c.id.as_str()),
            (a.file.as_str(), a.id.as_str())
        );
        assert!(c.file.contains("(copia)"), "{}", c.file);
        // Il file di prima è intatto (revisione 2, titolo di «mia»), e c'è anche il nuovo documento.
        let kept = store.open(&a.file, &custom).unwrap().entry;
        assert_eq!((kept.rev, kept.title.as_str()), (2, "Storia mia"));
        assert_eq!(store.list().0.len(), 2);
        // Stesso se nel file c'è un altro documento (un altro id): non si scrive sopra.
        let mut stranger = payload("Altro");
        stranger.file = Some(a.file.clone());
        stranger.id = Some("un-altro-id".into());
        assert!(
            store
                .save(stranger, &custom, "M", "0.1.0")
                .unwrap()
                .conflict
        );
        assert_eq!(
            store.open(&a.file, &custom).unwrap().entry.title,
            "Storia mia"
        );
        // Un file che non c'è più (eliminato altrove) si ricrea: non e' un conflitto.
        std::fs::remove_file(dd.join(&a.file)).unwrap();
        let mut again = payload("Storia mia");
        (again.file, again.id, again.rev) = (Some(a.file.clone()), Some(a.id.clone()), Some(2));
        let d = store.save(again, &custom, "M", "0.1.0").unwrap();
        assert!(!d.conflict && d.file == a.file);
        let _ = std::fs::remove_dir_all(&dd);
        let _ = std::fs::remove_dir_all(&cd);
    }

    #[test]
    fn un_file_di_uno_schema_piu_nuovo_non_si_riscrive() {
        use std::io::Write;
        let (dd, cd) = (tmp("nuovo"), tmp("nuovo-c"));
        let (store, custom) = (DocStore::new(dd.clone()), CustomStore::open(cd.clone()));
        std::fs::create_dir_all(&dd).unwrap();
        // Un file scritto da una versione futura (schema 99).
        let mut buf = std::io::Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            let o = zip::write::SimpleFileOptions::default();
            z.start_file("manifest.json", o).unwrap();
            z.write_all(br#"{"schema":99,"id":"futuro","title":"Dal futuro","rev":3}"#)
                .unwrap();
            z.start_file("document.json", o).unwrap();
            z.write_all(b"{}").unwrap();
            z.finish().unwrap();
        }
        let original = buf.into_inner();
        std::fs::write(dd.join("Futuro.caa"), &original).unwrap();
        let mut p = payload("Dal futuro");
        p.file = Some("Futuro.caa".into());
        p.id = Some("futuro".into());
        p.rev = Some(3);
        assert!(store.save(p, &custom, "M", "0.1.0").is_err());
        assert_eq!(std::fs::read(dd.join("Futuro.caa")).unwrap(), original);
        assert!(store.open("Futuro.caa", &custom).unwrap().read_only);
        let _ = std::fs::remove_dir_all(&dd);
        let _ = std::fs::remove_dir_all(&cd);
    }

    #[test]
    fn un_simbolo_che_non_si_importa_non_blocca_l_apertura() {
        let (dd, cd) = (tmp("imp"), tmp("imp-c"));
        let (store, custom) = (DocStore::new(dd.clone()), CustomStore::open(cd.clone()));
        std::fs::create_dir_all(&dd).unwrap();
        // Un documento con un'«immagine» che non è un WebP (file rovinato o altra origine).
        let mut media = std::collections::BTreeMap::new();
        media.insert("rotta.webp".to_string(), b"non sono una immagine".to_vec());
        media.insert("buona.webp".to_string(), webp(40));
        let mut manifest = Manifest::new("Con immagini", "M", "0.1.0", "");
        manifest.media = media.keys().cloned().collect();
        let doc = Document {
            manifest,
            document: json!({"type":"doc","content":[]}),
            render: json!([]),
            media,
        };
        caa_doc::write(&dd.join("Mista.caa"), &doc).unwrap();
        let opened = store.open("Mista.caa", &custom).unwrap();
        // Il documento si apre; solo il simbolo buono è importato.
        assert_eq!(
            opened
                .media
                .iter()
                .map(|m| m.uuid.as_str())
                .collect::<Vec<_>>(),
            vec!["buona"]
        );
        let _ = std::fs::remove_dir_all(&dd);
        let _ = std::fs::remove_dir_all(&cd);
    }

    #[test]
    fn elenco_con_file_rotti_e_temporanei() {
        let (dd, cd) = (tmp("elenco"), tmp("elenco-c"));
        let (store, custom) = (DocStore::new(dd.clone()), CustomStore::open(cd.clone()));
        store.save(payload("Buono"), &custom, "M", "0.1.0").unwrap();
        // Un file troncato (come un download di Drive a metà), un temporaneo e un file qualunque.
        let good = std::fs::read(dd.join("Buono.caa")).unwrap();
        std::fs::write(dd.join("Tagliato.caa"), &good[..good.len() / 2]).unwrap();
        std::fs::write(dd.join("Buono.caa.123.tmp"), &good).unwrap();
        std::fs::write(dd.join("appunti.txt"), b"x").unwrap();
        let (list, broken) = store.list();
        assert_eq!(
            list.iter().map(|e| e.file.as_str()).collect::<Vec<_>>(),
            vec!["Buono.caa"]
        );
        assert_eq!(broken, 1);
        // Aprire un file rotto o con nome sbagliato è un errore pulito.
        assert!(store.open("Tagliato.caa", &custom).is_err());
        for bad in ["../x.caa", "a/b.caa", "x.txt", ""] {
            assert!(store.open(bad, &custom).is_err(), "{bad:?}");
            assert!(store.delete(bad).is_err(), "{bad:?}");
        }
        let mut p = payload("x");
        p.file = Some("../fuori.caa".into());
        assert!(store.save(p, &custom, "M", "0.1.0").is_err());
        // Una cartella che non esiste ancora: elenco vuoto, non un errore.
        assert_eq!(DocStore::new(dd.join("non-c-e")).list(), (vec![], 0));
        std::fs::remove_dir_all(&dd).unwrap();
        let _ = std::fs::remove_dir_all(&cd);
    }
}
