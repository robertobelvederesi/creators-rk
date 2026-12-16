import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bot, CheckCircle2, CircleAlert, CircleCheck, GraduationCap, Inbox, Send, Sparkles, Star, XCircle } from "lucide-react";
import { ago, api, dateTime } from "../../api";
import { BrandTag, CONTENT, StatusBadge, VideoThumb } from "../../components/domain";
import { VideoReview } from "../../components/VideoReview";
import { Badge, Button, Card, cx, Empty, ErrorBox, Field, Loading, PageHeader, Select, Tabs, Textarea, Toggle, useAction, useApi } from "../../components/ui";

const CRITERIA = ["Gancho nos 3 primeiros segundos", "Produto em evidência", "Roteiro do briefing", "Qualidade de imagem e áudio", "Chamada para ação"];

export function Approvals() {
  const nav = useNavigate();
  const [status, setStatus] = useState("revisao_interna");
  const [brand, setBrand] = useState("");
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/contents?status=${status}${brand ? `&brand_id=${brand}` : ""}`), [status, brand]);
  return (
    <div>
      <PageHeader title="Aprovações" subtitle="Tudo que os creators enviaram passa aqui antes de chegar na marca." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={status} onChange={setStatus} tabs={[
          { key: "revisao_interna", label: "Para revisar" },
          { key: "revisao_marca", label: "Com a marca" },
          { key: "ajustes", label: "Em ajuste" },
          { key: "aprovado", label: "Aprovados" },
          { key: "recusado", label: "Recusados" },
        ]} />
        <Select value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full sm:w-52">
          <option value="">Todas as marcas</option>
          {(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : data.length === 0 ? (
        <Card><Empty icon={<Inbox className="h-6 w-6" />} title={status === "revisao_interna" ? "Fila zerada" : "Nada por aqui"}>{status === "revisao_interna" ? "Quando um creator enviar um vídeo, ele aparece aqui já com a checagem automática e o parecer da IA." : "Nenhum conteúdo nessa situação."}</Empty></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {data.map((c: any) => (
            <button key={c.id} onClick={() => nav(`/agencia/aprovacoes/${c.id}`)} className="overflow-hidden rounded-2xl border border-line bg-panel text-left transition hover:border-brand/40 hover:shadow-md">
              <VideoThumb thumb={c.thumb} src={c.url} className="rounded-none">
                <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">v{c.version}</span>
                {c.ai_review?.nota !== undefined && (
                  <span className={cx("absolute top-2 right-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white", c.ai_review.nota >= 7 ? "bg-ok" : c.ai_review.nota >= 5 ? "bg-warn" : "bg-bad")}>
                    <Sparkles className="h-3 w-3" /> {c.ai_review.nota}
                  </span>
                )}
                {c.auto_check && (
                  <span className={cx("absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-bold", c.auto_check.passed === c.auto_check.total ? "bg-white text-ok" : "bg-white text-bad")}>
                    {c.auto_check.passed}/{c.auto_check.total} checagens
                  </span>
                )}
              </VideoThumb>
              <div className="p-3">
                <p className="truncate text-sm font-bold">{c.creator}</p>
                <p className="truncate text-xs text-ink-3">{c.campaign}</p>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <BrandTag name={c.brand} color={c.brand_color} />
                  <span className="text-[11px] whitespace-nowrap text-ink-3">{ago(c.created_at)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewContent() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: c, error, loading, reload } = useApi(() => api.get(`/api/a/contents/${id}`), [id]);
  const { busy, run } = useAction();
  const [note, setNote] = useState("");
  const [scores, setScores] = useState<Record<string, number>>({});
  const [teach, setTeach] = useState(false);
  const [rule, setRule] = useState("");
  const [scope, setScope] = useState("brand");
  if (loading && !c) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const ai = c.ai_review;
  const sc = { ...(c.scores ?? {}), ...scores };
  const open = c.status === "revisao_interna";
  const decide = async (decision: string, ok: string) => {
    const r = await run(decision, () => api.post(`/api/a/contents/${id}/decide`, { decision, note, scores: sc, ai_feedback: teach && rule.trim() ? rule.trim() : undefined, rule_scope: scope }), ok);
    if (r !== undefined) nav("/agencia/aprovacoes");
  };
  return (
    <div>
      <PageHeader
        back={<Link to="/agencia/aprovacoes" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Aprovações</Link>}
        title={`${c.creator} · ${c.campaign}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><BrandTag name={c.brand} color={c.brand_color} /><StatusBadge map={CONTENT} value={c.status} /><span>Versão {c.version} · enviada {ago(c.created_at)}</span></span>}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card pad={false} className="overflow-hidden">
            <VideoReview content={c} comments={c.comments} onComment={async (text, at) => { await run("c", () => api.post(`/api/a/contents/${id}/comments`, { text, at_seconds: at })); reload(); }} />
          </Card>
          {c.caption && <Card title="Legenda do post"><p className="text-sm whitespace-pre-line text-ink-2">{c.caption}</p></Card>}
          {c.versions.length > 1 && (
            <Card title="Versões">
              <div className="flex gap-3 overflow-x-auto pb-1">
                {c.versions.map((v: any) => (
                  <Link key={v.id} to={`/agencia/aprovacoes/${v.id}`} className={cx("w-24 shrink-0 rounded-xl border-2 p-1", v.id === c.id ? "border-brand" : "border-transparent")}>
                    <VideoThumb thumb={v.thumb} src={v.url} playable={false} />
                    <p className="mt-1 text-center text-xs font-bold">v{v.version}</p>
                    <p className="text-center text-[11px] text-ink-3">{CONTENT[v.status]?.label}</p>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
        <div className="space-y-5">
          <Card title="Checagem automática" action={c.auto_check && <Badge tone={c.auto_check.passed === c.auto_check.total ? "green" : "red"}>{c.auto_check.passed}/{c.auto_check.total}</Badge>}>
            {!c.auto_check ? <p className="text-sm text-ink-3">Sem checagem.</p> : (
              <ul className="space-y-2.5">
                {c.auto_check.items.map((i: any) => (
                  <li key={i.key} className="flex items-start gap-2.5 text-sm">
                    {i.ok ? <CircleCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-ok" /> : <CircleAlert className="mt-0.5 h-4.5 w-4.5 shrink-0 text-bad" />}
                    <div className="min-w-0"><p className="font-semibold">{i.label}</p><p className="text-xs text-ink-3">{i.detail}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={<span className="flex items-center gap-2"><Bot className="h-4.5 w-4.5 text-brand" /> Parecer da IA</span>} action={ai && <Badge tone={ai.sugestao === "aprovar" ? "green" : "yellow"}>{ai.sugestao === "aprovar" ? "Sugere aprovar" : "Sugere ajustes"}</Badge>}>
            {!ai ? <p className="flex items-center gap-2 text-sm text-ink-3"><Sparkles className="h-4 w-4 animate-pulse" /> Analisando o conteúdo…</p> : (
              <>
                <div className="mb-3 flex items-center gap-3">
                  <span className={cx("flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-extrabold text-white", ai.nota >= 7 ? "bg-ok" : ai.nota >= 5 ? "bg-warn" : "bg-bad")}>{ai.nota}</span>
                  <p className="text-sm text-ink-2">{ai.resumo}</p>
                </div>
                <ul className="space-y-2">
                  {ai.criterios.map((k: any) => (
                    <li key={k.nome} className="rounded-xl bg-soft px-3 py-2 text-sm">
                      <div className="flex items-center justify-between gap-2"><span className="font-semibold">{k.nome}</span><span className="font-bold">{k.nota}/10</span></div>
                      {k.obs && <p className="mt-0.5 text-xs text-ink-3">{k.obs}</p>}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-ink-3">Fonte: {ai.fonte}. A IA lê legenda, briefing e checagem; quem decide é o time.</p>
              </>
            )}
          </Card>
          <Card title="Briefing">
            <p className="line-clamp-6 text-sm whitespace-pre-line text-ink-2">{c.briefing}</p>
          </Card>
          <Card title="Sua avaliação">
            <div className="space-y-2.5">
              {CRITERIA.map((k) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">{k}</span>
                  <div className="flex shrink-0 gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} aria-label={`${n} estrelas`} disabled={!open} onClick={() => setScores((s) => ({ ...s, [k]: n }))} className="p-0.5">
                        <Star className={cx("h-5 w-5", (sc[k] ?? 0) >= n ? "fill-coral text-coral" : "text-line")} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {open && (
              <>
                <Field label="Recado para o creator" className="mt-4" hint="Obrigatório para pedir ajustes. Vai pelo app e pelo WhatsApp.">
                  <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: Mostre o rótulo do produto mais perto nos primeiros 3 segundos." />
                </Field>
                <div className="mt-3 rounded-xl border border-line p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-bold"><GraduationCap className="h-4 w-4 text-brand" /> Ensinar a IA com este caso</p>
                    <Toggle checked={teach} onChange={setTeach} />
                  </div>
                  {teach && (
                    <div className="mt-3 grid gap-2">
                      <Textarea rows={2} value={rule} onChange={(e) => setRule(e.target.value)} placeholder="Ex.: Nesta marca, o produto precisa aparecer na mão, nunca só na bancada." />
                      <Select value={scope} onChange={(e) => setScope(e.target.value)}><option value="brand">Vale só para {c.brand}</option><option value="all">Vale para todas as marcas</option></Select>
                    </div>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button variant="coral" className="col-span-2" loading={busy === "enviar_marca"} onClick={() => decide("enviar_marca", "Enviado para a marca aprovar")}><Send className="h-4 w-4" /> Enviar para a marca</Button>
                  <Button variant="outline" loading={busy === "ajustes"} onClick={() => decide("ajustes", "Ajustes pedidos ao creator")}>Pedir ajustes</Button>
                  <Button variant="outline" loading={busy === "aprovar"} onClick={() => decide("aprovar", "Aprovado direto")}><CheckCircle2 className="h-4 w-4" /> Aprovar direto</Button>
                  <Button variant="ghost" className="col-span-2 text-bad" loading={busy === "recusar"} onClick={() => decide("recusar", "Conteúdo recusado")}><XCircle className="h-4 w-4" /> Recusar</Button>
                </div>
              </>
            )}
            {!open && (c.team_note || c.brand_note) && (
              <div className="mt-4 space-y-2 text-sm">
                {c.team_note && <p className="rounded-xl bg-soft p-3"><b>Agência:</b> {c.team_note}</p>}
                {c.brand_note && <p className="rounded-xl bg-coral/10 p-3"><b>Marca:</b> {c.brand_note}</p>}
              </div>
            )}
            {c.status === "aprovado" && c.usage_end && <p className="mt-3 text-sm text-ink-3">Direito de uso até {dateTime(c.usage_end)}.</p>}
          </Card>
          {c.rules?.length > 0 && (
            <Card title="O que a IA já aprendeu">
              <ul className="space-y-1.5 text-[13px] text-ink-2">
                {c.rules.slice(0, 6).map((r: any) => <li key={r.id}>• {r.text} {r.brand_id ? "" : <Badge>todas</Badge>}</li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
