// Monta a aplicação: banco, rotas e rotinas. Usado pelo servidor (Node) e pelo protótipo (navegador).
import { agencyRoutes } from "./api/agency.js";
import { agency2Routes } from "./api/agency2.js";
import { authRoutes } from "./api/auth.js";
import { brandRoutes } from "./api/brand.js";
import { creatorRoutes } from "./api/creator.js";
import { whatsappRoutes } from "./api/whatsapp.js";
import { one } from "./db.js";
import type { Env } from "./env.js";
import { Router } from "./router.js";
import { migrate } from "./schema.js";
import { ingestSale } from "./services.js";
import { fail, now } from "./util.js";
import { handleIncoming } from "./whatsapp.js";

export function createApp(env: Env) {
  migrate(env.db);
  const router = new Router();
  authRoutes(router);
  agencyRoutes(router);
  agency2Routes(router);
  whatsappRoutes(router);
  brandRoutes(router);
  creatorRoutes(router);

  /** Webhook de vendas da loja da marca (Shopify, Nuvemshop, Yampi… ou qualquer sistema que mande JSON). */
  router.post("/api/webhooks/vendas/:token", "public", ({ env, params, body }) => {
    const brand = one<any>(env.db, "SELECT id FROM brands WHERE webhook_token = ?", [params.token]);
    if (!brand) fail(404, "Token inválido");
    return ingestSale(env, brand.id, parseOrder(body));
  });

  env.wa.onMessage((m) => handleIncoming(env, m));
  return router;
}

/** Aceita o formato do pedido da Shopify e um formato simples próprio. */
export function parseOrder(b: any) {
  if (b?.line_items && (b?.total_price || b?.current_total_price)) {
    const coupon = b.discount_codes?.[0]?.code ?? null;
    const ref = (b.landing_site ?? "").match(/[?&]rk=([a-z0-9]+)/i)?.[1] ?? b.note_attributes?.find((n: any) => n.name === "rk")?.value ?? null;
    return {
      order_id: String(b.name ?? b.id),
      amount: Number(b.current_subtotal_price ?? b.subtotal_price ?? b.total_price),
      coupon,
      link_code: ref,
      status: b.cancelled_at || b.financial_status === "refunded" ? "cancelado" : "pago",
      ordered_at: b.created_at ? new Date(b.created_at).toISOString() : now(),
      source: coupon ? "cupom" : "link",
    };
  }
  return {
    order_id: String(b?.pedido ?? b?.order_id ?? ""),
    amount: Number(b?.valor ?? b?.amount ?? 0),
    coupon: b?.cupom ?? b?.coupon ?? null,
    link_code: b?.ref ?? null,
    status: b?.status === "cancelado" ? "cancelado" : "pago",
    ordered_at: b?.data ? new Date(b.data).toISOString() : now(),
  };
}

/** Clique no link do creator: conta o clique e devolve o endereço da loja com o cupom. */
export function trackClick(env: Env, linkCode: string): string | null {
  const c = one<any>(env.db, "SELECT cp.id, cp.code, b.store_url, b.site FROM coupons cp JOIN brands b ON b.id = cp.brand_id WHERE cp.link_code = ?", [linkCode]);
  if (!c) return null;
  env.db.run("UPDATE coupons SET clicks = clicks + 1 WHERE id = ?", [c.id]);
  const base = c.store_url || c.site;
  if (!base) return null;
  const url = new URL(base.startsWith("http") ? base : `https://${base}`);
  url.searchParams.set("rk", linkCode);
  // Shopify aplica o cupom pelo caminho /discount/CODIGO
  if (/myshopify|shopify/.test(url.hostname)) return `${url.origin}/discount/${encodeURIComponent(c.code)}?redirect=${encodeURIComponent(url.pathname + url.search)}`;
  url.searchParams.set("cupom", c.code);
  return url.toString();
}
