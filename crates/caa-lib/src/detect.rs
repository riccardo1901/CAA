//! Trovare la cartella della biblioteca: ogni PC ha Google Drive per computer, che di solito mostra i Drive
//! condivisi in `<lettera>:\Drive condivisi\<nome del Drive>\` (in inglese `Shared drives`) oppure, con un account
//! in comune, in `<lettera>:\Il mio Drive\` (`My Drive`).
//!
//! Su macOS Google Drive per computer si monta in `~/Library/CloudStorage/GoogleDrive-<account>/` (stesse
//! sottocartelle «Il mio Drive»/«My Drive» e «Drive condivisi»/«Shared drives»); le versioni vecchie usano
//! `/Volumes/GoogleDrive/`. Ognuna di queste cartelle è una radice per `find_candidates`.

use std::path::{Path, PathBuf};

use crate::config::SharedConfig;

/// Le sottocartelle di una biblioteca.
pub const SUBFOLDERS: [&str; 5] = [
    "biblioteca",
    "archivio",
    "simboli",
    "correzioni",
    "aggiornamenti",
];

const SHARED_NAMES: [&str; 2] = ["Drive condivisi", "Shared drives"];
/// Con un account Google in comune (senza Drive condivisi) la cartella sta nel «Mio Drive» dell'account.
const MY_DRIVE_NAMES: [&str; 2] = ["Il mio Drive", "My Drive"];

#[derive(Debug, Clone, PartialEq)]
pub struct Candidate {
    /// La cartella (contiene `biblioteca`).
    pub path: PathBuf,
    /// Il nome del Drive condiviso in cui è stata trovata.
    pub drive: String,
}

/// Una cartella è una biblioteca se contiene `biblioteca`.
pub fn is_library(path: &Path) -> bool {
    path.join("biblioteca").is_dir()
}

/// Cerca le biblioteche nei Drive condivisi delle radici date (le unità: `C:\`, `G:\`…). Con `drive_name` nella
/// configurazione solo quel Drive; la cartella è `config.folder` (predefinita `CAA`). Non scende altrove e non
/// legge i file: solo i nomi delle cartelle.
pub fn find_candidates(roots: &[PathBuf], cfg: &SharedConfig) -> Vec<Candidate> {
    let folder = cfg
        .folder
        .as_deref()
        .filter(|f| !f.is_empty())
        .unwrap_or("CAA");
    let mut out = Vec::new();
    for root in roots {
        // «Il mio Drive»: solo se la configurazione non chiede un Drive condiviso preciso.
        if cfg.drive_name.as_deref().is_none_or(str::is_empty) {
            for mine in MY_DRIVE_NAMES {
                let path = root.join(mine).join(folder);
                if is_library(&path) {
                    out.push(Candidate {
                        path,
                        drive: mine.to_string(),
                    });
                }
            }
        }
        for shared in SHARED_NAMES {
            let Ok(drives) = std::fs::read_dir(root.join(shared)) else {
                continue;
            };
            for d in drives.flatten() {
                let name = d.file_name().to_string_lossy().to_string();
                if let Some(want) = cfg.drive_name.as_deref().filter(|w| !w.is_empty()) {
                    if !name.eq_ignore_ascii_case(want) {
                        continue;
                    }
                }
                let path = d.path().join(folder);
                if is_library(&path) {
                    out.push(Candidate { path, drive: name });
                }
            }
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

/// Le unità del sistema (Windows: `A:\`…`Z:\` che esistono; macOS: le cartelle di Google Drive; Linux nessuna).
pub fn drive_roots() -> Vec<PathBuf> {
    #[cfg(windows)]
    {
        ('A'..='Z')
            .map(|c| PathBuf::from(format!("{c}:\\")))
            .filter(|p| p.exists())
            .collect()
    }
    #[cfg(target_os = "macos")]
    {
        let cloud = std::env::var_os("HOME")
            .filter(|h| !h.is_empty())
            .map(|h| PathBuf::from(h).join("Library").join("CloudStorage"));
        mac_drive_roots(
            cloud.as_deref().unwrap_or(Path::new("")),
            Path::new("/Volumes/GoogleDrive"),
        )
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        Vec::new()
    }
}

/// Crea la struttura di una biblioteca nuova (la prima volta, da chi la imposta).
pub fn create_library(path: &Path) -> std::io::Result<()> {
    for sub in SUBFOLDERS {
        std::fs::create_dir_all(path.join(sub))?;
    }
    Ok(())
}

/// Le radici di Google Drive su macOS: le cartelle `GoogleDrive-*` (una per account) in `cloud_storage`
/// (`~/Library/CloudStorage`), in ordine alfabetico, poi `legacy_volume` (`/Volumes/GoogleDrive`, versioni
/// vecchie) se esiste. Le cartelle che non c'entrano e i file sparsi si ignorano. Pura: legge solo i nomi.
pub fn mac_drive_roots(cloud_storage: &Path, legacy_volume: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = std::fs::read_dir(cloud_storage)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("GoogleDrive-"))
        .map(|e| e.path())
        .filter(|p| p.is_dir())
        .collect();
    out.sort();
    if legacy_volume.is_dir() {
        out.push(legacy_volume.to_path_buf());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("caa-detect-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn mac_piu_account_ordinati_e_file_ignorati() {
        let d = tmp("mac-piu");
        let cs = d.join("CloudStorage");
        std::fs::create_dir_all(cs.join("GoogleDrive-zeta@scuola.it")).unwrap();
        std::fs::create_dir_all(cs.join("GoogleDrive-anna@scuola.it")).unwrap();
        std::fs::create_dir_all(cs.join("Dropbox")).unwrap();
        std::fs::create_dir_all(cs.join("OneDrive-Scuola")).unwrap();
        std::fs::write(cs.join("GoogleDrive-file.txt"), b"x").unwrap();
        assert_eq!(
            mac_drive_roots(&cs, &d.join("assente")),
            vec![
                cs.join("GoogleDrive-anna@scuola.it"),
                cs.join("GoogleDrive-zeta@scuola.it")
            ]
        );
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn mac_nessuna_cartella() {
        let d = tmp("mac-nessuna");
        assert!(mac_drive_roots(&d.join("non-esiste"), &d.join("neppure")).is_empty());
        std::fs::create_dir_all(d.join("vuota")).unwrap();
        assert!(mac_drive_roots(&d.join("vuota"), &d.join("neppure")).is_empty());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn mac_volume_vecchio_e_biblioteca_trovata() {
        let d = tmp("mac-vol");
        let vol = d.join("GoogleDrive");
        std::fs::create_dir_all(vol.join("Il mio Drive").join("CAA").join("biblioteca")).unwrap();
        let cs = d.join("CloudStorage");
        std::fs::create_dir_all(
            cs.join("GoogleDrive-a@b.it")
                .join("Drive condivisi")
                .join("Scuola")
                .join("CAA")
                .join("biblioteca"),
        )
        .unwrap();
        let roots = mac_drive_roots(&cs, &vol);
        assert_eq!(roots, vec![cs.join("GoogleDrive-a@b.it"), vol.clone()]);
        let found = find_candidates(&roots, &SharedConfig::default());
        assert_eq!(found.len(), 2, "{found:?}");
        std::fs::remove_dir_all(&d).unwrap();
    }
}
