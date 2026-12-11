use super::*;

fn nessuna_immagine(_: u32) -> Option<Vec<u8>> {
    None
}

/// Un PNG di un solo colore (il chiamante vero passa WebP; PNG e WebP passano dallo stesso punto).
fn png_pieno(lato: u32) -> Vec<u8> {
    let mut out = Vec::new();
    let mut enc = png::Encoder::new(&mut out, lato, lato);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut w = enc.write_header().unwrap();
    w.write_image_data(&vec![200u8; (lato * lato * 4) as usize])
        .unwrap();
    w.finish().unwrap();
    out
}

fn testo(x: f32, y: f32, t: &str) -> Elemento {
    Elemento::Testo {
        x,
        y,
        corpo: 20.0,
        grassetto: false,
        colore: "#1c1c1c".into(),
        testo: t.into(),
    }
}

fn doc(pagine: usize) -> Documento {
    Documento {
        orizzontale: false,
        margine_mm: 15.0,
        carattere: Carattere::Atkinson,
        titolo: String::new(),
        pagine: (0..pagine)
            .map(|i| Pagina {
                elementi: vec![testo(0.0, 0.0, &format!("Pagina numero {}", i + 1))],
            })
            .collect(),
        piede: vec![
            "Pag. {p} di {n}".into(),
            "Pittogrammi: Sergio Palao per ARASAAC (arasaac.org).".into(),
        ],
    }
}

fn pagine_e_testo(pdf: &[u8]) -> Vec<String> {
    let d = lopdf::Document::load_mem(pdf).expect("PDF leggibile");
    let numeri: Vec<u32> = d.get_pages().keys().copied().collect();
    numeri
        .iter()
        .map(|n| d.extract_text(&[*n]).unwrap_or_default())
        .collect()
}

#[test]
fn pdf_valido_con_il_numero_giusto_di_pagine() {
    let u = scrivi_pdf(&doc(3), &nessuna_immagine).unwrap();
    assert!(u.pdf.starts_with(b"%PDF-"));
    assert_eq!(pagine_e_testo(&u.pdf).len(), 3);
}

#[test]
fn a4_verticale_e_orizzontale() {
    let box_pagina = |pdf: &[u8]| {
        let d = lopdf::Document::load_mem(pdf).unwrap();
        let id = *d.get_pages().values().next().unwrap();
        let mb = d
            .get_dictionary(id)
            .unwrap()
            .get(b"MediaBox")
            .unwrap()
            .as_array()
            .unwrap()
            .clone();
        let n: Vec<f32> = mb.iter().map(|o| o.as_float().unwrap()).collect();
        (n[2] - n[0], n[3] - n[1])
    };
    let v = box_pagina(&scrivi_pdf(&doc(1), &nessuna_immagine).unwrap().pdf);
    assert!(
        (v.0 - 595.28).abs() < 0.1 && (v.1 - 841.89).abs() < 0.1,
        "{v:?}"
    );
    let mut d = doc(1);
    d.orizzontale = true;
    let o = box_pagina(&scrivi_pdf(&d, &nessuna_immagine).unwrap().pdf);
    assert!(
        (o.0 - 841.89).abs() < 0.1 && (o.1 - 595.28).abs() < 0.1,
        "{o:?}"
    );
}

#[test]
fn il_pie_sta_su_ogni_pagina_con_numero_e_totale() {
    let u = scrivi_pdf(&doc(3), &nessuna_immagine).unwrap();
    let pagine = pagine_e_testo(&u.pdf);
    for (i, t) in pagine.iter().enumerate() {
        assert!(
            t.contains(&format!("Pag. {} di 3", i + 1)),
            "pagina {}: {t:?}",
            i + 1
        );
        assert!(
            t.contains("ARASAAC"),
            "attribuzione mancante in pagina {}: {t:?}",
            i + 1
        );
    }
}

#[test]
fn lettere_accentate_e_apostrofi_arrivano_nel_pdf() {
    let mut d = doc(1);
    d.pagine[0].elementi = vec![testo(0.0, 0.0, "è già più, perché città – l’acqua")];
    let t = pagine_e_testo(&scrivi_pdf(&d, &nessuna_immagine).unwrap().pdf).join("");
    for parte in ["è", "già", "più", "perché", "città", "l’acqua"] {
        assert!(t.contains(parte), "manca «{parte}» in {t:?}");
    }
}

#[test]
fn un_carattere_che_il_font_non_ha_non_blocca_la_stampa() {
    let mut d = doc(1);
    d.pagine[0].elementi = vec![testo(0.0, 0.0, "ciao 😀 mondo")];
    let t = pagine_e_testo(&scrivi_pdf(&d, &nessuna_immagine).unwrap().pdf).join("");
    assert!(t.contains("ciao") && t.contains("mondo"));
}

#[test]
fn le_righe_lunghe_del_pie_vanno_a_capo_senza_perdere_parole() {
    // Margine massimo consentito dall'interfaccia (40 mm), pagina verticale: titolo, autore e pagina lunghi non stanno
    // in una riga (l'attribuzione da sola ci sta per due punti: 366 pt su 368).
    let attr = "Il giro del mondo in ottanta giorni, adattamento semplificato per la classe terza · Maestra Maria Rossi · pag. 12 · Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA.";
    let larg = 210.0 * MM_A_PT - 2.0 * 40.0 * MM_A_PT;
    assert!(larghezza_pt(Carattere::Atkinson, false, 7.5, attr) > larg);
    let righe = a_capo(Carattere::Atkinson, 7.5, larg, attr);
    assert!(righe.len() >= 2);
    for r in &righe {
        assert!(
            larghezza_pt(Carattere::Atkinson, false, 7.5, r) <= larg,
            "riga troppo larga: {r}"
        );
    }
    assert_eq!(righe.join(" "), attr, "a capo senza perdere parole");
    // E il PDF contiene tutta l'attribuzione.
    let mut d = doc(1);
    d.margine_mm = 40.0;
    d.piede = vec![attr.into()];
    let t = pagine_e_testo(&scrivi_pdf(&d, &nessuna_immagine).unwrap().pdf).join(" ");
    assert!(
        t.contains("BY-NC-SA") && t.contains("Sergio Palao") && t.contains("Maestra Maria Rossi"),
        "{t:?}"
    );
}

#[test]
fn immagini_riquadri_e_poligoni_si_disegnano_e_le_immagini_mancanti_si_segnalano() {
    let mut d = doc(1);
    d.pagine[0].elementi = vec![
        Elemento::Immagine {
            chiave: 7,
            x: 10.0,
            y: 10.0,
            w: 68.0,
            h: 68.0,
        },
        Elemento::Immagine {
            chiave: 7,
            x: 100.0,
            y: 10.0,
            w: 68.0,
            h: 68.0,
        }, // la stessa: una sola volta nel file
        Elemento::Immagine {
            chiave: 99,
            x: 200.0,
            y: 10.0,
            w: 68.0,
            h: 68.0,
        }, // sconosciuta
        Elemento::Riquadro {
            x: 10.0,
            y: 10.0,
            w: 68.0,
            h: 68.0,
            raggio: 6.0,
            bordo: 1.5,
            colore_bordo: "#1c1c1c".into(),
            riempimento: None,
        },
        Elemento::Riquadro {
            x: 300.0,
            y: 10.0,
            w: 20.0,
            h: 14.0,
            raggio: 7.0,
            bordo: 0.0,
            colore_bordo: "#000000".into(),
            riempimento: Some("#1f3a6b".into()),
        },
        Elemento::Poligono {
            punti: vec![[330.0, 10.0], [340.0, 17.0], [330.0, 24.0]],
            riempimento: "#ffffff".into(),
        },
    ];
    let png = png_pieno(8);
    let u = scrivi_pdf(&d, &|k| (k == 7).then(|| png.clone())).unwrap();
    assert_eq!(u.immagini_mancanti, vec![99]);
    let doc = lopdf::Document::load_mem(&u.pdf).unwrap();
    let n_img = doc
        .objects
        .values()
        .filter(|o| {
            o.as_stream().is_ok_and(|s| {
                s.dict
                    .get(b"Subtype")
                    .is_ok_and(|t| t.as_name().is_ok_and(|n| n == b"Image"))
            })
        })
        .count();
    assert!(n_img >= 1, "nessuna immagine nel PDF");
}

#[test]
fn documenti_non_validi_danno_errore_e_non_un_pdf_rotto() {
    let mut d = doc(1);
    d.pagine.clear();
    assert!(matches!(
        scrivi_pdf(&d, &nessuna_immagine),
        Err(ErrorePdf::Documento(_))
    ));
    let mut d = doc(1);
    d.margine_mm = 400.0;
    assert!(matches!(
        scrivi_pdf(&d, &nessuna_immagine),
        Err(ErrorePdf::Documento(_))
    ));
    let mut d = doc(1);
    d.pagine[0].elementi = vec![Elemento::Testo {
        x: 0.0,
        y: 0.0,
        corpo: 20.0,
        grassetto: false,
        colore: "rosso".into(),
        testo: "x".into(),
    }];
    assert!(matches!(
        scrivi_pdf(&d, &nessuna_immagine),
        Err(ErrorePdf::Documento(_))
    ));
}

#[test]
fn il_documento_arriva_dall_interfaccia_come_json() {
    let json = r##"{
        "orizzontale": true, "margine_mm": 15, "carattere": "lexend",
        "piede": ["pag. {p}"],
        "pagine": [{"elementi": [
            {"tipo": "testo", "x": 0, "y": 0, "corpo": 20, "testo": "Ciao"},
            {"tipo": "immagine", "chiave": 3, "x": 0, "y": 30, "w": 68, "h": 68},
            {"tipo": "riquadro", "x": 0, "y": 30, "w": 68, "h": 68, "raggio": 6, "bordo": 1.5},
            {"tipo": "poligono", "punti": [[0,0],[10,5],[0,10]], "riempimento": "#1f3a6b"}
        ]}]
    }"##;
    let d: Documento = serde_json::from_str(json).unwrap();
    assert!(d.orizzontale && d.carattere == Carattere::Lexend && d.pagine[0].elementi.len() == 4);
    scrivi_pdf(&d, &nessuna_immagine).unwrap();
}

#[test]
fn grassetto_e_i_due_caratteri_si_incorporano() {
    for c in [Carattere::Atkinson, Carattere::Lexend] {
        let mut d = doc(1);
        d.carattere = c;
        d.pagine[0].elementi = vec![
            testo(0.0, 0.0, "Normale"),
            Elemento::Testo {
                x: 0.0,
                y: 30.0,
                corpo: 24.0,
                grassetto: true,
                colore: "#000000".into(),
                testo: "Grassetto".into(),
            },
        ];
        let t = pagine_e_testo(&scrivi_pdf(&d, &nessuna_immagine).unwrap().pdf).join("");
        assert!(
            t.contains("Normale") && t.contains("Grassetto"),
            "{c:?}: {t:?}"
        );
    }
}

#[test]
fn i_limiti_proteggono_da_documenti_assurdi() {
    let con = |e: Elemento| {
        let mut d = doc(1);
        d.pagine[0].elementi = vec![e];
        scrivi_pdf(&d, &nessuna_immagine)
    };
    // Numeri che non sono numeri, o fuori misura.
    for x in [f32::NAN, f32::INFINITY] {
        assert!(
            matches!(con(testo(x, 0.0, "a")), Err(ErrorePdf::Documento(_))),
            "x={x}"
        );
    }
    let corpo = |c: f32| Elemento::Testo {
        x: 0.0,
        y: 0.0,
        corpo: c,
        grassetto: false,
        colore: "#000000".into(),
        testo: "a".into(),
    };
    assert!(matches!(con(corpo(0.0)), Err(ErrorePdf::Documento(_))));
    assert!(matches!(con(corpo(5000.0)), Err(ErrorePdf::Documento(_))));
    assert!(matches!(
        con(Elemento::Immagine {
            chiave: 1,
            x: 0.0,
            y: 0.0,
            w: f32::NAN,
            h: 1.0
        }),
        Err(ErrorePdf::Documento(_))
    ));
    // Troppe pagine, troppi elementi, testo enorme.
    let mut d = doc(1);
    d.pagine = (0..=MAX_PAGINE).map(|_| Pagina::default()).collect();
    assert!(matches!(
        scrivi_pdf(&d, &nessuna_immagine),
        Err(ErrorePdf::Documento(_))
    ));
    let mut d = doc(1);
    d.pagine[0].elementi = vec![testo(0.0, 0.0, &"a".repeat(MAX_TESTO + 1))];
    assert!(matches!(
        scrivi_pdf(&d, &nessuna_immagine),
        Err(ErrorePdf::Documento(_))
    ));
    // Un documento normale passa.
    assert!(scrivi_pdf(&doc(2), &nessuna_immagine).is_ok());
}

#[test]
fn le_immagini_si_adattano_al_riquadro_senza_stirarsi() {
    // Quadrata in un riquadro quadrato: identica.
    assert_eq!(
        adatta(500, 500, 10.0, 20.0, 68.0, 68.0),
        (10.0, 20.0, 68.0, 68.0)
    );
    // Larga il doppio: occupa tutta la larghezza, metà altezza, centrata in verticale (come `background-size: contain`).
    assert_eq!(
        adatta(200, 100, 0.0, 0.0, 68.0, 68.0),
        (0.0, 17.0, 68.0, 34.0)
    );
    // Alta il doppio: centrata in orizzontale.
    assert_eq!(
        adatta(100, 200, 0.0, 0.0, 68.0, 68.0),
        (17.0, 0.0, 34.0, 68.0)
    );
    // Dimensioni zero: si lascia il riquadro com'è invece di dividere per zero.
    assert_eq!(adatta(0, 0, 1.0, 2.0, 3.0, 4.0), (1.0, 2.0, 3.0, 4.0));
}
