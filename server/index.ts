// Servidor da RK Creators: o núcleo (core/) com banco SQLite, WhatsApp real, upload de arquivos e o painel web.
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { createApp, trackClick } from "../core/app.js";
import { sessionUser } from "../core/api/auth.js";
import { insert } from "../core/db.js";
import type { Env } from "../core/env.js";
import { tick } from "../core/jobs.js";
import { seedDemo } from "../core/seed.js";
import { setEnvSettings } from "../core/settings.js";
import { now, randomToken } from "../core/util.js";
import { MockWhatsApp } from "../core/wa-mock.js";
import { syncGroups } from "../core/whatsapp.js";
import { config } from "./config.js";
import { openDb } from "./db-node.js";
import { mailer } from "./mail.js";
import { BaileysWhatsApp } from "./whatsapp/baileys.js";

const COOKIE = "rk_sessao";
const app = Fastify({ logger: { level: process.env.LOG_LEVEL || "info" }, trustProxy: true, bodyLimit: 5 * 1024 * 1024 });
await app.register(cookie);
await app.register(multipart, { limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 } });

const db = openDb(config.dbFile);
const wa = config.demoMode ? new MockWhatsApp(4000) : new BaileysWhatsApp(config.waAuthDir);
const env: Env = { db, publicUrl: config.publicUrl, demo: config.demoMode, mail: mailer, wa, speed: 1, fakeAi: config.demoMode, log: (msg, extra) => app.log.warn({ extra }, msg) };
setEnvSettings({ gemini_api_key: config.gemini, groq_api_key: config.groq });
const router = createApp(env);

if (config.demoMode) {
  if (seedDemo(env)) app.log.warn("Dados de exemplo criados (modo demonstração).");
} else if (config.adminEmail && !db.get("SELECT 1 FROM users WHERE role = 'agency' LIMIT 1")) {
  insert(db, "users", { email: config.adminEmail, name: config.adminName, role: "agency", team_role: "admin", created_at: now() });
  app.log.warn(`Acesso de administrador criado para ${config.adminEmail}.`);
}

/* Arquivos enviados (vídeos, comprovantes). O nome é aleatório e só abre para quem está logado. */
fs.mkdirSync(config.filesDir, { recursive: true });
app.post("/api/upload", async (req, reply) => {
  const user = sessionUser(db, req.cookies[COOKIE]);
  if (!user) return reply.code(401).send({ error: "Entre para continuar" });
  const file = await req.file();
  if (!file) return reply.code(400).send({ error: "Nenhum arquivo enviado" });
  const ext = (path.extname(file.filename) || ".bin").toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 8);
  const key = `${randomToken(16)}${ext}`;
  await pipeline(file.file, fs.createWriteStream(path.join(config.filesDir, key)));
  if (file.file.truncated) {
    fs.rmSync(path.join(config.filesDir, key), { force: true });
    return reply.code(413).send({ error: `Arquivo maior que ${config.maxUploadMb} MB` });
  }
  const size = fs.statSync(path.join(config.filesDir, key)).size;
  return { file_key: key, url: `/api/files/${key}`, filename: file.filename, size, mime: file.mimetype };
});
app.get<{ Params: { key: string } }>("/api/files/:key", async (req, reply) => {
  if (!sessionUser(db, req.cookies[COOKIE])) return reply.code(401).send({ error: "Entre para continuar" });
  const key = path.basename(req.params.key);
  const file = path.join(config.filesDir, key);
  if (!fs.existsSync(file)) return reply.code(404).send({ error: "Arquivo não encontrado" });
  return reply.header("Cache-Control", "private, max-age=86400").sendFile(key, config.filesDir);
});

/* Link do creator: conta o clique e manda para a loja com o cupom */
app.get<{ Params: { code: string } }>("/l/:code", async (req, reply) => {
  const isBot = req.method === "HEAD" || /bot|crawler|spider|facebookexternalhit|whatsapp|preview|telegram/i.test(req.headers["user-agent"] ?? "");
  const url = isBot ? null : trackClick(env, req.params.code);
  if (!url) return reply.code(isBot ? 200 : 404).type("text/html").send("<p>Link não encontrado.</p>");
  return reply.header("Cache-Control", "no-store").redirect(url, 302);
});

/* Toda a API passa pelo roteador do núcleo */
app.all("/api/*", async (req, reply) => {
  const token = req.cookies[COOKIE] || (req.headers.authorization ?? "").replace(/^Bearer /, "") || undefined;
  const user = sessionUser(db, token);
  const res = await router.handle(req.method, req.url, { env, body: req.body ?? {}, query: req.query as Record<string, string>, user, token, ip: req.ip });
  const body: any = res.body;
  // Login: o token vai num cookie que o JavaScript não lê
  if (res.status === 200 && body?.token && req.url.startsWith("/api/auth/verify")) {
    reply.setCookie(COOKIE, body.token, { path: "/", httpOnly: true, sameSite: "lax", secure: config.publicUrl.startsWith("https://"), maxAge: 30 * 86400 });
    delete body.token;
  }
  if (req.url.startsWith("/api/auth/logout")) reply.clearCookie(COOKIE, { path: "/" });
  return reply.code(res.status).header("Cache-Control", "no-store").send(body);
});

/* Painel web (React) */
const webDir = path.resolve("dist/web");
if (fs.existsSync(webDir)) {
  await app.register(fastifyStatic, { root: webDir, wildcard: false });
  app.setNotFoundHandler((req, reply) => (req.url.startsWith("/api/") ? reply.code(404).send({ error: "Rota não encontrada" }) : reply.sendFile("index.html")));
}

/* WhatsApp e rotinas */
wa.onStatus((s) => {
  if (s.state === "connected") syncGroups(env).catch((err) => app.log.warn({ err }, "falha ao sincronizar grupos"));
});
if (config.demoMode) await wa.connect();
else if ((wa as BaileysWhatsApp).hasSavedSession()) await wa.connect().catch((err) => app.log.error({ err }, "falha ao reconectar o WhatsApp"));
setInterval(() => void tick(env), 15_000);
void tick(env);

if (config.demoMode) app.log.warn("MODO DEMONSTRAÇÃO: WhatsApp simulado, código de acesso aparece na tela.");
await app.listen({ port: config.port, host: "0.0.0.0" });
