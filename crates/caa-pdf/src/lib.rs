//! Il PDF della stampa, scritto dal programma (usato su Mac, dove il motore di stampa di WebKit non ripete il piè di
//! pagina e perde altezza sulle pagine).
//!
//! Questa libreria **non impagina**: non sa cosa sia una parola o una frase. L'interfaccia misura il foglio a schermo
//! (che ha già gli a capo della stampa) e consegna, pagina per pagina, un elenco di cose da disegnare — immagini,
//! testi, riquadri, poligoni — con le coordinate in pixel (96 dpi). Qui si disegnano nel PDF e si aggiunge il piè di
//! pagina. Nessun I/O e nessuna rete: le immagini arrivano da una funzione passata dal chiamante.
//!
//! ## Contratto delle coordinate
//! - Unità: pixel CSS a 96 dpi (1 px = 0,75 pt).
//! - Origine: angolo in alto a sinistra dell'**area di stampa**, cioè la carta A4 meno i margini.
//! - Testo: `y` è la cima del riquadro del testo (quello che dà `Range.getClientRects()`), non la linea di base:
//!   la linea di base si ricava dalle misure del carattere ([`Carattere::ascesa`]).
//! - Altezza utile di una pagina per i contenuti: carta − 2 × margine − [`PIEDE_MM`] (come la regola `@page` di
//!   `ui/src/print/print.ts`, dove il margine in fondo è più alto di `FOOTER_MM`).

use std::collections::HashMap;
use std::fmt;
use std::sync::OnceLock;

use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point, Size, Transform};
use krilla::image::Image;
use krilla::num::NormalizedF32;
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::text::{Font, TextDirection};
use krilla::Document;
use serde::{Deserialize, Serialize};

#[cfg(test)]
mod tests;

/// Pixel → punti PDF.
pub const PX_A_PT: f32 = 0.75;
/// Millimetri → punti PDF.
pub const MM_A_PT: f32 = 72.0 / 25.4;
/// Spazio in più sotto i contenuti per il piè di pagina (mm): stesso valore di `FOOTER_MM` nell'interfaccia.
pub const PIEDE_MM: f32 = 9.0;
/// Limiti di un documento (un testo di scuola ha qualche pagina: questi servono solo a non farsi male con dati assurdi).
pub const MAX_PAGINE: usize = 1000;
pub const MAX_ELEMENTI: usize = 500_000;
pub const MAX_TESTO: usize = 10_000;
/// Corpo massimo di un testo, in px.
pub const MAX_CORPO: f32 = 1000.0;
/// Carta A4 in mm.
pub const A4_MM: (f32, f32) = (210.0, 297.0);
/// Corpo del testo del piè di pagina (pt) e colore (come la regola `@page` dell'interfaccia).
const PIEDE_PT: f32 = 7.5;
const PIEDE_COLORE: [u8; 3] = [0x66, 0x66, 0x66];
/// Distanza dalla cima del margine in fondo alla prima riga del piè (mm), come `padding-top: 2.5mm` della stampa.
const PIEDE_ARIA_MM: f32 = 2.5;
/// Interlinea del piè (rapporto sul corpo).
const PIEDE_INTERLINEA: f32 = 1.25;

const ATKINSON_400: &[u8] = include_bytes!("../fonts/AtkinsonHyperlegible-400.ttf");
const ATKINSON_700: &[u8] = include_bytes!("../fonts/AtkinsonHyperlegible-700.ttf");
const LEXEND_400: &[u8] = include_bytes!("../fonts/Lexend-400.ttf");
const LEXEND_700: &[u8] = include_bytes!("../fonts/Lexend-700.ttf");

/// Il carattere del foglio. «Di sistema» non si può incorporare in un PDF: il chiamante lo traduce in uno dei due.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Carattere {
    #[default]
    Atkinson,
    Lexend,
}

impl Carattere {
    fn dati(self, grassetto: bool) -> &'static [u8] {
        match (self, grassetto) {
            (Carattere::Atkinson, false) => ATKINSON_400,
            (Carattere::Atkinson, true) => ATKINSON_700,
            (Carattere::Lexend, false) => LEXEND_400,
            (Carattere::Lexend, true) => LEXEND_700,
        }
    }

    /// Dalla cima del riquadro del testo alla linea di base, in frazioni del corpo (`hhea.ascent` / unità per em:
    /// è quello che usa il browser per il riquadro del testo).
    pub fn ascesa(self) -> f32 {
        match self {
            Carattere::Atkinson => 0.95,
            Carattere::Lexend => 1.0,
        }
    }
}

/// Un documento da scrivere: le pagine, già impaginate, e le opzioni.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Documento {
    #[serde(default)]
    pub orizzontale: bool,
    /// Margine in mm (lo stesso della regola `@page`).
    pub margine_mm: f32,
    #[serde(default)]
    pub carattere: Carattere,
    /// Titolo del documento: dà il nome al file («Salva come PDF» in Anteprima lo propone). Facoltativo.
    #[serde(default)]
    pub titolo: String,
    pub pagine: Vec<Pagina>,
    /// Piè di pagina: righe di testo (centrate), con `{p}` al posto del numero di pagina e `{n}` del totale.
    /// L'ultima è di solito l'attribuzione ARASAAC, obbligatoria.
    #[serde(default)]
    pub piede: Vec<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Pagina {
    pub elementi: Vec<Elemento>,
}

/// Una cosa da disegnare. I colori sono «#rrggbb».
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
pub enum Elemento {
    /// Un pittogramma: `chiave` è l'identificativo che la funzione delle immagini sa risolvere.
    Immagine {
        chiave: u32,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
    },
    /// Testo su una riga. `corpo` in px.
    Testo {
        x: f32,
        y: f32,
        corpo: f32,
        #[serde(default)]
        grassetto: bool,
        #[serde(default = "nero")]
        colore: String,
        testo: String,
    },
    /// Rettangolo (con angoli arrotondati), con bordo e/o riempimento.
    Riquadro {
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        #[serde(default)]
        raggio: f32,
        /// Spessore del bordo in px (0 = nessun bordo).
        #[serde(default)]
        bordo: f32,
        #[serde(default = "nero")]
        colore_bordo: String,
        #[serde(default)]
        riempimento: Option<String>,
    },
    /// Poligono pieno (per le frecce dei segni di passato e futuro).
    Poligono {
        punti: Vec<[f32; 2]>,
        riempimento: String,
    },
}

fn nero() -> String {
    "#000000".to_string()
}

/// Cosa è andato storto.
#[derive(Debug)]
pub enum ErrorePdf {
    /// Documento senza pagine, margine assurdo, colore non valido.
    Documento(String),
    /// Errore della libreria che scrive il PDF.
    Scrittura(String),
}

impl fmt::Display for ErrorePdf {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ErrorePdf::Documento(m) => write!(f, "documento non valido: {m}"),
            ErrorePdf::Scrittura(m) => write!(f, "scrittura del PDF non riuscita: {m}"),
        }
    }
}

impl std::error::Error for ErrorePdf {}

/// Il PDF scritto, più le immagini che non si sono potute disegnare (chiave sconosciuta o file illeggibile).
#[derive(Debug)]
pub struct Uscita {
    pub pdf: Vec<u8>,
    pub immagini_mancanti: Vec<u32>,
}

/// Dimensioni della carta in punti, già girata se orizzontale.
pub fn carta_pt(orizzontale: bool) -> (f32, f32) {
    let (w, h) = A4_MM;
    let (w, h) = if orizzontale { (h, w) } else { (w, h) };
    (w * MM_A_PT, h * MM_A_PT)
}

fn colore(s: &str) -> Result<rgb::Color, ErrorePdf> {
    let h = s.strip_prefix('#').unwrap_or(s);
    let v = (h.len() == 6 && h.is_ascii())
        .then(|| u32::from_str_radix(h, 16).ok())
        .flatten()
        .ok_or_else(|| ErrorePdf::Documento(format!("colore non valido: {s}")))?;
    Ok(rgb::Color::new((v >> 16) as u8, (v >> 8) as u8, v as u8))
}

fn riempi(c: rgb::Color) -> Fill {
    Fill {
        paint: c.into(),
        opacity: NormalizedF32::ONE,
        rule: Default::default(),
    }
}

fn caratteri() -> &'static [[Option<Font>; 2]; 2] {
    static F: OnceLock<[[Option<Font>; 2]; 2]> = OnceLock::new();
    F.get_or_init(|| {
        let f = |d: &'static [u8]| Font::new(d.into(), 0);
        [
            [f(ATKINSON_400), f(ATKINSON_700)],
            [f(LEXEND_400), f(LEXEND_700)],
        ]
    })
}

fn font(c: Carattere, grassetto: bool) -> Result<Font, ErrorePdf> {
    caratteri()[c as usize][grassetto as usize]
        .clone()
        .ok_or_else(|| ErrorePdf::Scrittura("carattere incorporato illeggibile".into()))
}

/// Larghezza di un testo in punti (senza kerning: basta per andare a capo nel piè di pagina).
pub fn larghezza_pt(c: Carattere, grassetto: bool, corpo_pt: f32, testo: &str) -> f32 {
    let Ok(face) = ttf_parser::Face::parse(c.dati(grassetto), 0) else {
        return 0.0;
    };
    let upm = f32::from(face.units_per_em());
    testo
        .chars()
        .map(|ch| {
            face.glyph_index(ch)
                .and_then(|g| face.glyph_hor_advance(g))
                .map_or(0.0, |a| f32::from(a) / upm * corpo_pt)
        })
        .sum()
}

/// Sostituisce i caratteri che il carattere incorporato non ha (si vedrebbe il riquadro vuoto di «.notdef»).
fn disegnabile(c: Carattere, grassetto: bool, testo: &str) -> String {
    let Ok(face) = ttf_parser::Face::parse(c.dati(grassetto), 0) else {
        return testo.to_string();
    };
    testo
        .chars()
        .map(|ch| {
            if ch.is_whitespace() || face.glyph_index(ch).is_some() {
                ch
            } else {
                '?'
            }
        })
        .collect()
}

/// Va a capo per parole in modo che ogni riga stia in `max_pt`. Una parola più lunga resta intera.
pub fn a_capo(c: Carattere, corpo_pt: f32, max_pt: f32, testo: &str) -> Vec<String> {
    let mut righe: Vec<String> = Vec::new();
    let mut cur = String::new();
    for parola in testo.split_whitespace() {
        let prova = if cur.is_empty() {
            parola.to_string()
        } else {
            format!("{cur} {parola}")
        };
        if cur.is_empty() || larghezza_pt(c, false, corpo_pt, &prova) <= max_pt {
            cur = prova;
        } else {
            righe.push(std::mem::take(&mut cur));
            cur = parola.to_string();
        }
    }
    if !cur.is_empty() {
        righe.push(cur);
    }
    righe
}

fn rettangolo_arrotondato(x: f32, y: f32, w: f32, h: f32, r: f32) -> Option<krilla::geom::Path> {
    let r = r.min(w / 2.0).min(h / 2.0).max(0.0);
    let mut pb = PathBuilder::new();
    if r <= 0.0 {
        pb.move_to(x, y);
        pb.line_to(x + w, y);
        pb.line_to(x + w, y + h);
        pb.line_to(x, y + h);
        pb.close();
        return pb.finish();
    }
    let k = r * 0.552_284_8; // cerchio con curve di Bézier
    pb.move_to(x + r, y);
    pb.line_to(x + w - r, y);
    pb.cubic_to(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
    pb.line_to(x + w, y + h - r);
    pb.cubic_to(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
    pb.line_to(x + r, y + h);
    pb.cubic_to(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
    pb.line_to(x, y + r);
    pb.cubic_to(x, y + r - k, x + r - k, y, x + r, y);
    pb.close();
    pb.finish()
}

impl Documento {
    /// Controlla limiti e numeri prima di disegnare: coordinate finite, corpi sensati, quantità ragionevoli.
    pub fn controlla(&self) -> Result<(), ErrorePdf> {
        let err = |m: String| Err(ErrorePdf::Documento(m));
        if self.pagine.is_empty() {
            return err("nessuna pagina".into());
        }
        if self.pagine.len() > MAX_PAGINE {
            return err(format!(
                "troppe pagine ({} > {MAX_PAGINE})",
                self.pagine.len()
            ));
        }
        let totale: usize = self.pagine.iter().map(|p| p.elementi.len()).sum();
        if totale > MAX_ELEMENTI {
            return err(format!("troppi elementi ({totale} > {MAX_ELEMENTI})"));
        }
        let finiti = |v: &[f32]| v.iter().all(|n| n.is_finite());
        for e in self.pagine.iter().flat_map(|p| &p.elementi) {
            let ok = match e {
                Elemento::Immagine { x, y, w, h, .. } => finiti(&[*x, *y, *w, *h]),
                Elemento::Testo {
                    x, y, corpo, testo, ..
                } => {
                    if testo.len() > MAX_TESTO {
                        return err(format!("testo troppo lungo ({} byte)", testo.len()));
                    }
                    finiti(&[*x, *y, *corpo]) && *corpo > 0.0 && *corpo <= MAX_CORPO
                }
                Elemento::Riquadro {
                    x,
                    y,
                    w,
                    h,
                    raggio,
                    bordo,
                    ..
                } => finiti(&[*x, *y, *w, *h, *raggio, *bordo]),
                Elemento::Poligono { punti, .. } => punti.iter().all(|q| finiti(q)),
            };
            if !ok {
                return err("coordinate o dimensioni non valide".into());
            }
        }
        Ok(())
    }
}

/// Adatta un'immagine di `iw` × `ih` pixel a un riquadro (x, y, w, h) senza stirarla e centrandola, come
/// `background-size: contain` del foglio. Ritorna x, y, larghezza, altezza.
pub fn adatta(iw: u32, ih: u32, x: f32, y: f32, w: f32, h: f32) -> (f32, f32, f32, f32) {
    if iw == 0 || ih == 0 {
        return (x, y, w, h);
    }
    let scala = (w / iw as f32).min(h / ih as f32);
    let (nw, nh) = (iw as f32 * scala, ih as f32 * scala);
    (x + (w - nw) / 2.0, y + (h - nh) / 2.0, nw, nh)
}

/// Scrive il PDF. `immagine` dà i byte (WebP, PNG, JPEG o GIF) del pittogramma con quella chiave.
pub fn scrivi_pdf(
    doc: &Documento,
    immagine: &dyn Fn(u32) -> Option<Vec<u8>>,
) -> Result<Uscita, ErrorePdf> {
    doc.controlla()?;
    let (carta_w, carta_h) = carta_pt(doc.orizzontale);
    let margine = doc.margine_mm * MM_A_PT;
    if !(0.0..=carta_w.min(carta_h) / 3.0).contains(&margine) {
        return Err(ErrorePdf::Documento(format!(
            "margine non valido: {} mm",
            doc.margine_mm
        )));
    }
    // Si controlla tutto prima di disegnare: un errore a pagina iniziata lascerebbe la libreria dei PDF a metà.
    font(doc.carattere, false)?;
    font(doc.carattere, true)?;
    for e in doc.pagine.iter().flat_map(|p| &p.elementi) {
        match e {
            Elemento::Testo { colore: c, .. } => drop(colore(c)?),
            Elemento::Riquadro {
                colore_bordo,
                riempimento,
                ..
            } => {
                colore(colore_bordo)?;
                if let Some(c) = riempimento {
                    colore(c)?;
                }
            }
            Elemento::Poligono { riempimento, .. } => drop(colore(riempimento)?),
            Elemento::Immagine { .. } => {}
        }
    }
    let n = doc.pagine.len();
    let mut pdf = Document::new();
    let mut cache: HashMap<u32, Option<Image>> = HashMap::new();
    let mut mancanti: Vec<u32> = Vec::new();

    for (i, pagina) in doc.pagine.iter().enumerate() {
        let mut p = pdf.start_page_with(
            PageSettings::from_wh(carta_w, carta_h)
                .ok_or_else(|| ErrorePdf::Scrittura("dimensioni della pagina".into()))?,
        );
        let mut s = p.surface();
        // Tutto il contenuto: unità px, origine nell'area di stampa.
        s.push_transform(&Transform::from_row(
            PX_A_PT, 0.0, 0.0, PX_A_PT, margine, margine,
        ));
        for e in &pagina.elementi {
            match e {
                Elemento::Immagine { chiave, x, y, w, h } => {
                    let img = cache
                        .entry(*chiave)
                        .or_insert_with(|| {
                            immagine(*chiave).and_then(|b| {
                                Image::from_webp(b.clone().into(), true)
                                    .or_else(|_| Image::from_png(b.clone().into(), true))
                                    .or_else(|_| Image::from_jpeg(b.clone().into(), true))
                                    .ok()
                            })
                        })
                        .clone();
                    let (ix, iy, iw, ih) = match &img {
                        Some(i) => {
                            let (pw, ph) = i.size();
                            adatta(pw, ph, *x, *y, *w, *h)
                        }
                        None => (*x, *y, *w, *h),
                    };
                    match (img, Size::from_wh(iw, ih)) {
                        (Some(img), Some(size)) => {
                            s.push_transform(&Transform::from_translate(ix, iy));
                            s.draw_image(img, size);
                            s.pop();
                        }
                        _ => {
                            if !mancanti.contains(chiave) {
                                mancanti.push(*chiave);
                            }
                        }
                    }
                }
                Elemento::Testo {
                    x,
                    y,
                    corpo,
                    grassetto,
                    colore: c,
                    testo,
                } => {
                    if testo.trim().is_empty() {
                        continue;
                    }
                    let f = font(doc.carattere, *grassetto)?;
                    s.set_stroke(None);
                    s.set_fill(Some(riempi(colore(c)?)));
                    let base = y + corpo * doc.carattere.ascesa();
                    s.draw_text(
                        Point::from_xy(*x, base),
                        f,
                        *corpo,
                        &disegnabile(doc.carattere, *grassetto, testo),
                        false,
                        TextDirection::LeftToRight,
                    );
                }
                Elemento::Riquadro {
                    x,
                    y,
                    w,
                    h,
                    raggio,
                    bordo,
                    colore_bordo,
                    riempimento,
                } => {
                    // Il bordo CSS sta dentro il riquadro: il tracciato corre a metà spessore.
                    let m = bordo / 2.0;
                    let Some(path) =
                        rettangolo_arrotondato(x + m, y + m, w - bordo, h - bordo, raggio - m)
                    else {
                        continue;
                    };
                    s.set_fill(match riempimento {
                        Some(c) => Some(riempi(colore(c)?)),
                        None => None,
                    });
                    s.set_stroke(if *bordo > 0.0 {
                        Some(Stroke {
                            paint: colore(colore_bordo)?.into(),
                            width: *bordo,
                            ..Default::default()
                        })
                    } else {
                        None
                    });
                    s.draw_path(&path);
                }
                Elemento::Poligono { punti, riempimento } => {
                    let mut pb = PathBuilder::new();
                    for (k, q) in punti.iter().enumerate() {
                        if k == 0 {
                            pb.move_to(q[0], q[1]);
                        } else {
                            pb.line_to(q[0], q[1]);
                        }
                    }
                    pb.close();
                    if let Some(path) = pb.finish() {
                        s.set_stroke(None);
                        s.set_fill(Some(riempi(colore(riempimento)?)));
                        s.draw_path(&path);
                    }
                }
            }
        }
        s.pop();

        // Piè di pagina: nel margine in fondo (alto `margine + PIEDE_MM`), centrato, come `@bottom-center` della stampa.
        let larg_utile = carta_w - 2.0 * margine;
        let mut y = carta_h - margine - PIEDE_MM * MM_A_PT + PIEDE_ARIA_MM * MM_A_PT;
        s.set_stroke(None);
        s.set_fill(Some(riempi(rgb::Color::new(
            PIEDE_COLORE[0],
            PIEDE_COLORE[1],
            PIEDE_COLORE[2],
        ))));
        let f = font(doc.carattere, false)?;
        for riga in &doc.piede {
            let testo = riga
                .replace("{p}", &(i + 1).to_string())
                .replace("{n}", &n.to_string());
            for r in a_capo(doc.carattere, PIEDE_PT, larg_utile, &testo) {
                let w = larghezza_pt(doc.carattere, false, PIEDE_PT, &r);
                let x = margine + ((larg_utile - w) / 2.0).max(0.0);
                s.draw_text(
                    Point::from_xy(x, y + PIEDE_PT * doc.carattere.ascesa()),
                    f.clone(),
                    PIEDE_PT,
                    &disegnabile(doc.carattere, false, &r),
                    false,
                    TextDirection::LeftToRight,
                );
                y += PIEDE_PT * PIEDE_INTERLINEA;
            }
        }
        s.finish();
        p.finish();
    }
    let bytes = pdf
        .finish()
        .map_err(|e| ErrorePdf::Scrittura(format!("{e:?}")))?;
    Ok(Uscita {
        pdf: bytes,
        immagini_mancanti: mancanti,
    })
}
