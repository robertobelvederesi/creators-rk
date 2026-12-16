// Rotinas que rodam sozinhas (a cada 15 s no servidor; mais rápido no protótipo).
import { insert, rows, update } from "./db.js";
import type { Env } from "./env.js";
import { addPoints, notifyAgency, notifyBrand, notifyCreator, waEvent } from "./services.js";
import { processBroadcasts, processOutbox } from "./whatsapp.js";
import { addDays, monthOf, now } from "./util.js";

let running = false;

export async function tick(env: Env) {
  if (running) return;
  running = true;
  try {
    releaseEarnings(env);
    contractFees(env);
    deadlineReminders(env);
    usageAlerts(env);
    autoMissions(env);
    await processBroadcasts(env);
    await processOutbox(env);
  } catch (err) {
    env.log("rotina falhou", String((err as Error)?.stack ?? err));
  } finally {
    running = false;
  }
}

function releaseEarnings(env: Env) {
  const due = rows<any>(env.db, "SELECT creator_id, COUNT(*) n, SUM(amount) s FROM earnings WHERE status = 'a_liberar' AND release_at <= ? GROUP BY creator_id", [now()]);
  if (!due.length) return;
  env.db.run("UPDATE earnings SET status = 'liberado' WHERE status = 'a_liberar' AND release_at <= ?", [now()]);
  for (const d of due) notifyCreator(env.db, d.creator_id, "Comissão liberada", "Você já pode pedir o pagamento desse valor.", "/app/ganhos");
}

function contractFees(env: Env) {
  const month = monthOf(now());
  for (const c of rows<any>(env.db, "SELECT * FROM contracts WHERE status = 'assinado' AND monthly_fee > 0")) {
    if (c.ends_at && c.ends_at < now()) continue;
    const ref = `fixo:${c.id}:${month}`;
    if (env.db.get("SELECT 1 FROM earnings WHERE ref = ?", [ref])) continue;
    const [y, m] = month.split("-").map(Number);
    const endOfMonth = new Date(Date.UTC(y!, m!, 1, 3)).toISOString();
    insert(env.db, "earnings", {
      creator_id: c.creator_id, brand_id: c.brand_id, kind: "fixo", ref, description: `Fixo do contrato · ${month}`,
      amount: c.monthly_fee, status: "a_liberar", release_at: endOfMonth, created_at: now(),
    });
  }
}

function deadlineReminders(env: Env) {
  const soon = addDays(now(), 1);
  const list = rows<any>(
    env.db,
    `SELECT a.id, a.creator_id, a.due_at, k.title FROM assignments a JOIN campaigns k ON k.id = a.campaign_id
     WHERE a.reminded_at IS NULL AND a.due_at IS NOT NULL AND a.due_at <= ? AND a.due_at > ? AND a.stage IN ('aceito','produto_enviado','gravando','ajustes')`,
    [soon, now()],
  );
  for (const a of list) {
    update(env.db, "assignments", a.id, { reminded_at: now() });
    const when = new Date(a.due_at).toLocaleString("pt-BR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    notifyCreator(env.db, a.creator_id, "Prazo chegando", `${a.title}: entregue até ${when}.`, "/app/oportunidades");
    waEvent(env, "prazo", a.creator_id, { campanha: a.title, prazo: when });
  }
}

function usageAlerts(env: Env) {
  const limit = addDays(now(), 30);
  const list = rows<any>(env.db, "SELECT c.id, c.title, c.brand_id, c.usage_end, k.title campaign FROM contents c JOIN campaigns k ON k.id = c.campaign_id WHERE c.status = 'aprovado' AND c.usage_alerted = 0 AND c.usage_end IS NOT NULL AND c.usage_end <= ?", [limit]);
  for (const c of list) {
    update(env.db, "contents", c.id, { usage_alerted: 1 });
    const date = new Date(c.usage_end).toLocaleDateString("pt-BR");
    notifyAgency(env.db, "Direito de uso vencendo", `${c.campaign}: o uso do vídeo "${c.title}" vence em ${date}. Ofereça a renovação.`, "/agencia/direitos");
    notifyBrand(env.db, c.brand_id, "Direito de uso vencendo", `O uso do vídeo "${c.title}" vence em ${date}. Fale com a agência para renovar.`, "/marca/biblioteca");
  }
}

function autoMissions(env: Env) {
  const missions = rows<any>(env.db, "SELECT * FROM missions WHERE active = 1 AND kind IN ('conteudos','vendas')");
  for (const m of missions) {
    const sql =
      m.kind === "conteudos"
        ? "SELECT creator_id, COUNT(*) n FROM contents WHERE status = 'aprovado' GROUP BY creator_id"
        : "SELECT creator_id, COUNT(*) n FROM sales WHERE status = 'pago' AND creator_id IS NOT NULL GROUP BY creator_id";
    for (const r of rows<any>(env.db, sql)) {
      if (r.n < m.target) continue;
      if (env.db.get("SELECT 1 FROM mission_progress WHERE mission_id = ? AND creator_id = ?", [m.id, r.creator_id])) continue;
      insert(env.db, "mission_progress", { mission_id: m.id, creator_id: r.creator_id, status: "validada", proof: "automático", created_at: now(), decided_at: now() });
      addPoints(env, r.creator_id, m.points, `Missão: ${m.title}`);
      notifyCreator(env.db, r.creator_id, "Missão cumprida!", `${m.title}: +${m.points} pontos.`, "/app/missoes");
    }
  }
}
