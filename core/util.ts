// Relógio, ids e utilitários comuns. Sem dependências do Node: roda também no navegador.

let offsetMs = 0;
/** Agora (o protótipo pode adiantar o relógio para simular dias passando). */
export const nowMs = () => Date.now() + offsetMs;
export const now = () => new Date(nowMs()).toISOString();
export const advanceClock = (ms: number) => {
  offsetMs += ms;
};
export const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
export const addMonths = (iso: string, months: number) => {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString();
};
export const daysBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
/** "2026-12" do mês atual (fuso de São Paulo, UTC-3). */
export const monthOf = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 7);

export function randomToken(bytes = 24) {
  const a = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomCode(len = 6) {
  const a = new Uint32Array(len);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (n) => String(n % 10)).join("");
}

export function shortId(len = 7) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const a = new Uint32Array(len);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join("");
}

export function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export const onlyDigits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

/** Telefone brasileiro no formato do WhatsApp: 55 + DDD + número. */
export function waPhone(s: string | null | undefined) {
  const d = onlyDigits(s);
  if (!d) return "";
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const fail = (status: number, message: string): never => {
  throw new HttpError(status, message);
};

export function fillTemplate(text: string, vars: Record<string, string | number | null | undefined>) {
  return text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? "" : String(vars[k])));
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
