// Painel do protótipo: trocar de papel (agência, marca, creator) e simular o que acontece fora da plataforma.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, CalendarPlus, ChevronDown, FlaskConical, MessageCircle, QrCode, ShoppingBag, Smartphone, UserPlus, Users, WifiOff, X } from "lucide-react";
import type { Env } from "../../../core/env";
import { ingestSale } from "../../../core/services";
import { advanceClock, now, waPhone } from "../../../core/util";
import type { MockWhatsApp } from "../../../core/wa-mock";
import { tick } from "../../../core/jobs";
import { brl, time } from "../api";
import { Avatar, cx, Modal, useToast } from "../components/ui";
import { homeOf, useSession } from "../session";

export interface Sim {
  env: Env;
  wa: MockWhatsApp;
  loginAs: (userId: number) => void;
}

const MSGS = ["Oi! Já recebi o produto 😍 Gravo amanhã!", "Consigo entregar até sexta? Tive um imprevisto.", "Mandei o vídeo pelo app, dá uma olhada!", "Qual o meu cupom da Vitta mesmo?", "Tem campanha de pet essa semana?", "Obrigada pelo pagamento! 💜"];
const NAMES = ["Larissa Mendes", "Pedro Albuquerque", "Camila Rocha", "Diego Martins", "Bianca Souza", "Rafael Lima", "Yasmin Prado"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;
const refresh = () => window.dispatchEvent(new Event("rk:refresh"));

export function SimBar({ sim }: { sim: Sim }) {
  const { env, wa } = sim;
  const db = env.db;
  const nav = useNavigate();
  (window as any).__RK_NAV__ = nav;
  const toast = useToast();
  const { me, refresh: refreshMe } = useSession();
  const [open, setOpen] = useState(() => window.innerWidth >= 1100);
  const [phone, setPhone] = useState(false);
  const [waState, setWaState] = useState(wa.status().state);
  const [days, setDays] = useState(0);
  const [, bump] = useState(0);
  useEffect(() => {
    const t = setInterval(() => bump((x) => x + 1), 1500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    wa.onStatus((s) => setWaState(s.state));
  }, [wa]);
  // Links comuns (<a href="/kit/...">) navegam dentro do protótipo em vez de sair da página
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a");
      const href = a?.getAttribute("href");
      if (a?.hasAttribute("download")) {
        e.preventDefault();
        toast.info(`No protótipo o download fica desligado. Na plataforma real baixa ${a.getAttribute("download") || "o arquivo"}.`);
        return;
      }
      if (!a || !href || !href.startsWith("/") || href.startsWith("//")) return;
      e.preventDefault();
      if (href.startsWith("/l/") || href.startsWith("/api/")) {
        toast.info("Na plataforma real este link abre a loja da marca e conta o clique para o creator.");
        return;
      }
      nav(href);
    };
    const onDownload = (e: Event) => toast.info(`No protótipo o download fica desligado. Na plataforma real baixa a planilha ${(e as CustomEvent).detail}.`);
    document.addEventListener("click", onClick, true);
    window.addEventListener("rk:download", onDownload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("rk:download", onDownload);
    };
  }, [nav]);

  const users = db.all<any>(
    `SELECT u.id, u.name, u.role, u.team_role, b.name brand, c.status creator_status FROM users u
     LEFT JOIN brands b ON b.id = u.brand_id LEFT JOIN creators c ON c.id = u.creator_id
     WHERE u.active = 1 ORDER BY CASE u.role WHEN 'agency' THEN 0 WHEN 'brand' THEN 1 ELSE 2 END, u.id`,
  );
  const quick = [
    ...users.filter((u) => u.role === "agency").slice(0, 3).map((u) => ({ u, label: `${u.name.split(" ")[0]}`, hint: { admin: "dona da agência", atendimento: "atendimento", financeiro: "financeiro" }[u.team_role as string] ?? "" })),
    ...users.filter((u) => u.role === "brand").slice(0, 2).map((u) => ({ u, label: u.brand, hint: u.name.split(" ")[0] })),
    ...users.filter((u) => u.role === "creator" && u.creator_status === "ativo").slice(0, 2).map((u) => ({ u, label: u.name.split(" ")[0], hint: "creator" })),
    ...users.filter((u) => u.role === "creator" && u.creator_status === "pendente").slice(-1).map((u) => ({ u, label: u.name.split(" ")[0], hint: "cadastro em análise" })),
  ];
  const group = (role: string) => quick.filter((q) => q.u.role === role);

  const loginAs = async (u: any) => {
    sim.loginAs(u.id);
    await refreshMe();
    nav(homeOf(u.role));
    setOpen(false);
    toast.info(`Agora você está vendo a plataforma como ${u.name.split(" ")[0]}${u.role === "brand" ? ` (${u.brand})` : ""}.`);
  };

  const incoming = () => {
    const c = db.get<any>("SELECT id, name, phone FROM creators WHERE status = 'ativo' AND phone IS NOT NULL ORDER BY RANDOM() LIMIT 1");
    if (!c) return;
    wa.receive({ phone: waPhone(c.phone), name: c.name, text: pick(MSGS) });
    refresh();
    toast.info(`${c.name.split(" ")[0]} mandou mensagem no WhatsApp da agência`);
  };
  const sale = () => {
    const cp = db.get<any>("SELECT cp.code, cp.brand_id, cr.name creator FROM coupons cp JOIN creators cr ON cr.id = cp.creator_id ORDER BY RANDOM() LIMIT 1");
    if (!cp) return;
    const amount = Math.round((89 + Math.random() * 300) * 100) / 100;
    const r: any = ingestSale(env, cp.brand_id, { order_id: `S${String(Date.now()).slice(-6)}`, amount, coupon: cp.code, source: "cupom", ordered_at: now() });
    refresh();
    toast.ok(`Venda de ${brl(amount)} com o cupom ${cp.code}${r?.commission ? ` · ${brl(r.commission)} de comissão para ${cp.creator.split(" ")[0]}` : ""}`);
  };
  const signup = async () => {
    const name = `${pick(NAMES)}`;
    const first = name.split(" ")[0]!.toUpperCase();
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        name, email: `${first.toLowerCase()}${Math.floor(Math.random() * 900 + 100)}@email.example.com`, phone: `(11) 9${Math.floor(Math.random() * 9e7 + 1e7)}`,
        accept: true, code: `${first}${Math.floor(Math.random() * 90 + 10)}`, city: "Campinas", uf: "SP", niches: [pick(["Fitness", "Beleza", "Pet", "Casa"])],
        instagram: `@${first.toLowerCase()}.ugc`, ig_followers: Math.floor(Math.random() * 40000 + 2000), bio: "Crio vídeos reais do dia a dia.", gender: "feminino",
      }),
    });
    if (res.ok) {
      refresh();
      toast.ok(`${name} se cadastrou pelo link. Está em Creators para aprovar.`);
    } else toast.error((await res.json()).error);
  };
  const advance = async (d: number) => {
    advanceClock(d * 86_400_000);
    (window as any).__RK_CLOCK__ += d * 86_400_000;
    setDays((x) => x + d);
    await tick(env);
    refresh();
    toast.info(`+${d} dia(s). Prazos, lembretes e liberação de comissões rodaram.`);
  };

  return (
    <>
      <div data-sim className={cx("fixed left-3 z-[60] w-[min(300px,calc(100vw-24px))] max-md:bottom-[calc(84px+env(safe-area-inset-bottom))] md:bottom-4", me?.user.role === "agency" && "md:left-[276px]")}>
        {open ? (
          <div className="overflow-hidden rounded-2xl bg-[#120b22] text-white shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-extrabold"><FlaskConical className="h-4 w-4 text-coral" /> Simulador do protótipo</p>
              <button aria-label="Fechar" onClick={() => setOpen(false)} className="rounded-lg p-1 text-white/60 hover:bg-white/10"><ChevronDown className="h-4 w-4" /></button>
            </div>
            <div className="max-h-[min(70vh,560px)] space-y-3 overflow-y-auto p-3">
              <section>
                <p className="mb-1.5 text-[11px] font-bold tracking-wide text-white/45 uppercase">Ver a plataforma como</p>
                {[["agency", "Agência", Users], ["brand", "Marca", Building2], ["creator", "Creator", Smartphone]].map(([role, label, Icon]: any) => (
                  <div key={role} className="mb-1.5">
                    <p className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-white/70"><Icon className="h-3.5 w-3.5" /> {label}</p>
                    <div className="flex flex-wrap gap-1">
                      {group(role).map((q) => (
                        <button key={q.u.id} onClick={() => loginAs(q.u)} title={q.u.name} className={cx("rounded-lg px-2.5 py-1.5 text-left text-[12px] leading-tight font-semibold transition", me?.user.id === q.u.id ? "bg-coral text-white" : "bg-white/8 text-white/85 hover:bg-white/15")}>
                          {q.label}<span className="block text-[10.5px] font-medium opacity-65">{q.hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
              <section>
                <p className="mb-1.5 text-[11px] font-bold tracking-wide text-white/45 uppercase">Simular o mundo lá fora</p>
                <div className="grid gap-1">
                  <SimBtn icon={MessageCircle} label="Creator manda mensagem no WhatsApp" onClick={incoming} />
                  <SimBtn icon={ShoppingBag} label="Venda com cupom na loja da marca" onClick={sale} />
                  <SimBtn icon={UserPlus} label="Creator novo se cadastra" onClick={signup} />
                  <SimBtn icon={CalendarPlus} label="Avançar 1 dia" onClick={() => advance(1)} />
                  <SimBtn icon={CalendarPlus} label="Avançar 7 dias" onClick={() => advance(7)} />
                  {waState === "connected" ? (
                    <SimBtn icon={WifiOff} label="Celular da agência desconecta" onClick={() => { void wa.logout(); refresh(); toast.info("WhatsApp desconectado. Veja em Central WhatsApp → Conexão."); }} />
                  ) : (
                    <SimBtn icon={QrCode} label={waState === "qr" ? "Escanear o QR code com o celular" : "Gerar QR code"} onClick={async () => { if (waState === "qr") wa.finishScan(); else await wa.connect(); refresh(); }} />
                  )}
                </div>
              </section>
              <button onClick={() => setPhone(true)} className="flex w-full items-center gap-3 rounded-xl bg-[#25d366] px-3 py-2.5 text-left">
                <Smartphone className="h-5 w-5" />
                <span className="flex-1 text-[13px] font-bold">Ver o que chegou no WhatsApp dos creators</span>
                <span className="rounded-full bg-white/25 px-2 text-[11px] font-bold">{wa.sent.length}</span>
              </button>
              <p className="text-[11px] leading-snug text-white/45">Tudo aqui é de mentira e roda no seu navegador: dados de exemplo, WhatsApp e IA simulados. Recarregue a página para recomeçar.{days ? ` Relógio adiantado em ${days} dia(s).` : ""}</p>
            </div>
          </div>
        ) : (
          <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full bg-[#120b22] px-4 py-2.5 text-[13px] font-bold text-white shadow-xl ring-1 ring-white/10">
            <FlaskConical className="h-4 w-4 text-coral" /> Simulador
          </button>
        )}
      </div>
      <PhoneSim open={phone} onClose={() => setPhone(false)} sim={sim} />
    </>
  );
}

function SimBtn({ icon: Icon, label, onClick }: { icon: any; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2.5 rounded-lg bg-white/6 px-3 py-2 text-left text-[12.5px] font-semibold text-white/90 transition hover:bg-white/12 active:scale-[0.99]">
      <Icon className="h-4 w-4 shrink-0 text-coral" /> {label}
    </button>
  );
}

/** Celular simulado: o que a agência mandou pelo WhatsApp (automáticas, conversas e grupos). */
function PhoneSim({ open, onClose, sim }: { open: boolean; onClose: () => void; sim: Sim }) {
  const [, force] = useState(0);
  const [chat, setChat] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [open]);
  const db = sim.env.db;
  const nameOf = (to: string) => {
    if (to.endsWith("@g.us")) return db.get<any>("SELECT name FROM wa_groups WHERE jid = ?", [to])?.name ?? "Grupo";
    const c = db.all<any>("SELECT name, phone, color FROM creators WHERE phone IS NOT NULL").find((x) => waPhone(x.phone) === to);
    return c?.name ?? `+${to}`;
  };
  const chats = new Map<string, { to: string; last: string; at: number; n: number }>();
  for (const m of sim.wa.sent) chats.set(m.to, { to: m.to, last: m.text, at: m.at, n: (chats.get(m.to)?.n ?? 0) + 1 });
  const list = [...chats.values()].sort((a, b) => b.at - a.at);
  const msgs = chat ? sim.wa.sent.filter((m) => m.to === chat) : [];
  return (
    <Modal open={open} onClose={() => { setChat(null); onClose(); }} title="WhatsApp dos creators (simulado)">
      <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[28px] border-[6px] border-[#120b22] bg-[#efeae2]">
        <div className="flex items-center gap-2 bg-[#075e54] px-3 py-2.5 text-white">
          {chat ? <button onClick={() => setChat(null)} className="text-sm font-bold">‹</button> : null}
          <p className="flex-1 truncate text-sm font-bold">{chat ? nameOf(chat) : "Conversas com a agência"}</p>
          <X className="h-4 w-4 cursor-pointer opacity-70" onClick={() => { setChat(null); onClose(); }} />
        </div>
        <div className="h-[420px] overflow-y-auto">
          {!chat ? (
            list.length === 0 ? <p className="p-6 text-center text-sm text-ink-3">Nada enviado ainda. Aprove um creator, convide para uma campanha ou mande uma mensagem pela Central de WhatsApp.</p> : list.map((c) => (
              <button key={c.to} onClick={() => setChat(c.to)} className="flex w-full items-center gap-2.5 border-b border-black/5 bg-white px-3 py-2.5 text-left">
                <Avatar name={nameOf(c.to)} size={36} />
                <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-bold">{nameOf(c.to)}</p><p className="truncate text-xs text-ink-3">{c.last}</p></div>
                <span className="text-[10px] text-ink-3">{time(new Date(c.at).toISOString())}</span>
              </button>
            ))
          ) : (
            <div className="space-y-1.5 p-3">
              {msgs.map((m, i) => (
                <div key={i} className="max-w-[88%] rounded-xl rounded-tl-sm bg-white px-3 py-1.5 text-[13px] whitespace-pre-line shadow-sm">
                  <p className="mb-0.5 text-[10.5px] font-bold text-[#075e54]">RK Creators</p>
                  {m.text}
                  <p className="text-right text-[10px] text-ink-3">{time(new Date(m.at).toISOString())}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-ink-3">É assim que as mensagens automáticas e as da equipe chegam para o creator. Na plataforma real elas saem do número da agência.</p>
    </Modal>
  );
}
