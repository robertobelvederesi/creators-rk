// Painel da agência: início, quadro, campanhas, aprovações, creators, segmentos, marcas e contratos.
import { agencyDecide, addComment, contentDetail, ensureCoupon, inviteCreators, markDelivered, setStage, shipProduct, STAGES } from "../campaigns.js";
import { insert, one, rows, update } from "../db.js";
import type { Router } from "../router.js";
import { addPoints, balanceOf, levelOf, logActivity, notifyCreator, segmentMembers, waEvent } from "../services.js";
import { settingsOf } from "../settings.js";
import { addDays, fail, monthOf, now, randomToken, slugify } from "../util.js";
import { addCreatorToGroups } from "../whatsapp.js";
import { kitOf } from "./auth.js";

const A = ["agency"] as const;
const ag = [...A] as ["agency"];
const num = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));

export function creatorRow(c: any, db: any) {
  const rating = db.get("SELECT ROUND(AVG(stars),1) avg FROM ratings WHERE creator_id = ?", [c.id]);
  return { ...c, level: levelOf(c.points), followers: Math.max(c.ig_followers ?? 0, c.tt_followers ?? 0), rating: rating?.avg ?? null };
}

export function agencyRoutes(r: Router) {
  /* ---------- Início ---------- */
  r.get("/api/a/dashboard", ag, ({ env }) => {
    const db = env.db;
    const n = (sql: string, p: any[] = []) => Number(db.get<any>(sql, p)?.n ?? 0);
    const month = monthOf(now());
    const monthStart = new Date(`${month}-01T03:00:00.000Z`).toISOString();
    const late = rows(
      db,
      `SELECT a.id, a.due_at, a.stage, k.title, k.id campaign_id, cr.name creator, cr.color, b.name brand FROM assignments a
       JOIN campaigns k ON k.id = a.campaign_id JOIN creators cr ON cr.id = a.creator_id JOIN brands b ON b.id = k.brand_id
       WHERE a.stage IN ('aceito','produto_enviado','gravando','ajustes') AND a.due_at IS NOT NULL ORDER BY a.due_at LIMIT 8`,
    );
    const weeks = [...Array(8)].map((_, i) => {
      const end = addDays(now(), -7 * i);
      const start = addDays(end, -7);
      return { label: new Date(start).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), value: n("SELECT COUNT(*) n FROM contents WHERE status = 'aprovado' AND decided_at > ? AND decided_at <= ?", [start, end]) };
    }).reverse();
    const revenue = Number(db.get<any>("SELECT COALESCE(SUM(price),0) s FROM campaigns WHERE status <> 'cancelada' AND COALESCE(published_at, created_at) >= ?", [monthStart])?.s ?? 0);
    const fees = Number(db.get<any>("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE kind IN ('cache','fixo') AND status <> 'cancelado' AND created_at >= ?", [monthStart])?.s ?? 0);
    return {
      kpis: {
        creators_ativos: n("SELECT COUNT(*) n FROM creators WHERE status = 'ativo'"),
        creators_pendentes: n("SELECT COUNT(*) n FROM creators WHERE status = 'pendente'"),
        campanhas_ativas: n("SELECT COUNT(*) n FROM campaigns WHERE status IN ('aberta','producao')"),
        campanhas_solicitadas: n("SELECT COUNT(*) n FROM campaigns WHERE status = 'solicitada'"),
        revisar: n("SELECT COUNT(*) n FROM contents WHERE status = 'revisao_interna'"),
        com_marca: n("SELECT COUNT(*) n FROM contents WHERE status = 'revisao_marca'"),
        atrasados: n("SELECT COUNT(*) n FROM assignments WHERE stage IN ('aceito','produto_enviado','gravando','ajustes') AND due_at < ?", [now()]),
        a_enviar: n("SELECT COUNT(*) n FROM assignments WHERE ship_status = 'a_enviar'"),
        vendas_mes: Number(db.get<any>("SELECT COALESCE(SUM(amount),0) s FROM sales WHERE status = 'pago' AND ordered_at >= ?", [monthStart])?.s ?? 0),
        receita_mes: revenue,
        custo_creators_mes: fees,
        margem_mes: revenue - fees,
        repasses_pendentes: n("SELECT COUNT(*) n FROM payouts WHERE status IN ('solicitado','aprovado')"),
        direitos_vencendo: n("SELECT COUNT(*) n FROM contents WHERE status = 'aprovado' AND usage_end <= ?", [addDays(now(), 30)]),
        wa_nao_lidas: n("SELECT COUNT(*) n FROM wa_messages WHERE direction = 'in' AND read = 0"),
      },
      wa: env.wa.status().state,
      deadlines: late,
      weeks,
      requests: rows(db, "SELECT k.id, k.title, k.created_at, b.name brand, b.color FROM campaigns k JOIN brands b ON b.id = k.brand_id WHERE k.status = 'solicitada' ORDER BY k.id DESC LIMIT 5"),
      activity: rows(db, "SELECT * FROM activity ORDER BY id DESC LIMIT 12"),
    };
  });

  /* ---------- Quadro de produção ---------- */
  r.get("/api/a/board", ag, ({ env, query }) => {
    const where = ["a.stage <> 'recusou'", "k.status IN ('aberta','producao','concluida')"];
    const p: any[] = [];
    if (query.brand_id) (where.push("k.brand_id = ?"), p.push(Number(query.brand_id)));
    if (query.campaign_id) (where.push("k.id = ?"), p.push(Number(query.campaign_id)));
    if (!query.all) where.push(`(a.stage <> 'aprovado' OR a.updated_at > '${addDays(now(), -14)}')`);
    const list = rows(
      env.db,
      `SELECT a.*, k.title campaign, k.brand_id, b.name brand, b.color brand_color, cr.name creator, cr.color creator_color,
        (SELECT thumb FROM contents WHERE assignment_id = a.id ORDER BY version DESC LIMIT 1) thumb,
        (SELECT id FROM contents WHERE assignment_id = a.id ORDER BY version DESC LIMIT 1) content_id
       FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN brands b ON b.id = k.brand_id JOIN creators cr ON cr.id = a.creator_id
       WHERE ${where.join(" AND ")} ORDER BY a.due_at`,
      p,
    );
    return { stages: STAGES, items: list, now: now() };
  });
  r.post("/api/a/assignments/:id/stage", ag, ({ env, params, body, user }) => {
    if (!STAGES.some((s) => s.key === body?.stage)) fail(400, "Etapa inválida");
    setStage(env, Number(params.id), body.stage);
    const a = one<any>(env.db, "SELECT creator_id, campaign_id FROM assignments WHERE id = ?", [Number(params.id)]);
    logActivity(env.db, user!.name, `Moveu para ${STAGES.find((s) => s.key === body.stage)!.label}`, { creator_id: a?.creator_id, campaign_id: a?.campaign_id });
  });
  r.put("/api/a/assignments/:id", ag, ({ env, params, body }) => {
    update(env.db, "assignments", Number(params.id), { fee: num(body?.fee) ?? undefined, due_at: body?.due_at || undefined, updated_at: now() });
  });
  r.del("/api/a/assignments/:id", ag, ({ env, params }) => {
    const a = one<any>(env.db, "SELECT stage FROM assignments WHERE id = ?", [Number(params.id)]);
    if (a && !["convidado", "recusou"].includes(a.stage)) fail(400, "Só dá para tirar quem ainda não aceitou.");
    env.db.run("DELETE FROM assignments WHERE id = ?", [Number(params.id)]);
  });
  r.get("/api/a/shipping", ag, ({ env }) =>
    rows(
      env.db,
      `SELECT a.id, a.ship_status, a.tracking, a.shipped_at, a.delivered_at, a.accepted_at, a.campaign_id, k.title campaign, k.product, b.name brand, b.color brand_color,
        cr.id creator_id, cr.name creator, cr.color creator_color, cr.phone, cr.address, cr.city, cr.uf
       FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN brands b ON b.id = k.brand_id JOIN creators cr ON cr.id = a.creator_id
       WHERE a.ship_status IS NOT NULL ORDER BY CASE a.ship_status WHEN 'a_enviar' THEN 0 WHEN 'enviado' THEN 1 ELSE 2 END, a.accepted_at DESC LIMIT 200`,
    ),
  );
  r.post("/api/a/assignments/:id/ship", ag, ({ env, params, body, user }) => shipProduct(env, Number(params.id), String(body?.tracking ?? ""), user!.name));
  r.post("/api/a/assignments/:id/delivered", ag, ({ env, params }) => markDelivered(env, Number(params.id)));

  /* ---------- Campanhas ---------- */
  r.get("/api/a/campaigns", ag, ({ env, query }) => {
    const where: string[] = [];
    const p: any[] = [];
    if (query.status) (where.push("k.status = ?"), p.push(query.status));
    if (query.brand_id) (where.push("k.brand_id = ?"), p.push(Number(query.brand_id)));
    return rows(
      env.db,
      `SELECT k.*, b.name brand, b.color brand_color,
        (SELECT COUNT(*) FROM assignments WHERE campaign_id = k.id AND stage <> 'recusou') creators,
        (SELECT COUNT(*) FROM assignments WHERE campaign_id = k.id AND stage = 'aprovado') approved,
        (SELECT COUNT(*) FROM contents WHERE campaign_id = k.id AND status IN ('revisao_interna','revisao_marca')) reviewing,
        (SELECT COALESCE(SUM(COALESCE(fee, k.creator_fee)),0) FROM assignments WHERE campaign_id = k.id AND stage NOT IN ('recusou','convidado')) cost
       FROM campaigns k JOIN brands b ON b.id = k.brand_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY CASE k.status WHEN 'solicitada' THEN 0 WHEN 'producao' THEN 1 WHEN 'aberta' THEN 2 ELSE 3 END, k.id DESC`,
      p,
    );
  });
  r.post("/api/a/campaigns", ag, ({ env, body, user }) => {
    if (!body?.brand_id || !String(body?.title ?? "").trim()) fail(400, "Escolha a marca e dê um nome para a campanha.");
    const s = settingsOf(env.db);
    const id = insert(env.db, "campaigns", { ...campaignFields(body), creator_fee: num(body.creator_fee) ?? s.default_fee, status: body.publish ? "aberta" : "solicitada", requested_by: user!.id, created_at: now(), published_at: body.publish ? now() : null });
    logActivity(env.db, user!.name, `Criou a campanha ${body.title}`, { campaign_id: id, brand_id: Number(body.brand_id) });
    return { id };
  });
  r.get("/api/a/campaigns/:id", ag, ({ env, params }) => campaignDetail(env.db, Number(params.id)));
  r.put("/api/a/campaigns/:id", ag, ({ env, params, body }) => {
    update(env.db, "campaigns", Number(params.id), campaignFields(body));
  });
  r.post("/api/a/campaigns/:id/status", ag, ({ env, params, body }) => {
    if (!["solicitada", "aberta", "producao", "concluida", "cancelada"].includes(body?.status)) fail(400, "Situação inválida");
    update(env.db, "campaigns", Number(params.id), { status: body.status, published_at: body.status === "aberta" ? now() : undefined });
  });
  r.post("/api/a/campaigns/:id/invite", ag, ({ env, params, body, user }) => {
    let ids: number[] = Array.isArray(body?.creator_ids) ? body.creator_ids.map(Number) : [];
    if (body?.segment_id) {
      const seg = one<any>(env.db, "SELECT rule FROM segments WHERE id = ?", [Number(body.segment_id)]);
      ids = ids.concat(segmentMembers(env.db, seg?.rule ?? {}).map((c: any) => c.id));
    }
    const n = inviteCreators(env, Number(params.id), [...new Set(ids)], user!.name);
    return { invited: n };
  });

  /* ---------- Aprovações ---------- */
  r.get("/api/a/contents", ag, ({ env, query }) => {
    const status = String(query.status || "revisao_interna");
    const where = ["ct.status = ?"];
    const p: any[] = [status];
    if (query.brand_id) (where.push("ct.brand_id = ?"), p.push(Number(query.brand_id)));
    return rows(
      env.db,
      `SELECT ct.*, k.title campaign, b.name brand, b.color brand_color, cr.name creator, cr.color creator_color FROM contents ct
       JOIN campaigns k ON k.id = ct.campaign_id JOIN brands b ON b.id = ct.brand_id JOIN creators cr ON cr.id = ct.creator_id
       WHERE ${where.join(" AND ")} ORDER BY ct.id ${status === "revisao_interna" ? "ASC" : "DESC"} LIMIT 200`,
      p,
    );
  });
  r.get("/api/a/contents/:id", ag, ({ env, params }) => {
    const d = contentDetail(env, Number(params.id));
    const rules = rows(env.db, "SELECT * FROM review_rules WHERE brand_id IS NULL OR brand_id = ? ORDER BY id DESC LIMIT 20", [d.brand_id]);
    return { ...d, rules };
  });
  r.post("/api/a/contents/:id/decide", ag, ({ env, params, body, user }) => agencyDecide(env, user!, Number(params.id), body));
  r.post("/api/a/contents/:id/comments", ag, ({ env, params, body, user }) => addComment(env, user!, Number(params.id), body));
  r.post("/api/a/contents/:id/metrics", ag, ({ env, params, body }) => {
    update(env.db, "contents", Number(params.id), { views: num(body?.views) ?? undefined, likes: num(body?.likes) ?? undefined, post_url: body?.post_url || undefined });
  });
  r.get("/api/a/review-rules", ag, ({ env }) => rows(env.db, "SELECT r.*, b.name brand FROM review_rules r LEFT JOIN brands b ON b.id = r.brand_id ORDER BY r.id DESC"));
  r.del("/api/a/review-rules/:id", ag, ({ env, params }) => {
    env.db.run("DELETE FROM review_rules WHERE id = ?", [Number(params.id)]);
  });

  /* ---------- Creators ---------- */
  r.get("/api/a/creators", ag, ({ env, query }) => {
    let list = rows<any>(
      env.db,
      `SELECT c.*, (SELECT COUNT(*) FROM assignments WHERE creator_id = c.id AND stage NOT IN ('recusou','convidado')) campaigns,
        (SELECT COUNT(*) FROM contents WHERE creator_id = c.id AND status = 'aprovado') videos
       FROM creators c ORDER BY CASE c.status WHEN 'pendente' THEN 0 ELSE 1 END, c.name`,
    ).map((c) => creatorRow(c, env.db));
    const q = String(query.q ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (q) list = list.filter((c) => `${c.name} ${c.email} ${c.instagram ?? ""} ${c.referral_code ?? ""} ${c.phone ?? ""} ${c.city ?? ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q));
    if (query.status) list = list.filter((c) => c.status === query.status);
    if (query.niche) list = list.filter((c) => (c.niches ?? []).includes(query.niche));
    if (query.segment_id) {
      const seg = one<any>(env.db, "SELECT rule FROM segments WHERE id = ?", [Number(query.segment_id)]);
      const ids = new Set(segmentMembers(env.db, seg?.rule ?? {}).map((c: any) => c.id));
      list = list.filter((c) => ids.has(c.id));
    }
    return list;
  });
  r.post("/api/a/creators", ag, ({ env, body, user }) => {
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!body?.name || !email) fail(400, "Nome e e-mail são obrigatórios.");
    if (env.db.get("SELECT 1 FROM users WHERE email = ?", [email])) fail(409, "Já existe um acesso com esse e-mail.");
    let slug = slugify(body.name);
    if (env.db.get("SELECT 1 FROM creators WHERE slug = ?", [slug])) slug += "-" + Math.floor(Math.random() * 900 + 100);
    const code = String(body.code || body.name.split(" ")[0]).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) + Math.floor(Math.random() * 90 + 10);
    const id = insert(env.db, "creators", {
      ...creatorFields(body), slug, name: body.name, email, referral_code: code, status: "ativo", approved_at: now(), created_at: now(),
    });
    insert(env.db, "users", { email, name: body.name, phone: body.phone ?? null, role: "creator", creator_id: id, created_at: now() });
    logActivity(env.db, user!.name, "Cadastrou o creator", { creator_id: id });
    return { id };
  });
  r.get("/api/a/creators/:id", ag, ({ env, params }) => {
    const db = env.db;
    const id = Number(params.id);
    const c = one<any>(db, "SELECT * FROM creators WHERE id = ?", [id]);
    if (!c) fail(404, "Creator não encontrado");
    return {
      creator: creatorRow(c, db),
      kit: kitOf(db, c),
      balance: balanceOf(db, id),
      referrer: c.referred_by ? one(db, "SELECT id, name FROM creators WHERE id = ?", [c.referred_by]) : null,
      referrals: rows(db, "SELECT id, name, status FROM creators WHERE referred_by = ?", [id]),
      coupons: rows(db, `SELECT cp.*, b.name brand, (SELECT COUNT(*) FROM sales WHERE coupon_id = cp.id AND status = 'pago') orders,
        (SELECT COALESCE(SUM(amount),0) FROM sales WHERE coupon_id = cp.id AND status = 'pago') revenue FROM coupons cp JOIN brands b ON b.id = cp.brand_id WHERE cp.creator_id = ?`, [id]),
      assignments: rows(db, "SELECT a.*, k.title, k.status campaign_status, b.name brand, b.color brand_color FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN brands b ON b.id = k.brand_id WHERE a.creator_id = ? ORDER BY a.id DESC", [id]),
      contents: rows(db, "SELECT ct.id, ct.title, ct.status, ct.thumb, ct.url, ct.version, ct.created_at, b.name brand FROM contents ct JOIN brands b ON b.id = ct.brand_id WHERE ct.creator_id = ? AND ct.status <> 'substituido' ORDER BY ct.id DESC", [id]),
      earnings: rows(db, "SELECT e.*, b.name brand FROM earnings e LEFT JOIN brands b ON b.id = e.brand_id WHERE e.creator_id = ? ORDER BY e.id DESC LIMIT 100", [id]),
      payouts: rows(db, "SELECT * FROM payouts WHERE creator_id = ? ORDER BY id DESC", [id]),
      contracts: rows(db, "SELECT ct.*, b.name brand FROM contracts ct LEFT JOIN brands b ON b.id = ct.brand_id WHERE ct.creator_id = ? ORDER BY ct.id DESC", [id]),
      ratings: rows(db, "SELECT r.*, b.name brand FROM ratings r JOIN brands b ON b.id = r.brand_id WHERE r.creator_id = ? ORDER BY r.id DESC", [id]),
      points: rows(db, "SELECT * FROM points_ledger WHERE creator_id = ? ORDER BY id DESC LIMIT 30", [id]),
      activity: rows(db, "SELECT * FROM activity WHERE creator_id = ? ORDER BY id DESC LIMIT 40", [id]),
      messages: rows(db, "SELECT * FROM wa_messages WHERE creator_id = ? ORDER BY id DESC LIMIT 20", [id]).reverse(),
    };
  });
  r.put("/api/a/creators/:id", ag, ({ env, params, body }) => {
    update(env.db, "creators", Number(params.id), creatorFields(body));
    if (body?.name || body?.phone) update(env.db, "users", Number(params.id), { name: body.name, phone: body.phone }, "creator_id");
  });
  r.post("/api/a/creators/:id/status", ag, async ({ env, params, body, user }) => {
    const id = Number(params.id);
    const status = String(body?.status);
    if (!["ativo", "recusado", "pausado", "pendente"].includes(status)) fail(400, "Situação inválida");
    const c = one<any>(env.db, "SELECT * FROM creators WHERE id = ?", [id]);
    if (!c) fail(404, "Creator não encontrado");
    update(env.db, "creators", id, { status, status_note: body?.note ?? null, approved_at: status === "ativo" && !c.approved_at ? now() : undefined });
    env.db.run("UPDATE users SET active = ? WHERE creator_id = ?", [status === "recusado" ? 0 : 1, id]);
    logActivity(env.db, user!.name, { ativo: "Aprovou o cadastro", recusado: "Recusou o cadastro", pausado: "Pausou o creator", pendente: "Voltou para análise" }[status]!, { creator_id: id });
    if (status === "ativo" && c.status !== "ativo") {
      notifyCreator(env.db, id, "Cadastro aprovado!", "Suas oportunidades aparecem aqui e no seu WhatsApp.", "/app");
      const s = settingsOf(env.db);
      waEvent(env, "boas_vindas", id, { link: s.community_link || `${env.publicUrl}/app` });
      if (s.wa_auto_add) return addCreatorToGroups(env, id);
    }
  });
  r.post("/api/a/creators/:id/points", ag, ({ env, params, body, user }) => {
    const pts = Number(body?.points);
    if (!pts) fail(400, "Informe os pontos.");
    addPoints(env, Number(params.id), pts, String(body?.reason || `Ajuste manual · ${user!.name}`));
  });
  r.post("/api/a/creators/:id/coupon", ag, ({ env, params, body }) => {
    const cp = ensureCoupon(env, Number(params.id), Number(body?.brand_id));
    if (body?.code && body.code !== cp.code) {
      const code = String(body.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (env.db.get("SELECT 1 FROM coupons WHERE brand_id = ? AND code = ? AND id <> ?", [cp.brand_id, code, cp.id])) fail(409, "Esse cupom já existe nesta marca.");
      update(env.db, "coupons", cp.id, { code });
    }
    if (body?.commission_pct !== undefined) update(env.db, "coupons", cp.id, { commission_pct: num(body.commission_pct) });
  });
  r.get("/api/a/creators-export", ag, ({ env }) => {
    const list = rows<any>(env.db, "SELECT * FROM creators ORDER BY name").map((c) => creatorRow(c, env.db));
    const header = ["Nome", "E-mail", "WhatsApp", "Cidade", "UF", "Nichos", "Instagram", "Seguidores IG", "TikTok", "Seguidores TT", "Nível", "Pontos", "Situação", "Código", "PIX"];
    return {
      header,
      rows: list.map((c) => [c.name, c.email, c.phone, c.city, c.uf, (c.niches ?? []).join(", "), c.instagram, c.ig_followers, c.tiktok, c.tt_followers, c.level.name, c.points, c.status, c.referral_code, c.pix_key]),
    };
  });

  /* ---------- Segmentos ---------- */
  r.get("/api/a/segments", ag, ({ env }) =>
    rows<any>(env.db, "SELECT * FROM segments ORDER BY name").map((s) => ({ ...s, members: segmentMembers(env.db, s.rule ?? {}).length })),
  );
  r.post("/api/a/segments/preview", ag, ({ env, body }) => segmentMembers(env.db, body?.rule ?? {}).map((c: any) => creatorRow(c, env.db)));
  r.post("/api/a/segments", ag, ({ env, body }) => {
    if (!String(body?.name ?? "").trim()) fail(400, "Dê um nome ao segmento.");
    return { id: insert(env.db, "segments", { name: body.name.trim(), rule: body.rule ?? {}, color: body.color ?? "#5b3fd6", created_at: now() }) };
  });
  r.put("/api/a/segments/:id", ag, ({ env, params, body }) => update(env.db, "segments", Number(params.id), { name: body?.name, rule: body?.rule, color: body?.color }));
  r.del("/api/a/segments/:id", ag, ({ env, params }) => {
    env.db.run("DELETE FROM segments WHERE id = ?", [Number(params.id)]);
  });

  /* ---------- Marcas ---------- */
  r.get("/api/a/brands", ag, ({ env }) =>
    rows(
      env.db,
      `SELECT b.*, (SELECT COUNT(*) FROM campaigns WHERE brand_id = b.id AND status <> 'cancelada') campaigns,
        (SELECT COUNT(*) FROM contents WHERE brand_id = b.id AND status = 'aprovado') videos,
        (SELECT COALESCE(SUM(price),0) FROM campaigns WHERE brand_id = b.id AND status <> 'cancelada') revenue,
        (SELECT COALESCE(SUM(amount),0) FROM sales WHERE brand_id = b.id AND status = 'pago') sales,
        (SELECT COUNT(*) FROM campaigns WHERE brand_id = b.id AND status = 'solicitada') requests
       FROM brands b ORDER BY b.status, b.name`,
    ),
  );
  r.post("/api/a/brands", ag, ({ env, body }) => {
    if (!String(body?.name ?? "").trim()) fail(400, "Dê o nome da marca.");
    return { id: insert(env.db, "brands", { ...brandFields(body), webhook_token: randomToken(16), created_at: now() }) };
  });
  r.get("/api/a/brands/:id", ag, ({ env, params }) => {
    const id = Number(params.id);
    const b = one<any>(env.db, "SELECT * FROM brands WHERE id = ?", [id]);
    if (!b) fail(404, "Marca não encontrada");
    return {
      brand: { ...b, webhook_url: `${env.publicUrl}/api/webhooks/vendas/${b.webhook_token}` },
      users: rows(env.db, "SELECT id, name, email, phone, team_role, active, last_login_at FROM users WHERE brand_id = ? AND role = 'brand'", [id]),
      campaigns: rows(env.db, "SELECT id, title, status, price, deadline, created_at FROM campaigns WHERE brand_id = ? ORDER BY id DESC", [id]),
      creators: rows(env.db, "SELECT DISTINCT cr.id, cr.name, cr.color FROM assignments a JOIN campaigns k ON k.id = a.campaign_id JOIN creators cr ON cr.id = a.creator_id WHERE k.brand_id = ? AND a.stage <> 'recusou'", [id]),
      coupons: rows(env.db, "SELECT cp.code, cp.clicks, cr.name creator, (SELECT COALESCE(SUM(amount),0) FROM sales WHERE coupon_id = cp.id AND status='pago') revenue FROM coupons cp JOIN creators cr ON cr.id = cp.creator_id WHERE cp.brand_id = ? ORDER BY revenue DESC", [id]),
      favorites: rows(env.db, "SELECT cr.id, cr.name FROM favorites f JOIN creators cr ON cr.id = f.creator_id WHERE f.brand_id = ?", [id]),
    };
  });
  r.put("/api/a/brands/:id", ag, ({ env, params, body }) => update(env.db, "brands", Number(params.id), brandFields(body)));
  r.post("/api/a/brands/:id/users", ag, ({ env, params, body }) => {
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!body?.name || !email) fail(400, "Nome e e-mail são obrigatórios.");
    if (env.db.get("SELECT 1 FROM users WHERE email = ?", [email])) fail(409, "Já existe um acesso com esse e-mail.");
    insert(env.db, "users", { email, name: body.name, phone: body.phone ?? null, role: "brand", team_role: body.team_role || "gestor", brand_id: Number(params.id), created_at: now() });
  });
  r.put("/api/a/users/:id", ag, ({ env, params, body }) => {
    update(env.db, "users", Number(params.id), { active: body?.active === undefined ? undefined : Boolean(body.active), team_role: body?.team_role, name: body?.name });
    if (body?.active === false) env.db.run("DELETE FROM sessions WHERE user_id = ?", [Number(params.id)]);
  });

  /* ---------- Contratos ---------- */
  r.get("/api/a/contracts", ag, ({ env }) =>
    rows(env.db, "SELECT ct.*, cr.name creator, cr.color, b.name brand FROM contracts ct JOIN creators cr ON cr.id = ct.creator_id LEFT JOIN brands b ON b.id = ct.brand_id ORDER BY CASE ct.status WHEN 'enviado' THEN 0 WHEN 'rascunho' THEN 1 WHEN 'assinado' THEN 2 ELSE 3 END, ct.id DESC"),
  );
  r.post("/api/a/contracts", ag, ({ env, body }) => {
    if (!body?.creator_id) fail(400, "Escolha o creator.");
    return { id: insert(env.db, "contracts", { ...contractFields(body), creator_id: Number(body.creator_id), status: "rascunho", created_at: now() }) };
  });
  r.put("/api/a/contracts/:id", ag, ({ env, params, body }) => {
    const c = one<any>(env.db, "SELECT status FROM contracts WHERE id = ?", [Number(params.id)]);
    if (c?.status === "assinado" || c?.status === "encerrado") fail(400, "Contrato assinado não muda. Encerre e crie outro.");
    update(env.db, "contracts", Number(params.id), contractFields(body));
  });
  r.post("/api/a/contracts/:id/send", ag, ({ env, params, user }) => {
    const c = one<any>(env.db, "SELECT * FROM contracts WHERE id = ?", [Number(params.id)]);
    if (!c) fail(404, "Contrato não encontrado");
    update(env.db, "contracts", c.id, { status: "enviado" });
    notifyCreator(env.db, c.creator_id, "Contrato para assinar", "Leia e assine pelo app.", "/app/perfil?aba=contrato");
    logActivity(env.db, user!.name, "Enviou contrato para assinar", { creator_id: c.creator_id });
  });
  r.post("/api/a/contracts/:id/end", ag, ({ env, params }) => update(env.db, "contracts", Number(params.id), { status: "encerrado", ends_at: now() }));
  r.del("/api/a/contracts/:id", ag, ({ env, params }) => {
    env.db.run("DELETE FROM contracts WHERE id = ? AND status = 'rascunho'", [Number(params.id)]);
  });
}

export function campaignDetail(db: any, id: number) {
  const k = one<any>(db, "SELECT k.*, b.name brand, b.color brand_color, b.commission_pct FROM campaigns k JOIN brands b ON b.id = k.brand_id WHERE k.id = ?", [id]);
  if (!k) fail(404, "Campanha não encontrada");
  const assignments = rows<any>(
    db,
    `SELECT a.*, cr.name creator, cr.color creator_color, cr.slug, cr.ig_followers, cr.tt_followers, cr.city, cr.uf, cr.points,
      cp.code coupon, cp.clicks, (SELECT COALESCE(SUM(amount),0) FROM sales WHERE coupon_id = cp.id AND status = 'pago') sales
     FROM assignments a JOIN creators cr ON cr.id = a.creator_id LEFT JOIN coupons cp ON cp.creator_id = a.creator_id AND cp.brand_id = ?
     WHERE a.campaign_id = ? ORDER BY a.id`,
    [k!.brand_id, id],
  ).map((a) => ({
    ...a,
    level: levelOf(a.points),
    content: one(db, "SELECT id, status, version, thumb, url, auto_check, ai_review FROM contents WHERE assignment_id = ? ORDER BY version DESC LIMIT 1", [a.id]) ?? null,
  }));
  return { campaign: k, assignments };
}

function campaignFields(b: any) {
  return {
    brand_id: b?.brand_id ? Number(b.brand_id) : undefined,
    title: b?.title?.trim(),
    kind: b?.kind,
    briefing: b?.briefing,
    goal: b?.goal,
    refs: b?.refs,
    deliverables: b?.deliverables,
    creators_needed: num(b?.creators_needed) ?? undefined,
    deadline: b?.deadline || undefined,
    price: num(b?.price) ?? undefined,
    creator_fee: num(b?.creator_fee) ?? undefined,
    usage_type: b?.usage_type,
    usage_months: num(b?.usage_months) ?? undefined,
    revisions_limit: num(b?.revisions_limit) ?? undefined,
    ships_product: b?.ships_product === undefined ? undefined : Boolean(b.ships_product),
    product: b?.product,
    segment_id: num(b?.segment_id) ?? undefined,
    points: num(b?.points) ?? undefined,
  };
}
function creatorFields(b: any) {
  const f = ["name", "phone", "cpf", "birth", "gender", "city", "uf", "bio", "instagram", "tiktok", "youtube", "pix_type", "pix_key", "notes"] as const;
  const out: any = {};
  for (const k of f) if (b?.[k] !== undefined) out[k] = b[k];
  for (const k of ["ig_followers", "tt_followers", "price_video", "engagement"] as const) if (b?.[k] !== undefined) out[k] = num(b[k]);
  if (b?.niches !== undefined) out.niches = b.niches;
  if (b?.tags !== undefined) out.tags = b.tags;
  if (b?.address !== undefined) out.address = b.address;
  return out;
}
function brandFields(b: any) {
  const out: any = {};
  for (const k of ["name", "segment", "site", "store_url", "instagram", "color", "contact_name", "contact_email", "contact_phone", "status", "notes"] as const) if (b?.[k] !== undefined) out[k] = b[k];
  for (const k of ["commission_pct", "release_days", "link_days", "cpm", "revisions_limit"] as const) if (b?.[k] !== undefined && b[k] !== "") out[k] = Number(b[k]);
  return out;
}
function contractFields(b: any) {
  return {
    brand_id: b?.brand_id === undefined ? undefined : num(b.brand_id),
    kind: b?.kind,
    monthly_fee: num(b?.monthly_fee) ?? undefined,
    commission_pct: b?.commission_pct === undefined ? undefined : num(b.commission_pct),
    videos_month: num(b?.videos_month) ?? undefined,
    starts_at: b?.starts_at || undefined,
    ends_at: b?.ends_at || undefined,
    terms: b?.terms,
  };
}
