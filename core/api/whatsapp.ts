// Central do WhatsApp: conexão, comunidades e grupos, conversas com creators e envios aos grupos.
import { insert, one, rows, update } from "../db.js";
import type { Router } from "../router.js";
import { queueDm, segmentMembers } from "../services.js";
import { fail, now, waPhone } from "../util.js";
import { addCreatorToGroups, syncGroups } from "../whatsapp.js";

const ag: ["agency"] = ["agency"];

export function whatsappRoutes(r: Router) {
  r.get("/api/a/wa/status", ag, ({ env }) => {
    const s = env.wa.status();
    const q = env.db.get<any>("SELECT COUNT(*) n FROM wa_messages WHERE direction = 'out' AND status = 'fila'");
    return { ...s, queue: q?.n ?? 0 };
  });
  r.post("/api/a/wa/connect", ag, async ({ env }) => {
    await env.wa.connect();
    return env.wa.status();
  });
  r.post("/api/a/wa/logout", ag, async ({ env }) => {
    await env.wa.logout();
  }, "config");

  /* Comunidades e grupos */
  r.get("/api/a/wa/groups", ag, ({ env }) =>
    rows(env.db, "SELECT g.*, b.name brand, s.name segment FROM wa_groups g LEFT JOIN brands b ON b.id = g.brand_id LEFT JOIN segments s ON s.id = g.segment_id ORDER BY g.is_community DESC, g.name"),
  );
  r.post("/api/a/wa/groups/sync", ag, async ({ env }) => {
    if (env.wa.status().state !== "connected") fail(400, "Conecte o WhatsApp primeiro.");
    return { groups: await syncGroups(env) };
  });
  r.put("/api/a/wa/groups/:jid", ag, ({ env, params, body }) => {
    update(env.db, "wa_groups", params.jid!, {
      visible: body?.visible === undefined ? undefined : Boolean(body.visible),
      purpose: body?.purpose,
      brand_id: body?.purpose === "marca" ? Number(body.brand_id) || null : body?.purpose ? null : undefined,
      segment_id: body?.purpose === "segmento" ? Number(body.segment_id) || null : body?.purpose ? null : undefined,
      auto_add: body?.auto_add === undefined ? undefined : Boolean(body.auto_add),
    }, "jid");
  });
  r.post("/api/a/wa/groups/:jid/link", ag, async ({ env, params }) => {
    const link = await env.wa.inviteLink(params.jid!);
    update(env.db, "wa_groups", params.jid!, { invite_link: link }, "jid");
    return { link };
  });
  /** Adiciona creators (escolhidos ou de um segmento) a um grupo. Quem bloqueia por privacidade recebe o link no privado. */
  r.post("/api/a/wa/groups/:jid/add", ag, async ({ env, params, body }) => {
    const g = one<any>(env.db, "SELECT * FROM wa_groups WHERE jid = ?", [params.jid]);
    if (!g) fail(404, "Grupo não encontrado");
    if (!g.is_admin) fail(400, "O número da agência precisa ser administrador do grupo.");
    let ids: number[] = Array.isArray(body?.creator_ids) ? body.creator_ids.map(Number) : [];
    if (body?.segment_id) {
      const seg = one<any>(env.db, "SELECT rule FROM segments WHERE id = ?", [Number(body.segment_id)]);
      ids = ids.concat(segmentMembers(env.db, seg?.rule ?? {}).map((c: any) => c.id));
    }
    const creators = rows<any>(env.db, `SELECT id, name, phone FROM creators WHERE id IN (${[...new Set(ids)].map(() => "?").join(",") || "0"}) AND phone IS NOT NULL`, [...new Set(ids)]);
    if (!creators.length) fail(400, "Nenhum creator com WhatsApp nessa seleção.");
    const res = await env.wa.addToGroup(g.jid, creators.map((c) => waPhone(c.phone)));
    let added = 0;
    let invited = 0;
    const link = g.invite_link || (res.some((x) => !x.ok) ? await env.wa.inviteLink(g.jid) : "");
    for (const c of creators) {
      const out = res.find((x) => x.phone === waPhone(c.phone));
      if (out?.ok) {
        added++;
        update(env.db, "creators", c.id, { wa_status: "na_comunidade" });
      } else {
        invited++;
        queueDm(env.db, waPhone(c.phone), `${c.name.split(" ")[0]}, entre no grupo *${g.name}* por este link: ${link}`, c.id, "convite_grupo");
        env.db.run("UPDATE creators SET wa_status = 'convidado' WHERE id = ? AND wa_status = 'fora'", [c.id]);
      }
    }
    if (link && !g.invite_link) update(env.db, "wa_groups", g.jid, { invite_link: link }, "jid");
    update(env.db, "wa_groups", g.jid, { participants: g.participants + added }, "jid");
    return { added, invited };
  });
  r.post("/api/a/wa/creators/:id/add-groups", ag, async ({ env, params }) => addCreatorToGroups(env, Number(params.id)));

  /* Conversas 1:1 */
  r.get("/api/a/wa/chats", ag, ({ env }) =>
    rows(
      env.db,
      `SELECT g.chat, g.unread, g.creator_id, m.text last_text, m.created_at last_at, m.direction last_dir, m.author,
        c.name creator, c.color, c.status creator_status
       FROM (SELECT chat, MAX(id) last_id, SUM(CASE WHEN direction = 'in' AND read = 0 THEN 1 ELSE 0 END) unread, MAX(creator_id) creator_id
             FROM wa_messages WHERE chat NOT LIKE '%@g.us' GROUP BY chat) g
       JOIN wa_messages m ON m.id = g.last_id LEFT JOIN creators c ON c.id = g.creator_id ORDER BY g.last_id DESC LIMIT 200`,
    ),
  );
  r.get("/api/a/wa/chats/:chat", ag, ({ env, params }) => {
    env.db.run("UPDATE wa_messages SET read = 1 WHERE chat = ? AND direction = 'in'", [params.chat]);
    const msgs = rows(env.db, "SELECT * FROM wa_messages WHERE chat = ? ORDER BY id DESC LIMIT 200", [params.chat]).reverse();
    const creatorId = (msgs.find((m: any) => m.creator_id) as any)?.creator_id;
    const creator = creatorId
      ? one(env.db, `SELECT c.id, c.name, c.color, c.status, c.city, c.uf, c.points, c.instagram, c.referral_code,
          (SELECT COUNT(*) FROM assignments WHERE creator_id = c.id AND stage NOT IN ('aprovado','recusou')) open_jobs FROM creators c WHERE c.id = ?`, [creatorId])
      : null;
    return { messages: msgs, creator };
  });
  r.post("/api/a/wa/send", ag, ({ env, body, user }) => {
    const text = String(body?.text ?? "").trim();
    if (!text) fail(400, "Escreva a mensagem.");
    let chat = String(body?.chat ?? "");
    let creatorId: number | null = body?.creator_id ? Number(body.creator_id) : null;
    if (creatorId && !chat) {
      const c = one<any>(env.db, "SELECT phone FROM creators WHERE id = ?", [creatorId]);
      if (!c?.phone) fail(400, "Este creator não tem WhatsApp cadastrado.");
      chat = waPhone(c.phone);
    }
    if (!chat) fail(400, "Escolha a conversa.");
    if (!creatorId) creatorId = env.db.get<any>("SELECT creator_id FROM wa_messages WHERE chat = ? AND creator_id IS NOT NULL LIMIT 1", [chat])?.creator_id ?? null;
    queueDm(env.db, chat, text, creatorId, "manual", user!.name);
    return { chat };
  });

  /* Envios aos grupos */
  r.get("/api/a/wa/broadcasts", ag, ({ env }) => rows(env.db, "SELECT * FROM wa_broadcasts ORDER BY id DESC LIMIT 50"));
  r.post("/api/a/wa/broadcasts", ag, ({ env, body, user }) => {
    const text = String(body?.text ?? "").trim();
    const jids: string[] = Array.isArray(body?.group_jids) ? body.group_jids : [];
    if (!text) fail(400, "Escreva a mensagem.");
    if (!jids.length) fail(400, "Escolha pelo menos um grupo.");
    const at = body?.scheduled_at ? new Date(body.scheduled_at).toISOString() : now();
    return { id: insert(env.db, "wa_broadcasts", { text, image_url: body?.image_url || null, group_jids: jids, scheduled_at: at, status: "agendado", created_by: user!.name, created_at: now() }) };
  });
  r.post("/api/a/wa/broadcasts/:id/cancel", ag, ({ env, params }) => {
    env.db.run("UPDATE wa_broadcasts SET status = 'cancelado' WHERE id = ? AND status IN ('agendado','enviando')", [Number(params.id)]);
  });
  r.get("/api/a/wa/group-messages/:jid", ag, ({ env, params }) => rows(env.db, "SELECT * FROM wa_messages WHERE chat = ? ORDER BY id DESC LIMIT 50", [params.jid]).reverse());
}
