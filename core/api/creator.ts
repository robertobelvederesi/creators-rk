// App do creator: oportunidades, entregas, ganhos, links, perfil, contrato, missões e lives.
import { addComment, contentDetail, markDelivered, respondInvite, submitContent } from "../campaigns.js";
import { insert, one, rows, update } from "../db.js";
import type { Router } from "../router.js";
import { addPoints, balanceOf, createPayout, levelOf, logActivity, notifyAgency } from "../services.js";
import { settingsOf } from "../settings.js";
import { addDays, brl, fail, now } from "../util.js";
import { ranking } from "./agency2.js";
import { codeAvailable, kitOf } from "./auth.js";

const cr: ["creator"] = ["creator"];

const NEXT_STEP: Record<string, string> = {
  convidado: "Veja o briefing e aceite o convite",
  aceito: "Aguardando o envio do produto",
  produto_enviado: "Produto a caminho: confirme quando chegar",
  gravando: "Grave e envie o seu conteúdo",
  revisao_interna: "A agência está revisando",
  revisao_marca: "A marca está revisando",
  ajustes: "Ajuste pedido: veja os comentários",
  aprovado: "Aprovado!",
};

export function creatorRoutes(r: Router) {
  r.get("/api/c/home", cr, ({ env, user }) => {
    const db = env.db;
    const id = user!.creator_id!;
    const c = one<any>(db, "SELECT * FROM creators WHERE id = ?", [id])!;
    const jobs = myJobs(db, id);
    const checklist = [
      { key: "bio", label: "Conte sobre você", done: Boolean(c.bio) },
      { key: "redes", label: "Informe suas redes", done: Boolean(c.instagram || c.tiktok) },
      { key: "portfolio", label: "Suba vídeos no portfólio", done: Boolean(db.get("SELECT 1 FROM portfolio WHERE creator_id = ?", [id])) },
      { key: "endereco", label: "Cadastre o endereço de entrega", done: Boolean(c.address?.cep) },
      { key: "pix", label: "Cadastre sua chave PIX", done: Boolean(c.pix_key) },
    ];
    return {
      creator: { id: c.id, name: c.name, status: c.status, status_note: c.status_note, points: c.points, color: c.color, slug: c.slug, wa_status: c.wa_status },
      level: levelOf(c.points),
      balance: balanceOf(db, id),
      invites: jobs.filter((j) => j.stage === "convidado"),
      active: jobs.filter((j) => !["convidado", "aprovado", "recusou"].includes(j.stage)),
      checklist,
      community_link: settingsOf(db).community_link,
      contract_pending: one(db, "SELECT id FROM contracts WHERE creator_id = ? AND status = 'enviado'", [id]),
      lives: rows(db, "SELECT l.id, l.title, l.starts_at, b.name brand FROM lives l JOIN brands b ON b.id = l.brand_id WHERE l.creator_id = ? AND l.status = 'reservada' AND l.starts_at > ? ORDER BY l.starts_at LIMIT 3", [id, now()]),
    };
  });

  r.get("/api/c/opportunities", cr, ({ env, user }) => {
    const jobs = myJobs(env.db, user!.creator_id!);
    return {
      invites: jobs.filter((j) => j.stage === "convidado"),
      active: jobs.filter((j) => !["convidado", "aprovado", "recusou"].includes(j.stage)),
      done: jobs.filter((j) => j.stage === "aprovado"),
    };
  });
  r.get("/api/c/campaigns/:id", cr, ({ env, params, user }) => {
    const db = env.db;
    const a = one<any>(db, "SELECT * FROM assignments WHERE campaign_id = ? AND creator_id = ?", [Number(params.id), user!.creator_id]);
    if (!a) fail(404, "Campanha não encontrada");
    const k = one<any>(db, "SELECT k.id, k.title, k.kind, k.status, k.briefing, k.goal, k.refs, k.deliverables, k.deadline, k.usage_type, k.usage_months, k.ships_product, k.product, k.points, k.brand_id, COALESCE(a.fee, k.creator_fee) pay, b.commission_pct, b.name brand, b.color brand_color, b.instagram brand_instagram, b.store_url FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN brands b ON b.id = k.brand_id WHERE a.id = ?", [a!.id])!;
    const coupon = one<any>(db, "SELECT code, link_code FROM coupons WHERE creator_id = ? AND brand_id = ?", [user!.creator_id, k.brand_id]);
    const last = one<any>(db, "SELECT id FROM contents WHERE assignment_id = ? ORDER BY version DESC LIMIT 1", [a!.id]);
    const content = last ? contentDetail(env, last.id) : null;
    const me = one<any>(db, "SELECT address FROM creators WHERE id = ?", [user!.creator_id]);
    return {
      campaign: k,
      assignment: { ...a, next_step: NEXT_STEP[a!.stage] ?? "" },
      coupon: coupon ? { ...coupon, link: `${env.publicUrl}/l/${coupon.link_code}` } : null,
      content: content ? { ...content, team_note: undefined, ai_review: undefined, scores: undefined, comments: content.comments } : null,
      address: me?.address ?? null,
      terms: settingsOf(db).creator_terms,
    };
  });
  r.post("/api/c/campaigns/:id/accept", cr, async ({ env, params, body, user }) => {
    if (!body?.accept_terms) fail(400, "Confirme as regras da campanha para entrar.");
    await respondInvite(env, user!, Number(params.id), true, body?.address);
  });
  r.post("/api/c/campaigns/:id/decline", cr, ({ env, params, user }) => respondInvite(env, user!, Number(params.id), false));
  r.post("/api/c/campaigns/:id/received", cr, ({ env, params, user }) => {
    const a = one<any>(env.db, "SELECT id FROM assignments WHERE campaign_id = ? AND creator_id = ?", [Number(params.id), user!.creator_id]);
    if (!a) fail(404, "Campanha não encontrada");
    markDelivered(env, a!.id);
  });
  r.post("/api/c/campaigns/:id/content", cr, ({ env, params, body, user }) => ({ id: submitContent(env, user!, Number(params.id), body) }));
  r.post("/api/c/contents/:id/comments", cr, ({ env, params, body, user }) => {
    const c = one<any>(env.db, "SELECT creator_id FROM contents WHERE id = ?", [Number(params.id)]);
    if (c?.creator_id !== user!.creator_id) fail(404, "Conteúdo não encontrado");
    return addComment(env, user!, Number(params.id), body);
  });

  r.get("/api/c/earnings", cr, ({ env, user }) => {
    const db = env.db;
    const id = user!.creator_id!;
    const s = settingsOf(db);
    const c = one<any>(db, "SELECT referral_code, pix_type, pix_key FROM creators WHERE id = ?", [id])!;
    return {
      balance: balanceOf(db, id),
      min_payout: s.min_payout,
      pix: c.pix_key ? `${c.pix_type ?? "PIX"}: ${c.pix_key}` : null,
      earnings: rows(db, "SELECT e.*, b.name brand FROM earnings e LEFT JOIN brands b ON b.id = e.brand_id WHERE e.creator_id = ? AND e.status <> 'cancelado' ORDER BY e.id DESC LIMIT 200", [id]),
      payouts: rows(db, "SELECT * FROM payouts WHERE creator_id = ? ORDER BY id DESC", [id]),
      sales: rows(db, "SELECT s.order_id, s.amount, s.status, s.ordered_at, s.source, b.name brand, cp.code FROM sales s JOIN brands b ON b.id = s.brand_id LEFT JOIN coupons cp ON cp.id = s.coupon_id WHERE s.creator_id = ? ORDER BY s.ordered_at DESC LIMIT 100", [id]),
      referral: {
        code: c.referral_code,
        link: `${env.publicUrl}/cadastro?ref=${c.referral_code}`,
        pct: s.referral_pct,
        people: rows(db, "SELECT name, status, created_at FROM creators WHERE referred_by = ? ORDER BY id DESC", [id]),
      },
    };
  });
  r.post("/api/c/payouts", cr, ({ env, user }) => {
    const c = one<any>(env.db, "SELECT pix_key FROM creators WHERE id = ?", [user!.creator_id]);
    if (!c?.pix_key) fail(400, "Cadastre sua chave PIX no perfil antes de pedir o pagamento.");
    const s = settingsOf(env.db);
    const bal = balanceOf(env.db, user!.creator_id!);
    if (bal.disponivel < s.min_payout) fail(400, `O mínimo para pedir é ${brl(s.min_payout)}.`);
    const id = createPayout(env, user!.creator_id!, "creator");
    notifyAgency(env.db, "Pedido de pagamento", `${user!.name}: ${brl(bal.disponivel)}`, "/agencia/financeiro", ["financeiro"]);
    return { id };
  });

  r.get("/api/c/links", cr, ({ env, user }) =>
    rows<any>(
      env.db,
      `SELECT cp.*, b.name brand, b.color brand_color, b.store_url, b.commission_pct brand_pct, b.link_days,
        (SELECT COUNT(*) FROM sales WHERE coupon_id = cp.id AND status = 'pago') orders,
        (SELECT COALESCE(SUM(amount),0) FROM sales WHERE coupon_id = cp.id AND status = 'pago') revenue
       FROM coupons cp JOIN brands b ON b.id = cp.brand_id WHERE cp.creator_id = ? ORDER BY b.name`,
      [user!.creator_id],
    ).map((c) => ({ ...c, link: `${env.publicUrl}/l/${c.link_code}`, pct: c.commission_pct ?? c.brand_pct })),
  );

  r.get("/api/c/profile", cr, ({ env, user }) => {
    const c = one<any>(env.db, "SELECT * FROM creators WHERE id = ?", [user!.creator_id])!;
    return {
      creator: c,
      level: levelOf(c.points),
      portfolio: rows(env.db, "SELECT * FROM portfolio WHERE creator_id = ? ORDER BY id DESC", [c.id]),
      contracts: rows(env.db, "SELECT ct.*, b.name brand FROM contracts ct LEFT JOIN brands b ON b.id = ct.brand_id WHERE ct.creator_id = ? AND ct.status <> 'rascunho' ORDER BY ct.id DESC", [c.id]),
      kit_url: `${env.publicUrl}/kit/${c.slug}`,
      kit: kitOf(env.db, c),
    };
  });
  r.put("/api/c/profile", cr, ({ env, body, user }) => {
    const out: any = {};
    for (const k of ["phone", "cpf", "birth", "gender", "city", "uf", "bio", "instagram", "tiktok", "youtube", "pix_type", "pix_key"] as const) if (body?.[k] !== undefined) out[k] = body[k];
    for (const k of ["ig_followers", "tt_followers"] as const) if (body?.[k] !== undefined) out[k] = Number(body[k]) || 0;
    if (Array.isArray(body?.niches)) out.niches = body.niches;
    if (body?.address !== undefined) out.address = body.address;
    if (body?.referral_code && body.referral_code !== undefined) {
      if (!codeAvailable(env.db, body.referral_code, user!.creator_id!)) fail(409, "Esse código não está disponível.");
      out.referral_code = String(body.referral_code).toUpperCase();
    }
    update(env.db, "creators", user!.creator_id!, out);
    if (body?.phone) update(env.db, "users", user!.id, { phone: body.phone });
  });
  r.post("/api/c/portfolio", cr, ({ env, body, user }) => {
    if (!body?.url && !body?.file_key) fail(400, "Envie o vídeo.");
    insert(env.db, "portfolio", { creator_id: user!.creator_id, title: String(body.title || "Vídeo"), file_key: body.file_key ?? null, url: body.url ?? null, thumb: body.thumb ?? null, niche: body.niche ?? null, created_at: now() });
  });
  r.del("/api/c/portfolio/:id", cr, ({ env, params, user }) => {
    env.db.run("DELETE FROM portfolio WHERE id = ? AND creator_id = ?", [Number(params.id), user!.creator_id]);
  });
  r.post("/api/c/contracts/:id/sign", cr, ({ env, params, user, ip }) => {
    const c = one<any>(env.db, "SELECT * FROM contracts WHERE id = ? AND creator_id = ?", [Number(params.id), user!.creator_id]);
    if (!c || c.status !== "enviado") fail(400, "Este contrato não está esperando assinatura.");
    update(env.db, "contracts", c!.id, { status: "assinado", signed_at: now(), signed_ip: ip ?? null, starts_at: c!.starts_at || now() });
    notifyAgency(env.db, "Contrato assinado", user!.name, `/agencia/creators/${user!.creator_id}`);
    logActivity(env.db, user!.name, "Assinou o contrato", { creator_id: user!.creator_id });
  });

  r.get("/api/c/missions", cr, ({ env, user }) => {
    const db = env.db;
    const id = user!.creator_id!;
    const c = one<any>(db, "SELECT points FROM creators WHERE id = ?", [id])!;
    const rank = ranking(db, 200);
    return {
      points: c.points,
      level: levelOf(c.points),
      position: rank.find((x) => x.id === id)?.position ?? null,
      top: rank.slice(0, 10).map((x) => ({ position: x.position, name: x.name.split(" ")[0] + " " + (x.name.split(" ")[1]?.[0] ?? "") + ".", points: x.points, color: x.color, me: x.id === id, level: x.level.name })),
      missions: rows(db, "SELECT m.*, p.status my_status, p.proof FROM missions m LEFT JOIN mission_progress p ON p.mission_id = m.id AND p.creator_id = ? WHERE m.active = 1 ORDER BY CASE WHEN p.status IS NULL THEN 0 ELSE 1 END, m.points DESC", [id]),
      rewards: rows(db, "SELECT * FROM rewards WHERE active = 1 AND (stock IS NULL OR stock > 0) ORDER BY cost"),
      redemptions: rows(db, "SELECT d.*, r.title FROM redemptions d JOIN rewards r ON r.id = d.reward_id WHERE d.creator_id = ? ORDER BY d.id DESC", [id]),
      history: rows(db, "SELECT * FROM points_ledger WHERE creator_id = ? ORDER BY id DESC LIMIT 30", [id]),
    };
  });
  r.post("/api/c/missions/:id", cr, ({ env, params, body, user }) => {
    const m = one<any>(env.db, "SELECT * FROM missions WHERE id = ? AND active = 1", [Number(params.id)]);
    if (!m || m.kind !== "manual") fail(400, "Esta missão é conferida automaticamente.");
    const ex = one<any>(env.db, "SELECT * FROM mission_progress WHERE mission_id = ? AND creator_id = ?", [m!.id, user!.creator_id]);
    if (ex && ex.status !== "recusada") fail(400, "Você já enviou esta missão.");
    if (!String(body?.proof ?? "").trim()) fail(400, "Cole o link ou descreva como cumpriu a missão.");
    if (ex) update(env.db, "mission_progress", ex.id, { status: "enviada", proof: body.proof, created_at: now() });
    else insert(env.db, "mission_progress", { mission_id: m!.id, creator_id: user!.creator_id, status: "enviada", proof: body.proof, created_at: now() });
  });
  r.post("/api/c/rewards/:id/redeem", cr, ({ env, params, user }) => {
    const rw = one<any>(env.db, "SELECT * FROM rewards WHERE id = ? AND active = 1", [Number(params.id)]);
    if (!rw) fail(404, "Recompensa indisponível");
    const c = one<any>(env.db, "SELECT points FROM creators WHERE id = ?", [user!.creator_id])!;
    if (c.points < rw!.cost) fail(400, `Faltam ${rw!.cost - c.points} pontos.`);
    if (rw!.stock !== null && rw!.stock <= 0) fail(400, "Acabou o estoque.");
    insert(env.db, "redemptions", { reward_id: rw!.id, creator_id: user!.creator_id, status: "solicitado", created_at: now() });
    addPoints(env, user!.creator_id!, -rw!.cost, `Resgate: ${rw!.title}`);
    if (rw!.stock !== null) env.db.run("UPDATE rewards SET stock = stock - 1 WHERE id = ?", [rw!.id]);
    notifyAgency(env.db, "Resgate de recompensa", `${user!.name}: ${rw!.title}`, "/agencia/engajamento");
  });

  r.get("/api/c/lives", cr, ({ env, user }) => ({
    open: rows(env.db, "SELECT l.*, b.name brand, b.color brand_color FROM lives l JOIN brands b ON b.id = l.brand_id WHERE l.status = 'aberta' AND l.starts_at > ? ORDER BY l.starts_at LIMIT 60", [now()]),
    mine: rows(env.db, "SELECT l.*, b.name brand, b.color brand_color FROM lives l JOIN brands b ON b.id = l.brand_id WHERE l.creator_id = ? ORDER BY l.starts_at DESC LIMIT 30", [user!.creator_id]),
  }));
  r.post("/api/c/lives/:id/book", cr, ({ env, params, user }) => {
    const res = env.db.run("UPDATE lives SET creator_id = ?, status = 'reservada' WHERE id = ? AND status = 'aberta' AND starts_at > ?", [user!.creator_id, Number(params.id), now()]);
    if (!res.changes) fail(409, "Alguém reservou esse horário antes.");
    notifyAgency(env.db, "Live reservada", user!.name, "/agencia/lives");
  });
  r.post("/api/c/lives/:id/cancel", cr, ({ env, params, user }) => {
    const l = one<any>(env.db, "SELECT * FROM lives WHERE id = ? AND creator_id = ?", [Number(params.id), user!.creator_id]);
    if (!l || l.status !== "reservada") fail(400, "Reserva não encontrada.");
    if (l!.starts_at < addDays(now(), 1)) fail(400, "Dá para cancelar até 24 horas antes. Fale com a agência.");
    update(env.db, "lives", l!.id, { creator_id: null, status: "aberta" });
  });
}

function myJobs(db: any, creatorId: number) {
  return rows<any>(
    db,
    `SELECT a.*, k.title, k.kind, k.deadline, k.status campaign_status, k.ships_product, k.points, COALESCE(a.fee, k.creator_fee) pay, b.name brand, b.color brand_color,
      (SELECT status FROM contents WHERE assignment_id = a.id ORDER BY version DESC LIMIT 1) content_status
     FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN brands b ON b.id = k.brand_id
     WHERE a.creator_id = ? AND k.status <> 'cancelada' ORDER BY a.updated_at DESC`,
    [creatorId],
  ).map((j) => ({ ...j, next_step: NEXT_STEP[j.stage] ?? "" }));
}
