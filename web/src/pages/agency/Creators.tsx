import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, Download, ExternalLink, MessageCircle, Plus, Search, Star, UserPlus, Users, X } from "lucide-react";
import { ago, api, brl, compact, date, dateTime, downloadCsv } from "../../api";
import { addressText, CREATOR_STATUS, EARN, EARN_STATUS, LevelBadge, NICHES, PAYOUT, STAGE, StatusBadge, UFS, VideoThumb, WA_STATUS, CONTENT } from "../../components/domain";
import { Avatar, Badge, Button, Card, Chips, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Table, td, Textarea, useAction, useApi, useConfirm } from "../../components/ui";

export function Creators() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [niche, setNiche] = useState("");
  const [params] = useSearchParams();
  const [seg, setSeg] = useState(params.get("segmento") ?? "");
  const [adding, setAdding] = useState(false);
  const { data: segments } = useApi(() => api.get("/api/a/segments"));
  const { data, error, loading, reload } = useApi(
    () => api.get(`/api/a/creators?${new URLSearchParams({ q, status, niche, segment_id: seg })}`),
    [q, status, niche, seg],
  );
  const { data: all } = useApi(() => api.get("/api/a/creators"), []);
  const pend = (all ?? []).filter((c: any) => c.status === "pendente").length;
  const { busy, run } = useAction();
  const exportCsv = async () => {
    const r = await api.get("/api/a/creators-export");
    downloadCsv("creators.csv", r.header, r.rows);
  };
  return (
    <div>
      <PageHeader
        title="Creators"
        subtitle={`${(all ?? []).filter((c: any) => c.status === "ativo").length} ativos na rede · ${pend} esperando aprovação`}
        actions={<><Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Exportar</Button><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Cadastrar creator</Button></>}
      />
      {pend > 0 && status !== "pendente" && (
        <button onClick={() => setStatus("pendente")} className="mb-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-coral/30 bg-coral/8 px-4 py-3 text-left">
          <span className="text-sm font-bold text-[#c2401f]">{pend} cadastro(s) novo(s) esperando aprovação</span>
          <span className="text-sm font-semibold text-[#c2401f]">Ver agora →</span>
        </button>
      )}
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, @, cidade, código" className="pl-9" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todas as situações</option>{Object.entries(CREATOR_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
        <Select value={niche} onChange={(e) => setNiche(e.target.value)}><option value="">Todos os nichos</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</Select>
        <Select value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">Todos os segmentos</option>{(segments ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : (
        <Card pad={false}>
          {data.length === 0 ? <Empty icon={<Users className="h-6 w-6" />} title="Ninguém com esses filtros" /> : (
            <Table head={["Creator", "Nichos", "Seguidores", "Nível", "Campanhas", "WhatsApp", "Situação", ""]}>
              {data.map((c: any) => (
                <tr key={c.id} className="cursor-pointer hover:bg-soft/60" onClick={() => nav(`/agencia/creators/${c.id}`)}>
                  <td className={td}>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={c.name} color={c.color} size={34} />
                      <div className="min-w-0"><p className="font-bold whitespace-nowrap">{c.name}</p><p className="text-xs text-ink-3">{c.city}/{c.uf} {c.rating ? <span className="text-coral">★ {c.rating}</span> : null}</p></div>
                    </div>
                  </td>
                  <td className={td + " max-w-48 text-[13px] text-ink-2"}>{(c.niches ?? []).join(", ")}</td>
                  <td className={td + " whitespace-nowrap"}>{compact(c.followers)}</td>
                  <td className={td}><LevelBadge level={c.level} /></td>
                  <td className={td}>{c.campaigns} <span className="text-xs text-ink-3">· {c.videos} vídeos</span></td>
                  <td className={td}><StatusBadge map={WA_STATUS} value={c.wa_status} /></td>
                  <td className={td}><StatusBadge map={CREATOR_STATUS} value={c.status} /></td>
                  <td className={td} onClick={(e) => e.stopPropagation()}>
                    {c.status === "pendente" && (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" loading={busy === `ok${c.id}`} onClick={async () => { await run(`ok${c.id}`, () => api.post(`/api/a/creators/${c.id}/status`, { status: "ativo" }), `${c.name} aprovado. Boas-vindas enviadas no WhatsApp.`); reload(); }}><Check className="h-3.5 w-3.5" /> Aprovar</Button>
                        <Button size="sm" variant="ghost" aria-label="Recusar" onClick={async () => { await run(`no${c.id}`, () => api.post(`/api/a/creators/${c.id}/status`, { status: "recusado" }), "Cadastro recusado"); reload(); }}><X className="h-3.5 w-3.5" /></Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      <CreatorForm open={adding} onClose={() => setAdding(false)} onSaved={(id) => nav(`/agencia/creators/${id}`)} />
    </div>
  );
}

function CreatorForm({ open, onClose, onSaved, initial }: { open: boolean; onClose: () => void; onSaved: (id: number) => void; initial?: any }) {
  const [f, setF] = useState<any>(initial ?? { name: "", email: "", phone: "", city: "", uf: "SP", niches: [], instagram: "", ig_followers: "", tiktok: "", tt_followers: "", bio: "", price_video: "", notes: "", tags: [] });
  const [tag, setTag] = useState("");
  const { busy, run } = useAction();
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    const r = await run("s", () => (initial ? api.put(`/api/a/creators/${initial.id}`, f).then(() => ({ id: initial.id })) : api.post("/api/a/creators", f)), initial ? "Dados salvos" : "Creator cadastrado");
    if (r) {
      onClose();
      onSaved(r.id);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Editar creator" : "Cadastrar creator"} wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={save}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="E-mail"><Input type="email" value={f.email} disabled={Boolean(initial)} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="WhatsApp"><Input inputMode="tel" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="(11) 90000-0000" /></Field>
        <div className="grid grid-cols-[1fr_90px] gap-2">
          <Field label="Cidade"><Input value={f.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
          <Field label="UF"><Select value={f.uf ?? ""} onChange={(e) => set("uf", e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
        </div>
        <Field label="Nichos" className="sm:col-span-2"><Chips options={NICHES} value={f.niches ?? []} onChange={(v) => set("niches", v)} /></Field>
        <Field label="Instagram"><Input value={f.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} placeholder="@perfil" /></Field>
        <Field label="Seguidores no Instagram"><Input inputMode="numeric" value={f.ig_followers ?? ""} onChange={(e) => set("ig_followers", e.target.value)} /></Field>
        <Field label="TikTok"><Input value={f.tiktok ?? ""} onChange={(e) => set("tiktok", e.target.value)} placeholder="@perfil" /></Field>
        <Field label="Seguidores no TikTok"><Input inputMode="numeric" value={f.tt_followers ?? ""} onChange={(e) => set("tt_followers", e.target.value)} /></Field>
        <Field label="Valor de referência por vídeo (R$)"><Input inputMode="decimal" value={f.price_video ?? ""} onChange={(e) => set("price_video", e.target.value)} /></Field>
        <Field label="Etiquetas internas" hint="Ex.: rápida, ótima em anúncio, tem pet.">
          <div className="flex gap-2">
            <Input value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && tag.trim()) { e.preventDefault(); set("tags", [...new Set([...(f.tags ?? []), tag.trim()])]); setTag(""); } }} placeholder="Digite e Enter" />
          </div>
          <div className="mt-2 flex flex-wrap gap-1">{(f.tags ?? []).map((t: string) => <button key={t} onClick={() => set("tags", f.tags.filter((x: string) => x !== t))}><Badge tone="purple">{t} ×</Badge></button>)}</div>
        </Field>
        <Field label="Bio" className="sm:col-span-2"><Textarea rows={2} value={f.bio ?? ""} onChange={(e) => set("bio", e.target.value)} /></Field>
        <Field label="Anotações da agência" className="sm:col-span-2" hint="Só a agência vê."><Textarea rows={2} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function CreatorDetail() {
  const { id } = useParams();
  const confirm = useConfirm();
  const { data: d, error, loading, reload } = useApi(() => api.get(`/api/a/creators/${id}`), [id]);
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const [tab, setTab] = useState("visao");
  const [editing, setEditing] = useState(false);
  const [pts, setPts] = useState<{ points: string; reason: string } | null>(null);
  const [cp, setCp] = useState<any>(null);
  const { busy, run } = useAction();
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const c = d.creator;
  const setStatus = async (status: string, text: string) => {
    if (status !== "ativo" && !(await confirm(status === "pausado" ? "Pausar este creator? Ele deixa de receber convites." : "Recusar este cadastro?", status === "pausado" ? "Pausar" : "Recusar", true))) return;
    await run("st", () => api.post(`/api/a/creators/${c.id}/status`, { status }), text);
    reload();
  };
  return (
    <div>
      <PageHeader
        back={<Link to="/agencia/creators" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Creators</Link>}
        title={<span className="flex items-center gap-3"><Avatar name={c.name} color={c.color} size={44} />{c.name}</span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge map={CREATOR_STATUS} value={c.status} /><LevelBadge level={c.level} /><StatusBadge map={WA_STATUS} value={c.wa_status} /><span>{c.city}/{c.uf} · desde {date(c.created_at)}</span></span>}
        actions={<>
          {c.status === "pendente" && <Button loading={busy === "st"} onClick={() => setStatus("ativo", "Creator aprovado. Boas-vindas enviadas.")}><Check className="h-4 w-4" /> Aprovar cadastro</Button>}
          {c.status === "pendente" && <Button variant="ghost" onClick={() => setStatus("recusado", "Cadastro recusado")}>Recusar</Button>}
          {c.status === "ativo" && <Button variant="outline" loading={busy === "wa"} onClick={async () => { const r: any = await run("wa", () => api.post(`/api/a/wa/creators/${c.id}/add-groups`), "Pronto: adicionado aos grupos ou recebeu o link no privado"); if (r) reload(); }}><UserPlus className="h-4 w-4" /> Pôr nos grupos</Button>}
          <Link to={`/agencia/whatsapp?creator=${c.id}`}><Button variant="outline"><MessageCircle className="h-4 w-4" /> Conversa</Button></Link>
          <Button variant="outline" onClick={() => setEditing(true)}>Editar</Button>
          {c.status === "ativo" && <Button variant="ghost" onClick={() => setStatus("pausado", "Creator pausado")}>Pausar</Button>}
          {["pausado", "recusado"].includes(c.status) && <Button variant="outline" onClick={() => setStatus("ativo", "Creator reativado")}>Reativar</Button>}
        </>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <MiniStat label="Seguidores" value={compact(c.followers)} hint={`IG ${compact(c.ig_followers)} · TT ${compact(c.tt_followers)}`} />
        <MiniStat label="Vídeos aprovados" value={d.kit.stats.videos} hint={`${d.kit.stats.brands} marca(s)`} />
        <MiniStat label="Nota das marcas" value={c.rating ? `★ ${c.rating}` : "—"} hint={`${d.kit.stats.ratings} avaliação(ões)`} />
        <MiniStat label="Pontos" value={c.points} hint={c.level.next ? `faltam ${c.level.toNext} p/ ${c.level.next}` : "nível máximo"} />
        <MiniStat label="Saldo" value={brl(d.balance.disponivel)} hint={`${brl(d.balance.a_liberar)} a liberar`} dark />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[
        { key: "visao", label: "Visão geral" }, { key: "campanhas", label: "Campanhas", count: d.assignments.length }, { key: "conteudos", label: "Conteúdos", count: d.contents.length },
        { key: "cupons", label: "Cupons e vendas" }, { key: "dinheiro", label: "Ganhos" }, { key: "whats", label: "WhatsApp" }, { key: "historico", label: "Histórico" },
      ]} />
      {tab === "visao" && (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <Card title="Perfil" action={<Link to={`/kit/${c.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-semibold text-brand">Media kit <ExternalLink className="h-3.5 w-3.5" /></Link>}>
            {c.bio && <p className="mb-4 text-[15px] text-ink-2">{c.bio}</p>}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Info k="E-mail" v={c.email} /><Info k="WhatsApp" v={c.phone} />
              <Info k="Instagram" v={c.instagram} /><Info k="TikTok" v={c.tiktok} />
              <Info k="Nichos" v={(c.niches ?? []).join(", ")} /><Info k="Engajamento" v={c.engagement ? `${c.engagement}%` : null} />
              <Info k="Valor de referência" v={c.price_video ? brl(c.price_video) : null} /><Info k="PIX" v={c.pix_key ? `${c.pix_type}: ${c.pix_key}` : null} />
              <Info k="Endereço" v={c.address ? addressText(c.address, c.city, c.uf) : null} />
              <Info k="Código de indicação" v={c.referral_code} />
              <Info k="Indicado por" v={d.referrer?.name} /><Info k="Indicou" v={d.referrals.length ? d.referrals.map((r: any) => r.name).join(", ") : null} />
            </dl>
            {(c.tags ?? []).length > 0 && <div className="mt-4 flex flex-wrap gap-1">{c.tags.map((t: string) => <Badge key={t} tone="purple">{t}</Badge>)}</div>}
            {c.notes && <p className="mt-4 rounded-xl bg-warn/10 p-3 text-sm"><b>Anotação:</b> {c.notes}</p>}
          </Card>
          <div className="space-y-5">
            <Card title="Avaliações das marcas">
              {d.ratings.length === 0 ? <p className="text-sm text-ink-3">Ainda sem avaliações.</p> : d.ratings.map((r: any) => (
                <div key={r.id} className="border-b border-line py-2 last:border-0">
                  <div className="flex items-center justify-between"><span className="text-sm font-bold">{r.brand}</span><span className="text-coral">{"★".repeat(r.stars)}<span className="text-line">{"★".repeat(5 - r.stars)}</span></span></div>
                  {r.comment && <p className="text-[13px] text-ink-2">{r.comment}</p>}
                </div>
              ))}
            </Card>
            <Card title="Pontos" action={<Button size="sm" variant="outline" onClick={() => setPts({ points: "", reason: "" })}>Ajustar</Button>}>
              <ul className="max-h-60 space-y-1.5 overflow-y-auto text-sm">
                {d.points.map((p: any) => <li key={p.id} className="flex justify-between gap-2"><span className="text-ink-2">{p.reason}</span><b className={p.points > 0 ? "text-ok" : "text-bad"}>{p.points > 0 ? "+" : ""}{p.points}</b></li>)}
                {d.points.length === 0 && <li className="text-ink-3">Sem pontos ainda.</li>}
              </ul>
            </Card>
            <Card title="Contratos">
              {d.contracts.length === 0 ? <p className="text-sm text-ink-3">Sem contrato fixo. <Link to="/agencia/contratos" className="font-semibold text-brand">Criar</Link></p> : d.contracts.map((k: any) => (
                <div key={k.id} className="flex items-center justify-between py-1.5 text-sm"><span>{k.brand ?? "Agência"} · {brl(k.monthly_fee)}/mês</span><Badge tone={k.status === "assinado" ? "green" : k.status === "enviado" ? "yellow" : "gray"}>{k.status}</Badge></div>
              ))}
            </Card>
          </div>
        </div>
      )}
      {tab === "campanhas" && (
        <Card pad={false}>
          <Table head={["Campanha", "Marca", "Etapa", "Cachê", "Prazo"]} empty={d.assignments.length === 0 ? "Ainda não participou de campanhas." : undefined}>
            {d.assignments.map((a: any) => (
              <tr key={a.id}>
                <td className={td}><Link to={`/agencia/campanhas/${a.campaign_id}`} className="font-bold text-brand">{a.title}</Link></td>
                <td className={td}>{a.brand}</td>
                <td className={td}><StatusBadge map={STAGE} value={a.stage} /></td>
                <td className={td}>{a.fee ? brl(a.fee) : "—"}</td>
                <td className={td + " text-ink-3"}>{date(a.due_at)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "conteudos" && (
        d.contents.length === 0 ? <Card><Empty icon={<Star className="h-6 w-6" />} title="Nenhum conteúdo ainda" /></Card> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {d.contents.map((ct: any) => (
              <Link key={ct.id} to={`/agencia/aprovacoes/${ct.id}`}>
                <VideoThumb thumb={ct.thumb} src={ct.url} />
                <p className="mt-1.5 truncate text-[13px] font-bold">{ct.brand}</p>
                <StatusBadge map={CONTENT} value={ct.status} />
              </Link>
            ))}
          </div>
        )
      )}
      {tab === "cupons" && (
        <Card pad={false} title={<span className="px-1">Cupons por marca</span>} action={<Button size="sm" variant="outline" onClick={() => setCp({ brand_id: "", code: "", commission_pct: "" })}>Criar ou editar cupom</Button>}>
          <Table head={["Marca", "Cupom", "Comissão", "Cliques", "Pedidos", "Vendas"]} empty={d.coupons.length === 0 ? "Sem cupons. O cupom é criado quando o creator aceita a primeira campanha da marca." : undefined}>
            {d.coupons.map((k: any) => (
              <tr key={k.id}>
                <td className={td + " font-bold"}>{k.brand}</td>
                <td className={td + " font-mono font-bold"}>{k.code}</td>
                <td className={td}>{k.commission_pct ?? "padrão da marca"}{k.commission_pct ? "%" : ""}</td>
                <td className={td}>{k.clicks}</td>
                <td className={td}>{k.orders}</td>
                <td className={td + " font-bold"}>{brl(k.revenue)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "dinheiro" && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card pad={false} title={<span className="px-1">Ganhos</span>}>
            <Table head={["Data", "Tipo", "Descrição", "Valor", "Situação"]} empty={d.earnings.length === 0 ? "Sem ganhos ainda." : undefined}>
              {d.earnings.map((e: any) => (
                <tr key={e.id}>
                  <td className={td + " whitespace-nowrap text-ink-3"}>{date(e.created_at)}</td>
                  <td className={td}>{EARN[e.kind]}</td>
                  <td className={td + " text-[13px]"}>{e.description}</td>
                  <td className={td + " font-bold whitespace-nowrap"}>{brl(e.amount)}</td>
                  <td className={td}><StatusBadge map={EARN_STATUS} value={e.status} /></td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Pagamentos">
            {d.payouts.length === 0 ? <p className="text-sm text-ink-3">Nenhum pagamento ainda.</p> : d.payouts.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0">
                <span>{date(p.created_at)}</span><b>{brl(p.amount)}</b><StatusBadge map={PAYOUT} value={p.status} />
              </div>
            ))}
          </Card>
        </div>
      )}
      {tab === "whats" && (
        <Card title="Últimas mensagens" action={<Link to="/agencia/whatsapp" className="text-sm font-semibold text-brand">Abrir central</Link>}>
          {d.messages.length === 0 ? <p className="text-sm text-ink-3">Nenhuma mensagem trocada ainda.</p> : (
            <div className="space-y-2 rounded-2xl bg-[#efeae2] p-3">
              {d.messages.map((m: any) => (
                <div key={m.id} className={cx("max-w-[85%] rounded-xl px-3 py-2 text-sm shadow-sm", m.direction === "out" ? "ml-auto bg-[#d9fdd3]" : "bg-white")}>
                  <p className="whitespace-pre-line">{m.text}</p>
                  <p className="mt-0.5 text-right text-[10.5px] text-ink-3">{dateTime(m.created_at)}{m.direction === "out" && ` · ${m.status}`}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
      {tab === "historico" && (
        <Card>
          <ul className="space-y-3">
            {d.activity.map((a: any) => <li key={a.id} className="flex gap-3 text-sm"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" /><div><p><b>{a.actor}</b> {a.text}</p><p className="text-xs text-ink-3">{ago(a.created_at)}</p></div></li>)}
            {d.activity.length === 0 && <li className="text-sm text-ink-3">Sem registros.</li>}
          </ul>
        </Card>
      )}
      {editing && <CreatorForm open initial={c} onClose={() => setEditing(false)} onSaved={() => reload()} />}
      <Modal open={Boolean(pts)} onClose={() => setPts(null)} title="Ajustar pontos" footer={<><Button variant="ghost" onClick={() => setPts(null)}>Cancelar</Button><Button loading={busy === "p"} onClick={async () => { const ok = await run("p", () => api.post(`/api/a/creators/${c.id}/points`, pts), "Pontos ajustados"); if (ok !== undefined) { setPts(null); reload(); } }}>Salvar</Button></>}>
        <div className="grid gap-3">
          <Field label="Pontos" hint="Use negativo para tirar."><Input inputMode="numeric" value={pts?.points ?? ""} onChange={(e) => setPts({ ...pts!, points: e.target.value })} /></Field>
          <Field label="Motivo"><Input value={pts?.reason ?? ""} onChange={(e) => setPts({ ...pts!, reason: e.target.value })} placeholder="Ex.: entrega antes do prazo" /></Field>
        </div>
      </Modal>
      <Modal open={Boolean(cp)} onClose={() => setCp(null)} title="Cupom do creator" footer={<><Button variant="ghost" onClick={() => setCp(null)}>Cancelar</Button><Button loading={busy === "cp"} onClick={async () => { const ok = await run("cp", () => api.post(`/api/a/creators/${c.id}/coupon`, cp), "Cupom salvo"); if (ok !== undefined) { setCp(null); reload(); } }}>Salvar</Button></>}>
        <div className="grid gap-3">
          <Field label="Marca"><Select value={cp?.brand_id ?? ""} onChange={(e) => setCp({ ...cp, brand_id: e.target.value })}><option value="">Escolha</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label="Código" hint="Deixe em branco para gerar."><Input value={cp?.code ?? ""} onChange={(e) => setCp({ ...cp, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Comissão própria (%)" hint="Em branco usa a comissão da marca."><Input inputMode="decimal" value={cp?.commission_pct ?? ""} onChange={(e) => setCp({ ...cp, commission_pct: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

function MiniStat({ label, value, hint, dark }: { label: string; value: React.ReactNode; hint?: string; dark?: boolean }) {
  return (
    <div className={cx("rounded-2xl p-4", dark ? "bg-night text-white" : "border border-line bg-panel")}>
      <p className={cx("text-[13px] font-semibold", dark ? "text-white/60" : "text-ink-3")}>{label}</p>
      <p className={cx("mt-1 text-xl font-extrabold", dark && "text-coral")}>{value}</p>
      {hint && <p className={cx("text-xs", dark ? "text-white/50" : "text-ink-3")}>{hint}</p>}
    </div>
  );
}
const Info = ({ k, v }: { k: string; v?: string | null }) => (
  <div><dt className="text-ink-3">{k}</dt><dd className="font-semibold break-words">{v || "—"}</dd></div>
);
