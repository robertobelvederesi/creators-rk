import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clapperboard, Download, Eye, Heart, Library as LibIcon, MapPin, Plus, Search, ShoppingBag, Sparkles, Star, Tag, TrendingUp } from "lucide-react";
import { ago, api, brl, compact, date, num, until } from "../../api";
import { Bars, NICHES, USAGE, VideoThumb } from "../../components/domain";
import { VideoReview } from "../../components/VideoReview";
import { Avatar, Badge, Button, Card, Chips, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Progress, Select, Stat, Tabs, Table, td, Textarea, useAction, useApi, useToast } from "../../components/ui";
import { useSession } from "../../session";
import { MediaKit } from "../auth/Auth";

const BSTATUS: Record<string, { label: string; tone: any }> = {
  solicitada: { label: "Pedido enviado", tone: "coral" },
  aberta: { label: "Escolhendo creators", tone: "blue" },
  producao: { label: "Em produção", tone: "purple" },
  concluida: { label: "Concluída", tone: "green" },
  cancelada: { label: "Cancelada", tone: "gray" },
};
const BSTAGE: Record<string, string> = {
  aceito: "Confirmado", produto_enviado: "Recebendo produto", gravando: "Gravando", revisao_interna: "Gravando",
  revisao_marca: "Esperando você", ajustes: "Ajustando", aprovado: "Aprovado",
};

/* ---------------- Início ---------------- */
export function BrandHome() {
  const nav = useNavigate();
  const { me } = useSession();
  const { data, error, loading, reload } = useApi(() => api.get("/api/b/dashboard"));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const k = data.kpis;
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-ink-3">Olá, {me?.user.name.split(" ")[0]}</p>
          <h1 className="text-[28px] leading-tight font-extrabold sm:text-[34px]">{k.aprovar ? `${k.aprovar} ${k.aprovar > 1 ? "vídeos esperando" : "vídeo esperando"} você` : "Tudo em dia por aqui"}</h1>
        </div>
        <Button variant="coral" size="lg" onClick={() => nav("/marca/pedidos/novo")}><Plus className="h-5 w-5" /> Pedir conteúdos</Button>
      </div>
      {data.review.length > 0 && (
        <section className="mb-6">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-[17px] font-extrabold">Para aprovar</h2><Link to="/marca/aprovar" className="text-sm font-semibold text-brand">Ver todos</Link></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {data.review.map((c: any) => (
              <button key={c.id} onClick={() => nav(`/marca/revisar/${c.id}`)} className="w-36 shrink-0 text-left sm:w-44">
                <VideoThumb thumb={c.thumb} src={c.url}><span className="absolute top-2 left-2 rounded-full bg-coral px-2 py-0.5 text-[11px] font-bold text-white">Revisar</span></VideoThumb>
                <p className="mt-1.5 truncate text-sm font-bold">{c.creator}</p>
                <p className="truncate text-xs text-ink-3">{c.campaign}</p>
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Campanhas em andamento" value={k.ativas} icon={<Clapperboard className="h-4.5 w-4.5" />} tone="brand" onClick={() => nav("/marca/pedidos")} />
        <Stat label="Vídeos aprovados" value={k.videos} hint={`${compact(k.views)} visualizações`} icon={<LibIcon className="h-4.5 w-4.5" />} onClick={() => nav("/marca/biblioteca")} />
        <Stat label="Vendas com cupom no mês" value={brl(k.vendas_mes)} hint={`${k.pedidos_mes} pedidos`} icon={<ShoppingBag className="h-4.5 w-4.5" />} tone="ok" onClick={() => nav("/marca/resultados")} />
        <Stat label="Uso vencendo em 30 dias" value={k.vencendo} hint="fale com a agência para renovar" icon={<Tag className="h-4.5 w-4.5" />} tone={k.vencendo ? "warn" : undefined} onClick={() => nav("/marca/biblioteca")} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Campanhas" action={<Link to="/marca/pedidos" className="text-sm font-semibold text-brand">Todas</Link>}>
          {data.campaigns.length === 0 ? <p className="py-4 text-sm text-ink-3">Nenhuma campanha em andamento. <Link to="/marca/pedidos/novo" className="font-semibold text-brand">Fazer um pedido</Link></p> : (
            <div className="space-y-3">
              {data.campaigns.map((c: any) => (
                <Link key={c.id} to={`/marca/pedidos/${c.id}`} className="block rounded-xl border border-line p-3 hover:border-brand/40">
                  <div className="flex items-center justify-between gap-2"><p className="truncate font-bold">{c.title}</p><Badge tone={BSTATUS[c.status]!.tone}>{BSTATUS[c.status]!.label}</Badge></div>
                  <div className="mt-2 flex items-center gap-3 text-[13px] text-ink-3"><span>{c.approved}/{c.creators_needed} vídeos aprovados</span>{c.deadline && <span>entrega {date(c.deadline)}</span>}</div>
                  <Progress value={c.approved / Math.max(1, c.creators_needed)} className="mt-2" />
                </Link>
              ))}
            </div>
          )}
        </Card>
        <Card title="Aprovados recentemente" action={<Link to="/marca/biblioteca" className="text-sm font-semibold text-brand">Biblioteca</Link>}>
          {data.recent.length === 0 ? <p className="py-4 text-sm text-ink-3">Os vídeos aprovados aparecem aqui.</p> : (
            <div className="grid grid-cols-3 gap-2">{data.recent.map((c: any) => <VideoThumb key={c.id} thumb={c.thumb} src={c.url} playable={false} />)}</div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Campanhas ---------------- */
export function BrandCampaigns() {
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi(() => api.get("/api/b/campaigns"));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div>
      <PageHeader title="Campanhas" subtitle="Seus pedidos de conteúdo e como cada um está andando." actions={<Button variant="coral" onClick={() => nav("/marca/pedidos/novo")}><Plus className="h-4 w-4" /> Novo pedido</Button>} />
      {data.length === 0 ? <Card><Empty icon={<Clapperboard className="h-6 w-6" />} title="Nenhum pedido ainda" action={<Button onClick={() => nav("/marca/pedidos/novo")}>Fazer o primeiro pedido</Button>}>Conte o que você precisa e a agência escolhe os creators certos.</Empty></Card> : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.map((c: any) => (
            <Link key={c.id} to={`/marca/pedidos/${c.id}`} className="rounded-2xl border border-line bg-panel p-4 hover:border-brand/40">
              <div className="flex items-start justify-between gap-2"><p className="text-[16px] font-extrabold">{c.title}</p><Badge tone={BSTATUS[c.status]!.tone}>{BSTATUS[c.status]!.label}</Badge></div>
              <p className="mt-1 text-[13px] text-ink-3">Pedido {ago(c.created_at)}{c.deadline ? ` · entrega ${date(c.deadline)}` : ""}</p>
              <div className="mt-3 flex items-center gap-3 text-sm"><span><b>{c.creators}</b> creators</span><span><b>{c.approved}</b>/{c.creators_needed} aprovados</span>{c.to_review > 0 && <Badge tone="coral">{c.to_review} para aprovar</Badge>}</div>
              <Progress value={c.approved / Math.max(1, c.creators_needed)} className="mt-2" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function BrandCampaignNew() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<any>({
    title: "", goal: "Vídeos para anúncios", briefing: "", refs: "", creators_needed: 3, deadline: "", usage_type: "anuncios", usage_months: 6, ships_product: true, product: "",
    tipo: "Vídeo vertical 9:16", rede: "Instagram Reels e TikTok", min: 20, max: 60, suggested: params.get("creator") ? [Number(params.get("creator"))] : [],
  });
  const { data: creators } = useApi(() => api.get("/api/b/creators"));
  const { busy, run } = useAction();
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const steps = ["O que você precisa", "Entrega e uso", "Creators (opcional)", "Revisar"];
  const can = [f.title.trim() && f.briefing.trim(), true, true, true][step];
  const send = async () => {
    const r: any = await run("send", () => api.post("/api/b/campaigns", {
      ...f, refs: f.refs.split("\n").map((s: string) => s.trim()).filter(Boolean), deadline: f.deadline ? new Date(`${f.deadline}T23:00:00`).toISOString() : null,
      deliverables: [{ tipo: f.tipo, rede: f.rede, qtd: 1, min_seconds: Number(f.min), max_seconds: Number(f.max) }],
    }), "Pedido enviado. A agência já foi avisada.");
    if (r) nav(`/marca/pedidos/${r.id}`);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/marca/pedidos" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Campanhas</Link>
      <h1 className="text-[26px] font-extrabold">Pedir conteúdos</h1>
      <div className="my-5 flex gap-1.5">
        {steps.map((s, i) => (
          <div key={s} className="min-w-0 flex-1">
            <div className={cx("h-1.5 rounded-full", i <= step ? "bg-coral" : "bg-line")} />
            <p className={cx("mt-1.5 truncate text-xs font-semibold", i === step ? "text-ink" : "text-ink-3")}>{s}</p>
          </div>
        ))}
      </div>
      <Card>
        {step === 0 && (
          <div className="grid gap-4">
            <Field label="Nome do pedido"><Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Lançamento do sérum noturno" /></Field>
            <Field label="Para que são os vídeos?"><Chips single options={["Vídeos para anúncios", "Posts no perfil dos creators", "Conteúdo para o site e e-commerce", "Lançamento de produto"]} value={[f.goal]} onChange={(v) => set("goal", v[0] ?? "")} /></Field>
            <Field label="Briefing" hint="O que mostrar, o que falar, o que evitar, tom de voz."><Textarea rows={7} value={f.briefing} onChange={(e) => set("briefing", e.target.value)} placeholder={"Mostrar a textura do produto na mão.\nFalar do resultado em 7 dias.\nEvitar comparar com concorrentes."} /></Field>
            <Field label="Referências (links, um por linha)"><Textarea rows={2} value={f.refs} onChange={(e) => set("refs", e.target.value)} /></Field>
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quantos creators (1 vídeo cada)"><Input type="number" min={1} value={f.creators_needed} onChange={(e) => set("creators_needed", e.target.value)} /></Field>
            <Field label="Para quando"><Input type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></Field>
            <Field label="Formato"><Input value={f.tipo} onChange={(e) => set("tipo", e.target.value)} /></Field>
            <Field label="Onde vai rodar"><Input value={f.rede} onChange={(e) => set("rede", e.target.value)} /></Field>
            <Field label="Duração mínima (s)"><Input type="number" value={f.min} onChange={(e) => set("min", e.target.value)} /></Field>
            <Field label="Duração máxima (s)"><Input type="number" value={f.max} onChange={(e) => set("max", e.target.value)} /></Field>
            <Field label="Como você vai usar"><Select value={f.usage_type} onChange={(e) => set("usage_type", e.target.value)}>{Object.entries(USAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Por quanto tempo"><Select value={f.usage_months} onChange={(e) => set("usage_months", Number(e.target.value))}>{[3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} meses</option>)}</Select></Field>
            <label className="flex items-center gap-3 rounded-xl border border-line p-3 sm:col-span-2"><input type="checkbox" checked={f.ships_product} onChange={(e) => set("ships_product", e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" /><span className="text-sm font-semibold">Vamos mandar o produto para os creators</span></label>
            {f.ships_product && <Field label="Qual produto ou kit" className="sm:col-span-2"><Input value={f.product} onChange={(e) => set("product", e.target.value)} /></Field>}
          </div>
        )}
        {step === 2 && (
          <div>
            <p className="mb-3 text-sm text-ink-2">Tem alguém da vitrine que você gostaria? Marque e a agência prioriza. Se não marcar, a agência escolhe pelo perfil da campanha.</p>
            <div className="grid max-h-[55vh] gap-2 overflow-y-auto sm:grid-cols-2">
              {(creators ?? []).map((c: any) => {
                const on = f.suggested.includes(c.id);
                return (
                  <button key={c.id} onClick={() => set("suggested", on ? f.suggested.filter((x: number) => x !== c.id) : [...f.suggested, c.id])} className={cx("flex items-center gap-3 rounded-xl border p-2.5 text-left", on ? "border-coral bg-coral/6" : "border-line")}>
                    <Avatar name={c.name} color={c.color} size={36} />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{c.name}</p><p className="truncate text-xs text-ink-3">{(c.niches ?? []).join(", ")} · {c.uf}</p></div>
                    {on ? <CheckCircle2 className="h-5 w-5 text-coral" /> : <Plus className="h-5 w-5 text-ink-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {step === 3 && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2"><dt className="text-ink-3">Pedido</dt><dd className="text-lg font-extrabold">{f.title}</dd></div>
            <div className="sm:col-span-2"><dt className="text-ink-3">Briefing</dt><dd className="whitespace-pre-line">{f.briefing}</dd></div>
            <div><dt className="text-ink-3">Quantidade</dt><dd className="font-semibold">{f.creators_needed} vídeo(s) · {f.min}–{f.max}s</dd></div>
            <div><dt className="text-ink-3">Prazo</dt><dd className="font-semibold">{f.deadline ? new Date(`${f.deadline}T12:00:00`).toLocaleDateString("pt-BR") : "A combinar"}</dd></div>
            <div><dt className="text-ink-3">Uso</dt><dd className="font-semibold">{USAGE[f.usage_type]} · {f.usage_months} meses</dd></div>
            <div><dt className="text-ink-3">Creators sugeridos</dt><dd className="font-semibold">{f.suggested.length ? (creators ?? []).filter((c: any) => f.suggested.includes(c.id)).map((c: any) => c.name).join(", ") : "A agência escolhe"}</dd></div>
            <p className="rounded-xl bg-soft p-3 text-[13px] text-ink-2 sm:col-span-2">A agência confirma o valor e os creators com você antes de começar.</p>
          </dl>
        )}
        <div className="mt-6 flex justify-between gap-2">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft className="h-4 w-4" /> Voltar</Button>
          {step < 3 ? <Button disabled={!can} onClick={() => setStep(step + 1)}>Continuar <ArrowRight className="h-4 w-4" /></Button> : <Button variant="coral" loading={busy === "send"} onClick={send}>Enviar pedido</Button>}
        </div>
      </Card>
    </div>
  );
}

export function BrandCampaign() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(() => api.get(`/api/b/campaigns/${id}`), [id]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const k = data.campaign;
  const steps = ["solicitada", "aberta", "producao", "concluida"];
  const cur = steps.indexOf(k.status);
  return (
    <div>
      <PageHeader back={<Link to="/marca/pedidos" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Campanhas</Link>} title={k.title} subtitle={<Badge tone={BSTATUS[k.status]!.tone}>{BSTATUS[k.status]!.label}</Badge>} />
      {k.status !== "cancelada" && (
        <div className="mb-5 grid grid-cols-4 gap-1.5">
          {["Pedido", "Escolha dos creators", "Produção", "Entregue"].map((s, i) => (
            <div key={s}><div className={cx("h-1.5 rounded-full", i <= cur ? "bg-coral" : "bg-line")} /><p className={cx("mt-1.5 text-xs font-semibold", i === cur ? "text-ink" : "text-ink-3")}>{s}</p></div>
          ))}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card title={`Creators (${data.assignments.length}/${k.creators_needed})`}>
          {data.assignments.length === 0 ? <p className="py-6 text-center text-sm text-ink-3">A agência está escolhendo os creators. Você recebe um aviso quando eles confirmarem.</p> : (
            <div className="space-y-2">
              {data.assignments.map((a: any) => (
                <div key={a.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                  {a.content ? <Link to={`/marca/revisar/${a.content.id}`} className="w-12 shrink-0"><VideoThumb thumb={a.content.thumb} src={a.content.url} playable={false} /></Link> : <Avatar name={a.name} color={a.color} size={44} />}
                  <div className="min-w-0 flex-1">
                    <Link to={`/marca/creators/${a.slug}`} className="font-bold">{a.name}</Link>
                    <p className="text-xs text-ink-3">{a.city}/{a.uf} · {a.level}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={a.stage === "aprovado" ? "green" : a.stage === "revisao_marca" ? "coral" : "purple"}>{BSTAGE[a.stage] ?? a.stage}</Badge>
                    {a.stage === "revisao_marca" && a.content && <Link to={`/marca/revisar/${a.content.id}`} className="mt-1 block text-xs font-bold text-coral">Revisar agora</Link>}
                    {!["aprovado", "revisao_marca"].includes(a.stage) && a.due_at && <p className="mt-0.5 text-[11px] text-ink-3">{until(a.due_at)}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {data.suggested.length > 0 && <p className="mt-3 text-[13px] text-ink-3">Você sugeriu: {data.suggested.map((s: any) => s.name).join(", ")}</p>}
        </Card>
        <Card title="Briefing">
          <p className="text-sm whitespace-pre-line text-ink-2">{k.briefing}</p>
          <dl className="mt-4 space-y-2 text-sm">
            {(k.deliverables ?? []).map((d: any, i: number) => <div key={i}><dt className="text-ink-3">Formato</dt><dd className="font-semibold">{d.tipo} · {d.rede} · {d.min_seconds}–{d.max_seconds}s</dd></div>)}
            <div><dt className="text-ink-3">Uso</dt><dd className="font-semibold">{USAGE[k.usage_type]} · {k.usage_months} meses</dd></div>
            <div><dt className="text-ink-3">Ajustes incluídos</dt><dd className="font-semibold">{k.revisions_limit} rodada(s) por vídeo</dd></div>
            {k.deadline && <div><dt className="text-ink-3">Entrega</dt><dd className="font-semibold">{date(k.deadline)}</dd></div>}
          </dl>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Aprovar ---------------- */
export function BrandReviewList() {
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi(() => api.get("/api/b/review"));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const waiting = data.filter((c: any) => c.status === "revisao_marca");
  const adjusting = data.filter((c: any) => c.status === "ajustes");
  return (
    <div>
      <PageHeader title="Aprovar vídeos" subtitle="Assista, comente no segundo exato e aprove. A agência cuida do resto com o creator." />
      {waiting.length === 0 ? <Card><Empty icon={<CheckCircle2 className="h-6 w-6" />} title="Nada esperando você">Quando um vídeo passar pela revisão da agência, ele aparece aqui.</Empty></Card> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {waiting.map((c: any) => (
            <button key={c.id} onClick={() => nav(`/marca/revisar/${c.id}`)} className="text-left">
              <VideoThumb thumb={c.thumb} src={c.url}><span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">v{c.version}</span></VideoThumb>
              <p className="mt-1.5 truncate text-sm font-bold">{c.creator}</p>
              <p className="truncate text-xs text-ink-3">{c.campaign} · {ago(c.created_at)}</p>
            </button>
          ))}
        </div>
      )}
      {adjusting.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[17px] font-extrabold">Em ajuste com o creator</h2>
          <div className="grid grid-cols-3 gap-3 opacity-80 sm:grid-cols-5 lg:grid-cols-8">
            {adjusting.map((c: any) => <Link key={c.id} to={`/marca/revisar/${c.id}`}><VideoThumb thumb={c.thumb} src={c.url} playable={false} /><p className="mt-1 truncate text-xs font-semibold">{c.creator}</p></Link>)}
          </div>
        </section>
      )}
    </div>
  );
}

export function BrandReview() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: c, error, loading, reload } = useApi(() => api.get(`/api/b/contents/${id}`), [id]);
  const [mode, setMode] = useState<"" | "aprovar" | "ajustes">("");
  const [note, setNote] = useState("");
  const [stars, setStars] = useState(5);
  const [rc, setRc] = useState("");
  const { busy, run } = useAction();
  if (loading && !c) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const open = c.status === "revisao_marca";
  const used = c.versions.filter((v: any) => v.status === "substituido" || v.status === "ajustes").length;
  const decide = async () => {
    const r = await run("d", () => api.post(`/api/b/contents/${id}/decide`, { decision: mode, note, stars: mode === "aprovar" ? stars : undefined, rating_comment: rc }), mode === "aprovar" ? "Vídeo aprovado! Já está na sua biblioteca." : "Ajuste pedido. O creator foi avisado.");
    if (r !== undefined) nav("/marca/aprovar");
  };
  return (
    <div>
      <PageHeader back={<Link to="/marca/aprovar" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Aprovar</Link>} title={c.creator} subtitle={`${c.campaign} · versão ${c.version}`} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card pad={false} className="overflow-hidden">
          <VideoReview content={c} comments={c.comments} canComment={open} onComment={async (text, at) => { await run("c", () => api.post(`/api/b/contents/${id}/comments`, { text, at_seconds: at })); reload(); }} />
        </Card>
        <div className="space-y-5">
          {c.caption && <Card title="Legenda sugerida"><p className="text-sm whitespace-pre-line text-ink-2">{c.caption}</p></Card>}
          <Card title="Sua decisão">
            {!open ? (
              <p className="text-sm text-ink-2">{c.status === "aprovado" ? "Você aprovou este vídeo." : c.status === "ajustes" ? "O creator está fazendo os ajustes que você pediu." : "Este vídeo não está esperando decisão."}</p>
            ) : (
              <>
                <p className="mb-3 text-[13px] text-ink-3">Dica: pause o vídeo e comente no ponto exato. O creator vê o comentário marcado no tempo. Ajustes usados: {used}/{c.revisions_limit}.</p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setMode("aprovar")} className={cx("rounded-2xl border-2 p-4 text-left", mode === "aprovar" ? "border-ok bg-ok/6" : "border-line")}><Check className="h-5 w-5 text-ok" /><p className="mt-1 font-bold">Aprovar</p></button>
                  <button disabled={used >= c.revisions_limit} onClick={() => setMode("ajustes")} className={cx("rounded-2xl border-2 p-4 text-left disabled:opacity-50", mode === "ajustes" ? "border-coral bg-coral/6" : "border-line")}><Sparkles className="h-5 w-5 text-coral" /><p className="mt-1 font-bold">Pedir ajuste</p>{used >= c.revisions_limit && <p className="text-[11px] text-ink-3">limite atingido: fale com a agência</p>}</button>
                </div>
                {mode === "aprovar" && (
                  <div className="mt-4 grid gap-3">
                    <Field label="Como foi trabalhar com este creator?">
                      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} estrelas`} onClick={() => setStars(n)}><Star className={cx("h-7 w-7", n <= stars ? "fill-coral text-coral" : "text-line")} /></button>)}</div>
                    </Field>
                    <Field label="Comentário (opcional)"><Input value={rc} onChange={(e) => setRc(e.target.value)} placeholder="Ex.: Entendeu o briefing de primeira" /></Field>
                  </div>
                )}
                {mode === "ajustes" && <Field label="O que precisa mudar" className="mt-4"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Além dos comentários no vídeo, algo geral?" /></Field>}
                {mode && <Button variant={mode === "aprovar" ? "primary" : "coral"} className="mt-4 w-full" size="lg" loading={busy === "d"} onClick={decide}>{mode === "aprovar" ? "Aprovar vídeo" : "Enviar pedido de ajuste"}</Button>}
              </>
            )}
          </Card>
          {c.versions.length > 1 && (
            <Card title="Versões anteriores">
              <div className="flex gap-2 overflow-x-auto">{c.versions.map((v: any) => <Link key={v.id} to={`/marca/revisar/${v.id}`} className={cx("w-16 shrink-0 rounded-lg border-2", v.id === c.id ? "border-coral" : "border-transparent")}><VideoThumb thumb={v.thumb} src={v.url} playable={false} /><p className="text-center text-[11px] font-bold">v{v.version}</p></Link>)}</div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Biblioteca ---------------- */
export function Library() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/b/library"));
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [open, setOpen] = useState<any>(null);
  const [newTag, setNewTag] = useState("");
  const { run } = useAction();
  const tags = useMemo(() => [...new Set((data ?? []).flatMap((c: any) => c.tags ?? []))] as string[], [data]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const nowMs = Date.now() + ((window as any).__RK_CLOCK__ ?? 0);
  const list = data.filter((c: any) => (!tag || (c.tags ?? []).includes(tag)) && (!q || `${c.creator} ${c.campaign} ${c.title}`.toLowerCase().includes(q.toLowerCase())));
  const saveTags = async (c: any, t: string[]) => { await run("t", () => api.put(`/api/b/library/${c.id}`, { tags: t })); setOpen({ ...c, tags: t }); reload(); };
  return (
    <div>
      <PageHeader title="Biblioteca" subtitle={`${data.length} vídeo(s) aprovados, prontos para usar dentro do prazo de uso.`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-64"><Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className="pl-9" /></div>
        <div className="flex flex-wrap gap-1.5">{["", ...tags].map((t) => <button key={t || "all"} onClick={() => setTag(t)} className={cx("rounded-full px-3 py-1.5 text-[13px] font-semibold", tag === t ? "bg-ink text-white" : "bg-panel text-ink-2 ring-1 ring-line")}>{t || "Todos"}</button>)}</div>
      </div>
      {list.length === 0 ? <Card><Empty icon={<LibIcon className="h-6 w-6" />} title="Nenhum vídeo aqui" /></Card> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((c: any) => {
            const days = c.usage_end ? Math.ceil((new Date(c.usage_end).getTime() - nowMs) / 86400000) : null;
            return (
              <button key={c.id} onClick={() => setOpen(c)} className="text-left">
                <VideoThumb thumb={c.thumb} src={c.url}>
                  {days !== null && days <= 30 && <span className={cx("absolute top-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-bold text-white", days < 0 ? "bg-bad" : "bg-warn")}>{days < 0 ? "Uso vencido" : `Uso vence em ${days}d`}</span>}
                  {c.views > 0 && <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white"><Eye className="h-3 w-3" />{compact(c.views)}</span>}
                </VideoThumb>
                <p className="mt-1.5 truncate text-sm font-bold">{c.creator}</p>
                <p className="truncate text-xs text-ink-3">{c.campaign}</p>
              </button>
            );
          })}
        </div>
      )}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.creator ?? ""} wide>
        {open && (
          <div className="grid gap-5 sm:grid-cols-[240px_1fr]">
            <div className="overflow-hidden rounded-2xl bg-night">{open.url && !open.url.startsWith("data:image") ? <video src={open.url} poster={open.thumb} controls playsInline className="aspect-[9/16] w-full object-contain" /> : <VideoThumb thumb={open.thumb} playable={false} />}</div>
            <div className="space-y-3 text-sm">
              <p><span className="text-ink-3">Campanha:</span> <b>{open.campaign}</b></p>
              <p><span className="text-ink-3">Aprovado em:</span> <b>{date(open.decided_at)}</b></p>
              <p><span className="text-ink-3">Uso:</span> <b>{USAGE[open.usage_type]}</b> até <b>{date(open.usage_end)}</b></p>
              {open.views > 0 && <p><span className="text-ink-3">Desempenho:</span> <b>{num(open.views)}</b> visualizações · <b>{num(open.likes)}</b> curtidas</p>}
              <div>
                <p className="mb-1.5 text-ink-3">Etiquetas</p>
                <div className="flex flex-wrap gap-1.5">
                  {(open.tags ?? []).map((t: string) => <button key={t} onClick={() => saveTags(open, open.tags.filter((x: string) => x !== t))}><Badge tone="purple">{t} ×</Badge></button>)}
                  <form onSubmit={(e) => { e.preventDefault(); if (newTag.trim()) { saveTags(open, [...new Set([...(open.tags ?? []), newTag.trim()])]); setNewTag(""); } }}><Input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="+ etiqueta" className="!w-32 !py-1 text-[13px]" /></form>
                </div>
              </div>
              {open.url && <a href={open.url} download={open.filename ?? `${open.creator}.mp4`} className="inline-flex"><Button><Download className="h-4 w-4" /> Baixar vídeo</Button></a>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- Vitrine de creators ---------------- */
export function Showcase() {
  const nav = useNavigate();
  const { data, error, loading, reload, setData } = useApi(() => api.get("/api/b/creators"));
  const [q, setQ] = useState("");
  const [niche, setNiche] = useState("");
  const [onlyFav, setOnlyFav] = useState(false);
  const toast = useToast();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const list = data.filter((c: any) => (!onlyFav || c.favorite) && (!niche || (c.niches ?? []).includes(niche)) && (!q || `${c.name} ${c.city} ${c.bio ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const fav = async (c: any) => {
    const r = await api.post(`/api/b/favorites/${c.id}`);
    setData(data.map((x: any) => (x.id === c.id ? { ...x, favorite: r.favorite } : x)));
    toast.ok(r.favorite ? `${c.name} nos favoritos` : "Removido dos favoritos");
  };
  return (
    <div>
      <PageHeader title="Creators" subtitle="Conheça a rede da agência. Favorite quem você gostou e sugira nos pedidos." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64"><Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou cidade" className="pl-9" /></div>
        <Select value={niche} onChange={(e) => setNiche(e.target.value)} className="!w-auto"><option value="">Todos os nichos</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</Select>
        <button onClick={() => setOnlyFav(!onlyFav)} className={cx("flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold", onlyFav ? "bg-coral text-white" : "bg-panel text-ink-2 ring-1 ring-line")}><Heart className="h-4 w-4" /> Favoritos</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((c: any) => (
          <div key={c.id} className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="grid grid-cols-3 gap-0.5 bg-line">
              {[0, 1, 2].map((i) => <div key={i} className="aspect-[3/4] bg-soft">{c.portfolio[i] && <img src={c.portfolio[i].thumb} alt="" className="h-full w-full object-cover" loading="lazy" />}</div>)}
            </div>
            <div className="p-4">
              <div className="flex items-start gap-3">
                <Avatar name={c.name} color={c.color} size={42} />
                <div className="min-w-0 flex-1">
                  <button onClick={() => nav(`/marca/creators/${c.slug}`)} className="text-left font-bold hover:text-brand">{c.name}</button>
                  <p className="flex items-center gap-1 text-xs text-ink-3"><MapPin className="h-3 w-3" />{c.city}/{c.uf} · {c.level}</p>
                </div>
                <button aria-label="Favoritar" onClick={() => fav(c)} className="rounded-full p-1.5 hover:bg-soft"><Heart className={cx("h-5 w-5", c.favorite ? "fill-coral text-coral" : "text-ink-3")} /></button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">{(c.niches ?? []).map((n: string) => <Badge key={n}>{n}</Badge>)}</div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div><p className="text-[15px] font-extrabold">{compact(Math.max(c.ig_followers, c.tt_followers))}</p><p className="text-ink-3">seguidores</p></div>
                <div><p className="text-[15px] font-extrabold">{c.videos}</p><p className="text-ink-3">vídeos</p></div>
                <div><p className="text-[15px] font-extrabold">{c.rating ? `★ ${c.rating}` : "—"}</p><p className="text-ink-3">nota</p></div>
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => nav(`/marca/creators/${c.slug}`)}>Ver perfil</Button>
                <Button size="sm" className="flex-1" onClick={() => nav(`/marca/pedidos/novo?creator=${c.id}`)}>Pedir com {c.name.split(" ")[0]}</Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShowcaseCreator() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { data } = useApi(() => api.get(`/api/b/creators/${slug}`), [slug]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/marca/creators" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Creators</Link>
        {data && <Button onClick={() => nav(`/marca/pedidos/novo?creator=${data.id}`)}>Pedir conteúdo com {data.name.split(" ")[0]}</Button>}
      </div>
      <MediaKit embedded slug={slug} />
    </div>
  );
}

/* ---------------- Resultados ---------------- */
export function BrandResults() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/b/results"));
  const [tab, setTab] = useState("creators");
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const t = data.totals;
  return (
    <div>
      <PageHeader title="Resultados" subtitle="Alcance dos vídeos e vendas com os cupons dos creators." />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Vídeos aprovados" value={num(t.videos)} icon={<Clapperboard className="h-4.5 w-4.5" />} />
        <Stat label="Visualizações" value={compact(t.views)} hint={`≈ ${brl(t.media)} em mídia`} icon={<Eye className="h-4.5 w-4.5" />} tone="brand" />
        <Stat label="Cliques nos links" value={num(t.clicks)} icon={<TrendingUp className="h-4.5 w-4.5" />} />
        <div className="rounded-2xl bg-night p-4 text-white"><p className="text-[13px] font-semibold text-white/60">Vendas com cupom</p><p className="mt-1 text-2xl font-extrabold text-coral">{brl(t.revenue)}</p><p className="text-xs text-white/50">{num(t.orders)} pedidos</p></div>
      </div>
      <Card title="Vendas por mês" className="mb-5"><Bars data={data.months.map((m: any) => ({ label: m.label, value: m.revenue }))} format={(v) => compact(v)} color="var(--color-coral)" /></Card>
      <Tabs className="mb-3" value={tab} onChange={setTab} tabs={[{ key: "creators", label: "Por creator" }, { key: "cupons", label: "Cupons" }]} />
      <Card pad={false}>
        {tab === "creators" ? (
          <Table head={["Creator", "Vídeos", "Visualizações", "Cliques", "Pedidos", "Vendas"]} empty={data.creators.length === 0 ? "Sem dados ainda." : undefined}>
            {data.creators.map((c: any) => (
              <tr key={c.id}>
                <td className={td}><div className="flex items-center gap-2 font-bold whitespace-nowrap"><Avatar name={c.name} color={c.color} size={28} />{c.name}</div></td>
                <td className={td}>{c.videos}</td><td className={td}>{compact(c.views)}</td><td className={td}>{num(c.clicks)}</td><td className={td}>{num(c.orders)}</td>
                <td className={td + " font-bold whitespace-nowrap"}>{brl(c.revenue)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Table head={["Cupom", "Creator", "Cliques", "Pedidos", "Vendas"]}>
            {data.coupons.map((c: any) => <tr key={c.code}><td className={td + " font-mono font-bold"}>{c.code}</td><td className={td}>{c.creator}</td><td className={td}>{c.clicks}</td><td className={td}>{c.orders}</td><td className={td + " font-bold"}>{brl(c.revenue)}</td></tr>)}
          </Table>
        )}
      </Card>
    </div>
  );
}
