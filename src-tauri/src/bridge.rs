//! Il collegamento fra l'interfaccia e il motore sta ora nel pacchetto `caa-bridge`, condiviso con la versione web
//! (`caa-web`): qui resta solo il nome, così il resto dell'app non cambia.
pub use caa_bridge::*;
