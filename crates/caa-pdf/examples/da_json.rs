//! Scrive un PDF da un documento JSON (quello che raccoglie l'interfaccia) per guardarlo a occhio.
//! Uso: cargo run -p caa-pdf --example da_json -- <documento.json> <cartella con i .webp> <uscita.pdf>
//! Le chiavi dei pittogrammi nelle prove automatiche sono finte: si usano i .webp della cartella a rotazione.
use caa_pdf::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let doc: Documento =
        serde_json::from_slice(&std::fs::read(&a[1]).expect("json")).expect("documento");
    let dir = &a[2];
    let mut ids: Vec<std::path::PathBuf> = std::fs::read_dir(dir)
        .unwrap()
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "webp"))
        .collect();
    ids.sort();
    let u = scrivi_pdf(&doc, &|k| std::fs::read(&ids[k as usize % ids.len()]).ok()).unwrap();
    eprintln!(
        "pagine: {}, mancanti: {:?}, {} byte",
        doc.pagine.len(),
        u.immagini_mancanti,
        u.pdf.len()
    );
    std::fs::write(&a[3], u.pdf).unwrap();
}
