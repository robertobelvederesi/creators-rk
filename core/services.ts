// Regras de negócio compartilhadas: avisos, pontos e níveis, ganhos, vendas, segmentos.
import { insert, one, rows, update, type Db } from "./db.js";
import type { Env } from "./env.js";
import { settingsOf } from "./settings.js";
import { addDays, brl, fillTemplate, firstName, now, round2, waPhone } from "./util.js";

/* ---------------- Níveis ---------------- */
export const LEVELS = [
  { name: "Iniciante", min: 0, color: "#8a8fa3" },
  { name: "Bronze", min: 300, color: "#b8733d" },
  { name: "Prata", min: 900, color: "#7c8aa5" },
  { name: "Ouro", min: 2000, color: "#d49b12" },
  { name: "Diamante", min: 4500, color: "#4f7cff" },
];
export function levelOf(points: number) {
  let idx = 0;
  LEVELS.forEach((l, i) => {
    if (points >= l.min) idx = i;
  });
  const next = LEVELS[idx + 1];
  const cur = LEVELS[idx]!;
  return {
    ...cur,
    index: idx,
    next: next?.name ?? null,
    toNext: next ? next.min - points : 0,
    progress: next ? Math.min(1, (points - cur.min) / (next.min - cur.min)) : 1,
  };
}

export function addPoints(env: Env, creatorId: number, points: number, reason: string) {
  if (!points) return;
  insert(env.db, "points_ledger", { creator_id: creatorId, points, reason, created_at: now() });
  env.db.run("UPDATE creators SET points = MAX(0, points + ?) WHERE id = ?", [points, creatorId]);
}

/* ---------------- Avisos e histórico ---------------- */
export function notifyUser(db: Db, userId: number, title: string, body?: string, link?: string) {
  insert(db, "notifications", { user_id: userId, title, body: body ?? null, link: link ?? null, created_at: now() });
}
export function notifyCreator(db: Db, creatorId: number, title: string, body?: string, link?: string) {
  for (const u of db.all<{ id: number }>("SELECT id FROM users WHERE creator_id = ? AND active = 1", [creatorId])) notifyUser(db, u.id, title, body, link);
}
export function notifyBrand(db: Db, brandId: number, title: string, body?: string, link?: string) {
  for (const u of db.all<{ id: number }>("SELECT id FROM users WHERE brand_id = ? AND role = 'brand' AND active = 1", [brandId]))
    notifyUser(db, u.id, title, body, link);
}
export function notifyAgency(db: Db, title: string, body?: string, link?: string, teamRoles?: string[]) {
  for (const u of db.all<{ id: number; team_role: string }>("SELECT id, team_role FROM users WHERE role = 'agency' AND active = 1")) {
    if (teamRoles && u.team_role !== "admin" && !teamRoles.includes(u.team_role)) continue;
    notifyUser(db, u.id, title, body, link);
  }
}
export function logActivity(db: Db, actor: string, text: string, refs: { creator_id?: number | null; campaign_id?: number | null; brand_id?: number | null }) {
  insert(db, "activity", { actor, text, creator_id: refs.creator_id ?? null, campaign_id: refs.campaign_id ?? null, brand_id: refs.brand_id ?? null, created_at: now() });
}

/* ---------------- Mensagens automáticas no WhatsApp ---------------- */
export const WA_EVENTS: { event: string; label: string; text: string }[] = [
  { event: "boas_vindas", label: "Cadastro aprovado", text: "Oi, {nome}! 🎉 Seu cadastro na {agencia} foi aprovado. Entre na nossa comunidade de creators: {link}" },
  { event: "convite", label: "Convite para campanha", text: "{nome}, tem campanha nova para você: *{campanha}* ({marca}). Veja o briefing e aceite pelo app: {link}" },
  { event: "produto_enviado", label: "Produto enviado", text: "{nome}, o produto da campanha *{campanha}* saiu para entrega. Rastreio: {rastreio}" },
  { event: "ajustes", label: "Ajuste pedido no conteúdo", text: "{nome}, pedimos um ajuste no seu conteúdo de *{campanha}*: {nota}\nVeja os comentários no app: {link}" },
  { event: "aprovado", label: "Conteúdo aprovado", text: "Mandou bem, {nome}! ✅ Seu conteúdo de *{campanha}* foi aprovado pela marca. O cachê de {valor} já entrou nos seus ganhos." },
  { event: "prazo", label: "Lembrete de prazo", text: "{nome}, lembrete: o conteúdo de *{campanha}* vence {prazo}. Precisa de ajuda? Responda aqui." },
  { event: "pagamento", label: "Pagamento feito", text: "{nome}, seu pagamento de {valor} foi feito via PIX. O comprovante está no app. 💸" },
  { event: "venda", label: "Venda com o cupom", text: "{nome}, venda nova com o seu cupom {cupom} ({marca})! Comissão de {valor} a liberar." },
];

export function waEvent(env: Env, event: string, creatorId: number, vars: Record<string, string | number | null | undefined> = {}) {
  const tpl = env.db.get<{ enabled: number; text: string }>("SELECT enabled, text FROM wa_templates WHERE event = ?", [event]);
  const def = WA_EVENTS.find((e) => e.event === event);
  if (!def || (tpl && !tpl.enabled)) return;
  const c = env.db.get<{ name: string; phone: string }>("SELECT name, phone FROM creators WHERE id = ?", [creatorId]);
  if (!c?.phone) return;
  const s = settingsOf(env.db);
  const text = fillTemplate(tpl?.text ?? def.text, { nome: firstName(c.name), agencia: s.agency_name, link: `${env.publicUrl}/app`, ...vars });
  queueDm(env.db, waPhone(c.phone), text, creatorId, event);
}

export function queueDm(db: Db, phone: string, text: string, creatorId: number | null, event?: string, author?: string) {
  insert(db, "wa_messages", { chat: phone, creator_id: creatorId, direction: "out", text, status: "fila", event: event ?? null, author: author ?? null, read: 1, created_at: now() });
}

/* ---------------- Segmentos ---------------- */
export interface SegmentRule {
  niches?: string[];
  ufs?: string[];
  min_followers?: number;
  max_followers?: number;
  levels?: string[];
  genders?: string[];
  tags?: string[];
  status?: string[];
  wa?: string[];
}
export function creatorMatches(c: any, rule: SegmentRule) {
  const followers = Math.max(c.ig_followers ?? 0, c.tt_followers ?? 0);
  if (rule.niches?.length && !rule.niches.some((n) => (c.niches ?? []).includes(n))) return false;
  if (rule.ufs?.length && !rule.ufs.includes(c.uf)) return false;
  if (rule.min_followers && followers < rule.min_followers) return false;
  if (rule.max_followers && followers > rule.max_followers) return false;
  if (rule.levels?.length && !rule.levels.includes(levelOf(c.points ?? 0).name)) return false;
  if (rule.genders?.length && !rule.genders.map((g) => g.toLowerCase()).includes(String(c.gender ?? "").toLowerCase())) return false;
  if (rule.tags?.length && !rule.tags.some((t) => (c.tags ?? []).includes(t))) return false;
  if (rule.wa?.length && !rule.wa.includes(c.wa_status)) return false;
  const status = rule.status?.length ? rule.status : ["ativo"];
  return status.includes(c.status);
}
export function segmentMembers(db: Db, rule: SegmentRule) {
  return rows(db, "SELECT * FROM creators ORDER BY name").filter((c) => creatorMatches(c, rule));
}

/* ---------------- Ganhos ---------------- */
export function balanceOf(db: Db, creatorId: number) {
  const sum = (status: string) =>
    db.get<{ s: number }>("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE creator_id = ? AND status = ?", [creatorId, status])!.s;
  return {
    a_liberar: round2(sum("a_liberar")),
    disponivel: round2(sum("liberado")),
    em_pagamento: round2(sum("em_pagamento")),
    pago: round2(sum("pago")),
  };
}

/** Cachê do creator quando a marca aprova o conteúdo (uma vez por participação). */
export function creditFee(env: Env, assignmentId: number) {
  const a = one<any>(env.db, "SELECT a.*, c.title, c.brand_id, c.creator_fee, c.points FROM assignments a JOIN campaigns c ON c.id = a.campaign_id WHERE a.id = ?", [assignmentId]);
  if (!a) return 0;
  const ref = `cache:${assignmentId}`;
  if (env.db.get("SELECT id FROM earnings WHERE ref = ?", [ref])) return 0;
  const fee = Number(a.fee ?? a.creator_fee ?? 0);
  if (fee > 0)
    insert(env.db, "earnings", {
      creator_id: a.creator_id, brand_id: a.brand_id, kind: "cache", ref, description: `Cachê · ${a.title}`,
      amount: fee, status: "liberado", release_at: now(), created_at: now(),
    });
  addPoints(env, a.creator_id, a.points ?? 100, `Conteúdo aprovado · ${a.title}`);
  return fee;
}

/** Registra uma venda vinda da loja (webhook, planilha ou simulação) e gera comissões. */
export function ingestSale(
  env: Env,
  brandId: number,
  sale: { order_id: string; amount: number; coupon?: string | null; link_code?: string | null; status?: string; ordered_at?: string; source?: string },
) {
  const db = env.db;
  const brand = one<any>(db, "SELECT * FROM brands WHERE id = ?", [brandId]);
  if (!brand) return { ok: false, reason: "marca não encontrada" };
  const existing = one<any>(db, "SELECT * FROM sales WHERE brand_id = ? AND order_id = ?", [brandId, sale.order_id]);
  const status = sale.status === "cancelado" ? "cancelado" : "pago";
  if (existing) {
    if (existing.status !== status && status === "cancelado") {
      update(db, "sales", existing.id, { status });
      db.run("UPDATE earnings SET status = 'cancelado' WHERE ref LIKE ? AND status IN ('a_liberar','liberado')", [`venda:${existing.id}:%`]);
    }
    return { ok: true, duplicated: true };
  }
  const coupon =
    (sale.coupon && one<any>(db, "SELECT * FROM coupons WHERE brand_id = ? AND UPPER(code) = UPPER(?)", [brandId, sale.coupon])) ||
    (sale.link_code && one<any>(db, "SELECT * FROM coupons WHERE brand_id = ? AND link_code = ?", [brandId, sale.link_code])) ||
    null;
  const saleId = insert(db, "sales", {
    brand_id: brandId, order_id: sale.order_id, coupon_id: coupon?.id ?? null, creator_id: coupon?.creator_id ?? null,
    amount: round2(sale.amount), status, source: sale.source ?? (sale.coupon ? "cupom" : "link"),
    ordered_at: sale.ordered_at ?? now(), created_at: now(),
  });
  if (!coupon || status === "cancelado") return { ok: true, attributed: Boolean(coupon) };

  const contract = one<any>(db, "SELECT commission_pct FROM contracts WHERE creator_id = ? AND status = 'assinado' AND commission_pct IS NOT NULL AND (brand_id IS NULL OR brand_id = ?) ORDER BY id DESC", [coupon.creator_id, brandId]);
  const pct = Number(coupon.commission_pct ?? contract?.commission_pct ?? brand.commission_pct);
  const value = round2((sale.amount * pct) / 100);
  const release = addDays(sale.ordered_at ?? now(), brand.release_days);
  insert(db, "earnings", {
    creator_id: coupon.creator_id, brand_id: brandId, kind: "comissao", ref: `venda:${saleId}:c`,
    description: `Comissão ${pct}% · pedido ${sale.order_id} (${coupon.code})`, amount: value, status: "a_liberar", release_at: release, created_at: now(),
  });
  // Indicação: quem trouxe o creator ganha um percentual das vendas dele
  const creator = one<any>(db, "SELECT id, name, referred_by FROM creators WHERE id = ?", [coupon.creator_id]);
  const s = settingsOf(db);
  if (creator?.referred_by && s.referral_pct > 0) {
    insert(db, "earnings", {
      creator_id: creator.referred_by, brand_id: brandId, kind: "indicacao", ref: `venda:${saleId}:i`,
      description: `Indicação ${s.referral_pct}% · venda de ${firstName(creator.name)}`, amount: round2((sale.amount * s.referral_pct) / 100),
      status: "a_liberar", release_at: release, created_at: now(),
    });
  }
  notifyCreator(db, coupon.creator_id, `Venda com o cupom ${coupon.code}`, `Comissão de ${brl(value)} a liberar.`, "/app/ganhos");
  waEvent(env, "venda", coupon.creator_id, { cupom: coupon.code, marca: brand.name, valor: brl(value) });
  return { ok: true, attributed: true, commission: value };
}

/** Pedido de pagamento: junta todo o saldo liberado do creator. */
export function createPayout(env: Env, creatorId: number, origin: "creator" | "fechamento") {
  const db = env.db;
  const bal = balanceOf(db, creatorId);
  const s = settingsOf(db);
  if (bal.disponivel <= 0) return null;
  if (origin === "creator" && bal.disponivel < s.min_payout) return null;
  const c = one<any>(db, "SELECT pix_type, pix_key FROM creators WHERE id = ?", [creatorId]);
  const id = insert(db, "payouts", {
    creator_id: creatorId, amount: bal.disponivel, status: origin === "fechamento" ? "aprovado" : "solicitado", origin,
    pix_key: c?.pix_key ? `${c.pix_type ?? "PIX"}: ${c.pix_key}` : null, requested_at: now(),
  });
  db.run("UPDATE earnings SET status = 'em_pagamento', payout_id = ? WHERE creator_id = ? AND status = 'liberado'", [id, creatorId]);
  return id;
}

export function couponBase(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}
