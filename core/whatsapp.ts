// Gestão dos creators pelo WhatsApp: comunidades e grupos, conversas e envios em fila.
import { insert, one, rows, update } from "./db.js";
import type { Env, WaIncoming } from "./env.js";
import { creatorMatches, notifyAgency, queueDm } from "./services.js";
import { settingsOf } from "./settings.js";
import { firstName, now, nowMs, onlyDigits, waPhone } from "./util.js";

const connected = (env: Env) => env.wa.status().state === "connected";

export async function syncGroups(env: Env) {
  const list = await env.wa.listGroups();
  const seen = new Set<string>();
  for (const g of list) {
    seen.add(g.jid);
    const exists = env.db.get("SELECT jid FROM wa_groups WHERE jid = ?", [g.jid]);
    const data = {
      name: g.name, is_community: g.isCommunity, parent_jid: g.parentJid ?? null, participants: g.participants,
      is_admin: g.isAdmin, announce: g.announce, synced_at: now(),
    };
    if (exists) update(env.db, "wa_groups", g.jid, data, "jid");
    else insert(env.db, "wa_groups", { jid: g.jid, ...data, visible: 0 });
  }
  for (const g of env.db.all<{ jid: string }>("SELECT jid FROM wa_groups")) if (!seen.has(g.jid)) env.db.run("DELETE FROM wa_groups WHERE jid = ?", [g.jid]);
  return list.length;
}

/** Mensagens individuais: uma por vez, com intervalo, para o número não parecer robô. */
export async function processOutbox(env: Env) {
  if (!connected(env)) return;
  const nextAt = env.db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'wa_next_dm_at'");
  if (nextAt && Number(JSON.parse(nextAt.value)) > nowMs()) return;
  const msg = one<any>(env.db, "SELECT * FROM wa_messages WHERE direction = 'out' AND status = 'fila' AND chat NOT LIKE '%@g.us' ORDER BY id LIMIT 1");
  if (!msg) return;
  const s = settingsOf(env.db);
  try {
    await env.wa.sendText(msg.chat, msg.text);
    update(env.db, "wa_messages", msg.id, { status: "enviada", sent_at: now() });
  } catch (err) {
    update(env.db, "wa_messages", msg.id, { status: "erro", error: String((err as Error)?.message ?? err) });
  }
  const gap = s.wa_dm_gap * 1000 * env.speed;
  env.db.run("INSERT INTO settings (key, value) VALUES ('wa_next_dm_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(nowMs() + gap)]);
}

/** Envios aos grupos: um grupo de cada vez, com 30 a 90 segundos entre eles. */
export async function processBroadcasts(env: Env) {
  const db = env.db;
  for (const b of rows<any>(db, "SELECT * FROM wa_broadcasts WHERE status = 'agendado' AND scheduled_at <= ?", [now()])) {
    update(db, "wa_broadcasts", b.id, { status: "enviando", next_at: now() });
  }
  if (!connected(env)) return;
  const b = one<any>(db, "SELECT * FROM wa_broadcasts WHERE status = 'enviando' AND next_at <= ? ORDER BY id LIMIT 1", [now()]);
  if (!b) return;
  const jids: string[] = b.group_jids ?? [];
  const idx = b.sent + b.failed;
  const jid = jids[idx];
  const s = settingsOf(db);
  if (jid) {
    const group = one<any>(db, "SELECT name FROM wa_groups WHERE jid = ?", [jid]);
    try {
      if (b.image_url) await env.wa.sendImage(jid, b.image_url, b.text);
      else await env.wa.sendText(jid, b.text);
      insert(db, "wa_messages", { chat: jid, direction: "out", text: b.text, status: "enviada", author: b.created_by, read: 1, created_at: now(), sent_at: now() });
      b.sent++;
    } catch (err) {
      env.log(`envio ao grupo ${group?.name ?? jid} falhou`, String(err));
      b.failed++;
    }
  }
  const done = b.sent + b.failed >= jids.length;
  const delay = (s.wa_group_delay_min + Math.random() * Math.max(0, s.wa_group_delay_max - s.wa_group_delay_min)) * 1000 * env.speed;
  update(db, "wa_broadcasts", b.id, {
    sent: b.sent, failed: b.failed, status: done ? "concluido" : "enviando",
    next_at: done ? null : new Date(nowMs() + delay).toISOString(),
  });
  if (done) notifyAgency(db, "Envio aos grupos concluído", `${b.sent} de ${jids.length} grupos receberam a mensagem.`, "/agencia/whatsapp?aba=envios");
}

/** Mensagem recebida no número da agência: vira conversa na Central. */
export function handleIncoming(env: Env, msg: WaIncoming) {
  const phone = waPhone(msg.phone);
  const tail = onlyDigits(phone).slice(-8);
  const creator = rows<any>(env.db, "SELECT id, phone FROM creators WHERE phone IS NOT NULL").find((c) => onlyDigits(c.phone).endsWith(tail));
  insert(env.db, "wa_messages", {
    chat: phone, creator_id: creator?.id ?? null, direction: "in", text: msg.text, author: msg.name ?? null, status: "recebida", read: 0, created_at: now(),
  });
}

/** Coloca o creator nos grupos marcados como "adicionar automaticamente" que combinam com o perfil dele. */
export async function addCreatorToGroups(env: Env, creatorId: number) {
  const c = one<any>(env.db, "SELECT * FROM creators WHERE id = ?", [creatorId]);
  if (!c?.phone) return { added: [], invited: [] as string[] };
  const groups = rows<any>(env.db, "SELECT * FROM wa_groups WHERE auto_add = 1 AND is_community = 0");
  const added: string[] = [];
  const invited: string[] = [];
  for (const g of groups) {
    if (g.purpose === "segmento" && g.segment_id) {
      const seg = one<any>(env.db, "SELECT rule FROM segments WHERE id = ?", [g.segment_id]);
      if (!seg || !creatorMatches(c, seg.rule ?? {})) continue;
    }
    if (g.purpose === "marca" && g.brand_id) {
      const has = env.db.get("SELECT 1 FROM assignments a JOIN campaigns k ON k.id = a.campaign_id WHERE a.creator_id = ? AND k.brand_id = ? AND a.stage <> 'recusou'", [creatorId, g.brand_id]);
      if (!has) continue;
    }
    if (!connected(env) || !g.is_admin) continue;
    try {
      const [res] = await env.wa.addToGroup(g.jid, [waPhone(c.phone)]);
      if (res?.ok) {
        added.push(g.name);
        env.db.run("UPDATE wa_groups SET participants = participants + 1 WHERE jid = ?", [g.jid]);
      } else {
        // A privacidade do creator não deixa adicionar: manda o link de convite no privado
        const link = g.invite_link || (await env.wa.inviteLink(g.jid));
        if (link && !g.invite_link) update(env.db, "wa_groups", g.jid, { invite_link: link }, "jid");
        queueDm(env.db, waPhone(c.phone), `${firstName(c.name)}, entre no grupo *${g.name}* por este link: ${link}`, creatorId, "convite_grupo");
        invited.push(g.name);
      }
    } catch (err) {
      env.log("falha ao adicionar no grupo", String(err));
    }
  }
  if (added.length) update(env.db, "creators", creatorId, { wa_status: "na_comunidade" });
  else if (invited.length) update(env.db, "creators", creatorId, { wa_status: "convidado" });
  return { added, invited };
}
