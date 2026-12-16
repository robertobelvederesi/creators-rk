import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, BadgeCheck, Clapperboard, MessageCircle, Package, ShieldAlert, Users } from "lucide-react";
import { ago, api, brl, until } from "../../api";
import { Bars, BrandTag, StatusBadge, STAGE } from "../../components/domain";
import { Avatar, Badge, Button, Card, ErrorBox, Loading, Stat, useApi } from "../../components/ui";
import { useSession } from "../../session";

export function Dashboard() {
  const { me } = useSession();
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/dashboard"), [], 15000);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const k = data.kpis;
  const hour = new Date().getHours();
  const hi = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const finance = me?.user.team_role === "admin" || me?.user.team_role === "financeiro";
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-3">{hi}, {me?.user.name.split(" ")[0]}</p>
          <h1 className="text-[30px] leading-tight font-extrabold tracking-tight sm:text-[36px]">
            {k.revisar + k.atrasados > 0 ? <>{k.revisar} vídeos para revisar e {k.atrasados} {k.atrasados === 1 ? "entrega atrasada" : "entregas atrasadas"}</> : "Tudo em dia por aqui"}
          </h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => nav("/agencia/quadro")}>Quadro de produção</Button>
          <Button onClick={() => nav("/agencia/aprovacoes")}>Revisar vídeos <ArrowRight className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon={<BadgeCheck className="h-4 w-4" />} label="Para revisar" value={k.revisar} hint={`${k.com_marca} com as marcas`} onClick={() => nav("/agencia/aprovacoes")} />
        <Stat icon={<AlertTriangle className="h-4 w-4" />} tone={k.atrasados ? "bad" : "ok"} label="Atrasados" value={k.atrasados} hint="entregas fora do prazo" onClick={() => nav("/agencia/quadro")} />
        <Stat icon={<Clapperboard className="h-4 w-4" />} label="Campanhas ativas" value={k.campanhas_ativas} hint={k.campanhas_solicitadas ? `${k.campanhas_solicitadas} pedido(s) novo(s)` : "nenhum pedido novo"} onClick={() => nav("/agencia/campanhas")} />
        <Stat icon={<Users className="h-4 w-4" />} label="Creators ativos" value={k.creators_ativos} hint={k.creators_pendentes ? `${k.creators_pendentes} cadastro(s) para aprovar` : "nenhum cadastro novo"} onClick={() => nav("/agencia/creators")} />
        <Stat icon={<Package className="h-4 w-4" />} tone="coral" label="Produtos a enviar" value={k.a_enviar} hint="creators esperando" onClick={() => nav("/agencia/envios")} />
        <Stat icon={<ShieldAlert className="h-4 w-4" />} tone={k.direitos_vencendo ? "warn" : "ok"} label="Direitos vencendo" value={k.direitos_vencendo} hint="nos próximos 30 dias" onClick={() => nav("/agencia/direitos")} />
      </div>

      {finance && (
        <div className="mt-3 grid gap-3 rounded-2xl bg-night p-5 text-white sm:grid-cols-4">
          <div><p className="text-[13px] font-semibold text-white/60">Receita das campanhas no mês</p><p className="mt-1 text-2xl font-extrabold">{brl(k.receita_mes)}</p></div>
          <div><p className="text-[13px] font-semibold text-white/60">Custo com creators</p><p className="mt-1 text-2xl font-extrabold">{brl(k.custo_creators_mes)}</p></div>
          <div><p className="text-[13px] font-semibold text-white/60">Margem da agência</p><p className="mt-1 text-2xl font-extrabold text-coral">{brl(k.margem_mes)}</p></div>
          <div><p className="text-[13px] font-semibold text-white/60">Vendas pelos cupons</p><p className="mt-1 text-2xl font-extrabold">{brl(k.vendas_mes)}</p></div>
        </div>
      )}

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Próximas entregas" action={<Button size="sm" variant="ghost" onClick={() => nav("/agencia/quadro")}>Ver quadro</Button>} pad={false}>
          {data.deadlines.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-3">Nenhuma entrega em andamento.</p>}
          <ul className="divide-y divide-line">
            {data.deadlines.map((d: any) => {
              const late = new Date(d.due_at).getTime() < Date.now() + ((window as any).__RK_CLOCK__ ?? 0);
              return (
                <li key={d.id}>
                  <button onClick={() => nav(`/agencia/campanhas/${d.campaign_id}`)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-soft/60">
                    <Avatar name={d.creator} color={d.color} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{d.creator} · {d.title}</p>
                      <p className="text-xs text-ink-3">{d.brand}</p>
                    </div>
                    <StatusBadge map={STAGE} value={d.stage} />
                    <Badge tone={late ? "red" : "gray"}>{until(d.due_at)}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
        <div className="flex flex-col gap-5">
          <Card title="Vídeos aprovados por semana">
            <Bars data={data.weeks} />
          </Card>
          <Card title="Pedidos das marcas" pad={false}>
            {data.requests.length === 0 && <p className="px-5 py-6 text-center text-sm text-ink-3">Quando uma marca pedir uma campanha pelo portal, ela aparece aqui.</p>}
            {data.requests.map((r: any) => (
              <button key={r.id} onClick={() => nav(`/agencia/campanhas/${r.id}`)} className="flex w-full items-center justify-between gap-3 border-b border-line px-5 py-3 text-left last:border-0 hover:bg-soft/60">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{r.title}</p>
                  <BrandTag name={r.brand} color={r.color} />
                </div>
                <span className="text-xs text-ink-3">{ago(r.created_at)}</span>
              </button>
            ))}
          </Card>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card title="Atividade recente" pad={false}>
          <ul className="divide-y divide-line">
            {data.activity.map((a: any) => (
              <li key={a.id} className="flex items-start gap-3 px-5 py-2.5 text-sm">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
                <p className="flex-1"><b>{a.actor}</b> <span className="text-ink-2">{a.text.charAt(0).toLowerCase() + a.text.slice(1)}</span></p>
                <span className="shrink-0 text-xs text-ink-3">{ago(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <span className="rounded-2xl bg-[#25d366]/12 p-3 text-[#128c4b]"><MessageCircle className="h-6 w-6" /></span>
            <div>
              <p className="font-extrabold">WhatsApp da agência</p>
              <p className="text-sm text-ink-3">{data.wa === "connected" ? "Conectado e enviando" : "Desconectado"}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-ink-2">{k.wa_nao_lidas ? `${k.wa_nao_lidas} mensagem(ns) de creators sem resposta.` : "Nenhuma mensagem esperando resposta."}</p>
          <Button className="mt-4 w-full" variant={data.wa === "connected" ? "outline" : "primary"} onClick={() => nav("/agencia/whatsapp")}>{data.wa === "connected" ? "Abrir a Central" : "Conectar WhatsApp"}</Button>
        </Card>
      </div>
    </div>
  );
}
