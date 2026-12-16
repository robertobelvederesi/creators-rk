// Protótipo clicável: a plataforma de verdade (as mesmas telas e o mesmo núcleo core/) rodando
// inteira no navegador, com SQLite (sql.js), WhatsApp simulado e dados de exemplo.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import initSqlJs from "sql.js/dist/sql-asm.js";
import { createSession, sessionUser } from "../../../core/api/auth";
import { createApp, trackClick } from "../../../core/app";
import type { Db, Param } from "../../../core/db";
import type { Env } from "../../../core/env";
import { tick } from "../../../core/jobs";
import { seedDemo } from "../../../core/seed";
import { syncGroups } from "../../../core/whatsapp";
import { MockWhatsApp } from "../../../core/wa-mock";
import { App } from "../App";
import { ConfirmProvider, ToastProvider } from "../components/ui";
import { SessionProvider } from "../session";
import { SimBar, type Sim } from "./SimBar";
import "../styles.css";

const w = window as any;
w.__RK_PROTOTYPE__ = true;
w.__RK_CLOCK__ = 0;

const root = createRoot(document.getElementById("root")!);
root.render(
  <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "Plus Jakarta Sans, system-ui, sans-serif", color: "#1b1130", background: "#f6f4fb" }}>
    <div style={{ textAlign: "center" }}>
      <div style={{ width: 56, height: 56, borderRadius: 16, background: "#ff6b4a", color: "#fff", fontWeight: 800, fontSize: 22, display: "grid", placeItems: "center", margin: "0 auto" }}>rk</div>
      <p style={{ marginTop: 14, fontWeight: 700 }}>Montando o protótipo…</p>
      <p style={{ fontSize: 13, opacity: 0.6 }}>Criando marcas, creators, campanhas e vendas de exemplo</p>
    </div>
  </div>,
);

function sqlDb(raw: any): Db {
  const cache = new Map<string, any>();
  const stmt = (sql: string) => {
    let s = cache.get(sql);
    if (!s) {
      s = raw.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };
  const bind = (params: Param[] = []) => params.map((p: any) => (p === undefined ? null : typeof p === "boolean" ? Number(p) : p));
  return {
    all(sql, params) {
      const s = stmt(sql);
      s.bind(bind(params));
      const out: any[] = [];
      while (s.step()) out.push(s.getAsObject());
      s.reset();
      return out;
    },
    get(sql, params) {
      const s = stmt(sql);
      s.bind(bind(params));
      const row = s.step() ? s.getAsObject() : undefined;
      s.reset();
      return row as any;
    },
    run(sql, params) {
      const s = stmt(sql);
      s.run(bind(params));
      s.reset();
      const id = raw.exec("SELECT last_insert_rowid()")[0]?.values[0][0] ?? 0;
      return { changes: raw.getRowsModified(), lastId: Number(id) };
    },
    exec(sql) {
      raw.exec(sql);
    },
  };
}

async function boot() {
  const SQL = await initSqlJs();
  const db = sqlDb(new SQL.Database());
  const wa = new MockWhatsApp(0);
  const env: Env = {
    db, wa, demo: true, fakeAi: true, speed: 0.03, publicUrl: "https://app.rkcreators.com.br",
    mail: { sendCode: async () => false },
    log: (msg, extra) => console.warn(msg, extra),
  };
  const router = createApp(env);
  seedDemo(env);
  // Histórico de exemplo também aparece no celular simulado
  for (const m of db.all<any>("SELECT chat, text, created_at FROM wa_messages WHERE direction = 'out' AND status = 'enviada' ORDER BY id"))
    wa.sent.push({ to: m.chat, text: m.text, at: new Date(m.created_at).getTime() });
  wa.onStatus((s) => {
    if (s.state === "connected") void syncGroups(env).then(() => window.dispatchEvent(new Event("rk:refresh")));
  });
  await wa.connect();
  wa.finishScan();

  let token: string | undefined;
  const files = new Map<string, string>();
  const realFetch = window.fetch.bind(window);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body ?? {}), { status, headers: { "content-type": "application/json" } });

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.pathname + input.search : input.url;
    if (!url.startsWith("/api/") && !url.startsWith("/l/")) return realFetch(input, init);
    await new Promise((r) => setTimeout(r, 60 + Math.random() * 120)); // parece uma rede de verdade
    const method = (init?.method ?? "GET").toUpperCase();
    const user = sessionUser(db, token);
    if (url.startsWith("/l/")) return json(200, { redirect: trackClick(env, url.slice(3)) });
    if (url === "/api/upload") {
      if (!user) return json(401, { error: "Entre para continuar" });
      const file = (init?.body as FormData).get("file") as File;
      const key = `${Date.now()}-${file.name}`;
      const blob = URL.createObjectURL(file);
      files.set(key, blob);
      return json(200, { file_key: key, url: blob, filename: file.name, size: file.size, mime: file.type });
    }
    const q = Object.fromEntries(new URLSearchParams(url.split("?")[1] ?? ""));
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const res = await router.handle(method, url, { env, body, query: q, user, token, ip: "127.0.0.1" });
    const out: any = res.body;
    if (res.status === 200 && out?.token && url.startsWith("/api/auth/verify")) {
      token = out.token;
      delete out.token;
    }
    if (url.startsWith("/api/auth/logout")) token = undefined;
    window.dispatchEvent(new Event("rk:api"));
    return json(res.status, out);
  };

  // Rotinas (prazos, comissões, filas do WhatsApp) andando em ritmo acelerado
  setInterval(() => void tick(env), 1500);

  const sim: Sim = {
    env,
    wa,
    loginAs: (userId: number) => {
      token = createSession(db, userId);
    },
  };
  w.__RK_SIM__ = sim;
  // Já entra como a dona da agência; o simulador troca de papel
  const owner = db.get<{ id: number }>("SELECT id FROM users WHERE role = 'agency' AND team_role = 'admin' ORDER BY id LIMIT 1");
  if (owner) sim.loginAs(owner.id);
  root.render(
    <StrictMode>
      <MemoryRouter initialEntries={["/agencia"]}>
        <ToastProvider>
          <ConfirmProvider>
            <SessionProvider>
              <App />
              <SimBar sim={sim} />
            </SessionProvider>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

const start = boot();
start.catch((err) => {
  console.error(err);
  root.render(<p style={{ padding: 24, fontFamily: "system-ui" }}>Não deu para abrir o protótipo neste navegador: {String(err?.message ?? err)}</p>);
});
