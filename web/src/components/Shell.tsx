import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BadgeCheck, BarChart3, Briefcase, CalendarClock, CircleDollarSign, Clapperboard, FileSignature, Home, Kanban, Layers, Library, Link2,
  LogOut, Menu, MessageCircle, Package, Radio, Settings, ShieldCheck, ShoppingBag, Sparkles, Store, Trophy, UserRound, Users, Wallet, X,
} from "lucide-react";
import { api } from "../api";
import { useSession } from "../session";
import { NotificationsBell } from "./domain";
import { Avatar, cx, useApi } from "./ui";

export function Logo({ dark, small }: { dark?: boolean; small?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cx("inline-flex items-center justify-center rounded-xl bg-coral font-extrabold text-white", small ? "h-8 w-8 text-[13px]" : "h-9 w-9 text-sm")} style={{ letterSpacing: "-0.04em" }}>
        rk
      </span>
      <span className={cx("font-extrabold tracking-tight", small ? "text-[16px]" : "text-[18px]", dark ? "text-white" : "text-ink")}>
        RK <span className={dark ? "text-white/60" : "text-ink-3"}>Creators</span>
      </span>
    </span>
  );
}

type Item = { to: string; label: string; icon: any; end?: boolean; badge?: number };

/* ---------------- Agência ---------------- */
export function AgencyShell({ children }: { children: ReactNode }) {
  const { me, logout } = useSession();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  const { data: k, reload } = useApi(() => api.get("/api/a/dashboard"), [], 20000);
  useEffect(() => {
    const r = () => void reload();
    window.addEventListener("rk:changed", r);
    return () => window.removeEventListener("rk:changed", r);
  }, [reload]);
  const kp = k?.kpis ?? {};
  const role = me?.user.team_role;
  const groups: { title?: string; items: Item[] }[] = [
    { items: [
      { to: "/agencia", label: "Início", icon: Home, end: true },
      { to: "/agencia/quadro", label: "Quadro de produção", icon: Kanban },
      { to: "/agencia/aprovacoes", label: "Aprovações", icon: BadgeCheck, badge: kp.revisar },
    ] },
    { title: "Operação", items: [
      { to: "/agencia/campanhas", label: "Campanhas", icon: Clapperboard, badge: kp.campanhas_solicitadas },
      { to: "/agencia/envios", label: "Envio de produtos", icon: Package, badge: kp.a_enviar },
      { to: "/agencia/lives", label: "Lives", icon: Radio },
      { to: "/agencia/direitos", label: "Direitos de uso", icon: ShieldCheck, badge: kp.direitos_vencendo },
    ] },
    { title: "Pessoas", items: [
      { to: "/agencia/creators", label: "Creators", icon: Users, badge: kp.creators_pendentes },
      { to: "/agencia/segmentos", label: "Segmentos", icon: Layers },
      { to: "/agencia/marcas", label: "Marcas", icon: Store },
      { to: "/agencia/contratos", label: "Contratos", icon: FileSignature },
    ] },
    { title: "Comunidade", items: [
      { to: "/agencia/whatsapp", label: "Central WhatsApp", icon: MessageCircle, badge: kp.wa_nao_lidas },
      { to: "/agencia/engajamento", label: "Ranking e missões", icon: Trophy },
    ] },
    { title: "Dinheiro e dados", items: [
      ...(role === "admin" || role === "financeiro" ? [{ to: "/agencia/financeiro", label: "Financeiro", icon: Wallet, badge: kp.repasses_pendentes }] : []),
      { to: "/agencia/vendas", label: "Vendas e cupons", icon: ShoppingBag },
      { to: "/agencia/resultados", label: "Resultados", icon: BarChart3 },
    ] },
    ...(role === "admin" ? [{ items: [{ to: "/agencia/configuracoes", label: "Configurações", icon: Settings }] }] : []),
  ];
  const nav = (
    <nav className="flex flex-col gap-4">
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <p className="mb-1 px-3 text-[11px] font-bold tracking-wide text-white/40">{g.title}</p>}
          {g.items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cx("flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-semibold transition", isActive ? "bg-white text-night" : "text-white/75 hover:bg-white/8 hover:text-white")}>
              <it.icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1 truncate">{it.label}</span>
              {!!it.badge && <span className="rounded-full bg-coral px-1.5 text-[11px] font-bold text-white">{it.badge}</span>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
  const user = (
    <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-white/6 p-2.5">
      <Avatar name={me?.user.name ?? "?"} color="#ff6b4a" size={34} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-white">{me?.user.name}</p>
        <p className="text-[11px] text-white/50 capitalize">{me?.user.team_role}</p>
      </div>
      <button onClick={logout} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Sair">
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
  return (
    <div className="min-h-dvh lg:pl-[264px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col overflow-y-auto bg-night px-3 py-5 lg:flex">
        <div className="mb-6 flex items-center justify-between px-2">
          <Logo dark />
          <NotificationsBell dark />
        </div>
        {nav}
        <div className="flex-1" />
        {user}
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-night px-4 py-3 lg:hidden" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-white" aria-label="Menu">
          <Menu className="h-6 w-6" />
        </button>
        <Logo dark small />
        <NotificationsBell dark />
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-night/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[280px] flex-col overflow-y-auto bg-night px-3 py-5">
            <div className="mb-6 flex items-center justify-between px-2">
              <Logo dark small />
              <button onClick={() => setOpen(false)} className="text-white/70" aria-label="Fechar"><X className="h-6 w-6" /></button>
            </div>
            {nav}
            {user}
          </div>
        </div>
      )}
      <main className="mx-auto max-w-[1320px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">{children}</main>
    </div>
  );
}

/* ---------------- Marca ---------------- */
export function BrandShell({ children }: { children: ReactNode }) {
  const { me, logout } = useSession();
  const { data } = useApi(() => api.get("/api/b/dashboard"), [], 30000);
  const items: Item[] = [
    { to: "/marca", label: "Início", icon: Home, end: true },
    { to: "/marca/pedidos", label: "Campanhas", icon: Briefcase },
    { to: "/marca/aprovar", label: "Aprovar", icon: BadgeCheck, badge: data?.kpis?.aprovar },
    { to: "/marca/biblioteca", label: "Biblioteca", icon: Library },
    { to: "/marca/creators", label: "Creators", icon: Users },
    { to: "/marca/resultados", label: "Resultados", icon: BarChart3 },
  ];
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-4 py-3 sm:px-6">
          <Logo small />
          <span className="hidden rounded-full bg-soft px-3 py-1 text-[13px] font-bold text-brand sm:inline">{me?.brand?.name}</span>
          <nav className="ml-4 hidden flex-1 items-center gap-1 md:flex">
            {items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cx("flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold", isActive ? "bg-night text-white" : "text-ink-2 hover:bg-soft")}>
                {it.label}
                {!!it.badge && <span className="rounded-full bg-coral px-1.5 text-[11px] font-bold text-white">{it.badge}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <NotificationsBell />
            <button onClick={logout} className="rounded-xl p-2 text-ink-2 hover:bg-soft" aria-label="Sair"><LogOut className="h-5 w-5" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-5 sm:px-6 sm:py-8">{children}</main>
      <BottomNav items={items.filter((i) => i.to !== "/marca/resultados")} />
    </div>
  );
}

/* ---------------- Creator ---------------- */
export function CreatorShell({ children }: { children: ReactNode }) {
  const items: Item[] = [
    { to: "/app", label: "Início", icon: Home, end: true },
    { to: "/app/oportunidades", label: "Campanhas", icon: Sparkles },
    { to: "/app/ganhos", label: "Ganhos", icon: CircleDollarSign },
    { to: "/app/links", label: "Links", icon: Link2 },
    { to: "/app/perfil", label: "Perfil", icon: UserRound },
  ];
  const nav = useNavigate();
  return (
    <div className="min-h-dvh pb-24">
      <header className="sticky top-0 z-30 bg-night" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-[760px] items-center justify-between px-4 py-3">
          <button onClick={() => nav("/app")}><Logo dark small /></button>
          <div className="flex items-center gap-1">
            <NavLink to="/app/missoes" className="rounded-xl p-2 text-white/80 hover:bg-white/10" aria-label="Missões"><Trophy className="h-5 w-5" /></NavLink>
            <NavLink to="/app/lives" className="rounded-xl p-2 text-white/80 hover:bg-white/10" aria-label="Lives"><CalendarClock className="h-5 w-5" /></NavLink>
            <NotificationsBell dark />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[760px] px-4 py-5">{children}</main>
      <BottomNav items={items} always />
    </div>
  );
}

function BottomNav({ items, always }: { items: Item[]; always?: boolean }) {
  return (
    <nav className={cx("fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/97 backdrop-blur", !always && "md:hidden")} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto flex max-w-[760px]">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cx("relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold", isActive ? "text-brand" : "text-ink-3")}>
            <it.icon className="h-[22px] w-[22px]" />
            {it.label}
            {!!it.badge && <span className="absolute top-1.5 left-1/2 ml-2 rounded-full bg-coral px-1.5 text-[10px] font-bold text-white">{it.badge}</span>}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}


