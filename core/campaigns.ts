// Fluxo de campanha, participação (assignment) e conteúdo — usado pelas três áreas.
import { reviewContent, autoCheck } from "./ai.js";
import { insert, one, rows, update } from "./db.js";
import type { Env } from "./env.js";
import type { SessionUser } from "./router.js";
import { couponBase, creditFee, logActivity, notifyAgency, notifyBrand, notifyCreator, waEvent } from "./services.js";
import { addMonths, brl, fail, now, shortId } from "./util.js";
import { addCreatorToGroups } from "./whatsapp.js";

export const STAGES = [
  { key: "convidado", label: "Convidado" },
  { key: "aceito", label: "Aceito" },
  { key: "produto_enviado", label: "Produto enviado" },
  { key: "gravando", label: "Gravando" },
  { key: "revisao_interna", label: "Revisão da agência" },
  { key: "revisao_marca", label: "Com a marca" },
  { key: "ajustes", label: "Ajustes" },
  { key: "aprovado", label: "Aprovado" },
] as const;

export const actorName = (u: SessionUser | null) => u?.name ?? "Sistema";

export function setStage(env: Env, assignmentId: number, stage: string) {
  update(env.db, "assignments", assignmentId, { stage, updated_at: now() });
}

/** Garante que o creator tem cupom e link para a marca. */
export function ensureCoupon(env: Env, creatorId: number, brandId: number) {
  const existing = one<any>(env.db, "SELECT * FROM coupons WHERE creator_id = ? AND brand_id = ?", [creatorId, brandId]);
  if (existing) return existing;
  const c = one<any>(env.db, "SELECT name, referral_code FROM creators WHERE id = ?", [creatorId])!;
  let code = (c.referral_code || couponBase(c.name)).toUpperCase();
  for (let i = 2; env.db.get("SELECT 1 FROM coupons WHERE brand_id = ? AND code = ?", [brandId, code]); i++) code = `${(c.referral_code || couponBase(c.name)).toUpperCase()}${i}`;
  const id = insert(env.db, "coupons", { creator_id: creatorId, brand_id: brandId, code, link_code: shortId(7), created_at: now() });
  return one<any>(env.db, "SELECT * FROM coupons WHERE id = ?", [id]);
}

export function inviteCreators(env: Env, campaignId: number, creatorIds: number[], actor: string, byBrand = false) {
  const camp = one<any>(env.db, "SELECT k.*, b.name brand FROM campaigns k JOIN brands b ON b.id = k.brand_id WHERE k.id = ?", [campaignId]);
  if (!camp) fail(404, "Campanha não encontrada");
  let n = 0;
  for (const id of creatorIds) {
    const c = env.db.get<any>("SELECT id, status FROM creators WHERE id = ?", [id]);
    if (!c || c.status !== "ativo") continue;
    if (env.db.get("SELECT 1 FROM assignments WHERE campaign_id = ? AND creator_id = ?", [campaignId, id])) continue;
    insert(env.db, "assignments", {
      campaign_id: campaignId, creator_id: id, stage: "convidado", fee: camp.creator_fee, suggested_by_brand: byBrand,
      due_at: camp.deadline, created_at: now(), updated_at: now(),
    });
    notifyCreator(env.db, id, "Convite novo", `${camp.brand}: ${camp.title}`, `/app/oportunidades/${campaignId}`);
    waEvent(env, "convite", id, { campanha: camp.title, marca: camp.brand, link: `${env.publicUrl}/app/oportunidades/${campaignId}` });
    logActivity(env.db, actor, `Convidou para ${camp.title}`, { creator_id: id, campaign_id: campaignId, brand_id: camp.brand_id });
    n++;
  }
  if (n && camp.status === "solicitada") update(env.db, "campaigns", campaignId, { status: "aberta", published_at: now() });
  return n;
}

export async function respondInvite(env: Env, user: SessionUser, campaignId: number, accept: boolean, address?: any) {
  const a = one<any>(env.db, "SELECT * FROM assignments WHERE campaign_id = ? AND creator_id = ?", [campaignId, user.creator_id]);
  if (!a || a.stage !== "convidado") fail(400, "Este convite não está mais aberto.");
  const camp = one<any>(env.db, "SELECT k.*, b.name brand FROM campaigns k JOIN brands b ON b.id = k.brand_id WHERE k.id = ?", [campaignId])!;
  if (!accept) {
    update(env.db, "assignments", a.id, { stage: "recusou", updated_at: now() });
    logActivity(env.db, user.name, `Recusou o convite de ${camp.title}`, { creator_id: user.creator_id, campaign_id: campaignId });
    return;
  }
  if (address) update(env.db, "creators", user.creator_id!, { address });
  update(env.db, "assignments", a.id, {
    stage: camp.ships_product ? "aceito" : "gravando", accepted_at: now(), updated_at: now(), ship_status: camp.ships_product ? "a_enviar" : null,
  });
  ensureCoupon(env, user.creator_id!, camp.brand_id);
  if (camp.status === "aberta") update(env.db, "campaigns", campaignId, { status: "producao" });
  logActivity(env.db, user.name, `Aceitou ${camp.title}`, { creator_id: user.creator_id, campaign_id: campaignId, brand_id: camp.brand_id });
  notifyAgency(env.db, "Convite aceito", `${user.name} entrou em ${camp.title}.`, `/agencia/campanhas/${campaignId}`, ["atendimento"]);
  await addCreatorToGroups(env, user.creator_id!);
}

export function shipProduct(env: Env, assignmentId: number, tracking: string, actor: string) {
  const a = one<any>(env.db, "SELECT a.*, k.title FROM assignments a JOIN campaigns k ON k.id = a.campaign_id WHERE a.id = ?", [assignmentId]);
  if (!a) fail(404, "Participação não encontrada");
  update(env.db, "assignments", assignmentId, {
    ship_status: "enviado", tracking: tracking || null, shipped_at: now(), updated_at: now(),
    stage: a.stage === "aceito" ? "produto_enviado" : a.stage,
  });
  notifyCreator(env.db, a.creator_id, "Produto a caminho", `${a.title}${tracking ? ` · rastreio ${tracking}` : ""}`, `/app/oportunidades/${a.campaign_id}`);
  waEvent(env, "produto_enviado", a.creator_id, { campanha: a.title, rastreio: tracking || "a informar" });
  logActivity(env.db, actor, `Enviou o produto de ${a.title}`, { creator_id: a.creator_id, campaign_id: a.campaign_id });
}

export function markDelivered(env: Env, assignmentId: number) {
  const a = one<any>(env.db, "SELECT * FROM assignments WHERE id = ?", [assignmentId]);
  if (!a) fail(404, "Participação não encontrada");
  update(env.db, "assignments", assignmentId, {
    ship_status: "entregue", delivered_at: now(), updated_at: now(),
    stage: ["aceito", "produto_enviado"].includes(a.stage) ? "gravando" : a.stage,
  });
}

export function submitContent(env: Env, user: SessionUser, campaignId: number, body: any) {
  const a = one<any>(env.db, "SELECT * FROM assignments WHERE campaign_id = ? AND creator_id = ?", [campaignId, user.creator_id]);
  if (!a || ["convidado", "recusou"].includes(a.stage)) fail(400, "Aceite o convite antes de enviar o conteúdo.");
  if (a.stage === "aprovado") fail(400, "Seu conteúdo desta campanha já foi aprovado.");
  if (!body?.url && !body?.file_key && !body?.post_url) fail(400, "Envie o vídeo ou cole o link do post.");
  const camp = one<any>(env.db, "SELECT * FROM campaigns WHERE id = ?", [campaignId])!;
  const brand = one<any>(env.db, "SELECT * FROM brands WHERE id = ?", [camp.brand_id])!;
  const prev = one<any>(env.db, "SELECT * FROM contents WHERE assignment_id = ? AND status NOT IN ('substituido') ORDER BY version DESC LIMIT 1", [a.id]);
  if (prev && ["revisao_interna", "revisao_marca"].includes(prev.status)) fail(400, "Seu conteúdo já está em revisão. Aguarde o retorno.");
  if (prev) update(env.db, "contents", prev.id, { status: "substituido" });
  const coupon = ensureCoupon(env, user.creator_id!, camp.brand_id);
  const content: any = {
    assignment_id: a.id, campaign_id: campaignId, creator_id: user.creator_id, brand_id: camp.brand_id,
    version: (prev?.version ?? 0) + 1, title: body.title || `${camp.title} · ${user.name.split(" ")[0]}`,
    file_key: body.file_key ?? null, url: body.url ?? null, thumb: body.thumb ?? null, filename: body.filename ?? null,
    size: body.size ?? null, duration: body.duration ?? null, width: body.width ?? null, height: body.height ?? null,
    caption: body.caption ?? null, post_url: body.post_url ?? null, status: "revisao_interna", created_at: now(),
  };
  content.auto_check = autoCheck(env, content, camp, brand, coupon?.code ?? null);
  const id = insert(env.db, "contents", content);
  // Comentários não resolvidos da versão anterior seguem valendo
  if (prev) env.db.run("UPDATE content_comments SET resolved = 1 WHERE content_id = ?", [prev.id]);
  setStage(env, a.id, "revisao_interna");
  logActivity(env.db, user.name, `Enviou o conteúdo v${content.version} de ${camp.title}`, { creator_id: user.creator_id, campaign_id: campaignId, brand_id: camp.brand_id });
  notifyAgency(env.db, "Conteúdo para revisar", `${user.name} · ${camp.title} (v${content.version})`, `/agencia/aprovacoes/${id}`, ["atendimento"]);
  void reviewContent(env, id);
  return id;
}

/** Decisão da agência: manda para a marca, pede ajuste, aprova direto ou recusa. */
export function agencyDecide(env: Env, user: SessionUser, contentId: number, body: any) {
  const c = one<any>(env.db, "SELECT ct.*, k.title campaign, k.usage_type, k.usage_months FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id WHERE ct.id = ?", [contentId]);
  if (!c) fail(404, "Conteúdo não encontrado");
  const decision = String(body?.decision);
  const note = String(body?.note ?? "").trim();
  update(env.db, "contents", contentId, { scores: body?.scores ?? c.scores ?? null, team_note: note || c.team_note });
  if (body?.ai_feedback) insert(env.db, "review_rules", { brand_id: body.rule_scope === "brand" ? c.brand_id : null, text: String(body.ai_feedback), created_at: now() });

  if (decision === "enviar_marca") {
    update(env.db, "contents", contentId, { status: "revisao_marca" });
    setStage(env, c.assignment_id, "revisao_marca");
    notifyBrand(env.db, c.brand_id, "Conteúdo para aprovar", `${c.campaign}: ${c.title}`, `/marca/revisar/${contentId}`);
  } else if (decision === "ajustes") {
    if (!note) fail(400, "Escreva o que o creator precisa ajustar.");
    requestAdjust(env, c, note, user.name, "agencia");
  } else if (decision === "aprovar") {
    approve(env, c, user.name);
  } else if (decision === "recusar") {
    update(env.db, "contents", contentId, { status: "recusado", decided_at: now() });
    notifyCreator(env.db, c.creator_id, "Conteúdo não aprovado", note || c.campaign, `/app/oportunidades/${c.campaign_id}`);
  } else fail(400, "Decisão inválida");
  logActivity(env.db, user.name, `${labelOf(decision)} · ${c.title}`, { creator_id: c.creator_id, campaign_id: c.campaign_id, brand_id: c.brand_id });
}

/** Decisão da marca no portal dela. */
export function brandDecide(env: Env, user: SessionUser, contentId: number, body: any) {
  const c = one<any>(env.db, "SELECT ct.*, k.title campaign, k.usage_type, k.usage_months, k.revisions_limit FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id WHERE ct.id = ? AND ct.brand_id = ?", [contentId, user.brand_id]);
  if (!c) fail(404, "Conteúdo não encontrado");
  if (c.status !== "revisao_marca") fail(400, "Este conteúdo não está esperando a sua aprovação.");
  const note = String(body?.note ?? "").trim();
  update(env.db, "contents", contentId, { brand_note: note || null });
  if (body?.decision === "aprovar") {
    approve(env, c, user.name);
    if (body?.stars) {
      env.db.run(
        "INSERT INTO ratings (brand_id, creator_id, campaign_id, stars, comment, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(brand_id, creator_id, campaign_id) DO UPDATE SET stars = excluded.stars, comment = excluded.comment",
        [c.brand_id, c.creator_id, c.campaign_id, Math.max(1, Math.min(5, Number(body.stars))), body.rating_comment ?? null, now()],
      );
    }
  } else if (body?.decision === "ajustes") {
    const used = env.db.get<{ n: number }>("SELECT COUNT(*) n FROM contents WHERE assignment_id = ? AND brand_note IS NOT NULL AND status IN ('substituido','ajustes')", [c.assignment_id])!.n;
    if (used >= c.revisions_limit) fail(400, `O pacote tem ${c.revisions_limit} rodadas de ajuste e elas já foram usadas. Fale com a agência.`);
    const pending = env.db.get<{ n: number }>("SELECT COUNT(*) n FROM content_comments WHERE content_id = ? AND resolved = 0", [contentId])!.n;
    if (!note && !pending) fail(400, "Deixe um comentário no vídeo ou escreva o que precisa mudar.");
    requestAdjust(env, c, note || "Veja os comentários marcados no vídeo.", user.name, "marca");
    notifyAgency(env.db, "Marca pediu ajuste", `${c.campaign}: ${note || "comentários no vídeo"}`, `/agencia/aprovacoes/${contentId}`, ["atendimento"]);
  } else fail(400, "Decisão inválida");
  logActivity(env.db, user.name, `${body?.decision === "aprovar" ? "Marca aprovou" : "Marca pediu ajuste"} · ${c.title}`, { creator_id: c.creator_id, campaign_id: c.campaign_id, brand_id: c.brand_id });
}

function requestAdjust(env: Env, c: any, note: string, actor: string, side: string) {
  update(env.db, "contents", c.id, { status: "ajustes", decided_at: now() });
  setStage(env, c.assignment_id, "ajustes");
  if (note) insert(env.db, "content_comments", { content_id: c.id, author: actor, side, text: note, created_at: now() });
  notifyCreator(env.db, c.creator_id, "Ajuste pedido", `${c.campaign}: ${note}`, `/app/oportunidades/${c.campaign_id}`);
  waEvent(env, "ajustes", c.creator_id, { campanha: c.campaign, nota: note, link: `${env.publicUrl}/app/oportunidades/${c.campaign_id}` });
}

function approve(env: Env, c: any, actor: string) {
  const start = now();
  update(env.db, "contents", c.id, {
    status: "aprovado", decided_at: start, usage_type: c.usage_type, usage_months: c.usage_months,
    usage_start: start, usage_end: addMonths(start, c.usage_months ?? 6),
  });
  setStage(env, c.assignment_id, "aprovado");
  const fee = creditFee(env, c.assignment_id);
  notifyCreator(env.db, c.creator_id, "Conteúdo aprovado. Mandou bem!", `${c.campaign}${fee ? ` · cachê de ${brl(fee)} liberado` : ""}`, "/app/ganhos");
  waEvent(env, "aprovado", c.creator_id, { campanha: c.campaign, valor: brl(fee) });
  notifyBrand(env.db, c.brand_id, "Vídeo novo na biblioteca", `${c.title} foi aprovado.`, "/marca/biblioteca");
  // Campanha concluída quando todos os participantes ativos estão aprovados
  const open = env.db.get<{ n: number }>("SELECT COUNT(*) n FROM assignments WHERE campaign_id = ? AND stage NOT IN ('aprovado','recusou','convidado')", [c.campaign_id])!.n;
  const done = env.db.get<{ n: number }>("SELECT COUNT(*) n FROM assignments WHERE campaign_id = ? AND stage = 'aprovado'", [c.campaign_id])!.n;
  const needed = env.db.get<{ n: number }>("SELECT creators_needed n FROM campaigns WHERE id = ?", [c.campaign_id])!.n;
  if (!open && done >= needed) update(env.db, "campaigns", c.campaign_id, { status: "concluida" });
  void actor;
}

const labelOf = (d: string) =>
  ({ enviar_marca: "Enviou para a marca", ajustes: "Pediu ajuste", aprovar: "Aprovou", recusar: "Recusou" })[d] ?? d;

export function addComment(env: Env, user: SessionUser, contentId: number, body: any) {
  const text = String(body?.text ?? "").trim();
  if (!text) fail(400, "Escreva o comentário.");
  const side = user.role === "agency" ? "agencia" : user.role === "brand" ? "marca" : "creator";
  const at = body?.at_seconds === undefined || body?.at_seconds === null ? null : Math.max(0, Number(body.at_seconds));
  insert(env.db, "content_comments", { content_id: contentId, user_id: user.id, author: user.name, side, at_seconds: at, text, created_at: now() });
  return rows(env.db, "SELECT * FROM content_comments WHERE content_id = ? ORDER BY COALESCE(at_seconds, 99999), id", [contentId]);
}

export function contentDetail(env: Env, contentId: number) {
  const c = one<any>(
    env.db,
    `SELECT ct.*, k.title campaign, k.briefing, k.deliverables, k.revisions_limit, b.name brand, b.color brand_color, cr.name creator, cr.color creator_color, cr.slug creator_slug
     FROM contents ct JOIN campaigns k ON k.id = ct.campaign_id JOIN brands b ON b.id = ct.brand_id JOIN creators cr ON cr.id = ct.creator_id WHERE ct.id = ?`,
    [contentId],
  );
  if (!c) fail(404, "Conteúdo não encontrado");
  const versions = rows(env.db, "SELECT id, version, status, created_at, url, thumb FROM contents WHERE assignment_id = ? ORDER BY version DESC", [c!.assignment_id]);
  const comments = rows(env.db, "SELECT * FROM content_comments WHERE content_id IN (SELECT id FROM contents WHERE assignment_id = ?) ORDER BY id", [c!.assignment_id]);
  return { ...c, versions, comments };
}
