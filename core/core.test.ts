// Testes do núcleo: rodam com `npm test` (banco SQLite em memória, WhatsApp simulado).
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { openDb } from "../server/db-node.js";
import { sessionUser } from "./api/auth.js";
import { createApp, parseOrder } from "./app.js";
import type { Env } from "./env.js";
import { tick } from "./jobs.js";
import { seedDemo } from "./seed.js";
import { balanceOf, ingestSale, levelOf } from "./services.js";
import { advanceClock } from "./util.js";
import { MockWhatsApp } from "./wa-mock.js";

let env: Env;
let router: ReturnType<typeof createApp>;

async function call(method: string, url: string, body?: unknown, token?: string) {
  const user = sessionUser(env.db, token);
  return router.handle(method, url, { env, body: body ?? {}, query: {}, user, token, ip: "127.0.0.1" });
}
async function login(email: string) {
  const sent = await call("POST", "/api/auth/code", { email });
  assert.equal(sent.status, 200);
  const res = await call("POST", "/api/auth/verify", { email, code: (sent.body as any).demo_code });
  assert.equal(res.status, 200);
  return (res.body as any).token as string;
}

beforeEach(() => {
  const wa = new MockWhatsApp(0);
  env = { db: openDb(":memory:"), wa, demo: true, fakeAi: true, speed: 0, publicUrl: "http://localhost", mail: { sendCode: async () => false }, log: () => {} };
  router = createApp(env);
  seedDemo(env);
  wa.finishScan();
});

describe("acesso por código", () => {
  it("entra com o código certo e recusa o errado", async () => {
    const sent = await call("POST", "/api/auth/code", { email: "marina@rkcreators.com.br" });
    const wrong = await call("POST", "/api/auth/verify", { email: "marina@rkcreators.com.br", code: "000000" === (sent.body as any).demo_code ? "111111" : "000000" });
    assert.equal(wrong.status, 400);
    const ok = await call("POST", "/api/auth/verify", { email: "marina@rkcreators.com.br", code: (sent.body as any).demo_code });
    assert.equal(ok.status, 200);
    const me = await call("GET", "/api/auth/me", undefined, (ok.body as any).token);
    assert.equal((me.body as any).user.role, "agency");
  });

  it("cada papel só vê a sua área", async () => {
    const creator = await login("ana@email.example.com");
    assert.equal((await call("GET", "/api/a/creators", undefined, creator)).status, 403);
    const brand = await login("marketing@lumiskin.example.com");
    assert.equal((await call("GET", "/api/c/opportunities", undefined, brand)).status, 403);
    assert.equal((await call("GET", "/api/b/campaigns", undefined, brand)).status, 200);
  });

  it("cadastro de creator fica pendente e o código de indicação não repete", async () => {
    const body = { name: "Teste da Silva", email: "teste@email.example.com", phone: "11955550000", accept: true, code: "TESTE10" };
    assert.equal((await call("POST", "/api/auth/signup", body)).status, 200);
    assert.equal(env.db.get<any>("SELECT status FROM creators WHERE email = ?", ["teste@email.example.com"])?.status, "pendente");
    const again = await call("POST", "/api/auth/signup", { ...body, email: "outro@email.example.com" });
    assert.equal(again.status, 409);
  });
});

describe("vendas e comissões", () => {
  const coupon = () => env.db.get<any>("SELECT cp.*, b.commission_pct brand_pct FROM coupons cp JOIN brands b ON b.id = cp.brand_id LIMIT 1")!;

  it("venda com cupom gera comissão a liberar e não duplica", () => {
    const cp = coupon();
    const before = balanceOf(env.db, cp.creator_id).a_liberar;
    const r: any = ingestSale(env, cp.brand_id, { order_id: "T-1", amount: 200, coupon: cp.code.toLowerCase() });
    assert.ok(r.commission > 0);
    assert.equal(Math.round((balanceOf(env.db, cp.creator_id).a_liberar - before) * 100) / 100 >= r.commission, true);
    const dup: any = ingestSale(env, cp.brand_id, { order_id: "T-1", amount: 200, coupon: cp.code });
    assert.equal(dup.duplicated, true);
  });

  it("cancelamento cancela a comissão", () => {
    const cp = coupon();
    ingestSale(env, cp.brand_id, { order_id: "T-2", amount: 100, coupon: cp.code });
    ingestSale(env, cp.brand_id, { order_id: "T-2", amount: 100, coupon: cp.code, status: "cancelado" });
    const e = env.db.get<any>("SELECT e.status FROM earnings e JOIN sales s ON e.ref = 'venda:' || s.id || ':c' WHERE s.order_id = 'T-2'");
    assert.equal(e?.status, "cancelado");
  });

  it("comissão é liberada depois do prazo da marca", async () => {
    const cp = coupon();
    ingestSale(env, cp.brand_id, { order_id: "T-3", amount: 300, coupon: cp.code });
    const before = balanceOf(env.db, cp.creator_id).disponivel;
    advanceClock(120 * 86_400_000);
    await tick(env);
    assert.ok(balanceOf(env.db, cp.creator_id).disponivel > before);
  });

  it("webhook aceita pedido no formato da Shopify", async () => {
    const cp = coupon();
    const token = env.db.get<any>("SELECT webhook_token FROM brands WHERE id = ?", [cp.brand_id]).webhook_token;
    const order = { id: 991, name: "#1991", line_items: [{}], total_price: "150.00", subtotal_price: "150.00", discount_codes: [{ code: cp.code }], created_at: new Date().toISOString() };
    const res = await call("POST", `/api/webhooks/vendas/${token}`, order);
    assert.equal(res.status, 200);
    assert.equal((res.body as any).attributed, true);
    assert.equal((await call("POST", "/api/webhooks/vendas/token-errado", order)).status, 404);
  });

  it("lê o formato simples próprio", () => {
    assert.deepEqual(
      { ...parseOrder({ pedido: "A1", valor: "99.9", cupom: "ANA10" }), ordered_at: "x" },
      { order_id: "A1", amount: 99.9, coupon: "ANA10", link_code: null, status: "pago", ordered_at: "x" },
    );
  });
});

describe("níveis", () => {
  it("sobe de nível pelos pontos", () => {
    assert.equal(levelOf(0).index, 0);
    const high = levelOf(1_000_000);
    assert.equal(high.next, null);
    assert.equal(high.progress, 1);
  });
});
