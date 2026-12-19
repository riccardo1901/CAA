// Il collegamento con l'app desktop (Tauri): i comandi di `src-tauri/src/main.rs`. Caricato solo dentro l'app (import
// dinamico): il pacchetto della versione web non lo contiene.
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type {
  CandidateDto, CorrectionReq, CorrectionsInfo, CustomSymbol, DocEntry, DocList, EngineClient, EngineInfo, LibScan, LibStatus,
  MemoryEntry, OpenedDoc, PublishOutcome, SharedList, SharedSymbol, TokenDto, VersionInfo,
} from "./client";

export function tauriClient(): EngineClient {
  return {
    symbolize: (paras, policy, locks) => invoke<TokenDto[][]>("symbolize", { paras, policy, locks }),
    alternatives: (para, policy, locks, s, e) => invoke<CandidateDto[]>("alternatives", { para, policy, locks, s, e }),
    search: (query) => invoke<CandidateDto[]>("search_pictos", { query }),
    docs: {
      list: () => invoke<DocList>("doc_list"),
      save: (payload) => invoke<DocEntry>("doc_save", { payload }),
      open: (file) => invoke<OpenedDoc>("doc_open", { file }),
      remove: (file) => invoke<void>("doc_delete", { file }),
    },
    library: {
      status: () => invoke<LibStatus>("library_status"),
      find: () => invoke<Array<{ path: string; drive: string }>>("library_find"),
      setFolder: (path, create) => invoke<LibStatus>("library_set_folder", { path, create }),
      scan: () => invoke<LibScan>("library_scan"),
      adapt: (file) => invoke<DocEntry>("library_adapt", { file }),
      publish: (file, meta) => invoke<PublishOutcome>("library_publish", { file, meta }),
      update: (file) => invoke<PublishOutcome>("library_update", { file }),
      retire: (file) => invoke<void>("library_retire", { file }),
      open: (file) => invoke<OpenedDoc>("library_open", { file }),
      version: () => invoke<VersionInfo | null>("library_version"),
    },
    settings: {
      getName: () => invoke<string>("settings_get"),
      setName: (name) => invoke<string>("settings_set_name", { name }),
    },
    listCustom: () => invoke<CustomSymbol[]>("list_custom_symbols"),
    deleteCustom: (uuid) => invoke<void>("custom_symbol_delete", { uuid }),
    corrections: {
      log: (entry) => invoke<void>("correction_log", { entry }),
      info: () => invoke<CorrectionsInfo>("corrections_info"),
      preview: () => invoke<string[]>("corrections_preview"),
      setEnabled: (on) => invoke<void>("corrections_set_enabled", { on }),
      send: () => invoke<number>("corrections_send"),
      discard: () => invoke<void>("corrections_discard"),
    },
    shared: {
      share: (uuid) => invoke<SharedSymbol>("shared_symbol_share", { uuid }),
      list: () => invoke<SharedList>("shared_symbols"),
      take: (uuid) => invoke<CustomSymbol>("shared_symbol_import", { uuid }),
      retire: (uuid) => invoke<void>("shared_symbol_retire", { uuid }),
    },
    memory: {
      list: () => invoke<MemoryEntry[]>("memory_list"),
      add: (entry) => invoke<void>("memory_add", { entry }),
      forget: (entry) => invoke<void>("memory_forget", { entry }),
      clear: () => invoke<void>("memory_clear"),
    },
    importCustom: async (image, label) =>
      invoke<CustomSymbol>("save_custom_symbol", new Uint8Array(await image.arrayBuffer()), {
        headers: { "x-label": encodeURIComponent(label) },
      }),
    url: (picto) => convertFileSrc(String(picto), "picto"),
  };
}

export function engineInfo(): Promise<EngineInfo> {
  return invoke<EngineInfo>("engine_info");
}

/** Dentro l'app: chiusura della finestra e stampa, i comandi che non riguardano il motore. */
export const finestra = {
  closeAck: (): Promise<void> => invoke<void>("close_ack"),
  exitApp: (): Promise<void> => invoke<void>("exit_app"),
  /** L'app chiede di chiudere la finestra (salva prima di uscire). */
  async onCloseRequest(handler: () => Promise<void>): Promise<void> {
    const { listen } = await import("@tauri-apps/api/event");
    await listen("caa-close-request", () => void handler());
  },
  stampaPdf: (doc: unknown): Promise<void> => invoke<void>("stampa_pdf", { doc }),
  stampaNativa: (): Promise<void> => invoke<void>("stampa_nativa"),
};
