//! `caa-web-pdf`: scrive il PDF della stampa nel browser. Come `caa-web`: la logica è Rust puro (`scrivi`), lo strato
//! `wasm-bindgen` (`wasm`) la espone a JavaScript. Il modulo si carica solo quando si stampa (pesa più del motore).

use std::collections::HashMap;

#[cfg(target_arch = "wasm32")]
mod wasm;

/// Scrive il PDF. `doc_json` è un `caa_pdf::Documento` in JSON (pagine già impaginate dall'interfaccia, piè di pagina con
/// l'attribuzione ARASAAC); le immagini arrivano in un unico blocco: `chiavi[i]` è la chiave dell'immagine `i`, che occupa
/// `blob[offset[i]..offset[i+1]]` (quindi `offset` ha una voce in più di `chiavi`).
pub fn scrivi(
    doc_json: &str,
    chiavi: &[u32],
    offset: &[u32],
    blob: &[u8],
) -> Result<Vec<u8>, String> {
    let doc: caa_pdf::Documento =
        serde_json::from_str(doc_json).map_err(|e| format!("documento non valido: {e}"))?;
    if offset.len() != chiavi.len() + 1 {
        return Err("elenco delle immagini non valido".into());
    }
    let mut immagini: HashMap<u32, &[u8]> = HashMap::new();
    for (i, k) in chiavi.iter().enumerate() {
        let (a, b) = (offset[i] as usize, offset[i + 1] as usize);
        if a > b || b > blob.len() {
            return Err("immagine fuori dai limiti".into());
        }
        immagini.insert(*k, &blob[a..b]);
    }
    let uscita = caa_pdf::scrivi_pdf(&doc, &|k| immagini.get(&k).map(|b| b.to_vec()))
        .map_err(|e| format!("{e}"))?;
    Ok(uscita.pdf)
}

#[cfg(test)]
mod tests {
    use super::*;

    const DOC: &str = r##"{"orizzontale":false,"margine_mm":15,"carattere":"atkinson","titolo":"Prova",
        "pagine":[{"elementi":[{"tipo":"testo","x":10,"y":10,"corpo":20,"grassetto":false,"colore":"#000000","testo":"Perché è già così"}]}],
        "piede":["Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA."]}"##;

    #[test]
    fn scrive_un_pdf_valido() {
        let pdf = scrivi(DOC, &[], &[0], &[]).unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
        assert!(pdf.windows(5).any(|w| w == b"%%EOF"));
    }

    #[test]
    fn errori_chiari() {
        assert!(scrivi("{", &[], &[0], &[])
            .unwrap_err()
            .contains("documento non valido"));
        assert!(scrivi(DOC, &[1], &[0], &[])
            .unwrap_err()
            .contains("non valido"));
        assert!(scrivi(DOC, &[1], &[0, 9], &[1, 2])
            .unwrap_err()
            .contains("fuori dai limiti"));
        assert!(scrivi(DOC, &[1], &[5, 2], &[0; 8])
            .unwrap_err()
            .contains("fuori dai limiti"));
        let vuoto = r#"{"margine_mm":15,"pagine":[]}"#;
        assert!(scrivi(vuoto, &[], &[0], &[]).is_err());
    }

    #[test]
    fn immagine_illeggibile_non_ferma_il_pdf() {
        let doc = DOC.replace(
            r#""elementi":["#,
            r#""elementi":[{"tipo":"immagine","chiave":7,"x":0,"y":0,"w":50,"h":50},"#,
        );
        // L'immagine 7 ha byte che non sono un'immagine: il PDF si scrive lo stesso (immagine mancante).
        let pdf = scrivi(&doc, &[7], &[0, 4], &[1, 2, 3, 4]).unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
    }
}
