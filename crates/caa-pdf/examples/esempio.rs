//! Scrive un PDF di prova con pittogrammi veri (quelli di prova del lessico) per guardarlo a occhio.
//! Uso: cargo run -p caa-pdf --example esempio -- <cartella con i .webp> <uscita.pdf> [orizzontale] [bordo] [sopra]
use caa_pdf::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let dir = a.get(1).expect("cartella immagini");
    let out = a.get(2).expect("uscita");
    let orizz = a.iter().any(|x| x == "orizzontale");
    let bordo = a.iter().any(|x| x == "bordo");
    let sopra = a.iter().any(|x| x == "sopra");
    let mut ids: Vec<u32> = std::fs::read_dir(dir)
        .unwrap()
        .filter_map(|e| e.ok()?.path().file_stem()?.to_str()?.parse().ok())
        .collect();
    ids.sort();
    let parole = [
        "Metti",
        "il",
        "sale",
        "nell'acqua",
        "e",
        "poi",
        "mescola",
        "con",
        "calma",
        "perché",
        "è",
        "già",
        "più",
        "caldo",
    ];
    let (sym, txt) = (68.0_f32, 20.0_f32);
    let larghezza = if orizz { 1123.0 - 114.0 } else { 794.0 - 114.0 };
    let mut pagine = Vec::new();
    for pag in 0..3 {
        let mut el = vec![Elemento::Testo {
            x: 0.0,
            y: 0.0,
            corpo: 32.0,
            grassetto: true,
            colore: "#1c1c1c".into(),
            testo: format!("Pagina di prova {}", pag + 1),
        }];
        let (mut x, mut y) = (0.0_f32, 60.0_f32);
        for (k, p) in parole.iter().cycle().take(60).enumerate() {
            let w = caa_pdf::larghezza_pt(Carattere::Atkinson, false, txt * 0.75, p) / 0.75;
            let cella = w.max(sym) + 8.0;
            if x + cella > larghezza {
                x = 0.0;
                y += sym + txt * 1.25 + 14.0;
            }
            let cx = x + cella / 2.0;
            let (ys, yt) = if sopra {
                (y + txt * 1.25 + 4.0, y)
            } else {
                (y, y + sym + 4.0)
            };
            el.push(Elemento::Immagine {
                chiave: ids[k % ids.len()],
                x: cx - sym / 2.0,
                y: ys,
                w: sym,
                h: sym,
            });
            if bordo {
                el.push(Elemento::Riquadro {
                    x: cx - sym / 2.0,
                    y: ys,
                    w: sym,
                    h: sym,
                    raggio: 6.0,
                    bordo: 1.5,
                    colore_bordo: "#1c1c1c".into(),
                    riempimento: None,
                });
            }
            if k % 7 == 3 {
                el.push(Elemento::Riquadro {
                    x: cx + sym / 2.0 - 20.0,
                    y: ys,
                    w: 20.0,
                    h: 20.0,
                    raggio: 10.0,
                    bordo: 0.0,
                    colore_bordo: "#000000".into(),
                    riempimento: Some("#1f3a6b".into()),
                });
                el.push(Elemento::Poligono {
                    punti: vec![
                        [cx + sym / 2.0 - 14.0, ys + 5.0],
                        [cx + sym / 2.0 - 5.0, ys + 10.0],
                        [cx + sym / 2.0 - 14.0, ys + 15.0],
                    ],
                    riempimento: "#ffffff".into(),
                });
            }
            el.push(Elemento::Testo {
                x: cx - w / 2.0,
                y: yt,
                corpo: txt,
                grassetto: false,
                colore: "#000000".into(),
                testo: p.to_string(),
            });
            x += cella;
        }
        pagine.push(Pagina { elementi: el });
    }
    let doc = Documento {
        orizzontale: orizz,
        margine_mm: 15.0,
        carattere: Carattere::Atkinson,
        titolo: String::new(),
        pagine,
        piede: vec!["Ricette semplici · Maestra Maria Rossi · pag. {p} di {n}".into(), "Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA.".into()],
    };
    let u = scrivi_pdf(&doc, &|k| std::fs::read(format!("{dir}/{k}.webp")).ok()).unwrap();
    eprintln!("mancanti: {:?}, {} byte", u.immagini_mancanti, u.pdf.len());
    std::fs::write(out, u.pdf).unwrap();
}
