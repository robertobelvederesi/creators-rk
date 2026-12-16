import type { Db } from "./db.js";

export interface Settings {
  agency_name: string;
  min_payout: number;
  referral_pct: number;
  /** Intervalo entre um grupo e o próximo nos envios aos grupos (segundos) */
  wa_group_delay_min: number;
  wa_group_delay_max: number;
  /** Intervalo mínimo entre mensagens individuais (segundos) */
  wa_dm_gap: number;
  wa_auto_add: boolean;
  community_link: string;
  ai_enabled: boolean;
  ai_provider: "gemini" | "groq" | "none";
  gemini_api_key: string;
  groq_api_key: string;
  ai_model: string;
  check_vertical: boolean;
  check_min_seconds: number;
  check_max_seconds: number;
  check_mention: boolean;
  default_fee: number;
  creator_terms: string;
}

export const DEFAULT_SETTINGS: Settings = {
  agency_name: "RK Creators",
  min_payout: 50,
  referral_pct: 5,
  wa_group_delay_min: 30,
  wa_group_delay_max: 90,
  wa_dm_gap: 8,
  wa_auto_add: true,
  community_link: "",
  ai_enabled: true,
  ai_provider: "gemini",
  gemini_api_key: "",
  groq_api_key: "",
  ai_model: "",
  check_vertical: true,
  check_min_seconds: 15,
  check_max_seconds: 90,
  check_mention: true,
  default_fee: 250,
  creator_terms:
    "Ao participar de uma campanha você cede à agência e à marca o direito de uso do conteúdo aprovado pelo prazo e no tipo de uso informados na campanha. O pagamento do cachê é liberado depois da aprovação final da marca.",
};

const SECRETS = ["gemini_api_key", "groq_api_key"] as const;

export function getSettings(db: Db, envDefaults: Partial<Settings> = {}): Settings {
  const stored = Object.fromEntries(db.all<{ key: string; value: string }>("SELECT key, value FROM settings").map((r) => [r.key, JSON.parse(r.value)]));
  const out: any = { ...DEFAULT_SETTINGS, ...envDefaults };
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (stored[k] !== undefined && stored[k] !== "") out[k] = stored[k];
  return out;
}

export function saveSettings(db: Db, patch: Partial<Settings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    if ((SECRETS as readonly string[]).includes(k) && typeof v === "string" && v.includes("•")) continue;
    db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [k, JSON.stringify(v)]);
  }
}

export function publicSettings(s: Settings) {
  const mask = (v: string) => (v ? "••••••••" + v.slice(-4) : "");
  return { ...s, gemini_api_key: mask(s.gemini_api_key), groq_api_key: mask(s.groq_api_key) };
}

let envDefaults: Partial<Settings> = {};
/** Chaves vindas do .env do servidor (valem quando o painel não tiver outra). */
export const setEnvSettings = (s: Partial<Settings>) => {
  envDefaults = s;
};
export const settingsOf = (db: Db) => getSettings(db, envDefaults);
