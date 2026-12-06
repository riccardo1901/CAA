//! Stampa su Mac, parte del file: scrive il PDF fatto da `caa-pdf` in una cartella temporanea e lo apre in Anteprima.
//! Da lì si stampa (⌘P) o si salva. Niente di Tauri qui dentro, così si prova anche dove l'app non si compila.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use caa_pdf::Documento;

/// Dopo quanto le stampe vecchie si cancellano dalla cartella temporanea.
const ETA_MASSIMA: Duration = Duration::from_secs(24 * 3600);
const NOME_CARTELLA: &str = "editor-caa-stampe";

/// Dove si scrivono i PDF: una cartella temporanea del sistema, solo dell'utente.
pub fn cartella_temporanea() -> PathBuf {
    std::env::temp_dir().join(NOME_CARTELLA)
}

/// Un nome di file sicuro dal titolo: lettere, cifre, spazio, trattino e sottolineatura; al massimo 60 caratteri.
pub fn nome_file(titolo: &str) -> String {
    let pulito: String = titolo
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, ' ' | '-' | '_') {
                c
            } else {
                ' '
            }
        })
        .collect();
    let pulito = pulito.split_whitespace().collect::<Vec<_>>().join(" ");
    let pulito: String = pulito.chars().take(60).collect();
    let pulito = pulito.trim().to_string();
    format!(
        "{}.pdf",
        if pulito.is_empty() {
            "Editor CAA"
        } else {
            &pulito
        }
    )
}

/// Cancella le stampe vecchie (sottocartelle più vecchie di `max_eta`). Gli errori si ignorano: è solo pulizia.
pub fn pulisci_vecchie(dir: &Path, max_eta: Duration) {
    let Ok(voci) = std::fs::read_dir(dir) else {
        return;
    };
    for v in voci.flatten() {
        let vecchia = v
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| SystemTime::now().duration_since(t).ok())
            .is_some_and(|e| e > max_eta);
        if vecchia && v.path().is_dir() {
            let _ = std::fs::remove_dir_all(v.path());
        }
    }
}

/// Scrive il PDF in `dir/stampa-<istante>-<processo>/<titolo>.pdf` (ogni stampa nella sua cartella: il nome del file resta
/// pulito e due stampe non si pestano). Ritorna il percorso e le immagini che non si sono potute disegnare.
pub fn scrivi_file(
    dir: &Path,
    doc: &Documento,
    immagine: &dyn Fn(u32) -> Option<Vec<u8>>,
) -> Result<(PathBuf, Vec<u32>), String> {
    let uscita = caa_pdf::scrivi_pdf(doc, immagine).map_err(|e| e.to_string())?;
    pulisci_vecchie(dir, ETA_MASSIMA);
    let istante = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let sotto = dir.join(format!("stampa-{istante}-{}", std::process::id()));
    std::fs::create_dir_all(&sotto).map_err(|e| format!("cartella temporanea: {e}"))?;
    let file = sotto.join(nome_file(&doc.titolo));
    std::fs::write(&file, &uscita.pdf).map_err(|e| format!("scrittura del PDF: {e}"))?;
    Ok((file, uscita.immagini_mancanti))
}

/// Apre il PDF con il programma predefinito (Anteprima). Solo su Mac: altrove l'interfaccia non usa questo percorso.
pub fn apri(file: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let stato = std::process::Command::new("open")
            .arg(file)
            .status()
            .map_err(|e| format!("apertura del PDF: {e}"))?;
        if stato.success() {
            Ok(())
        } else {
            Err(format!("«open» ha risposto con {stato}"))
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = file;
        Err("l'apertura del PDF è prevista solo su Mac".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use caa_pdf::{Carattere, Elemento, Pagina};

    fn documento(titolo: &str) -> Documento {
        Documento {
            orizzontale: false,
            margine_mm: 15.0,
            carattere: Carattere::Atkinson,
            titolo: titolo.into(),
            pagine: vec![Pagina {
                elementi: vec![Elemento::Testo {
                    x: 0.0,
                    y: 0.0,
                    corpo: 20.0,
                    grassetto: false,
                    colore: "#000000".into(),
                    testo: "Ciao è già".into(),
                }],
            }],
            piede: vec!["Pittogrammi: ARASAAC".into()],
        }
    }

    fn cartella_di_prova(nome: &str) -> PathBuf {
        let d =
            std::env::temp_dir().join(format!("caa-stampa-prova-{nome}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn il_nome_del_file_viene_dal_titolo_e_non_esce_dalla_cartella() {
        assert_eq!(nome_file("Il sale e l'acqua"), "Il sale e l acqua.pdf");
        assert_eq!(nome_file("è già più"), "è già più.pdf");
        assert_eq!(nome_file(""), "Editor CAA.pdf");
        assert_eq!(nome_file("  ///  "), "Editor CAA.pdf");
        let n = nome_file("../../etc/passwd");
        assert!(!n.contains('/') && !n.contains(".."), "{n}");
        assert!(nome_file(&"a".repeat(500)).chars().count() <= 64);
    }

    #[test]
    fn scrive_il_pdf_in_una_sottocartella_con_il_nome_giusto() {
        let dir = cartella_di_prova("scrive");
        let (file, mancanti) = scrivi_file(&dir, &documento("Prova"), &|_| None).unwrap();
        assert!(mancanti.is_empty());
        assert_eq!(file.file_name().unwrap(), "Prova.pdf");
        assert!(file.starts_with(&dir));
        let byte = std::fs::read(&file).unwrap();
        assert!(byte.starts_with(b"%PDF-"));
        // Due stampe una dopo l'altra non si pestano.
        std::thread::sleep(Duration::from_millis(3));
        let (file2, _) = scrivi_file(&dir, &documento("Prova"), &|_| None).unwrap();
        assert_ne!(file, file2);
        assert!(file.exists() && file2.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn un_documento_non_valido_non_lascia_file() {
        let dir = cartella_di_prova("errore");
        let mut d = documento("X");
        d.pagine.clear();
        let e = scrivi_file(&dir, &d, &|_| None).unwrap_err();
        assert!(e.contains("nessuna pagina"), "{e}");
        assert!(
            !dir.exists(),
            "nessuna cartella creata per un documento sbagliato"
        );
    }

    #[test]
    fn pulisce_solo_le_cartelle_vecchie() {
        let dir = cartella_di_prova("pulizia");
        std::fs::create_dir_all(dir.join("vecchia")).unwrap();
        std::fs::create_dir_all(dir.join("nuova")).unwrap();
        std::fs::write(dir.join("file-sparso.txt"), "x").unwrap();
        // Con un limite di zero tutto ciò che è una cartella è «vecchio»; i file sparsi si lasciano stare.
        std::thread::sleep(Duration::from_millis(5));
        pulisci_vecchie(&dir, Duration::from_millis(1));
        assert!(!dir.join("vecchia").exists() && !dir.join("nuova").exists());
        assert!(dir.join("file-sparso.txt").exists());
        // Con un limite largo non si tocca niente.
        std::fs::create_dir_all(dir.join("recente")).unwrap();
        pulisci_vecchie(&dir, Duration::from_secs(3600));
        assert!(dir.join("recente").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn fuori_dal_mac_l_apertura_dice_chiaramente_che_non_c_e() {
        assert!(apri(Path::new("/x.pdf"))
            .unwrap_err()
            .contains("solo su Mac"));
    }
}
