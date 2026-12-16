// Pré-checagem automática dos conteúdos e parecer da IA (Gemini ou Groq, com plano gratuito).
import { one, rows, update } from "./db.js";
import type { Env } from "./env.js";
import { settingsOf } from "./settings.js";

export interface CheckItem {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}

export const CRITERIA = ["Gancho nos 3 primeiros segundos", "Produto em evidência", "Roteiro do briefing", "Qualidade de imagem e áudio", "Chamada para ação"];

export function autoCheck(env: Env, content: any, campaign: any, brand: any, coupon: string | null) {
  const s = settingsOf(env.db);
  const items: CheckItem[] = [];
  const hasFile = Boolean(content.url || content.file_key);
  items.push({ key: "arquivo", label: "Arquivo ou link do post", ok: hasFile || Boolean(content.post_url), detail: hasFile ? content.filename ?? "arquivo enviado" : content.post_url ? "link do post" : "nada enviado" });
  if (s.check_vertical && content.width && content.height) {
    const ratio = content.width / content.height;
    items.push({ key: "vertical", label: "Formato vertical 9:16", ok: ratio > 0.5 && ratio < 0.65, detail: `${content.width}×${content.height}` });
  }
  const del = (campaign.deliverables ?? [])[0] ?? {};
  const min = Number(del.min_seconds ?? s.check_min_seconds);
  const max = Number(del.max_seconds ?? s.check_max_seconds);
  if (content.duration) {
    const d = Math.round(content.duration);
    items.push({ key: "duracao", label: `Duração entre ${min}s e ${max}s`, ok: d >= min && d <= max, detail: `${d}s` });
  }
  if (s.check_mention && content.caption) {
    const handle = (brand.instagram ?? "").replace(/^@/, "").toLowerCase();
    const cap = content.caption.toLowerCase();
    const ok = (handle && cap.includes("@" + handle)) || cap.includes(brand.name.toLowerCase());
    items.push({ key: "mencao", label: "Menção da marca na legenda", ok: Boolean(ok), detail: handle ? `@${handle}` : brand.name });
  }
  if (coupon && content.caption) {
    items.push({ key: "cupom", label: "Cupom na legenda", ok: content.caption.toUpperCase().includes(coupon.toUpperCase()), detail: coupon });
  }
  return { items, passed: items.filter((i) => i.ok).length, total: items.length };
}

export interface AiReview {
  nota: number;
  resumo: string;
  criterios: { nome: string; nota: number; obs: string }[];
  sugestao: "aprovar" | "ajustes";
  fonte: string;
}

const ENDPOINTS = {
  gemini: { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", model: "gemini-3.1-flash-lite" },
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", model: "llama-3.3-70b-versatile" },
};

/** Gera o parecer da IA e grava no conteúdo. Nunca trava o fluxo: sem IA, o time revisa sozinho. */
export async function reviewContent(env: Env, contentId: number) {
  const c = one<any>(env.db, "SELECT * FROM contents WHERE id = ?", [contentId]);
  if (!c) return;
  const camp = one<any>(env.db, "SELECT * FROM campaigns WHERE id = ?", [c.campaign_id]);
  const brand = one<any>(env.db, "SELECT * FROM brands WHERE id = ?", [c.brand_id]);
  const s = settingsOf(env.db);
  if (!s.ai_enabled) return;
  const rules = rows<any>(env.db, "SELECT text FROM review_rules WHERE brand_id IS NULL OR brand_id = ? ORDER BY id DESC LIMIT 30", [c.brand_id]).map((r) => r.text);

  let review: AiReview | null = null;
  if (env.fakeAi) review = simulatedReview(c);
  else {
    const provider = s.ai_provider === "groq" ? "groq" : s.ai_provider === "gemini" ? "gemini" : null;
    const key = provider === "groq" ? s.groq_api_key : provider === "gemini" ? s.gemini_api_key : "";
    if (!provider || !key) return;
    try {
      review = await callModel(provider, key, s.ai_model || ENDPOINTS[provider].model, prompt(c, camp, brand, rules));
    } catch (err) {
      env.log("IA: falha no parecer", String(err));
      return;
    }
  }
  if (review) update(env.db, "contents", contentId, { ai_review: review });
}

function prompt(c: any, camp: any, brand: any, rules: string[]) {
  return [
    `Você revisa conteúdos UGC de uma agência brasileira antes de irem para a marca.`,
    `Marca: ${brand?.name} (${brand?.segment ?? ""}). Campanha: ${camp?.title}.`,
    `Briefing: ${camp?.briefing ?? "-"}`,
    `Entregável: ${JSON.stringify(camp?.deliverables ?? [])}`,
    `Legenda enviada pelo creator: ${c.caption ?? "(sem legenda)"}`,
    `Checagem automática: ${JSON.stringify(c.auto_check?.items ?? [])}`,
    rules.length ? `Regras que o time da agência já ensinou (siga sempre):\n- ${rules.join("\n- ")}` : "",
    `Avalie de 0 a 10 cada critério: ${CRITERIA.join("; ")}. Você não vê o vídeo: baseie-se na legenda, no briefing e na checagem; quando faltar informação, diga o que o time deve conferir.`,
    `Responda só JSON: {"nota":0-10,"resumo":"até 2 frases","criterios":[{"nome":"","nota":0-10,"obs":""}],"sugestao":"aprovar"|"ajustes"}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function callModel(provider: keyof typeof ENDPOINTS, key: string, model: string, text: string): Promise<AiReview> {
  const res = await fetch(ENDPOINTS[provider].url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, temperature: 0.3, response_format: { type: "json_object" }, messages: [{ role: "user", content: text }] }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: any = await res.json();
  const raw = String(data?.choices?.[0]?.message?.content ?? "");
  const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  return {
    nota: Number(json.nota) || 0,
    resumo: String(json.resumo ?? ""),
    criterios: Array.isArray(json.criterios) ? json.criterios.map((x: any) => ({ nome: String(x.nome), nota: Number(x.nota) || 0, obs: String(x.obs ?? "") })) : [],
    sugestao: json.sugestao === "aprovar" ? "aprovar" : "ajustes",
    fonte: provider === "gemini" ? "Google Gemini" : "Groq",
  };
}

/** Parecer simulado (protótipo): coerente com a checagem automática. */
function simulatedReview(c: any): AiReview {
  const fails = (c.auto_check?.items ?? []).filter((i: CheckItem) => !i.ok);
  const seed = (c.id * 7 + c.version * 3) % 10;
  const base = fails.length ? 6 : 8;
  const criterios = CRITERIA.map((nome, i) => {
    const nota = Math.max(4, Math.min(10, base + ((seed + i * 3) % 3) - 1));
    const obs =
      nota >= 8 ? "Bom ponto do vídeo." : i === 0 ? "O gancho demora a aparecer; confira os 3 primeiros segundos." : i === 4 ? "Falta deixar claro o próximo passo (cupom ou link)." : "Vale o time conferir.";
    return { nome, nota, obs };
  });
  const nota = Math.round((criterios.reduce((a, b) => a + b.nota, 0) / criterios.length) * 10) / 10;
  const sugestao = !fails.length && nota >= 7.5 ? "aprovar" : "ajustes";
  return {
    nota,
    resumo: fails.length
      ? `Pontos a corrigir antes da marca: ${fails.map((f: CheckItem) => f.label.toLowerCase()).join(", ")}.`
      : sugestao === "aprovar"
        ? "Atende ao briefing e à checagem. Pode seguir para a marca."
        : "Atende ao básico, mas o gancho e a chamada podem melhorar.",
    criterios,
    sugestao,
    fonte: "IA (simulação)",
  };
}
