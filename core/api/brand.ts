// Portal da marca: pedir campanhas, aprovar vídeos, biblioteca, vitrine de creators e resultados.
import { addComment, brandDecide, contentDetail } from "../campaigns.js";
import { insert, one, rows, update } from "../db.js";
import type { Router } from "../router.js";
import { levelOf, logActivity, notifyAgency } from "../services.js";
import { addDays, fail, monthOf, now } from "../util.js";
import { results } from "./agency2.js";
import { kitOf } from "./auth.js";

const br: ["brand"] = ["brand"];

export function brandRoutes(r: Router) {
  r.get("/api/b/dashboard", br, ({ env, user }) => {
    const db = env.db;
    const b = user!.brand_id!;
    const n = (sql: string, p: any[] = []) => Number(db.get<any>(sql, [b, ...p])?.n ?? 0);
    const monthStart = new Date(`${monthOf(now())}-01T03:00:00.000Z`).toISOString();
    return {
      brand: one(db, "SELECT id, name, color FROM brands WHERE id = ?", [b]),
      kpis: {
        ativas: n("SELECT COUNT(*) n FROM campaigns WHERE brand_id = ? AND status IN ('solicitada','aberta','producao')"),
        aprovar: n("SELECT COUNT(*) n FROM contents WHERE brand_id = ? AND status = 'revisao_marca'"),
        videos: n("SELECT COUNT(*) n FROM contents WHERE brand_id = ? AND status = 'aprovado'"),
        views: n("SELECT COALESCE(SUM(views),0) n FROM contents WHERE brand_id = ? AND status = 'aprovado'"),
        vendas_mes: n("SELECT COALESCE(SUM(amount),0) n FROM sales WHERE brand_id = ? AND status = 'pago' AND ordered_at >= ?", [monthStart]),
        pedidos_mes: n("SELECT COUNT(*) n FROM sales WHERE brand_id = ? AND status = 'pago' AND ordered_at >= ?", [monthStart]),
        vencendo: n("SELECT COUNT(*) n FROM contents WHERE brand_id = ? AND status = 'aprovado' AND usage_end <= ?", [addDays(now(), 30)]),
      },
      review: rows(db, "SELECT ct.id, ct.title, ct.thumb, ct.url, ct.version, ct.created_at, k.title campaign, cr.name creator, cr.color creator_color FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id JOIN creators cr ON cr.id = ct.creator_id WHERE ct.brand_id = ? AND ct.status = 'revisao_marca' ORDER BY ct.id", [b]),
      campaigns: brandCampaigns(db, b).filter((c: any) => c.status !== "concluida" && c.status !== "cancelada"),
      recent: rows(db, "SELECT ct.id, ct.title, ct.thumb, ct.url, cr.name creator, cr.color creator_color FROM contents ct JOIN creators cr ON cr.id = ct.creator_id WHERE ct.brand_id = ? AND ct.status = 'aprovado' ORDER BY ct.decided_at DESC LIMIT 6", [b]),
    };
  });

  r.get("/api/b/campaigns", br, ({ env, user }) => brandCampaigns(env.db, user!.brand_id!));
  r.post("/api/b/campaigns", br, ({ env, body, user }) => {
    const title = String(body?.title ?? "").trim();
    if (!title) fail(400, "Dê um nome para o pedido.");
    if (!String(body?.briefing ?? "").trim()) fail(400, "Conte no briefing o que você precisa.");
    const brand = one<any>(env.db, "SELECT * FROM brands WHERE id = ?", [user!.brand_id]);
    const id = insert(env.db, "campaigns", {
      brand_id: user!.brand_id, title, kind: body.kind || "ugc", status: "solicitada", briefing: body.briefing, goal: body.goal ?? null,
      refs: Array.isArray(body.refs) ? body.refs : [], deliverables: Array.isArray(body.deliverables) ? body.deliverables : [],
      creators_needed: Math.max(1, Number(body.creators_needed) || 1), deadline: body.deadline || null, usage_type: body.usage_type || "organico",
      usage_months: Number(body.usage_months) || 6, revisions_limit: brand?.revisions_limit ?? 2, ships_product: body.ships_product === false ? 0 : 1,
      product: body.product ?? null, suggested: Array.isArray(body.suggested) ? body.suggested.map(Number) : [], requested_by: user!.id, created_at: now(),
    });
    notifyAgency(env.db, "Pedido novo de campanha", `${brand?.name}: ${title}`, `/agencia/campanhas/${id}`, ["atendimento"]);
    logActivity(env.db, user!.name, `Pediu a campanha ${title}`, { campaign_id: id, brand_id: user!.brand_id });
    return { id };
  });
  r.get("/api/b/campaigns/:id", br, ({ env, params, user }) => {
    const k = one<any>(env.db, "SELECT id, title, kind, status, briefing, goal, refs, deliverables, creators_needed, deadline, usage_type, usage_months, revisions_limit, ships_product, product, suggested, created_at FROM campaigns WHERE id = ? AND brand_id = ?", [Number(params.id), user!.brand_id]);
    if (!k) fail(404, "Campanha não encontrada");
    const assignments = rows<any>(
      env.db,
      `SELECT a.id, a.stage, a.due_at, a.ship_status, cr.name, cr.slug, cr.color, cr.city, cr.uf, cr.points FROM assignments a JOIN creators cr ON cr.id = a.creator_id
       WHERE a.campaign_id = ? AND a.stage NOT IN ('recusou','convidado') ORDER BY a.id`,
      [k!.id],
    ).map((a) => ({
      ...a, name: a.name, level: levelOf(a.points).name,
      content: one(env.db, "SELECT id, status, version, thumb, url FROM contents WHERE assignment_id = ? AND status <> 'revisao_interna' ORDER BY version DESC LIMIT 1", [a.id]) ?? null,
    }));
    const suggested = (k!.suggested ?? []).length ? rows(env.db, `SELECT id, name, slug, color FROM creators WHERE id IN (${k!.suggested.map(() => "?").join(",")})`, k!.suggested) : [];
    return { campaign: k, assignments, suggested };
  });
  r.post("/api/b/campaigns/:id/suggest", br, ({ env, params, body, user }) => {
    const k = one<any>(env.db, "SELECT id, title, suggested FROM campaigns WHERE id = ? AND brand_id = ?", [Number(params.id), user!.brand_id]);
    if (!k) fail(404, "Campanha não encontrada");
    const ids = [...new Set([...(k!.suggested ?? []), ...(Array.isArray(body?.creator_ids) ? body.creator_ids.map(Number) : [])])];
    update(env.db, "campaigns", k!.id, { suggested: ids });
    notifyAgency(env.db, "Marca sugeriu creators", `${k!.title}: ${ids.length} creator(s) sugeridos.`, `/agencia/campanhas/${k!.id}`, ["atendimento"]);
  });

  r.get("/api/b/review", br, ({ env, user }) =>
    rows(env.db, "SELECT ct.id, ct.title, ct.thumb, ct.url, ct.version, ct.created_at, ct.status, k.title campaign, cr.name creator, cr.color creator_color FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id JOIN creators cr ON cr.id = ct.creator_id WHERE ct.brand_id = ? AND ct.status IN ('revisao_marca','ajustes') ORDER BY CASE ct.status WHEN 'revisao_marca' THEN 0 ELSE 1 END, ct.id", [user!.brand_id]),
  );
  r.get("/api/b/contents/:id", br, ({ env, params, user }) => {
    const d = contentDetail(env, Number(params.id));
    if (d.brand_id !== user!.brand_id || d.status === "revisao_interna") fail(404, "Conteúdo não encontrado");
    // A marca não vê notas internas da agência nem o parecer da IA
    const { team_note, ai_review, scores, auto_check, ...rest } = d;
    void team_note, ai_review, scores, auto_check;
    return { ...rest, versions: d.versions.filter((v: any) => v.status !== "revisao_interna"), comments: d.comments.filter((c: any) => c.side !== "agencia" || c.at_seconds !== null) };
  });
  r.post("/api/b/contents/:id/decide", br, ({ env, params, body, user }) => brandDecide(env, user!, Number(params.id), body));
  r.post("/api/b/contents/:id/comments", br, ({ env, params, body, user }) => {
    const c = one<any>(env.db, "SELECT brand_id FROM contents WHERE id = ?", [Number(params.id)]);
    if (c?.brand_id !== user!.brand_id) fail(404, "Conteúdo não encontrado");
    return addComment(env, user!, Number(params.id), body);
  });

  r.get("/api/b/library", br, ({ env, user }) =>
    rows(env.db, "SELECT ct.id, ct.title, ct.thumb, ct.url, ct.filename, ct.duration, ct.views, ct.likes, ct.tags, ct.usage_type, ct.usage_start, ct.usage_end, ct.post_url, ct.decided_at, k.title campaign, k.id campaign_id, cr.name creator, cr.color creator_color FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id JOIN creators cr ON cr.id = ct.creator_id WHERE ct.brand_id = ? AND ct.status = 'aprovado' ORDER BY ct.decided_at DESC", [user!.brand_id]),
  );
  r.put("/api/b/library/:id", br, ({ env, params, body, user }) => {
    env.db.run("UPDATE contents SET tags = ? WHERE id = ? AND brand_id = ?", [JSON.stringify(Array.isArray(body?.tags) ? body.tags : []), Number(params.id), user!.brand_id]);
  });

  /* Vitrine: só dados públicos do creator, sem contato (a agência intermedia) */
  r.get("/api/b/creators", br, ({ env, user }) => {
    const favs = new Set(env.db.all<any>("SELECT creator_id FROM favorites WHERE brand_id = ?", [user!.brand_id]).map((f) => f.creator_id));
    return rows<any>(env.db, "SELECT * FROM creators WHERE status = 'ativo' ORDER BY points DESC").map((c) => {
      const kit = kitOf(env.db, c);
      return { id: c.id, slug: c.slug, name: c.name, color: c.color, city: c.city, uf: c.uf, niches: c.niches, bio: c.bio, gender: c.gender,
        ig_followers: c.ig_followers, tt_followers: c.tt_followers, engagement: c.engagement, level: kit.level.name, portfolio: kit.portfolio.slice(0, 3),
        rating: kit.stats.rating, videos: kit.stats.videos, favorite: favs.has(c.id) };
    });
  });
  r.get("/api/b/creators/:slug", br, ({ env, params }) => {
    const c = one<any>(env.db, "SELECT * FROM creators WHERE slug = ? AND status = 'ativo'", [params.slug]);
    if (!c) fail(404, "Creator não encontrado");
    return { id: c.id, ...kitOf(env.db, c) };
  });
  r.post("/api/b/favorites/:id", br, ({ env, params, user }) => {
    const has = env.db.get("SELECT 1 FROM favorites WHERE brand_id = ? AND creator_id = ?", [user!.brand_id, Number(params.id)]);
    if (has) env.db.run("DELETE FROM favorites WHERE brand_id = ? AND creator_id = ?", [user!.brand_id, Number(params.id)]);
    else env.db.run("INSERT INTO favorites (brand_id, creator_id) VALUES (?, ?)", [user!.brand_id, Number(params.id)]);
    return { favorite: !has };
  });

  r.get("/api/b/results", br, ({ env, user, query }) => {
    const res = results(env.db, user!.brand_id!, String(query.month || ""));
    // A marca vê alcance e vendas; o custo dos creators é interno da agência
    return {
      cpm: res.cpm,
      totals: { videos: res.totals.videos, views: res.totals.views, clicks: res.totals.clicks, orders: res.totals.orders, revenue: res.totals.revenue, media: res.totals.media },
      creators: res.creators.map((c: any) => ({ id: c.id, name: c.name, color: c.color, videos: c.videos, views: c.views, clicks: c.clicks, orders: c.orders, revenue: c.revenue, media: c.media })),
      months: res.months,
      coupons: rows(env.db, "SELECT cp.code, cp.clicks, cr.name creator, (SELECT COUNT(*) FROM sales WHERE coupon_id = cp.id AND status='pago') orders, (SELECT COALESCE(SUM(amount),0) FROM sales WHERE coupon_id = cp.id AND status='pago') revenue FROM coupons cp JOIN creators cr ON cr.id = cp.creator_id WHERE cp.brand_id = ? ORDER BY revenue DESC", [user!.brand_id]),
    };
  });
  r.get("/api/b/lives", br, ({ env, user }) =>
    rows(env.db, "SELECT l.id, l.title, l.starts_at, l.duration_min, l.status, c.name creator FROM lives l LEFT JOIN creators c ON c.id = l.creator_id WHERE l.brand_id = ? ORDER BY l.starts_at", [user!.brand_id]),
  );
}

function brandCampaigns(db: any, brandId: number) {
  return rows<any>(
    db,
    `SELECT k.id, k.title, k.kind, k.status, k.deadline, k.creators_needed, k.created_at,
      (SELECT COUNT(*) FROM assignments WHERE campaign_id = k.id AND stage NOT IN ('recusou','convidado')) creators,
      (SELECT COUNT(*) FROM assignments WHERE campaign_id = k.id AND stage = 'aprovado') approved,
      (SELECT COUNT(*) FROM contents WHERE campaign_id = k.id AND status = 'revisao_marca') to_review
     FROM campaigns k WHERE k.brand_id = ? ORDER BY k.id DESC`,
    [brandId],
  );
}
