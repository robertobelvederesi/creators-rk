// Entrada sem senha (código por e-mail), cadastro de creator, avisos e páginas públicas.
import { insert, one, rows, type Db } from "../db.js";
import type { Router, SessionUser } from "../router.js";
import { levelOf, notifyAgency } from "../services.js";
import { settingsOf } from "../settings.js";
import { addDays, fail, now, nowMs, randomCode, randomToken, slugify } from "../util.js";

const SESSION_DAYS = 30;

export function sessionUser(db: Db, token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const s = db.get<any>("SELECT user_id FROM sessions WHERE token = ? AND expires_at > ?", [token, now()]);
  if (!s) return null;
  return (
    db.get<SessionUser>("SELECT id, email, name, role, team_role, brand_id, creator_id FROM users WHERE id = ? AND active = 1", [s.user_id]) ?? null
  );
}

export function createSession(db: Db, userId: number) {
  const token = randomToken();
  db.run("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [token, userId, addDays(now(), SESSION_DAYS), now()]);
  db.run("UPDATE users SET last_login_at = ? WHERE id = ?", [now(), userId]);
  return token;
}

const normEmail = (e: unknown) => String(e ?? "").trim().toLowerCase();
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export function codeAvailable(db: Db, code: string, exceptCreator?: number) {
  const c = code.toUpperCase();
  if (!/^[A-Z0-9]{3,15}$/.test(c)) return false;
  const taken = db.get<any>("SELECT id FROM creators WHERE UPPER(referral_code) = ?", [c]);
  return !taken || taken.id === exceptCreator;
}

export function meOf(db: Db, user: SessionUser) {
  const s = settingsOf(db);
  const extra: any = {};
  if (user.creator_id) {
    const c = one<any>(db, "SELECT id, name, status, status_note, points, slug, referral_code, color FROM creators WHERE id = ?", [user.creator_id]);
    extra.creator = c ? { ...c, level: levelOf(c.points) } : null;
  }
  if (user.brand_id) extra.brand = one<any>(db, "SELECT id, name, color FROM brands WHERE id = ?", [user.brand_id]);
  const unread = db.get<{ n: number }>("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0", [user.id])!.n;
  return { user, ...extra, unread, agency_name: s.agency_name };
}

export function authRoutes(r: Router) {
  r.post("/api/auth/code", "public", async ({ env, body }) => {
    const email = normEmail(body?.email);
    if (!validEmail(email)) fail(400, "Digite um e-mail completo, como voce@email.com.");
    const user = env.db.get<any>("SELECT id, name, active FROM users WHERE email = ?", [email]);
    if (!user) fail(404, "Não encontramos esse e-mail. Se você é creator, faça o seu cadastro.");
    if (!user.active) fail(403, "Este acesso está desativado. Fale com a agência.");
    const last = env.db.get<any>("SELECT expires_at FROM login_codes WHERE email = ?", [email]);
    // Um código novo a cada 30 segundos, no máximo
    if (last && new Date(last.expires_at).getTime() - 15 * 60_000 > nowMs() - 30_000) fail(429, "Espere alguns segundos para pedir outro código.");
    const code = randomCode(6);
    env.db.run(
      "INSERT INTO login_codes (email, code, expires_at, attempts) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0",
      [email, code, new Date(nowMs() + 15 * 60_000).toISOString()],
    );
    const delivered = await env.mail.sendCode(email, code, user.name);
    return { sent: true, demo_code: delivered ? undefined : code };
  });

  r.post("/api/auth/verify", "public", ({ env, body }) => {
    const email = normEmail(body?.email);
    const code = String(body?.code ?? "").replace(/\D/g, "");
    const row = env.db.get<any>("SELECT * FROM login_codes WHERE email = ?", [email]);
    if (!row || row.expires_at < now()) fail(400, "O código venceu. Peça outro.");
    if (row.attempts >= 5) fail(429, "Muitas tentativas. Peça um código novo.");
    if (row.code !== code) {
      env.db.run("UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?", [email]);
      fail(400, "Código errado. Confira no seu e-mail.");
    }
    env.db.run("DELETE FROM login_codes WHERE email = ?", [email]);
    const user = env.db.get<any>("SELECT id FROM users WHERE email = ? AND active = 1", [email]);
    if (!user) fail(404, "Acesso não encontrado.");
    const token = createSession(env.db, user.id);
    return { token, ...meOf(env.db, sessionUser(env.db, token)!) };
  });

  r.get("/api/auth/me", ["agency", "brand", "creator"], ({ env, user }) => meOf(env.db, user!));

  r.post("/api/auth/logout", ["agency", "brand", "creator"], ({ env, token }) => {
    if (token) env.db.run("DELETE FROM sessions WHERE token = ?", [token]);
  });

  r.get("/api/auth/code-available", "public", ({ env, query }) => ({ available: codeAvailable(env.db, String(query.code ?? "")) }));

  r.get("/api/public/info", "public", ({ env, query }) => {
    const s = settingsOf(env.db);
    const ref = query.ref ? env.db.get<any>("SELECT name FROM creators WHERE UPPER(referral_code) = UPPER(?) AND status = 'ativo'", [query.ref]) : null;
    return { agency_name: s.agency_name, terms: s.creator_terms, referrer: ref?.name ?? null };
  });

  /** Cadastro do creator: entra como pendente e o time aprova. */
  r.post("/api/auth/signup", "public", async ({ env, body }) => {
    const email = normEmail(body?.email);
    const name = String(body?.name ?? "").trim();
    if (name.split(/\s+/).length < 2) fail(400, "Digite seu nome completo.");
    if (!validEmail(email)) fail(400, "Digite um e-mail completo, como voce@email.com.");
    if (String(body?.phone ?? "").replace(/\D/g, "").length < 10) fail(400, "Digite seu WhatsApp com DDD.");
    if (!body?.accept) fail(400, "Para entrar, aceite os termos e a política de privacidade.");
    if (env.db.get("SELECT 1 FROM users WHERE email = ?", [email])) fail(409, "Esse e-mail já tem cadastro. Use Entrar.");
    const code = String(body?.code ?? "").toUpperCase();
    if (!codeAvailable(env.db, code)) fail(409, "Esse código não está disponível. Escolha outro.");
    const referrer = body?.ref ? env.db.get<any>("SELECT id FROM creators WHERE UPPER(referral_code) = UPPER(?)", [body.ref]) : null;
    let slug = slugify(name);
    if (env.db.get("SELECT 1 FROM creators WHERE slug = ?", [slug])) slug = `${slug}-${Math.floor(Math.random() * 900 + 100)}`;
    const colors = ["#5b3fd6", "#ef5a3c", "#0e9f8a", "#d9480f", "#3b5bdb", "#c2255c", "#2b8a3e"];
    const creatorId = insert(env.db, "creators", {
      slug, name, email, phone: body.phone, birth: body.birth || null, gender: body.gender || null, city: body.city || null,
      uf: body.uf || null, bio: body.bio || null, niches: Array.isArray(body.niches) ? body.niches : [],
      instagram: body.instagram || null, ig_followers: Number(body.ig_followers) || 0, tiktok: body.tiktok || null,
      tt_followers: Number(body.tt_followers) || 0, referral_code: code, referred_by: referrer?.id ?? null,
      color: colors[Math.floor(Math.random() * colors.length)], status: "pendente", created_at: now(),
    });
    insert(env.db, "users", { email, name, phone: body.phone, role: "creator", creator_id: creatorId, created_at: now() });
    notifyAgency(env.db, "Cadastro novo de creator", `${name} quer entrar na agência.`, `/agencia/creators/${creatorId}`);
    return { ok: true };
  });

  r.get("/api/notifications", ["agency", "brand", "creator"], ({ env, user }) =>
    rows(env.db, "SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 60", [user!.id]),
  );
  r.post("/api/notifications/read", ["agency", "brand", "creator"], ({ env, user }) => {
    env.db.run("UPDATE notifications SET read = 1 WHERE user_id = ?", [user!.id]);
  });

  /** Mídia kit público do creator: página para a agência mandar às marcas. */
  r.get("/api/public/kit/:slug", "public", ({ env, params }) => {
    const c = one<any>(env.db, "SELECT * FROM creators WHERE slug = ? AND status = 'ativo'", [params.slug]);
    if (!c) fail(404, "Creator não encontrado");
    return kitOf(env.db, c);
  });
}

export function kitOf(db: Db, c: any) {
  const stats = db.get<any>(
    "SELECT COUNT(*) videos, COALESCE(SUM(views),0) views, COUNT(DISTINCT brand_id) brands FROM contents WHERE creator_id = ? AND status = 'aprovado'",
    [c.id],
  );
  const rating = db.get<any>("SELECT ROUND(AVG(stars),1) avg, COUNT(*) n FROM ratings WHERE creator_id = ?", [c.id]);
  return {
    name: c.name, slug: c.slug, city: c.city, uf: c.uf, bio: c.bio, niches: c.niches, color: c.color,
    instagram: c.instagram, ig_followers: c.ig_followers, tiktok: c.tiktok, tt_followers: c.tt_followers, engagement: c.engagement,
    level: levelOf(c.points),
    portfolio: rows(db, "SELECT id, title, url, thumb, niche FROM portfolio WHERE creator_id = ? ORDER BY id DESC", [c.id]),
    stats: { ...stats, rating: rating?.avg ?? null, ratings: rating?.n ?? 0 },
    brands: rows(db, "SELECT DISTINCT b.name, b.color FROM contents ct JOIN brands b ON b.id = ct.brand_id WHERE ct.creator_id = ? AND ct.status = 'aprovado'", [c.id]),
  };
}
