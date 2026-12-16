import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clapperboard, ExternalLink, Package, Plus, Search, Sparkles, Truck, UserPlus } from "lucide-react";
import { api, brl, compact, date, until } from "../../api";
import { BrandTag, CAMPAIGN, LevelBadge, STAGE, StatusBadge, USAGE } from "../../components/domain";
import { Avatar, Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Progress, Select, Tabs, Table, td, Textarea, Toggle, useAction, useApi, useConfirm, useToast } from "../../components/ui";

export function Campaigns() {
  const nav = useNavigate();
  const [status, setStatus] = useState("ativas");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/campaigns"), []);
  const list = useMemo(() => {
    let l = data ?? [];
    if (status === "ativas") l = l.filter((c: any) => ["aberta", "producao"].includes(c.status));
    else if (status !== "todas") l = l.filter((c: any) => c.status === status);
    if (q) l = l.filter((c: any) => `${c.title} ${c.brand}`.toLowerCase().includes(q.toLowerCase()));
    return l;
  }, [data, status, q]);
  const count = (s: string) => (data ?? []).filter((c: any) => (s === "ativas" ? ["aberta", "producao"].includes(c.status) : c.status === s)).length;
  return (
    <div>
      <PageHeader title="Campanhas" subtitle="Pedidos das marcas, convites, produção e entrega." actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Nova campanha</Button>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={status} onChange={setStatus} tabs={[
          { key: "ativas", label: "Ativas", count: count("ativas") },
          { key: "solicitada", label: "Pedidos das marcas", count: count("solicitada") },
          { key: "concluida", label: "Concluídas" },
          { key: "todas", label: "Todas" },
        ]} />
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campanha ou marca" className="pl-9" />
        </div>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : list.length === 0 ? (
        <Card><Empty icon={<Clapperboard className="h-6 w-6" />} title="Nenhuma campanha aqui">Crie uma campanha ou espere o pedido de uma marca pelo portal.</Empty></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c: any) => (
            <button key={c.id} onClick={() => nav(`/agencia/campanhas/${c.id}`)} className="flex flex-col rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-brand/40 hover:shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <BrandTag name={c.brand} color={c.brand_color} />
                <StatusBadge map={CAMPAIGN} value={c.status} />
              </div>
              <p className="mt-2 text-[16px] leading-snug font-extrabold">{c.title}</p>
              <div className="mt-3 flex items-center gap-2 text-[13px] text-ink-3">
                <span>{c.approved}/{c.creators_needed} aprovados</span>
                {c.reviewing > 0 && <Badge tone="yellow">{c.reviewing} em revisão</Badge>}
              </div>
              <Progress value={c.creators_needed ? c.approved / c.creators_needed : 0} className="mt-2" color={c.brand_color} />
              <div className="mt-3 flex items-center justify-between text-[13px]">
                <span className="text-ink-3">{c.deadline ? `Entrega ${date(c.deadline)}` : "Sem prazo"}</span>
                {c.price ? <span className="font-bold">{brl(c.price)} <span className="font-semibold text-ok">· margem {brl(c.price - c.cost)}</span></span> : <Badge tone="coral">Definir valor</Badge>}
              </div>
            </button>
          ))}
        </div>
      )}
      <CampaignForm open={creating} onClose={() => setCreating(false)} onSaved={(id) => nav(`/agencia/campanhas/${id}`)} />
    </div>
  );
}

const emptyForm = {
  brand_id: "", title: "", kind: "ugc", briefing: "", goal: "", refs: "", creators_needed: 3, deadline: "", price: "", creator_fee: "", usage_type: "anuncios",
  usage_months: 6, revisions_limit: 2, ships_product: true, product: "", points: 150, del_tipo: "Vídeo vertical 9:16", del_rede: "Instagram Reels e TikTok", del_qtd: 1, del_min: 20, del_max: 60,
};

export function CampaignForm({ open, onClose, onSaved, initial }: { open: boolean; onClose: () => void; onSaved: (id: number) => void; initial?: any }) {
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { busy, run } = useAction();
  const start = initial
    ? { ...emptyForm, ...initial, refs: (initial.refs ?? []).join("\n"), deadline: initial.deadline?.slice(0, 10) ?? "", price: initial.price ?? "", creator_fee: initial.creator_fee ?? "", ships_product: Boolean(initial.ships_product),
        del_tipo: initial.deliverables?.[0]?.tipo ?? emptyForm.del_tipo, del_rede: initial.deliverables?.[0]?.rede ?? emptyForm.del_rede, del_qtd: initial.deliverables?.[0]?.qtd ?? 1, del_min: initial.deliverables?.[0]?.min_seconds ?? 20, del_max: initial.deliverables?.[0]?.max_seconds ?? 60 }
    : emptyForm;
  const [f, setF] = useState<any>(start);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async (publish = false) => {
    const body = {
      ...f, refs: String(f.refs).split("\n").map((s: string) => s.trim()).filter(Boolean),
      deliverables: [{ tipo: f.del_tipo, rede: f.del_rede, qtd: Number(f.del_qtd) || 1, min_seconds: Number(f.del_min) || 0, max_seconds: Number(f.del_max) || 0 }],
      deadline: f.deadline ? new Date(`${f.deadline}T23:00:00`).toISOString() : null, publish,
    };
    const out = await run("save", () => (initial ? api.put(`/api/a/campaigns/${initial.id}`, body).then(() => ({ id: initial.id })) : api.post("/api/a/campaigns", body)), initial ? "Campanha salva" : "Campanha criada");
    if (out) {
      onClose();
      onSaved(out.id);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Editar campanha" : "Nova campanha"} wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={busy === "save"} onClick={() => save(false)}>{initial ? "Salvar" : "Criar campanha"}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Marca"><Select value={f.brand_id} onChange={(e) => set("brand_id", e.target.value)} disabled={Boolean(initial)}><option value="">Escolha</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Nome da campanha"><Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Sérum Vitamina C · Antes e depois" /></Field>
        <Field label="Briefing" className="sm:col-span-2" hint="O que o creator precisa mostrar, falar e evitar."><Textarea rows={6} value={f.briefing} onChange={(e) => set("briefing", e.target.value)} /></Field>
        <Field label="Objetivo"><Input value={f.goal} onChange={(e) => set("goal", e.target.value)} placeholder="Ex.: vídeos para anúncios no Meta" /></Field>
        <Field label="Referências (uma por linha)"><Textarea rows={2} value={f.refs} onChange={(e) => set("refs", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-soft p-4 sm:col-span-2 sm:grid-cols-5">
          <Field label="Entregável" className="col-span-2"><Input value={f.del_tipo} onChange={(e) => set("del_tipo", e.target.value)} /></Field>
          <Field label="Rede" className="col-span-2 sm:col-span-1"><Input value={f.del_rede} onChange={(e) => set("del_rede", e.target.value)} /></Field>
          <Field label="Mín. (s)"><Input inputMode="numeric" value={f.del_min} onChange={(e) => set("del_min", e.target.value)} /></Field>
          <Field label="Máx. (s)"><Input inputMode="numeric" value={f.del_max} onChange={(e) => set("del_max", e.target.value)} /></Field>
        </div>
        <Field label="Creators necessários"><Input type="number" min={1} value={f.creators_needed} onChange={(e) => set("creators_needed", e.target.value)} /></Field>
        <Field label="Prazo de entrega"><Input type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></Field>
        <Field label="Valor com a marca (R$)" hint="Interno: a marca e os creators não veem."><Input inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} /></Field>
        <Field label="Cachê por creator (R$)"><Input inputMode="decimal" value={f.creator_fee} onChange={(e) => set("creator_fee", e.target.value)} /></Field>
        <Field label="Direito de uso"><Select value={f.usage_type} onChange={(e) => set("usage_type", e.target.value)}>{Object.entries(USAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Prazo de uso (meses)"><Select value={f.usage_months} onChange={(e) => set("usage_months", e.target.value)}>{[1, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} {m === 1 ? "mês" : "meses"}</option>)}</Select></Field>
        <Field label="Rodadas de ajuste da marca"><Input type="number" min={0} value={f.revisions_limit} onChange={(e) => set("revisions_limit", e.target.value)} /></Field>
        <Field label="Pontos para o creator"><Input type="number" value={f.points} onChange={(e) => set("points", e.target.value)} /></Field>
        <div className="flex items-center justify-between rounded-xl border border-line p-3 sm:col-span-2">
          <div><p className="text-sm font-bold">Envia produto para o creator</p><p className="text-xs text-ink-3">O creator confirma o endereço ao aceitar o convite.</p></div>
          <Toggle checked={f.ships_product} onChange={(v) => set("ships_product", v)} />
        </div>
        {f.ships_product && <Field label="Produto ou kit" className="sm:col-span-2"><Input value={f.product} onChange={(e) => set("product", e.target.value)} /></Field>}
      </div>
    </Modal>
  );
}

export function CampaignDetail() {
  const { id } = useParams();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/campaigns/${id}`), [id]);
  const { busy, run } = useAction();
  const [tab, setTab] = useState("creators");
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [ship, setShip] = useState<any>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const k = data.campaign;
  const as = data.assignments.filter((a: any) => a.stage !== "recusou");
  const cost = as.filter((a: any) => a.stage !== "convidado").reduce((s: number, a: any) => s + Number(a.fee ?? k.creator_fee ?? 0), 0);
  const setStatus = async (status: string, text: string) => {
    if (status === "cancelada" && !(await confirm("Cancelar a campanha? Os creators deixam de ver o convite.", "Cancelar campanha", true))) return;
    await run("status", () => api.post(`/api/a/campaigns/${id}/status`, { status }), text);
    reload();
  };
  return (
    <div>
      <PageHeader
        back={<Link to="/agencia/campanhas" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Campanhas</Link>}
        title={k.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><BrandTag name={k.brand} color={k.brand_color} /><StatusBadge map={CAMPAIGN} value={k.status} />{k.deadline && <span>Entrega até {date(k.deadline)}</span>}</span>}
        actions={<>
          <Button variant="outline" onClick={() => setEditing(true)}>Editar</Button>
          {k.status === "solicitada" && <Button variant="coral" onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" /> Aceitar pedido e convidar</Button>}
          {["aberta", "producao"].includes(k.status) && <Button onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" /> Convidar creators</Button>}
          {k.status === "producao" && <Button variant="outline" loading={busy === "status"} onClick={() => setStatus("concluida", "Campanha concluída")}>Concluir</Button>}
          {!["cancelada", "concluida"].includes(k.status) && <Button variant="ghost" onClick={() => setStatus("cancelada", "Campanha cancelada")}>Cancelar</Button>}
          {["cancelada", "concluida"].includes(k.status) && <Button variant="outline" onClick={() => setStatus("producao", "Campanha reaberta")}>Reabrir</Button>}
        </>}
      />
      {k.status === "solicitada" && (
        <div className="mb-5 rounded-2xl border border-coral/30 bg-coral/8 p-4 text-sm">
          <p className="font-bold text-[#c2401f]">Pedido feito pela marca pelo portal.</p>
          <p className="mt-1 text-ink-2">Defina o valor com a marca e o cachê em Editar, e convide os creators. {data.campaign.suggested?.length ? "A marca sugeriu creators: eles já aparecem marcados no convite." : ""}</p>
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-line bg-panel p-4"><p className="text-[13px] font-semibold text-ink-3">Creators</p><p className="mt-1 text-2xl font-extrabold">{as.filter((a: any) => a.stage !== "convidado").length}<span className="text-base text-ink-3">/{k.creators_needed}</span></p><p className="text-xs text-ink-3">{as.filter((a: any) => a.stage === "convidado").length} convite(s) sem resposta</p></div>
        <div className="rounded-2xl border border-line bg-panel p-4"><p className="text-[13px] font-semibold text-ink-3">Aprovados</p><p className="mt-1 text-2xl font-extrabold text-ok">{as.filter((a: any) => a.stage === "aprovado").length}</p><Progress value={as.filter((a: any) => a.stage === "aprovado").length / Math.max(1, k.creators_needed)} className="mt-2" color="var(--color-ok)" /></div>
        <div className="rounded-2xl border border-line bg-panel p-4"><p className="text-[13px] font-semibold text-ink-3">Valor com a marca</p><p className="mt-1 text-2xl font-extrabold">{k.price ? brl(k.price) : "—"}</p><p className="text-xs text-ink-3">Cachês: {brl(cost)}</p></div>
        <div className="rounded-2xl bg-night p-4 text-white"><p className="text-[13px] font-semibold text-white/60">Margem prevista</p><p className="mt-1 text-2xl font-extrabold text-coral">{k.price ? brl(k.price - cost) : "—"}</p><p className="text-xs text-white/50">{k.price ? `${Math.round(((k.price - cost) / k.price) * 100)}% do valor` : "defina o valor"}</p></div>
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "creators", label: "Creators", count: as.length }, { key: "briefing", label: "Briefing" }, { key: "envio", label: "Envio de produto" }]} />
      {tab === "creators" && (
        <Card pad={false}>
          {as.length === 0 ? <Empty icon={<UserPlus className="h-6 w-6" />} title="Ninguém convidado ainda" action={<Button onClick={() => setInviting(true)}>Convidar creators</Button>}>Convide por nome ou por segmento. Cada creator recebe o convite no app e no WhatsApp.</Empty> : (
            <Table head={["Creator", "Etapa", "Conteúdo", "Cupom", "Vendas", "Cachê", "Prazo", ""]}>
              {as.map((a: any) => (
                <tr key={a.id}>
                  <td className={td}><Link to={`/agencia/creators/${a.creator_id}`} className="flex items-center gap-2.5"><Avatar name={a.creator} color={a.creator_color} size={32} /><div><p className="font-bold whitespace-nowrap">{a.creator}</p><LevelBadge level={a.level} /></div></Link></td>
                  <td className={td}><StatusBadge map={STAGE} value={a.stage} /></td>
                  <td className={td}>{a.content ? <Link to={`/agencia/aprovacoes/${a.content.id}`} className="flex items-center gap-2 font-semibold text-brand"><img src={a.content.thumb} alt="" className="h-10 w-6 rounded object-cover" />v{a.content.version}</Link> : <span className="text-ink-3">—</span>}</td>
                  <td className={td}><span className="font-mono text-[13px] font-bold">{a.coupon ?? "—"}</span>{a.coupon && <p className="text-xs text-ink-3">{a.clicks} cliques</p>}</td>
                  <td className={td + " whitespace-nowrap"}>{brl(a.sales)}</td>
                  <td className={td + " whitespace-nowrap"}>{brl(a.fee ?? k.creator_fee)}</td>
                  <td className={td + " whitespace-nowrap text-ink-3"}>{a.stage === "aprovado" ? "Entregue" : until(a.due_at)}</td>
                  <td className={td}>
                    <div className="flex justify-end gap-1">
                      {a.ship_status === "a_enviar" && <Button size="sm" variant="coral" onClick={() => setShip(a)}><Truck className="h-3.5 w-3.5" /> Enviar</Button>}
                      {a.stage === "convidado" && <Button size="sm" variant="ghost" onClick={async () => { await run("rm", () => api.del(`/api/a/assignments/${a.id}`), "Convite retirado"); reload(); }}>Retirar</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      {tab === "briefing" && (
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Card title="Briefing"><p className="text-[15px] whitespace-pre-line text-ink-2">{k.briefing || "Sem briefing ainda."}</p>{k.goal && <p className="mt-4 text-sm"><b>Objetivo:</b> {k.goal}</p>}</Card>
          <Card title="Combinado">
            <dl className="space-y-3 text-sm">
              {(k.deliverables ?? []).map((d: any, i: number) => <div key={i}><dt className="text-ink-3">Entregável</dt><dd className="font-semibold">{d.qtd}× {d.tipo} · {d.rede} · {d.min_seconds}–{d.max_seconds}s</dd></div>)}
              <div><dt className="text-ink-3">Direito de uso</dt><dd className="font-semibold">{USAGE[k.usage_type]} por {k.usage_months} meses</dd></div>
              <div><dt className="text-ink-3">Ajustes da marca</dt><dd className="font-semibold">{k.revisions_limit} rodada(s)</dd></div>
              <div><dt className="text-ink-3">Produto</dt><dd className="font-semibold">{k.ships_product ? k.product || "Sim" : "Não envia produto"}</dd></div>
              <div><dt className="text-ink-3">Pontos</dt><dd className="font-semibold">{k.points} por conteúdo aprovado</dd></div>
              {(k.refs ?? []).length > 0 && <div><dt className="text-ink-3">Referências</dt>{k.refs.map((r: string) => <dd key={r}><a href={r} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold break-all text-brand">{r} <ExternalLink className="h-3 w-3" /></a></dd>)}</div>}
            </dl>
          </Card>
        </div>
      )}
      {tab === "envio" && (
        <Card pad={false}>
          {!k.ships_product ? <Empty icon={<Package className="h-6 w-6" />} title="Esta campanha não envia produto" /> : (
            <Table head={["Creator", "Endereço", "Situação", "Rastreio", ""]}>
              {as.filter((a: any) => a.stage !== "convidado").map((a: any) => (
                <tr key={a.id}>
                  <td className={td + " font-bold whitespace-nowrap"}>{a.creator}</td>
                  <td className={td + " text-ink-2"}>{a.city}/{a.uf}</td>
                  <td className={td}><Badge tone={a.ship_status === "entregue" ? "green" : a.ship_status === "enviado" ? "blue" : "coral"}>{a.ship_status === "entregue" ? "Entregue" : a.ship_status === "enviado" ? "A caminho" : "A enviar"}</Badge></td>
                  <td className={td + " font-mono text-[13px]"}>{a.tracking ?? "—"}</td>
                  <td className={td}>{a.ship_status === "a_enviar" ? <Button size="sm" variant="coral" onClick={() => setShip(a)}>Marcar enviado</Button> : a.ship_status === "enviado" ? <Button size="sm" variant="outline" onClick={async () => { await run("d", () => api.post(`/api/a/assignments/${a.id}/delivered`), "Marcado como entregue"); reload(); }}>Marcar entregue</Button> : null}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      <InviteModal open={inviting} onClose={() => setInviting(false)} campaign={k} already={data.assignments.map((a: any) => a.creator_id)} onDone={reload} />
      {editing && <CampaignForm open initial={k} onClose={() => setEditing(false)} onSaved={() => reload()} />}
      <ShipModal a={ship} onClose={() => setShip(null)} onDone={reload} />
    </div>
  );
}

export function ShipModal({ a, onClose, onDone }: { a: any; onClose: () => void; onDone: () => void }) {
  const [tracking, setTracking] = useState("");
  const { busy, run } = useAction();
  return (
    <Modal open={Boolean(a)} onClose={onClose} title={`Enviar produto para ${a?.creator ?? ""}`} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("ship", () => api.post(`/api/a/assignments/${a.id}/ship`, { tracking }), "Envio registrado. O creator foi avisado."); if (ok) { onClose(); onDone(); } }}>Marcar como enviado</Button></>}>
      <Field label="Código de rastreio" hint="Opcional. Vai para o creator no app e no WhatsApp."><Input value={tracking} onChange={(e) => setTracking(e.target.value.toUpperCase())} placeholder="BR000000000BR" /></Field>
    </Modal>
  );
}

function InviteModal({ open, onClose, campaign, already, onDone }: { open: boolean; onClose: () => void; campaign: any; already: number[]; onDone: () => void }) {
  const { data: creators } = useApi(() => (open ? api.get("/api/a/creators?status=ativo") : Promise.resolve([])), [open]);
  const { data: segments } = useApi(() => (open ? api.get("/api/a/segments") : Promise.resolve([])), [open]);
  const [sel, setSel] = useState<number[]>([]);
  const [seg, setSeg] = useState("");
  const [q, setQ] = useState("");
  const { busy, run } = useAction();
  const toast = useToast();
  const suggested: number[] = campaign.suggested ?? [];
  const list = (creators ?? []).filter((c: any) => !already.includes(c.id) && (!q || `${c.name} ${c.city} ${(c.niches ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a: any, b: any) => Number(suggested.includes(b.id)) - Number(suggested.includes(a.id)));
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Modal open={open} onClose={onClose} title="Convidar creators" wide footer={<>
      <span className="mr-auto self-center text-sm text-ink-3">{sel.length} selecionado(s){seg ? " + segmento" : ""}</span>
      <Button variant="ghost" onClick={onClose}>Cancelar</Button>
      <Button loading={Boolean(busy)} disabled={!sel.length && !seg} onClick={async () => { const r = await run("inv", () => api.post(`/api/a/campaigns/${campaign.id}/invite`, { creator_ids: sel, segment_id: seg || null })); if (r) { onClose(); setSel([]); setSeg(""); onDone(); toast.ok(`${r.invited} convite(s) enviados no app e no WhatsApp`); } }}>Enviar convites</Button>
    </>}>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Convidar um segmento inteiro"><Select value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">Nenhum</option>{(segments ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.members})</option>)}</Select></Field>
        <Field label="Ou escolha um a um"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, cidade ou nicho" /></Field>
      </div>
      <div className="grid max-h-[50vh] gap-2 overflow-y-auto sm:grid-cols-2">
        {list.map((c: any) => (
          <button key={c.id} onClick={() => toggle(c.id)} className={cx("flex items-center gap-3 rounded-xl border p-3 text-left transition", sel.includes(c.id) ? "border-brand bg-brand/5" : "border-line hover:border-brand/40")}>
            <input type="checkbox" readOnly checked={sel.includes(c.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
            <Avatar name={c.name} color={c.color} size={34} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{c.name} {suggested.includes(c.id) && <Badge tone="coral"><Sparkles className="h-3 w-3" /> Sugerido pela marca</Badge>}</p>
              <p className="truncate text-xs text-ink-3">{(c.niches ?? []).join(", ")} · {c.city}/{c.uf} · {compact(c.followers)} seg.</p>
            </div>
            <LevelBadge level={c.level} />
          </button>
        ))}
        {list.length === 0 && <p className="col-span-full py-6 text-center text-sm text-ink-3">Nenhum creator encontrado.</p>}
      </div>
    </Modal>
  );
}
