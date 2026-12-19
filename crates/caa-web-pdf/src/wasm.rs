//! Lo strato per JavaScript (`wasm-bindgen`): solo conversioni.

use wasm_bindgen::prelude::*;

/// Vedi [`crate::scrivi`]. Restituisce i byte del PDF.
#[wasm_bindgen]
pub fn scrivi(
    doc_json: &str,
    chiavi: Vec<u32>,
    offset: Vec<u32>,
    blob: Vec<u8>,
) -> Result<Vec<u8>, JsError> {
    crate::scrivi(doc_json, &chiavi, &offset, &blob).map_err(|e| JsError::new(&e))
}
