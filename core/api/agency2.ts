// Painel da agência: dinheiro, vendas, engajamento, lives, direitos de uso, resultados, equipe e configurações.
import { insert, one, rows, update, type Db } from "../db.js";
import type { Router } from "../router.js";
import { addPoints, balanceOf, createPayout, ingestSale, levelOf, LEVELS, notifyCreator, WA_EVENTS, waEvent } from "../services.js";
import { publicSettings, saveSettings, settingsOf } from "../settings.js";
import { addDays, addMonths, brl, fail, monthOf, now, round2 } from "../util.js";

const ag: ["agency"] = ["agency"];

export function agency2Routes(r: Router) {
  /* ---------- Financeiro ---------- */
  r.get("/api/a/finance", ag, ({ env, query }) => {
    const db = env.db;
    const month = String(query.month || monthOf(now()));
    const start = new Date(`${month}-01T03:00:00.000Z`).toISOString();
    const end = addMonths(start, 1);
    const s = (sql: string, p: any[] = []) => round2(Number(db.get<any>(sql, p)?.s ?? 0));
    return {
      month,
      summary: {
        receita: s("SELECT COALESCE(SUM(price),0) s FROM campaigns WHERE status <> 'cancelada' AND COALESCE(published_at, created_at) >= ? AND COALESCE(published_at, created_at) < ?", [start, end]),
        caches: s("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE kind = 'cache' AND status <> 'cancelado' AND created_at >= ? AND created_at < ?", [start, end]),
        fixos: s("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE kind = 'fixo' AND status <> 'cancelado' AND created_at >= ? AND created_at < ?", [start, end]),
        comissoes: s("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE kind IN ('comissao','indicacao','bonus') AND status <> 'cancelado' AND created_at >= ? AND created_at < ?", [start, end]),
        a_liberar: s("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE status = 'a_liberar'"),
        disponivel: s("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE status = 'liberado'"),
        a_pagar: s("SELECT COALESCE(SUM(amount),0) s FROM payouts WHERE status IN ('solicitado','aprovado')"),
        pago_mes: s("SELECT COALESCE(SUM(amount),0) s FROM payouts WHERE status = 'pago' AND paid_at >= ? AND paid_at < ?", [start, end]),
        vendas: s("SELECT COALESCE(SUM(amount),0) s FROM sales WHERE status = 'pago' AND ordered_at >= ? AND ordered_at < ?", [start, end]),
      },
      payouts: rows(db, "SELECT p.*, c.name creator, c.color, c.cpf FROM payouts p JOIN creators c ON c.id = p.creator_id ORDER BY CASE p.status WHEN 'solicitado' THEN 0 WHEN 'aprovado' THEN 1 ELSE 2 END, p.id DESC LIMIT 200"),
      balances: rows<any>(db, "SELECT DISTINCT c.id, c.name, c.color, c.pix_key FROM creators c JOIN earnings e ON e.creator_id = c.id")
        .map((c) => ({ ...c, ...balanceOf(db, c.id) }))
        .filter((c) => c.a_liberar + c.disponivel + c.em_pagamento > 0)
        .sort((a, b) => b.disponivel - a.disponivel),
    };
  }, "financeiro");
  r.get("/api/a/earnings", ag, ({ env, query }) => {
    const where: string[] = [];
    const p: any[] = [];
    if (query.creator_id) (where.push("e.creator_id = ?"), p.push(Number(query.creator_id)));
    if (query.kind) (where.push("e.kind = ?"), p.push(query.kind));
    if (query.status) (where.push("e.status = ?"), p.push(query.status));
    return rows(db0(env.db), `SELECT e.*, c.name creator, b.name brand FROM earnings e JOIN creators c ON c.id = e.creator_id LEFT JOIN brands b ON b.id = e.brand_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY e.id DESC LIMIT 300`, p);
  }, "financeiro");
  r.post("/api/a/earnings", ag, ({ env, body, user }) => {
    const amount = Number(body?.amount);
    if (!body?.creator_id || !amount) fail(400, "Escolha o creator e o valor.");
    insert(env.db, "earnings", {
      creator_id: Number(body.creator_id), brand_id: body.brand_id ? Number(body.brand_id) : null, kind: body.kind || "bonus",
      description: String(body.description || `Bônus · ${user!.name}`), amount, status: "liberado", release_at: now(), created_at: now(),
    });
    notifyCreator(env.db, Number(body.creator_id), "Valor novo nos seus ganhos", `${body.description || "Bônus"}: ${brl(amount)}`, "/app/ganhos");
  }, "financeiro");
  r.post("/api/a/earnings/:id/cancel", ag, ({ env, params }) => {
    env.db.run("UPDATE earnings SET status = 'cancelado' WHERE id = ? AND status IN ('a_liberar','liberado')", [Number(params.id)]);
  }, "financeiro");
  r.post("/api/a/payouts/close-month", ag, ({ env }) => {
    const ids = env.db.all<any>("SELECT DISTINCT creator_id FROM earnings WHERE status = 'liberado'").map((r) => createPayout(env, r.creator_id, "fechamento")).filter(Boolean);
    return { created: ids.length };
  }, "financeiro");
  r.post("/api/a/payouts/:id/approve", ag, ({ env, params }) => {
    env.db.run("UPDATE payouts SET status = 'aprovado' WHERE id = ? AND status = 'solicitado'", [Number(params.id)]);
  }, "financeiro");
  r.post("/api/a/payouts/:id/pay", ag, ({ env, params, body }) => {
    const p = one<any>(env.db, "SELECT * FROM payouts WHERE id = ?", [Number(params.id)]);
    if (!p || !["solicitado", "aprovado"].includes(p.status)) fail(400, "Este repasse não está aberto.");
    update(env.db, "payouts", p.id, { status: "pago", paid_at: now(), receipt_key: body?.receipt_key ?? null, receipt_url: body?.receipt_url ?? null, note: body?.note ?? p.note });
    env.db.run("UPDATE earnings SET status = 'pago' WHERE payout_id = ?", [p.id]);
    notifyCreator(env.db, p.creator_id, "Pagamento feito", `${brl(p.amount)} via PIX.`, "/app/ganhos?aba=pagamentos");
    waEvent(env, "pagamento", p.creator_id, { valor: brl(p.amount) });
  }, "financeiro");
  r.post("/api/a/payouts/pay-all", ag, ({ env }) => {
    const list = rows<any>(env.db, "SELECT * FROM payouts WHERE status = 'aprovado'");
    for (const p of list) {
      update(env.db, "payouts", p.id, { status: "pago", paid_at: now() });
      env.db.run("UPDATE earnings SET status = 'pago' WHERE payout_id = ?", [p.id]);
      notifyCreator(env.db, p.creator_id, "Pagamento feito", `${brl(p.amount)} via PIX.`, "/app/ganhos?aba=pagamentos");
      waEvent(env, "pagamento", p.creator_id, { valor: brl(p.amount) });
    }
    return { paid: list.length };
  }, "financeiro");
  r.post("/api/a/payouts/:id/reject", ag, ({ env, params, body }) => {
    const p = one<any>(env.db, "SELECT * FROM payouts WHERE id = ?", [Number(params.id)]);
    if (!p || !["solicitado", "aprovado"].includes(p.status)) fail(400, "Este repasse não está aberto.");
    if (!String(body?.note ?? "").trim()) fail(400, "Diga o motivo para o creator.");
    update(env.db, "payouts", p.id, { status: "recusado", note: body.note });
    env.db.run("UPDATE earnings SET status = 'liberado', payout_id = NULL WHERE payout_id = ?", [p.id]);
    notifyCreator(env.db, p.creator_id, "Pagamento recusado", String(body.note), "/app/ganhos?aba=pagamentos");
  }, "financeiro");
  r.get("/api/a/payouts-sheet", ag, ({ env }) => ({
    header: ["Creator", "CPF", "Chave PIX", "Valor", "Situação"],
    rows: rows<any>(env.db, "SELECT p.*, c.name, c.cpf FROM payouts p JOIN creators c ON c.id = p.creator_id WHERE p.status = 'aprovado'").map((p) => [p.name, p.cpf, p.pix_key, p.amount.toFixed(2).replace(".", ","), "Aprovado"]),
  }), "financeiro");

  /* ---------- Vendas ---------- */
  r.get("/api/a/sales", ag, ({ env, query }) => {
    const where: string[] = [];
    const p: any[] = [];
    if (query.brand_id) (where.push("s.brand_id = ?"), p.push(Number(query.brand_id)));
    return rows(env.db, `SELECT s.*, b.name brand, c.name creator, cp.code coupon FROM sales s JOIN brands b ON b.id = s.brand_id LEFT JOIN creators c ON c.id = s.creator_id LEFT JOIN coupons cp ON cp.id = s.coupon_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY s.ordered_at DESC LIMIT 300`, p);
  });
  r.post("/api/a/sales", ag, ({ env, body }) => {
    if (!body?.brand_id || !Number(body?.amount)) fail(400, "Escolha a marca e o valor do pedido.");
    return ingestSale(env, Number(body.brand_id), {
      order_id: String(body.order_id || `M${Date.now().toString().slice(-6)}`), amount: Number(body.amount), coupon: body.coupon || null, source: "planilha", ordered_at: body.ordered_at || now(),
    });
  });
  r.post("/api/a/sales/import", ag, ({ env, body }) => {
    const brandId = Number(body?.brand_id);
    const list: any[] = Array.isArray(body?.rows) ? body.rows : [];
    if (!brandId || !list.length) fail(400, "Escolha a marca e envie a planilha.");
    let ok = 0;
    let attributed = 0;
    for (const row of list) {
      const amount = Number(String(row.valor ?? row.amount ?? "").replace(/\./g, "").replace(",", "."));
      const order = String(row.pedido ?? row.order_id ?? "").trim();
      if (!order || !amount) continue;
      const res: any = ingestSale(env, brandId, { order_id: order, amount, coupon: row.cupom ?? row.coupon ?? null, status: /cancel/i.test(String(row.status ?? "")) ? "cancelado" : "pago", ordered_at: row.data ? toIso(row.data) : now(), source: "planilha" });
      ok++;
      if (res.attributed) attributed++;
    }
    return { imported: ok, attributed };
  });

  /* ---------- Engajamento: missões, recompensas e ranking ---------- */
  r.get("/api/a/engagement", ag, ({ env }) => ({
    levels: LEVELS,
    missions: rows(env.db, "SELECT m.*, (SELECT COUNT(*) FROM mission_progress WHERE mission_id = m.id AND status = 'validada') done FROM missions m ORDER BY m.active DESC, m.id DESC"),
    pending: rows(env.db, "SELECT p.*, m.title, m.points, c.name creator, c.color FROM mission_progress p JOIN missions m ON m.id = p.mission_id JOIN creators c ON c.id = p.creator_id WHERE p.status = 'enviada' ORDER BY p.id"),
    rewards: rows(env.db, "SELECT r.*, (SELECT COUNT(*) FROM redemptions WHERE reward_id = r.id) redeemed FROM rewards r ORDER BY r.active DESC, r.cost"),
    redemptions: rows(env.db, "SELECT d.*, r.title, r.cost, c.name creator, c.color FROM redemptions d JOIN rewards r ON r.id = d.reward_id JOIN creators c ON c.id = d.creator_id ORDER BY CASE d.status WHEN 'solicitado' THEN 0 ELSE 1 END, d.id DESC LIMIT 50"),
    ranking: ranking(env.db),
  }));
  r.post("/api/a/missions", ag, ({ env, body }) => {
    if (!String(body?.title ?? "").trim()) fail(400, "Dê um nome à missão.");
    insert(env.db, "missions", { title: body.title.trim(), description: body.description ?? null, points: Number(body.points) || 50, kind: body.kind || "manual", target: Number(body.target) || 1, active: 1, created_at: now() });
  });
  r.put("/api/a/missions/:id", ag, ({ env, params, body }) =>
    update(env.db, "missions", Number(params.id), { title: body?.title, description: body?.description, points: body?.points === undefined ? undefined : Number(body.points), active: body?.active === undefined ? undefined : Boolean(body.active), target: body?.target === undefined ? undefined : Number(body.target) }),
  );
  r.post("/api/a/missions/progress/:id", ag, ({ env, params, body }) => {
    const p = one<any>(env.db, "SELECT p.*, m.points, m.title FROM mission_progress p JOIN missions m ON m.id = p.mission_id WHERE p.id = ?", [Number(params.id)]);
    if (!p || p.status !== "enviada") fail(400, "Esta missão não está esperando validação.");
    const ok = body?.decision === "validar";
    update(env.db, "mission_progress", p.id, { status: ok ? "validada" : "recusada", decided_at: now() });
    if (ok) addPoints(env, p.creator_id, p.points, `Missão: ${p.title}`);
    notifyCreator(env.db, p.creator_id, ok ? "Missão validada" : "Missão não validada", ok ? `${p.title}: +${p.points} pontos` : String(body?.note ?? p.title), "/app/missoes");
  });
  r.post("/api/a/rewards", ag, ({ env, body }) => {
    if (!String(body?.title ?? "").trim() || !Number(body?.cost)) fail(400, "Dê nome e custo em pontos.");
    insert(env.db, "rewards", { title: body.title.trim(), description: body.description ?? null, cost: Number(body.cost), stock: body.stock === "" || body.stock == null ? null : Number(body.stock), active: 1, created_at: now() });
  });
  r.put("/api/a/rewards/:id", ag, ({ env, params, body }) =>
    update(env.db, "rewards", Number(params.id), { title: body?.title, cost: body?.cost === undefined ? undefined : Number(body.cost), active: body?.active === undefined ? undefined : Boolean(body.active), stock: body?.stock === undefined ? undefined : body.stock === "" ? null : Number(body.stock) }),
  );
  r.post("/api/a/redemptions/:id", ag, ({ env, params, body }) => {
    const d = one<any>(env.db, "SELECT d.*, r.cost, r.title FROM redemptions d JOIN rewards r ON r.id = d.reward_id WHERE d.id = ?", [Number(params.id)]);
    if (!d || d.status !== "solicitado") fail(400, "Resgate já resolvido.");
    const ok = body?.decision === "entregar";
    update(env.db, "redemptions", d.id, { status: ok ? "entregue" : "recusado", decided_at: now() });
    if (!ok) addPoints(env, d.creator_id, d.cost, `Resgate devolvido: ${d.title}`);
    notifyCreator(env.db, d.creator_id, ok ? "Recompensa a caminho" : "Resgate recusado", d.title, "/app/missoes");
  });

  /* ---------- Lives ---------- */
  r.get("/api/a/lives", ag, ({ env }) =>
    rows(env.db, "SELECT l.*, b.name brand, b.color brand_color, c.name creator FROM lives l JOIN brands b ON b.id = l.brand_id LEFT JOIN creators c ON c.id = l.creator_id ORDER BY l.starts_at"),
  );
  r.post("/api/a/lives", ag, ({ env, body }) => {
    if (!body?.brand_id || !body?.starts_at) fail(400, "Escolha a marca e a data.");
    const times = Math.max(1, Math.min(12, Number(body.repeat_weeks) || 1));
    for (let i = 0; i < times; i++)
      insert(env.db, "lives", {
        brand_id: Number(body.brand_id), title: body.title || "Live de vendas", starts_at: addDays(new Date(body.starts_at).toISOString(), i * 7),
        duration_min: Number(body.duration_min) || 60, fee: Number(body.fee) || 0, rules: body.rules ?? null, status: "aberta", created_at: now(),
      });
  });
  r.post("/api/a/lives/:id/status", ag, ({ env, params, body }) => {
    const l = one<any>(env.db, "SELECT l.*, b.name brand FROM lives l JOIN brands b ON b.id = l.brand_id WHERE l.id = ?", [Number(params.id)]);
    if (!l) fail(404, "Live não encontrada");
    const status = String(body?.status);
    if (!["aberta", "realizada", "cancelada"].includes(status)) fail(400, "Situação inválida");
    update(env.db, "lives", l.id, { status, creator_id: status === "aberta" ? null : l.creator_id });
    if (status === "realizada" && l.creator_id && l.fee > 0)
      insert(env.db, "earnings", { creator_id: l.creator_id, brand_id: l.brand_id, kind: "cache", ref: `live:${l.id}`, description: `Live · ${l.brand}`, amount: l.fee, status: "liberado", release_at: now(), created_at: now() });
    if (l.creator_id && status !== "realizada") notifyCreator(env.db, l.creator_id, status === "cancelada" ? "Live cancelada" : "Reserva liberada", `${l.brand} · ${fmt(l.starts_at)}`, "/app/lives");
  });

  /* ---------- Direitos de uso ---------- */
  r.get("/api/a/usage", ag, ({ env }) =>
    rows(env.db, "SELECT ct.id, ct.title, ct.thumb, ct.url, ct.usage_type, ct.usage_months, ct.usage_start, ct.usage_end, ct.views, b.name brand, b.color brand_color, cr.name creator, k.title campaign FROM contents ct JOIN brands b ON b.id = ct.brand_id JOIN creators cr ON cr.id = ct.creator_id JOIN campaigns k ON k.id = ct.campaign_id WHERE ct.status = 'aprovado' ORDER BY ct.usage_end"),
  );
  r.post("/api/a/usage/:id/renew", ag, ({ env, params, body }) => {
    const c = one<any>(env.db, "SELECT * FROM contents WHERE id = ?", [Number(params.id)]);
    if (!c) fail(404, "Conteúdo não encontrado");
    const months = Number(body?.months) || 6;
    const base = c.usage_end && c.usage_end > now() ? c.usage_end : now();
    update(env.db, "contents", c.id, { usage_end: addMonths(base, months), usage_type: body?.usage_type || c.usage_type, usage_months: (c.usage_months ?? 0) + months, usage_alerted: 0 });
    if (Number(body?.creator_fee) > 0)
      insert(env.db, "earnings", { creator_id: c.creator_id, brand_id: c.brand_id, kind: "cache", ref: `renovacao:${c.id}:${now()}`, description: `Renovação de uso · ${c.title}`, amount: Number(body.creator_fee), status: "liberado", release_at: now(), created_at: now() });
  });

  /* ---------- Resultados ---------- */
  r.get("/api/a/results", ag, ({ env, query }) => results(env.db, query.brand_id ? Number(query.brand_id) : null, String(query.month || "")));

  /* ---------- Equipe e configurações ---------- */
  r.get("/api/a/team", ag, ({ env }) => rows(env.db, "SELECT id, name, email, phone, team_role, active, last_login_at FROM users WHERE role = 'agency' ORDER BY name"));
  r.post("/api/a/team", ag, ({ env, body }) => {
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!body?.name || !email) fail(400, "Nome e e-mail são obrigatórios.");
    if (env.db.get("SELECT 1 FROM users WHERE email = ?", [email])) fail(409, "Já existe um acesso com esse e-mail.");
    insert(env.db, "users", { email, name: body.name, phone: body.phone ?? null, role: "agency", team_role: body.team_role || "atendimento", created_at: now() });
  }, "config");
  r.get("/api/a/settings", ag, ({ env }) => ({
    settings: publicSettings(settingsOf(env.db)),
    templates: WA_EVENTS.map((e) => {
      const t = env.db.get<any>("SELECT * FROM wa_templates WHERE event = ?", [e.event]);
      return { event: e.event, label: e.label, text: t?.text ?? e.text, enabled: t ? Boolean(t.enabled) : true, default: e.text };
    }),
  }), "config");
  r.put("/api/a/settings", ag, ({ env, body }) => {
    saveSettings(env.db, body?.settings ?? {});
    for (const t of body?.templates ?? [])
      env.db.run("INSERT INTO wa_templates (event, enabled, text) VALUES (?, ?, ?) ON CONFLICT(event) DO UPDATE SET enabled = excluded.enabled, text = excluded.text", [t.event, t.enabled ? 1 : 0, String(t.text)]);
  }, "config");
}

const db0 = (db: Db) => db;
const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
function toIso(v: string) {
  const m = String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return new Date(`${m[3]}-${m[2]}-${m[1]}T12:00:00-03:00`).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? now() : d.toISOString();
}

export function ranking(db: Db, limit = 50) {
  const since = addDays(now(), -30);
  return rows<any>(
    db,
    `SELECT c.id, c.name, c.color, c.points, c.city, c.uf,
      (SELECT COALESCE(SUM(points),0) FROM points_ledger WHERE creator_id = c.id AND created_at >= ? AND points > 0) month_points,
      (SELECT COUNT(*) FROM contents WHERE creator_id = c.id AND status = 'aprovado') videos,
      (SELECT COALESCE(SUM(amount),0) FROM sales WHERE creator_id = c.id AND status = 'pago') sales
     FROM creators c WHERE c.status = 'ativo' ORDER BY c.points DESC LIMIT ?`,
    [since, limit],
  ).map((c, i) => ({ ...c, position: i + 1, level: levelOf(c.points) }));
}

/** Resultados por marca: produção, alcance, vendas e retorno. */
export function results(db: Db, brandId: number | null, month: string) {
  const w = brandId ? "AND brand_id = ?" : "";
  const p = brandId ? [brandId] : [];
  const brandRow = brandId ? one<any>(db, "SELECT cpm FROM brands WHERE id = ?", [brandId]) : null;
  const cpm = brandRow?.cpm ?? 25;
  let since = "0000";
  let until = "9999";
  if (month) {
    since = new Date(`${month}-01T03:00:00.000Z`).toISOString();
    until = addMonths(since, 1);
  }
  const creators = rows<any>(
    db,
    `SELECT cr.id, cr.name, cr.color,
      (SELECT COUNT(*) FROM contents WHERE creator_id = cr.id AND status = 'aprovado' ${w} AND decided_at >= ? AND decided_at < ?) videos,
      (SELECT COALESCE(SUM(views),0) FROM contents WHERE creator_id = cr.id AND status = 'aprovado' ${w}) views,
      (SELECT COALESCE(SUM(clicks),0) FROM coupons WHERE creator_id = cr.id ${w}) clicks,
      (SELECT COUNT(*) FROM sales WHERE creator_id = cr.id AND status = 'pago' ${w} AND ordered_at >= ? AND ordered_at < ?) orders,
      (SELECT COALESCE(SUM(amount),0) FROM sales WHERE creator_id = cr.id AND status = 'pago' ${w} AND ordered_at >= ? AND ordered_at < ?) revenue,
      (SELECT COALESCE(SUM(amount),0) FROM earnings WHERE creator_id = cr.id AND status <> 'cancelado' ${w} AND created_at >= ? AND created_at < ?) cost
     FROM creators cr WHERE cr.status IN ('ativo','pausado')`,
    [...p, since, until, ...p, ...p, ...p, since, until, ...p, since, until, ...p, since, until],
  )
    .filter((c) => c.videos || c.revenue || c.cost || c.clicks)
    .map((c) => ({ ...c, media: round2((c.views * cpm) / 1000), roi: c.cost ? round2((c.revenue + (c.views * cpm) / 1000) / c.cost) : null }))
    .sort((a, b) => b.revenue + b.media - (a.revenue + a.media));
  const tot = creators.reduce(
    (a, c) => ({ videos: a.videos + c.videos, views: a.views + c.views, clicks: a.clicks + c.clicks, orders: a.orders + c.orders, revenue: a.revenue + c.revenue, cost: a.cost + c.cost, media: a.media + c.media }),
    { videos: 0, views: 0, clicks: 0, orders: 0, revenue: 0, cost: 0, media: 0 },
  );
  const months = [...Array(6)].map((_, i) => {
    const s = addMonths(new Date(`${monthOf(now())}-01T03:00:00.000Z`).toISOString(), -i);
    const e = addMonths(s, 1);
    return {
      label: new Date(s).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", ""),
      revenue: round2(Number(db.get<any>(`SELECT COALESCE(SUM(amount),0) s FROM sales WHERE status = 'pago' ${w} AND ordered_at >= ? AND ordered_at < ?`, [...p, s, e])?.s ?? 0)),
      videos: Number(db.get<any>(`SELECT COUNT(*) n FROM contents WHERE status = 'aprovado' ${w} AND decided_at >= ? AND decided_at < ?`, [...p, s, e])?.n ?? 0),
    };
  }).reverse();
  return { cpm, totals: { ...tot, roi: tot.cost ? round2((tot.revenue + tot.media) / tot.cost) : null }, creators, months };
}
