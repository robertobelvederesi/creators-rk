import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Package, Plus, RefreshCw, ShieldCheck, Truck } from "lucide-react";
import { api, brl, compact, date, dateTime, downloadCsv, until } from "../../api";
import { addressText, BrandTag, USAGE, VideoThumb } from "../../components/domain";
import { Avatar, Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Table, td, Textarea, useAction, useApi, useConfirm } from "../../components/ui";
import { ShipModal } from "./Campaigns";

/* ---------------- Envios de produto ---------------- */
export function Shipping() {
  const [tab, setTab] = useState("a_enviar");
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/shipping"));
  const [ship, setShip] = useState<any>(null);
  const { run } = useAction();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const list = data.filter((a: any) => a.ship_status === tab);
  const addr = (a: any) => addressText(a.address, a.city, a.uf);
  return (
    <div>
      <PageHeader
        title="Envios de produto"
        subtitle="Quem aceitou campanha com produto aparece aqui com o endereço confirmado."
        actions={<Button variant="outline" onClick={() => downloadCsv("envios.csv", ["Creator", "Telefone", "Marca", "Produto", "Endereço"], data.filter((a: any) => a.ship_status === "a_enviar").map((a: any) => [a.creator, a.phone, a.brand, a.product, addr(a)]))}>Exportar etiquetas</Button>}
      />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[
        { key: "a_enviar", label: "A enviar", count: data.filter((a: any) => a.ship_status === "a_enviar").length },
        { key: "enviado", label: "A caminho", count: data.filter((a: any) => a.ship_status === "enviado").length },
        { key: "entregue", label: "Entregues" },
      ]} />
      {list.length === 0 ? <Card><Empty icon={<Package className="h-6 w-6" />} title="Nada por aqui">{tab === "a_enviar" ? "Nenhum produto esperando envio." : "Nenhum envio nessa situação."}</Empty></Card> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a: any) => (
            <Card key={a.id}>
              <div className="flex items-start gap-3">
                <Avatar name={a.creator} color={a.creator_color} />
                <div className="min-w-0 flex-1">
                  <Link to={`/agencia/creators/${a.creator_id}`} className="font-bold">{a.creator}</Link>
                  <p className="text-xs text-ink-3">{a.phone}</p>
                </div>
                <BrandTag name={a.brand} color={a.brand_color} />
              </div>
              <p className="mt-3 text-sm font-semibold">{a.product || a.campaign}</p>
              <p className="mt-1 text-[13px] text-ink-2">{addr(a)}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-ink-3">{a.ship_status === "a_enviar" ? `Aceitou ${date(a.accepted_at)}` : a.ship_status === "enviado" ? `Enviado ${date(a.shipped_at)} · ${a.tracking ?? "sem rastreio"}` : `Entregue ${date(a.delivered_at)}`}</span>
                {a.ship_status === "a_enviar" && <Button size="sm" variant="coral" onClick={() => setShip(a)}><Truck className="h-3.5 w-3.5" /> Marcar enviado</Button>}
                {a.ship_status === "enviado" && <Button size="sm" variant="outline" onClick={async () => { await run("d", () => api.post(`/api/a/assignments/${a.id}/delivered`), "Marcado como entregue"); reload(); }}>Chegou</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
      <ShipModal a={ship} onClose={() => setShip(null)} onDone={reload} />
    </div>
  );
}

/* ---------------- Lives ---------------- */
export function Lives() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/lives"));
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("proximas");
  const { run } = useAction();
  const confirm = useConfirm();
  const [f, setF] = useState<any>({ brand_id: "", title: "Live de vendas", starts_at: "", duration_min: 60, fee: 150, repeat_weeks: 1, rules: "" });
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const nowIso = new Date(Date.now() + ((window as any).__RK_CLOCK__ ?? 0)).toISOString();
  const list = tab === "proximas" ? data.filter((l: any) => l.starts_at >= nowIso && l.status !== "cancelada") : data.filter((l: any) => l.starts_at < nowIso || l.status === "cancelada").reverse();
  const act = async (l: any, status: string, text: string) => {
    if (status === "cancelada" && !(await confirm("Cancelar esta live?", "Cancelar live", true))) return;
    await run("s", () => api.post(`/api/a/lives/${l.id}/status`, { status }), text);
    reload();
  };
  return (
    <div>
      <PageHeader title="Agenda de lives" subtitle="A agência abre os horários; os creators reservam pelo app. Live feita vira cachê." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Abrir horários</Button>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "proximas", label: "Próximas" }, { key: "passadas", label: "Passadas" }]} />
      <Card pad={false}>
        {list.length === 0 ? <Empty icon={<CalendarClock className="h-6 w-6" />} title="Nenhuma live aqui" /> : (
          <Table head={["Quando", "Marca", "Live", "Creator", "Cachê", "Situação", ""]}>
            {list.map((l: any) => (
              <tr key={l.id}>
                <td className={td + " whitespace-nowrap font-semibold"}>{dateTime(l.starts_at)}<p className="text-xs font-normal text-ink-3">{l.duration_min} min · {until(l.starts_at)}</p></td>
                <td className={td}><BrandTag name={l.brand} color={l.brand_color} /></td>
                <td className={td}>{l.title}</td>
                <td className={td}>{l.creator ?? <span className="text-ink-3">Livre</span>}</td>
                <td className={td + " whitespace-nowrap"}>{brl(l.fee)}</td>
                <td className={td}><Badge tone={l.status === "realizada" ? "green" : l.status === "reservada" ? "purple" : l.status === "cancelada" ? "gray" : "yellow"}>{{ aberta: "Aberta", reservada: "Reservada", realizada: "Realizada", cancelada: "Cancelada" }[l.status as string]}</Badge></td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    {l.status === "reservada" && <Button size="sm" onClick={() => act(l, "realizada", "Live marcada como feita. Cachê lançado.")}>Foi feita</Button>}
                    {l.status === "reservada" && <Button size="sm" variant="ghost" onClick={() => act(l, "aberta", "Reserva liberada")}>Liberar</Button>}
                    {["aberta", "reservada"].includes(l.status) && <Button size="sm" variant="ghost" onClick={() => act(l, "cancelada", "Live cancelada")}>Cancelar</Button>}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Abrir horários de live" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button><Button onClick={async () => { const ok = await run("n", () => api.post("/api/a/lives", f), "Horários abertos. Os creators já podem reservar."); if (ok !== undefined) { setOpen(false); reload(); } }}>Abrir</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Marca"><Select value={f.brand_id} onChange={(e) => setF({ ...f, brand_id: e.target.value })}><option value="">Escolha</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Título"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Data e hora"><Input type="datetime-local" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></Field>
          <Field label="Duração (min)"><Input type="number" value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: e.target.value })} /></Field>
          <Field label="Cachê (R$)"><Input inputMode="decimal" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></Field>
          <Field label="Repetir toda semana"><Select value={f.repeat_weeks} onChange={(e) => setF({ ...f, repeat_weeks: e.target.value })}>{[1, 2, 4, 8, 12].map((n) => <option key={n} value={n}>{n === 1 ? "Não repetir" : `${n} semanas`}</option>)}</Select></Field>
          <Field label="Regras da live" className="sm:col-span-2"><Textarea rows={3} value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} placeholder="Ex.: mostrar o produto nos primeiros 5 minutos, citar o cupom a cada 15 min." /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- Direitos de uso ---------------- */
export function Usage() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/usage"));
  const [filter, setFilter] = useState("vencendo");
  const [renew, setRenew] = useState<any>(null);
  const [rf, setRf] = useState({ months: 6, usage_type: "", creator_fee: "" });
  const { busy, run } = useAction();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const nowMs = Date.now() + ((window as any).__RK_CLOCK__ ?? 0);
  const days = (iso: string) => Math.ceil((new Date(iso).getTime() - nowMs) / 86400000);
  const list = data.filter((c: any) => (filter === "vencendo" ? c.usage_end && days(c.usage_end) <= 30 && days(c.usage_end) >= 0 : filter === "vencidos" ? c.usage_end && days(c.usage_end) < 0 : true));
  return (
    <div>
      <PageHeader title="Direitos de uso" subtitle="Cada vídeo aprovado tem prazo de uso. A plataforma avisa 30 dias antes e você renova com a marca." />
      <Tabs className="mb-4" value={filter} onChange={setFilter} tabs={[
        { key: "vencendo", label: "Vencendo em 30 dias", count: data.filter((c: any) => c.usage_end && days(c.usage_end) <= 30 && days(c.usage_end) >= 0).length },
        { key: "vencidos", label: "Vencidos", count: data.filter((c: any) => c.usage_end && days(c.usage_end) < 0).length },
        { key: "todos", label: "Todos" },
      ]} />
      {list.length === 0 ? <Card><Empty icon={<ShieldCheck className="h-6 w-6" />} title="Tudo em dia">Nenhum direito de uso nessa situação.</Empty></Card> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c: any) => {
            const d = c.usage_end ? days(c.usage_end) : null;
            return (
              <Card key={c.id}>
                <div className="flex gap-3">
                  <VideoThumb thumb={c.thumb} src={c.url} className="w-20 shrink-0" playable={false} />
                  <div className="min-w-0 flex-1">
                    <BrandTag name={c.brand} color={c.brand_color} />
                    <p className="mt-1 truncate font-bold">{c.creator}</p>
                    <p className="truncate text-xs text-ink-3">{c.campaign}</p>
                    <p className="mt-2 text-sm">{USAGE[c.usage_type] ?? c.usage_type}</p>
                    <p className={cx("text-sm font-bold", d !== null && d < 0 ? "text-bad" : d !== null && d <= 30 ? "text-warn" : "text-ok")}>{d === null ? "Sem prazo" : d < 0 ? `Venceu há ${-d} dia(s)` : `Até ${date(c.usage_end)} · ${d} dia(s)`}</p>
                    {c.views > 0 && <p className="text-xs text-ink-3">{compact(c.views)} visualizações</p>}
                  </div>
                </div>
                <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => { setRenew(c); setRf({ months: 6, usage_type: c.usage_type, creator_fee: "" }); }}><RefreshCw className="h-3.5 w-3.5" /> Renovar</Button>
              </Card>
            );
          })}
        </div>
      )}
      <Modal open={Boolean(renew)} onClose={() => setRenew(null)} title="Renovar direito de uso" footer={<><Button variant="ghost" onClick={() => setRenew(null)}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("r", () => api.post(`/api/a/usage/${renew.id}/renew`, rf), "Direito de uso renovado"); if (ok !== undefined) { setRenew(null); reload(); } }}>Renovar</Button></>}>
        <div className="grid gap-3">
          <Field label="Por mais"><Select value={rf.months} onChange={(e) => setRf({ ...rf, months: Number(e.target.value) })}>{[3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} meses</option>)}</Select></Field>
          <Field label="Tipo de uso"><Select value={rf.usage_type} onChange={(e) => setRf({ ...rf, usage_type: e.target.value })}>{Object.entries(USAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Valor extra para o creator (R$)" hint="Opcional. Entra direto nos ganhos dele."><Input inputMode="decimal" value={rf.creator_fee} onChange={(e) => setRf({ ...rf, creator_fee: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
