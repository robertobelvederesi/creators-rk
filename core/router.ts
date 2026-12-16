import type { Env } from "./env.js";
import { HttpError } from "./util.js";

export type Role = "agency" | "brand" | "creator";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  team_role: string | null;
  brand_id: number | null;
  creator_id: number | null;
}

export interface Ctx {
  env: Env;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
  user: SessionUser | null;
  ip?: string;
  token?: string;
}

type Handler = (ctx: Ctx) => unknown | Promise<unknown>;
interface Route {
  method: string;
  parts: string[];
  roles: Role[] | "public";
  perm?: "financeiro" | "config";
  handler: Handler;
}

/** Roteador mínimo e independente do servidor: o Fastify e o protótipo usam o mesmo. */
export class Router {
  routes: Route[] = [];

  add(method: string, path: string, roles: Role[] | "public", handler: Handler, perm?: Route["perm"]) {
    this.routes.push({ method, parts: path.split("/").filter(Boolean), roles, handler, perm });
  }
  get = (p: string, r: Role[] | "public", h: Handler, perm?: Route["perm"]) => this.add("GET", p, r, h, perm);
  post = (p: string, r: Role[] | "public", h: Handler, perm?: Route["perm"]) => this.add("POST", p, r, h, perm);
  put = (p: string, r: Role[] | "public", h: Handler, perm?: Route["perm"]) => this.add("PUT", p, r, h, perm);
  del = (p: string, r: Role[] | "public", h: Handler, perm?: Route["perm"]) => this.add("DELETE", p, r, h, perm);

  match(method: string, path: string) {
    const parts = path.split("?")[0]!.split("/").filter(Boolean).map(decodeURIComponent);
    for (const r of this.routes) {
      if (r.method !== method || r.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const p = r.parts[i]!;
        if (p.startsWith(":")) params[p.slice(1)] = parts[i]!;
        else if (p !== parts[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return { route: r, params };
    }
    return null;
  }

  async handle(method: string, path: string, ctx: Omit<Ctx, "params">): Promise<{ status: number; body: unknown }> {
    const m = this.match(method, path);
    if (!m) return { status: 404, body: { error: "Rota não encontrada" } };
    const { route, params } = m;
    if (route.roles !== "public") {
      if (!ctx.user) return { status: 401, body: { error: "Entre para continuar" } };
      if (!route.roles.includes(ctx.user.role)) return { status: 403, body: { error: "Sem acesso a esta área" } };
      if (ctx.user.role === "agency" && route.perm && !can(ctx.user, route.perm))
        return { status: 403, body: { error: "Seu perfil na equipe não tem acesso a esta área" } };
    }
    try {
      const body = await route.handler({ ...ctx, params });
      return { status: 200, body: body ?? { ok: true } };
    } catch (err) {
      if (err instanceof HttpError) return { status: err.status, body: { error: err.message } };
      ctx.env.log("erro na rota", { path, err: String((err as Error)?.stack ?? err) });
      return { status: 500, body: { error: "Algo deu errado. Tente de novo." } };
    }
  }
}

/** Permissões da equipe da agência. */
export function can(user: SessionUser, perm: "financeiro" | "config") {
  if (user.team_role === "admin") return true;
  if (perm === "financeiro") return user.team_role === "financeiro";
  return false;
}
