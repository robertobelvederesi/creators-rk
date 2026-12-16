import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileSignature, Filter, Plus, Trash2 } from "lucide-react";
import { api, ago, brl, compact, date } from "../../api";
import { CAMPAIGN, LevelBadge, NICHES, StatusBadge, UFS } from "../../components/domain";
import { Avatar, Badge, Button, Card, Chips, Copy, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Table, td, Textarea, Toggle, useAction, useApi, useConfirm } from "../../components/ui";

const LEVEL_NAMES = ["Iniciante", "Bronze", "Prata", "Ouro", "Diamante"];

/* ---------------- Segmentos ---------------- */
export function Segments() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/segments"));
  const [edit, setEdit] = useState<any>(null);
  const confirm = useConfirm();
  const { run } = useAction();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const describe = (r: any) => [
    r.niches?.length && r.niches.join(", "), r.ufs?.length && r.ufs.join(", "),
    r.min_followers && `${compact(r.min_followers)}+ seguidores`, r.max_followers && `até ${compact(r.max_followers)}`,
    r.levels?.length && `nível ${r.levels.join("/")}`, r.genders?.length && r.genders.join("/"), r.tags?.length && `#${r.tags.join(" #")}`,
  ].filter(Boolean).join(" · ") || "Todos os creators ativos";
  return (
    <div>
      <PageHeader title="Segmentos" subtitle="Grupos de creators por regra. Use para convidar para campanhas, montar grupos do WhatsApp e enviar avisos." actions={<Button onClick={() => setEdit({ name: "", color: "#5b3fd6", rule: { status: ["ativo"] } })}><Plus className="h-4 w-4" /> Novo segmento</Button>} />
      {data.length === 0 ? <Card><Empty icon={<Filter className="h-6 w-6" />} title="Nenhum segmento ainda" /></Card> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map((s: any) => (
            <Card key={s.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: s.color }} /><p className="font-bold">{s.name}</p></div>
                <Badge tone="purple">{s.members} creators</Badge>
              </div>
              <p className="mt-2 text-sm text-ink-2">{describe(s.rule ?? {})}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEdit(s)}>Editar</Button>
                <Link to={`/agencia/creators?segmento=${s.id}`}><Button size="sm" variant="ghost">Ver creators</Button></Link>
                <Button size="sm" variant="ghost" aria-label="Apagar" className="ml-auto" onClick={async () => { if (await confirm(`Apagar o segmento ${s.name}?`, "Apagar", true)) { await run("d", () => api.del(`/api/a/segments/${s.id}`), "Segmento apagado"); reload(); } }}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit && <SegmentEditor seg={edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>
  );
}

function SegmentEditor({ seg, onClose, onSaved }: { seg: any; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(seg.name);
  const [color, setColor] = useState(seg.color);
  const [rule, setRule] = useState<any>(seg.rule ?? {});
  const [preview, setPreview] = useState<any[] | null>(null);
  const { busy, run } = useAction();
  useEffect(() => {
    const t = setTimeout(() => api.post("/api/a/segments/preview", { rule }).then(setPreview, () => setPreview([])), 250);
    return () => clearTimeout(t);
  }, [JSON.stringify(rule)]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: any) => setRule((r: any) => ({ ...r, [k]: v }));
  const save = async () => {
    const ok = await run("s", () => (seg.id ? api.put(`/api/a/segments/${seg.id}`, { name, color, rule }) : api.post("/api/a/segments", { name, color, rule })), "Segmento salvo");
    if (ok !== undefined) { onClose(); onSaved(); }
  };
  return (
    <Modal open onClose={onClose} title={seg.id ? "Editar segmento" : "Novo segmento"} wide="xl" footer={<><span className="mr-auto self-center text-sm font-semibold text-brand">{preview ? `${preview.length} creator(s) combinam` : "Calculando…"}</span><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={save}>Salvar</Button></>}>
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="grid gap-4">
          <div className="grid grid-cols-[1fr_70px] gap-3">
            <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Fitness SP com 10k+" /></Field>
            <Field label="Cor"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-[42px] w-full cursor-pointer rounded-xl border border-line" /></Field>
          </div>
          <Field label="Nichos (qualquer um)"><Chips options={NICHES} value={rule.niches ?? []} onChange={(v) => set("niches", v)} /></Field>
          <Field label="Estados"><Chips options={UFS} value={rule.ufs ?? []} onChange={(v) => set("ufs", v)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mínimo de seguidores"><Input inputMode="numeric" value={rule.min_followers ?? ""} onChange={(e) => set("min_followers", Number(e.target.value) || undefined)} /></Field>
            <Field label="Máximo de seguidores"><Input inputMode="numeric" value={rule.max_followers ?? ""} onChange={(e) => set("max_followers", Number(e.target.value) || undefined)} /></Field>
          </div>
          <Field label="Níveis"><Chips options={LEVEL_NAMES} value={rule.levels ?? []} onChange={(v) => set("levels", v)} /></Field>
          <Field label="Gênero"><Chips options={["Feminino", "Masculino", "Outro"]} value={rule.genders ?? []} onChange={(v) => set("genders", v)} /></Field>
          <Field label="Etiquetas internas" hint="Separe por vírgula."><Input value={(rule.tags ?? []).join(", ")} onChange={(e) => set("tags", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} /></Field>
          <Field label="WhatsApp"><Chips options={["fora", "convidado", "na_comunidade"]} value={rule.wa ?? []} onChange={(v) => set("wa", v)} /></Field>
        </div>
        <div className="min-h-0 rounded-2xl bg-soft p-3">
          <p className="mb-2 text-sm font-bold">Quem entra</p>
          <div className="max-h-[55vh] space-y-1 overflow-y-auto">
            {!preview ? <Loading /> : preview.length === 0 ? <p className="py-6 text-center text-sm text-ink-3">Ninguém com essa regra.</p> : preview.map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-xl bg-panel px-2.5 py-2">
                <Avatar name={c.name} color={c.color} size={28} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c.name}</p><p className="truncate text-[11.5px] text-ink-3">{(c.niches ?? []).join(", ")} · {c.uf} · {compact(c.followers)}</p></div>
                <LevelBadge level={c.level} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Marcas ---------------- */
export function Brands() {
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/brands"));
  const [creating, setCreating] = useState(false);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div>
      <PageHeader title="Marcas" subtitle="Clientes da agência. Cada marca tem portal próprio para pedir, aprovar e ver resultados." actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Nova marca</Button>} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.map((b: any) => (
          <button key={b.id} onClick={() => nav(`/agencia/marcas/${b.id}`)} className="rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-brand/40 hover:shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-extrabold text-white" style={{ background: b.color }}>{b.name[0]}</span>
              <div className="min-w-0"><p className="truncate font-bold">{b.name}</p><p className="truncate text-xs text-ink-3">{b.segment}</p></div>
              {b.requests > 0 && <Badge tone="coral" className="ml-auto">{b.requests} pedido</Badge>}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-soft py-2"><p className="text-[15px] font-extrabold">{b.campaigns}</p><p className="text-[11px] text-ink-3">campanhas</p></div>
              <div className="rounded-xl bg-soft py-2"><p className="text-[15px] font-extrabold">{b.videos}</p><p className="text-[11px] text-ink-3">vídeos</p></div>
              <div className="rounded-xl bg-soft py-2"><p className="text-[15px] font-extrabold">{compact(b.sales)}</p><p className="text-[11px] text-ink-3">vendas R$</p></div>
            </div>
            <p className="mt-3 text-sm text-ink-3">Faturado: <b className="text-ink">{brl(b.revenue)}</b></p>
          </button>
        ))}
      </div>
      <BrandForm open={creating} onClose={() => setCreating(false)} onSaved={(id) => nav(`/agencia/marcas/${id}`)} />
    </div>
  );
}

function BrandForm({ open, onClose, onSaved, initial }: { open: boolean; onClose: () => void; onSaved: (id: number) => void; initial?: any }) {
  const [f, setF] = useState<any>(initial ?? { name: "", segment: "", site: "", store_url: "", instagram: "", color: "#ff6b4a", contact_name: "", contact_email: "", contact_phone: "", commission_pct: 10, release_days: 30, link_days: 30, cpm: 25, revisions_limit: 2 });
  const { busy, run } = useAction();
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Editar marca" : "Nova marca"} wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const r: any = await run("s", () => (initial ? api.put(`/api/a/brands/${initial.id}`, f).then(() => ({ id: initial.id })) : api.post("/api/a/brands", f)), "Marca salva"); if (r) { onClose(); onSaved(r.id); } }}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Segmento"><Input value={f.segment ?? ""} onChange={(e) => set("segment", e.target.value)} placeholder="Ex.: Suplementos" /></Field>
        <Field label="Loja online" hint="Usada nos links com cupom."><Input value={f.store_url ?? ""} onChange={(e) => set("store_url", e.target.value)} placeholder="https://loja.com.br" /></Field>
        <Field label="Instagram"><Input value={f.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} placeholder="@marca" /></Field>
        <Field label="Contato"><Input value={f.contact_name ?? ""} onChange={(e) => set("contact_name", e.target.value)} /></Field>
        <Field label="E-mail do contato"><Input value={f.contact_email ?? ""} onChange={(e) => set("contact_email", e.target.value)} /></Field>
        <Field label="Cor da marca"><input type="color" value={f.color} onChange={(e) => set("color", e.target.value)} className="h-[42px] w-full cursor-pointer rounded-xl border border-line" /></Field>
        <Field label="Comissão padrão dos creators (%)"><Input inputMode="decimal" value={f.commission_pct} onChange={(e) => set("commission_pct", e.target.value)} /></Field>
        <Field label="Dias para liberar comissão" hint="Prazo de troca/devolução."><Input type="number" value={f.release_days} onChange={(e) => set("release_days", e.target.value)} /></Field>
        <Field label="Validade do clique no link (dias)"><Input type="number" value={f.link_days} onChange={(e) => set("link_days", e.target.value)} /></Field>
        <Field label="CPM para mídia equivalente (R$)"><Input inputMode="decimal" value={f.cpm} onChange={(e) => set("cpm", e.target.value)} /></Field>
        <Field label="Rodadas de ajuste incluídas"><Input type="number" value={f.revisions_limit} onChange={(e) => set("revisions_limit", e.target.value)} /></Field>
        <Field label="Anotações internas" className="sm:col-span-2"><Textarea rows={2} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function BrandDetail() {
  const { id } = useParams();
  const { data: d, error, loading, reload } = useApi(() => api.get(`/api/a/brands/${id}`), [id]);
  const [tab, setTab] = useState("campanhas");
  const [editing, setEditing] = useState(false);
  const [user, setUser] = useState<any>(null);
  const { busy, run } = useAction();
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const b = d.brand;
  return (
    <div>
      <PageHeader
        back={<Link to="/agencia/marcas" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Marcas</Link>}
        title={<span className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-extrabold text-white" style={{ background: b.color }}>{b.name[0]}</span>{b.name}</span>}
        subtitle={`${b.segment ?? ""} · comissão ${b.commission_pct}% · libera em ${b.release_days} dias`}
        actions={<><Button variant="outline" onClick={() => setEditing(true)}>Editar</Button><Button onClick={() => setUser({ name: "", email: "", team_role: "gestor" })}><Plus className="h-4 w-4" /> Acesso ao portal</Button></>}
      />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "campanhas", label: "Campanhas", count: d.campaigns.length }, { key: "acessos", label: "Acessos", count: d.users.length }, { key: "cupons", label: "Cupons" }, { key: "integracao", label: "Integração da loja" }]} />
      {tab === "campanhas" && (
        <Card pad={false}>
          <Table head={["Campanha", "Situação", "Valor", "Prazo", "Criada"]} empty={d.campaigns.length === 0 ? "Nenhuma campanha." : undefined}>
            {d.campaigns.map((k: any) => (
              <tr key={k.id}>
                <td className={td}><Link to={`/agencia/campanhas/${k.id}`} className="font-bold text-brand">{k.title}</Link></td>
                <td className={td}><StatusBadge map={CAMPAIGN} value={k.status} /></td>
                <td className={td}>{k.price ? brl(k.price) : "—"}</td>
                <td className={td + " text-ink-3"}>{date(k.deadline)}</td>
                <td className={td + " text-ink-3"}>{ago(k.created_at)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "acessos" && (
        <Card pad={false}>
          <Table head={["Nome", "E-mail", "Papel", "Último acesso", "Ativo"]} empty={d.users.length === 0 ? "Ninguém da marca tem acesso ainda." : undefined}>
            {d.users.map((u: any) => (
              <tr key={u.id}>
                <td className={td + " font-bold"}>{u.name}</td>
                <td className={td}>{u.email}</td>
                <td className={td}>{u.team_role === "aprovador" ? "Só aprova" : "Gestor"}</td>
                <td className={td + " text-ink-3"}>{u.last_login_at ? ago(u.last_login_at) : "nunca"}</td>
                <td className={td}><Toggle checked={Boolean(u.active)} onChange={async (v) => { await run("u", () => api.put(`/api/a/users/${u.id}`, { active: v }), v ? "Acesso liberado" : "Acesso bloqueado"); reload(); }} /></td>
              </tr>
            ))}
          </Table>
          <p className="border-t border-line px-5 py-3 text-[13px] text-ink-3">A pessoa entra em /entrar com o e-mail e recebe um código. Não tem senha.</p>
        </Card>
      )}
      {tab === "cupons" && (
        <Card pad={false}>
          <Table head={["Cupom", "Creator", "Cliques", "Vendas"]} empty={d.coupons.length === 0 ? "Sem cupons ainda." : undefined}>
            {d.coupons.map((c: any) => (
              <tr key={c.code}><td className={td + " font-mono font-bold"}>{c.code}</td><td className={td}>{c.creator}</td><td className={td}>{c.clicks}</td><td className={td + " font-bold"}>{brl(c.revenue)}</td></tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "integracao" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Webhook de pedidos">
            <p className="mb-3 text-sm text-ink-2">Cadastre este endereço na loja da marca (Shopify: Configurações → Notificações → Webhooks → "Criação de pedido", formato JSON). Cada pedido com cupom de creator vira comissão sozinho.</p>
            <div className="flex items-center gap-2 rounded-xl bg-soft p-3"><code className="min-w-0 flex-1 text-[12.5px] break-all">{b.webhook_url}</code><Copy text={b.webhook_url} /></div>
            <p className="mt-3 text-xs text-ink-3">Outras plataformas: envie POST com JSON {"{ order_id, amount, coupon, status }"}.</p>
          </Card>
          <Card title="Link com cupom">
            <p className="text-sm text-ink-2">Cada creator ganha um link curto que conta o clique e abre a loja já com o cupom aplicado. Loja cadastrada:</p>
            <p className="mt-2 font-semibold break-all">{b.store_url || <span className="text-bad">sem loja cadastrada</span>}</p>
            <p className="mt-3 text-xs text-ink-3">Vendas sem cupom ainda contam para o creator se o cliente clicou no link dele nos últimos {b.link_days} dias (quando a loja manda o código do link).</p>
          </Card>
        </div>
      )}
      {editing && <BrandForm open initial={b} onClose={() => setEditing(false)} onSaved={() => reload()} />}
      <Modal open={Boolean(user)} onClose={() => setUser(null)} title={`Acesso ao portal · ${b.name}`} footer={<><Button variant="ghost" onClick={() => setUser(null)}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("nu", () => api.post(`/api/a/brands/${b.id}/users`, user), "Acesso criado"); if (ok !== undefined) { setUser(null); reload(); } }}>Criar acesso</Button></>}>
        {user && (
          <div className="grid gap-3">
            <Field label="Nome"><Input value={user.name} onChange={(e) => setUser({ ...user, name: e.target.value })} /></Field>
            <Field label="E-mail"><Input type="email" value={user.email} onChange={(e) => setUser({ ...user, email: e.target.value })} /></Field>
            <Field label="Papel"><Select value={user.team_role} onChange={(e) => setUser({ ...user, team_role: e.target.value })}><option value="gestor">Gestor: pede campanhas, aprova e vê resultados</option><option value="aprovador">Só aprova conteúdos</option></Select></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- Contratos ---------------- */
const CKIND: Record<string, string> = { avulso: "Por campanha", mensal: "Fixo mensal", exclusividade: "Exclusividade" };
const CSTATUS: Record<string, { label: string; tone: any }> = { rascunho: { label: "Rascunho", tone: "gray" }, enviado: { label: "Esperando assinatura", tone: "yellow" }, assinado: { label: "Assinado", tone: "green" }, encerrado: { label: "Encerrado", tone: "gray" } };

export function Contracts() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/contracts"));
  const { data: creators } = useApi(() => api.get("/api/a/creators?status=ativo"));
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const [edit, setEdit] = useState<any>(null);
  const { busy, run } = useAction();
  const confirm = useConfirm();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const act = async (key: string, fn: () => Promise<any>, ok: string) => { await run(key, fn, ok); reload(); };
  return (
    <div>
      <PageHeader title="Contratos" subtitle="Creators com fixo mensal ou exclusividade. O creator assina pelo app e o fixo entra todo mês nos ganhos." actions={<Button onClick={() => setEdit({ creator_id: "", brand_id: "", kind: "mensal", monthly_fee: "", commission_pct: "", videos_month: 4, starts_at: "", ends_at: "", terms: "" })}><Plus className="h-4 w-4" /> Novo contrato</Button>} />
      <Card pad={false}>
        {data.length === 0 ? <Empty icon={<FileSignature className="h-6 w-6" />} title="Nenhum contrato" /> : (
          <Table head={["Creator", "Marca", "Tipo", "Fixo", "Vídeos/mês", "Vigência", "Situação", ""]}>
            {data.map((k: any) => (
              <tr key={k.id}>
                <td className={td}><div className="flex items-center gap-2"><Avatar name={k.creator} color={k.color} size={28} /><span className="font-bold whitespace-nowrap">{k.creator}</span></div></td>
                <td className={td}>{k.brand ?? "Agência"}</td>
                <td className={td}>{CKIND[k.kind]}</td>
                <td className={td + " font-bold whitespace-nowrap"}>{brl(k.monthly_fee)}{k.commission_pct ? <span className="block text-xs font-normal text-ink-3">+ {k.commission_pct}% comissão</span> : null}</td>
                <td className={td}>{k.videos_month}</td>
                <td className={td + " whitespace-nowrap text-ink-3"}>{date(k.starts_at)} a {date(k.ends_at)}</td>
                <td className={td}><Badge tone={CSTATUS[k.status]!.tone}>{CSTATUS[k.status]!.label}</Badge>{k.signed_at && <p className="text-[11px] text-ink-3">assinado {date(k.signed_at)}</p>}</td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    {k.status === "rascunho" && <Button size="sm" variant="outline" onClick={() => setEdit(k)}>Editar</Button>}
                    {k.status === "rascunho" && <Button size="sm" loading={busy === `s${k.id}`} onClick={() => act(`s${k.id}`, () => api.post(`/api/a/contracts/${k.id}/send`), "Enviado para o creator assinar")}>Enviar</Button>}
                    {k.status === "assinado" && <Button size="sm" variant="ghost" onClick={async () => { if (await confirm("Encerrar o contrato? O fixo mensal para de entrar.", "Encerrar", true)) act("e", () => api.post(`/api/a/contracts/${k.id}/end`), "Contrato encerrado"); }}>Encerrar</Button>}
                    {k.status === "rascunho" && <Button size="sm" variant="ghost" aria-label="Apagar" onClick={() => act("d", () => api.del(`/api/a/contracts/${k.id}`), "Rascunho apagado")}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? "Editar contrato" : "Novo contrato"} wide footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("save", () => (edit.id ? api.put(`/api/a/contracts/${edit.id}`, edit) : api.post("/api/a/contracts", edit)), "Contrato salvo como rascunho"); if (ok !== undefined) { setEdit(null); reload(); } }}>Salvar</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Creator"><Select value={edit.creator_id} disabled={Boolean(edit.id)} onChange={(e) => setEdit({ ...edit, creator_id: e.target.value })}><option value="">Escolha</option>{(creators ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Marca"><Select value={edit.brand_id ?? ""} onChange={(e) => setEdit({ ...edit, brand_id: e.target.value })}><option value="">Agência (todas)</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
            <Field label="Tipo"><Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{Object.entries(CKIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Fixo mensal (R$)"><Input inputMode="decimal" value={edit.monthly_fee ?? ""} onChange={(e) => setEdit({ ...edit, monthly_fee: e.target.value })} /></Field>
            <Field label="Comissão própria (%)" hint="Em branco usa a da marca."><Input inputMode="decimal" value={edit.commission_pct ?? ""} onChange={(e) => setEdit({ ...edit, commission_pct: e.target.value })} /></Field>
            <Field label="Vídeos por mês"><Input type="number" value={edit.videos_month} onChange={(e) => setEdit({ ...edit, videos_month: e.target.value })} /></Field>
            <Field label="Início"><Input type="date" value={(edit.starts_at ?? "").slice(0, 10)} onChange={(e) => setEdit({ ...edit, starts_at: e.target.value })} /></Field>
            <Field label="Fim"><Input type="date" value={(edit.ends_at ?? "").slice(0, 10)} onChange={(e) => setEdit({ ...edit, ends_at: e.target.value })} /></Field>
            <Field label="Termos" className="sm:col-span-2"><Textarea rows={6} value={edit.terms ?? ""} onChange={(e) => setEdit({ ...edit, terms: e.target.value })} placeholder="Entregas, exclusividade, uso de imagem, rescisão…" /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
