import type { Db } from "./db.js";

export type WaState = "disconnected" | "connecting" | "qr" | "connected";
export interface WaStatus {
  state: WaState;
  qr?: string; // imagem (data URL) do QR code
  phone?: string;
  name?: string;
  error?: string;
}
export interface WaGroupInfo {
  jid: string;
  name: string;
  participants: number;
  isAdmin: boolean;
  announce: boolean;
  isCommunity: boolean;
  parentJid?: string | null;
}
export interface WaIncoming {
  phone: string;
  name?: string;
  text: string;
}

/** Conexão com o WhatsApp (Baileys no servidor, simulada no protótipo). */
export interface WaProvider {
  status(): WaStatus;
  connect(): Promise<void>;
  logout(): Promise<void>;
  listGroups(): Promise<WaGroupInfo[]>;
  sendText(to: string, text: string): Promise<void>;
  sendImage(to: string, imageUrl: string, caption: string): Promise<void>;
  addToGroup(jid: string, phones: string[]): Promise<{ phone: string; ok: boolean; reason?: string }[]>;
  inviteLink(jid: string): Promise<string>;
  onMessage(cb: (msg: WaIncoming) => void): void;
  onStatus(cb: (s: WaStatus) => void): void;
}

export interface Mailer {
  /** Envia o código de acesso. Devolve true se foi entregue de verdade (no protótipo o código aparece na tela). */
  sendCode(email: string, code: string, name?: string): Promise<boolean>;
}

export interface Env {
  db: Db;
  publicUrl: string;
  demo: boolean;
  mail: Mailer;
  wa: WaProvider;
  log: (msg: string, extra?: unknown) => void;
  /** Fator de tempo dos intervalos do WhatsApp (1 no servidor; menor no protótipo para a simulação andar rápido). */
  speed: number;
  /** Revisão por IA simulada (protótipo) — quando ausente, usa a IA configurada. */
  fakeAi?: boolean;
}
