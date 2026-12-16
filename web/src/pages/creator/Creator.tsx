import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, ChevronRight, Circle, Copy as CopyIcon, ExternalLink, FileSignature, Gift, Link2, MapPin, MessageCircle, Package, Share2, Sparkles, Target, Trash2, Trophy, Truck, Upload, Users, Wallet } from "lucide-react";
import { api, brl, compact, date, dateTime, until } from "../../api";
import { addressText, EARN, EARN_STATUS, NICHES, PAYOUT, StatusBadge, UFS, Uploader, USAGE, VideoThumb } from "../../components/domain";
import { VideoReview } from "../../components/VideoReview";
import { Avatar, Badge, Button, Card, Chips, cx, Empty, ErrorBox, Field, Input, Loading, Modal, Progress, Select, Tabs, Textarea, useAction, useApi, useConfirm, useToast } from "../../components/ui";
import { useSession } from "../../session";

const STEPS = ["aceito", "produto_enviado", "gravando", "revisao_interna", "revisao_marca", "aprovado"];
const STEP_LABEL: Record<string, string> = { convidado: "Convite", aceito: "Aceito", produto_enviado: "Produto a caminho", gravando: "Gravando", revisao_interna: "Em revisão", revisao_marca: "Com a marca", ajustes: "Ajustar", aprovado: "Aprovado" };

function copy(text: string, toast: ReturnType<typeof useToast>) {
  navigator.clipboard?.writeText(text).then(() => toast.ok("Copiado"), () => toast.error("Não deu para copiar. Selecione e copie o texto.")) ?? toast.error("Não deu para copiar.");
}

function JobCard({ j }: { j: any }) {
  return (
    <Link to={`/app/oportunidades/${j.campaign_id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-3.5 active:scale-[0.99]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold text-white" style={{ background: j.brand_color }}>{j.brand[0]}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{j.title}</p>
        <p className={cx("truncate text-[13px]", j.stage === "ajustes" ? "font-semibold text-coral" : "text-ink-3")}>{j.next_step}</p>
      </div>
      <div className="text-right">
        {j.pay ? <p className="text-sm font-extrabold text-ok">{brl(j.pay)}</p> : null}
        {j.due_at && !["aprovado", "convidado"].includes(j.stage) && <p className="text-[11px] text-ink-3">{until(j.due_at)}</p>}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />
    </Link>
  );
}

/* ---------------- Início ---------------- */
export function CreatorHome() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/home"));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const c = data.creator;
  if (c.status === "pendente") {
    return (
      <div className="py-6 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-coral/12 text-coral"><Sparkles className="h-8 w-8" /></span>
        <h1 className="mt-4 text-2xl font-extrabold">Cadastro em análise</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-2">A agência vai olhar seu perfil e te avisa aqui e no WhatsApp. Enquanto isso, deixe o perfil completo: isso ajuda a ser aprovado mais rápido.</p>
        <Checklist items={data.checklist} />
      </div>
    );
  }
  const done = data.checklist.filter((i: any) => i.done).length;
  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-[#2d1b75] p-5 text-white">
        <p className="text-sm text-white/70">Disponível para saque</p>
        <p className="text-[34px] leading-tight font-extrabold">{brl(data.balance.disponivel)}</p>
        <p className="text-[13px] text-white/70">+ {brl(data.balance.a_liberar)} a liberar</p>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/10 p-3">
          <Trophy className="h-5 w-5 text-coral" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{data.level.name} · {c.points} pontos</p>
            <Progress value={data.level.progress} color="#ff6b4a" className="mt-1 bg-white/20" />
          </div>
          <Link to="/app/missoes" className="text-xs font-bold text-white/80">{data.level.next ? `faltam ${data.level.toNext}` : "máximo"}</Link>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/app/ganhos"><Button variant="coral" className="w-full"><Wallet className="h-4 w-4" /> Ganhos</Button></Link>
          <Link to="/app/links"><Button className="w-full !bg-white/15 hover:!bg-white/25"><Link2 className="h-4 w-4" /> Meus cupons</Button></Link>
        </div>
      </div>
      {data.contract_pending && (
        <Link to="/app/perfil?aba=contrato" className="flex items-center gap-3 rounded-2xl border border-coral/30 bg-coral/8 p-4"><FileSignature className="h-6 w-6 text-coral" /><div className="flex-1"><p className="font-bold">Contrato para assinar</p><p className="text-[13px] text-ink-2">Leia e assine pelo app.</p></div><ChevronRight className="h-5 w-5 text-coral" /></Link>
      )}
      {c.wa_status !== "na_comunidade" && data.community_link && (
        <a href={data.community_link} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-[#25d366] p-4 text-white"><Users className="h-6 w-6" /><div className="flex-1"><p className="font-bold">Entre na comunidade no WhatsApp</p><p className="text-[13px] text-white/85">Campanhas novas, lives e avisos saem primeiro lá.</p></div><ExternalLink className="h-5 w-5" /></a>
      )}
      {data.invites.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-[17px] font-extrabold">Convites <Badge tone="coral">{data.invites.length}</Badge></h2>
          <div className="space-y-2">{data.invites.map((j: any) => <JobCard key={j.id} j={j} />)}</div>
        </section>
      )}
      <section>
        <h2 className="mb-2 text-[17px] font-extrabold">Em andamento</h2>
        {data.active.length === 0 ? <Card><p className="text-center text-sm text-ink-3">Nenhuma campanha em andamento. Os convites chegam aqui e no seu WhatsApp.</p></Card> : <div className="space-y-2">{data.active.map((j: any) => <JobCard key={j.id} j={j} />)}</div>}
      </section>
      {data.lives.length > 0 && (
        <section>
          <h2 className="mb-2 text-[17px] font-extrabold">Suas próximas lives</h2>
          {data.lives.map((l: any) => <Link key={l.id} to="/app/lives" className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-panel p-3"><CalendarClock className="h-5 w-5 text-brand" /><div className="flex-1"><p className="text-sm font-bold">{l.brand} · {l.title}</p><p className="text-xs text-ink-3">{dateTime(l.starts_at)}</p></div></Link>)}
        </section>
      )}
      {done < data.checklist.length && (
        <section>
          <h2 className="mb-2 text-[17px] font-extrabold">Complete seu perfil <span className="text-sm font-semibold text-ink-3">{done}/{data.checklist.length}</span></h2>
          <Checklist items={data.checklist} />
        </section>
      )}
    </div>
  );
}

function Checklist({ items }: { items: any[] }) {
  return (
    <div className="mt-3 space-y-1.5 text-left">
      {items.map((i) => (
        <Link key={i.key} to={i.key === "portfolio" ? "/app/perfil?aba=portfolio" : i.key === "pix" ? "/app/perfil?aba=pagamento" : i.key === "endereco" ? "/app/perfil?aba=pagamento" : "/app/perfil"} className="flex items-center gap-3 rounded-xl border border-line bg-panel px-3.5 py-3">
          {i.done ? <CheckCircle2 className="h-5 w-5 text-ok" /> : <Circle className="h-5 w-5 text-ink-3" />}
          <span className={cx("flex-1 text-sm font-semibold", i.done && "text-ink-3 line-through")}>{i.label}</span>
          {!i.done && <ChevronRight className="h-4 w-4 text-ink-3" />}
        </Link>
      ))}
    </div>
  );
}

/* ---------------- Campanhas ---------------- */
export function Opportunities() {
  const [tab, setTab] = useState("convites");
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/opportunities"));
  useEffect(() => { if (data && !data.invites.length && tab === "convites") setTab("andamento"); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const list = tab === "convites" ? data.invites : tab === "andamento" ? data.active : data.done;
  return (
    <div>
      <h1 className="mb-3 text-2xl font-extrabold">Campanhas</h1>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "convites", label: "Convites", count: data.invites.length }, { key: "andamento", label: "Andamento", count: data.active.length }, { key: "feitas", label: "Feitas" }]} />
      {list.length === 0 ? <Empty icon={<Sparkles className="h-6 w-6" />} title={tab === "convites" ? "Sem convites agora" : "Nada aqui ainda"}>{tab === "convites" ? "Quando uma marca combinar com o seu perfil, o convite chega aqui e no WhatsApp." : ""}</Empty> : <div className="space-y-2">{list.map((j: any) => <JobCard key={j.id} j={j} />)}</div>}
    </div>
  );
}

export function Opportunity() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { me } = useSession();
  const { data: d, error, loading, reload } = useApi(() => api.get(`/api/c/campaigns/${id}`), [id]);
  const { busy, run } = useAction();
  const [accepting, setAccepting] = useState(false);
  const [terms, setTerms] = useState(false);
  const [addr, setAddr] = useState<any>(null);
  const [upload, setUpload] = useState<any>(null);
  const [caption, setCaption] = useState("");
  const [postUrl, setPostUrl] = useState("");
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const k = d.campaign;
  const a = d.assignment;
  const ct = d.content;
  const canSend = ["gravando", "ajustes"].includes(a.stage) && !(ct && ["revisao_interna", "revisao_marca"].includes(ct.status));
  const stepIdx = STEPS.indexOf(a.stage === "ajustes" ? "gravando" : a.stage);
  const send = async () => {
    const r = await run("send", () => api.post(`/api/c/campaigns/${id}/content`, { ...upload, caption, post_url: postUrl || null }), "Enviado! A agência vai revisar e te avisa.");
    if (r) { setUpload(null); setCaption(""); setPostUrl(""); reload(); }
  };
  const suggestedCaption = `${k.brand_instagram ? `${k.brand_instagram} ` : ""}${d.coupon ? `Use meu cupom ${d.coupon.code} 💜` : ""} #publi`;
  return (
    <div className="space-y-4">
      <button onClick={() => nav(-1)} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-3"><ArrowLeft className="h-4 w-4" /> Voltar</button>
      <div className="rounded-3xl p-5 text-white" style={{ background: `linear-gradient(135deg, ${k.brand_color}, #1b1130)` }}>
        <p className="text-sm font-semibold text-white/80">{k.brand}</p>
        <h1 className="text-[24px] leading-tight font-extrabold">{k.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
          {k.pay ? <span className="rounded-full bg-white/15 px-3 py-1 font-bold">Cachê {brl(k.pay)}</span> : null}
          <span className="rounded-full bg-white/15 px-3 py-1 font-bold">+ {k.commission_pct}% por venda</span>
          <span className="rounded-full bg-white/15 px-3 py-1 font-bold">+{k.points} pts</span>
          {k.ships_product ? <span className="rounded-full bg-white/15 px-3 py-1 font-bold">Recebe o produto</span> : null}
        </div>
      </div>
      {a.stage !== "convidado" && a.stage !== "recusou" && (
        <Card>
          <div className="flex items-center gap-1">
            {STEPS.filter((s) => k.ships_product || s !== "produto_enviado").map((s, i, arr) => {
              const idx = STEPS.indexOf(s);
              return <div key={s} title={i === arr.length - 1 ? "Aprovado" : STEP_LABEL[s]} className={cx("h-1.5 min-w-0 flex-1 rounded-full", idx <= stepIdx ? "bg-ok" : "bg-line")} />;
            })}
          </div>
          <p className="mt-2.5 text-center text-[11px] font-bold tracking-wide text-ink-3 uppercase">{STEP_LABEL[a.stage]}</p>
          <p className={cx("text-center text-[15px] font-bold", a.stage === "ajustes" && "text-coral")}>{a.next_step}</p>
          {a.due_at && a.stage !== "aprovado" && <p className="text-center text-xs text-ink-3">Entrega {date(a.due_at)} · {until(a.due_at)}</p>}
          {a.stage === "produto_enviado" && (
            <div className="mt-3 rounded-xl bg-soft p-3 text-sm">
              <p className="flex items-center gap-2 font-semibold"><Truck className="h-4 w-4" /> Rastreio: {a.tracking || "não informado"}</p>
              <Button className="mt-2 w-full" loading={busy === "rec"} onClick={async () => { await run("rec", () => api.post(`/api/c/campaigns/${id}/received`), "Boa! Agora é gravar."); reload(); }}><Package className="h-4 w-4" /> Recebi o produto</Button>
            </div>
          )}
          {a.stage === "aceito" && k.ships_product ? <p className="mt-2 text-center text-[13px] text-ink-3">A agência vai enviar o produto para: {addressText(d.address)}</p> : null}
        </Card>
      )}
      {ct && (
        <Card pad={false} title={<span className="px-1">Seu conteúdo · v{ct.version}</span>} action={<StatusBadge map={{ revisao_interna: { label: "Em revisão", tone: "yellow" }, revisao_marca: { label: "Com a marca", tone: "blue" }, ajustes: { label: "Ajustar", tone: "coral" }, aprovado: { label: "Aprovado", tone: "green" }, recusado: { label: "Recusado", tone: "red" }, substituido: { label: "Antigo", tone: "gray" } }} value={ct.status} />}>
          {ct.status === "ajustes" && (ct.brand_note || ct.team_note) && <p className="mx-4 mb-2 rounded-xl bg-coral/10 p-3 text-sm"><b>O que ajustar:</b> {ct.brand_note || ct.team_note}</p>}
          <VideoReview compact content={ct} comments={ct.comments} onComment={async (text, at) => { await run("cm", () => api.post(`/api/c/contents/${ct.id}/comments`, { text, at_seconds: at })); reload(); }} />
        </Card>
      )}
      {canSend && a.stage !== "convidado" && (
        <Card title={ct?.status === "ajustes" ? "Enviar nova versão" : "Enviar conteúdo"}>
          {!upload ? (
            <div className="space-y-3">
              <div className="rounded-2xl border-2 border-dashed border-line p-5 text-center">
                <Upload className="mx-auto h-7 w-7 text-brand" />
                <p className="mt-2 text-sm font-semibold">Vídeo vertical, de {k.deliverables?.[0]?.min_seconds ?? 15} a {k.deliverables?.[0]?.max_seconds ?? 60} segundos</p>
                <div className="mt-3 flex justify-center"><Uploader onDone={(r) => { setUpload(r); setCaption((c) => c || suggestedCaption); }} /></div>
              </div>
              <p className="text-center text-xs text-ink-3">Já postou? Cole o link do post abaixo e envie.</p>
              <Input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://instagram.com/reel/..." />
              {postUrl && <Button className="w-full" loading={busy === "send"} onClick={send}>Enviar link</Button>}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-3">
                <VideoThumb thumb={upload.thumb} src={upload.url} className="w-24 shrink-0" playable={false} />
                <div className="min-w-0 text-sm">
                  <p className="truncate font-bold">{upload.filename}</p>
                  <p className="text-ink-3">{upload.duration ? `${Math.round(upload.duration)}s` : ""} {upload.width ? `· ${upload.width}×${upload.height}` : ""}</p>
                  <button className="mt-1 text-xs font-semibold text-bad" onClick={() => setUpload(null)}>Trocar vídeo</button>
                </div>
              </div>
              <Field label="Legenda do post" hint={`Marque ${k.brand_instagram ?? k.brand}${d.coupon ? ` e use o cupom ${d.coupon.code}` : ""}. A agência confere antes.`}><Textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} /></Field>
              <Field label="Link do post (se já postou)"><Input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} /></Field>
              <Button className="w-full" size="lg" loading={busy === "send"} onClick={send}>Enviar para revisão</Button>
            </div>
          )}
        </Card>
      )}
      {d.coupon && a.stage !== "convidado" && (
        <Card title="Seu cupom e link">
          <div className="flex items-center gap-2">
            <span className="flex-1 rounded-xl bg-soft px-4 py-3 text-center font-mono text-xl font-extrabold tracking-wider">{d.coupon.code}</span>
            <Button variant="outline" aria-label="Copiar cupom" onClick={() => copy(d.coupon.code, toast)}><CopyIcon className="h-4 w-4" /></Button>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-line px-3 py-2"><span className="min-w-0 flex-1 truncate text-sm text-ink-2">{d.coupon.link}</span><button className="text-sm font-bold text-brand" onClick={() => copy(d.coupon.link, toast)}>Copiar</button></div>
        </Card>
      )}
      <Card title="Briefing">
        <p className="text-[15px] whitespace-pre-line text-ink-2">{k.briefing}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {(k.deliverables ?? []).map((x: any, i: number) => <div key={i} className="col-span-2"><dt className="text-ink-3">Entrega</dt><dd className="font-semibold">{x.qtd}× {x.tipo} · {x.rede} · {x.min_seconds}–{x.max_seconds}s</dd></div>)}
          <div><dt className="text-ink-3">Prazo</dt><dd className="font-semibold">{date(a.due_at ?? k.deadline)}</dd></div>
          <div><dt className="text-ink-3">Uso da marca</dt><dd className="font-semibold">{USAGE[k.usage_type]} · {k.usage_months} meses</dd></div>
          {k.product && <div className="col-span-2"><dt className="text-ink-3">Produto</dt><dd className="font-semibold">{k.product}</dd></div>}
        </dl>
        {(k.refs ?? []).length > 0 && <div className="mt-3 space-y-1">{k.refs.map((r: string) => <a key={r} href={r} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm font-semibold break-all text-brand">{r} <ExternalLink className="h-3 w-3 shrink-0" /></a>)}</div>}
      </Card>
      {a.stage === "convidado" && (
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 grid grid-cols-[1fr_2fr] gap-2 rounded-2xl bg-panel/95 p-2 shadow-lg ring-1 ring-line backdrop-blur">
          <Button variant="ghost" onClick={async () => { if (await confirm("Recusar este convite? Ele some da sua lista.", "Recusar", true)) { await run("no", () => api.post(`/api/c/campaigns/${id}/decline`), "Convite recusado"); nav("/app/oportunidades"); } }}>Recusar</Button>
          <Button variant="coral" size="lg" onClick={() => { setAddr(d.address ?? { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: me?.creator?.city ?? "", uf: me?.creator?.uf ?? "SP" }); setAccepting(true); }}>Quero participar <ArrowRight className="h-4 w-4" /></Button>
        </div>
      )}
      <Modal open={accepting} onClose={() => setAccepting(false)} title="Confirmar participação" footer={<Button variant="coral" className="w-full" size="lg" disabled={!terms} loading={busy === "ok"} onClick={async () => { const r = await run("ok", () => api.post(`/api/c/campaigns/${id}/accept`, { accept_terms: true, address: k.ships_product ? addr : undefined }), "Você está dentro! 🎉"); if (r !== undefined) { setAccepting(false); reload(); } }}>Confirmar</Button>}>
        <div className="space-y-4">
          {k.ships_product ? (
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold"><MapPin className="h-4 w-4 text-brand" /> Onde entregar o produto</p>
              {addr && <AddressForm value={addr} onChange={setAddr} />}
            </div>
          ) : null}
          <div className="rounded-xl bg-soft p-3 text-[13px] text-ink-2">{d.terms}</div>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--color-coral)]" /> Li o briefing e as regras e topo participar.</label>
        </div>
      </Modal>
    </div>
  );
}

function AddressForm({ value, onChange }: { value: any; onChange: (v: any) => void }) {
  const set = (k: string, v: string) => onChange({ ...value, [k]: v });
  const lookup = async (cep: string) => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8 || (window as any).__RK_PROTOTYPE__) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${digits}/json/`).then((x) => x.json());
      if (!r.erro) onChange({ ...value, cep, rua: r.logradouro, bairro: r.bairro, cidade: r.localidade, uf: r.uf });
    } catch { /* sem internet: preenche à mão */ }
  };
  return (
    <div className="grid grid-cols-6 gap-2">
      <Field label="CEP" className="col-span-3"><Input inputMode="numeric" value={value.cep} onChange={(e) => set("cep", e.target.value)} onBlur={(e) => lookup(e.target.value)} /></Field>
      <Field label="Número" className="col-span-3"><Input value={value.numero} onChange={(e) => set("numero", e.target.value)} /></Field>
      <Field label="Rua" className="col-span-6"><Input value={value.rua} onChange={(e) => set("rua", e.target.value)} /></Field>
      <Field label="Complemento" className="col-span-3"><Input value={value.complemento ?? ""} onChange={(e) => set("complemento", e.target.value)} /></Field>
      <Field label="Bairro" className="col-span-3"><Input value={value.bairro ?? ""} onChange={(e) => set("bairro", e.target.value)} /></Field>
      <Field label="Cidade" className="col-span-4"><Input value={value.cidade} onChange={(e) => set("cidade", e.target.value)} /></Field>
      <Field label="UF" className="col-span-2"><Select value={value.uf} onChange={(e) => set("uf", e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
    </div>
  );
}

/* ---------------- Ganhos ---------------- */
export function Earnings() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("aba") ?? "extrato");
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/earnings"));
  const { busy, run } = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const b = data.balance;
  const canRequest = b.disponivel >= data.min_payout && data.pix;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Ganhos</h1>
      <div className="rounded-3xl bg-night p-5 text-white">
        <p className="text-sm text-white/60">Disponível</p>
        <p className="text-[34px] leading-tight font-extrabold text-coral">{brl(b.disponivel)}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
          <div className="rounded-xl bg-white/8 py-2"><p className="font-bold">{brl(b.a_liberar)}</p><p className="text-white/55">a liberar</p></div>
          <div className="rounded-xl bg-white/8 py-2"><p className="font-bold">{brl(b.em_pagamento)}</p><p className="text-white/55">em pagamento</p></div>
          <div className="rounded-xl bg-white/8 py-2"><p className="font-bold">{brl(b.pago)}</p><p className="text-white/55">já recebido</p></div>
        </div>
        <Button variant="coral" className="mt-4 w-full" size="lg" disabled={!canRequest} loading={busy === "req"} onClick={async () => { if (await confirm(`Pedir ${brl(b.disponivel)} via PIX para ${data.pix}?`, "Pedir pagamento")) { const r = await run("req", () => api.post("/api/c/payouts"), "Pedido enviado. A agência paga via PIX."); if (r) reload(); } }}>Pedir pagamento</Button>
        <p className="mt-2 text-center text-xs text-white/55">{!data.pix ? <Link to="/app/perfil?aba=pagamento" className="font-bold text-coral underline">Cadastre sua chave PIX</Link> : b.disponivel < data.min_payout ? `Mínimo de ${brl(data.min_payout)} para pedir. Ou espere o fechamento do mês.` : `PIX: ${data.pix}`}</p>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "extrato", label: "Extrato" }, { key: "vendas", label: "Vendas" }, { key: "pagamentos", label: "Pagamentos" }, { key: "indique", label: "Indique" }]} />
      {tab === "extrato" && (
        data.earnings.length === 0 ? <Empty icon={<Wallet className="h-6 w-6" />} title="Nada ainda">Cachês e comissões aparecem aqui.</Empty> : (
          <div className="divide-y divide-line rounded-2xl border border-line bg-panel">
            {data.earnings.map((e: any) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{e.description}</p><p className="text-xs text-ink-3">{EARN[e.kind]} · {date(e.created_at)}{e.status === "a_liberar" && e.release_at ? ` · libera ${date(e.release_at)}` : ""}</p></div>
                <div className="text-right"><p className="font-extrabold text-ok">+{brl(e.amount)}</p><StatusBadge map={EARN_STATUS} value={e.status} /></div>
              </div>
            ))}
          </div>
        )
      )}
      {tab === "vendas" && (
        data.sales.length === 0 ? <Empty icon={<Sparkles className="h-6 w-6" />} title="Nenhuma venda ainda">Divulgue seu cupom: cada venda vira comissão.</Empty> : (
          <div className="divide-y divide-line rounded-2xl border border-line bg-panel">
            {data.sales.map((s: any) => (
              <div key={`${s.brand}${s.order_id}`} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{s.brand} · {s.code ?? "link"}</p><p className="text-xs text-ink-3">{date(s.ordered_at)} · pedido #{s.order_id}</p></div>
                <div className="text-right"><p className={cx("font-bold", s.status === "cancelado" && "text-ink-3 line-through")}>{brl(s.amount)}</p>{s.status === "cancelado" && <Badge tone="red">Cancelado</Badge>}</div>
              </div>
            ))}
          </div>
        )
      )}
      {tab === "pagamentos" && (
        data.payouts.length === 0 ? <Empty icon={<Wallet className="h-6 w-6" />} title="Nenhum pagamento ainda" /> : (
          <div className="divide-y divide-line rounded-2xl border border-line bg-panel">
            {data.payouts.map((p: any) => (
              <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{p.origin === "creator" ? "Pedido seu" : "Fechamento do mês"}</p><p className="text-xs text-ink-3">{date(p.created_at)}{p.paid_at ? ` · pago ${date(p.paid_at)}` : ""}</p>{p.status === "recusado" && p.note && <p className="text-xs text-bad">{p.note}</p>}</div>
                <div className="text-right"><p className="font-extrabold">{brl(p.amount)}</p><StatusBadge map={PAYOUT} value={p.status} /></div>
              </div>
            ))}
          </div>
        )
      )}
      {tab === "indique" && (
        <div className="space-y-3">
          <Card>
            <p className="text-[15px] font-bold">Indique creators e ganhe {data.referral.pct}% das vendas deles</p>
            <p className="mt-1 text-sm text-ink-2">Quem entrar pelo seu link fica ligado a você. Você ganha {data.referral.pct}% de tudo que eles venderem com cupom, sem tirar nada deles.</p>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-soft px-3 py-2.5"><span className="min-w-0 flex-1 truncate text-sm font-semibold">{data.referral.link}</span><button className="text-sm font-bold text-brand" onClick={() => copy(data.referral.link, toast)}>Copiar</button></div>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Vem ser creator comigo! Cadastre-se aqui: ${data.referral.link}`)}`} target="_blank" rel="noreferrer"><Button className="mt-2 w-full !bg-[#25d366]"><Share2 className="h-4 w-4" /> Mandar no WhatsApp</Button></a>
          </Card>
          <Card title={`Suas indicações (${data.referral.people.length})`}>
            {data.referral.people.length === 0 ? <p className="text-sm text-ink-3">Ninguém ainda.</p> : data.referral.people.map((p: any) => <div key={p.name + p.created_at} className="flex items-center justify-between py-1.5 text-sm"><span className="font-semibold">{p.name}</span><Badge tone={p.status === "ativo" ? "green" : "yellow"}>{p.status === "ativo" ? "Ativo" : "Em análise"}</Badge></div>)}
          </Card>
        </div>
      )}
    </div>
  );
}

/* ---------------- Cupons e links ---------------- */
export function Links() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/links"));
  const toast = useToast();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-extrabold">Cupons e links</h1><p className="text-sm text-ink-3">Cada venda com o seu cupom ou pelo seu link vira comissão.</p></div>
      {data.length === 0 ? <Empty icon={<Link2 className="h-6 w-6" />} title="Nenhum cupom ainda">Ao aceitar a primeira campanha de uma marca, você ganha um cupom dela.</Empty> : data.map((c: any) => (
        <Card key={c.id}>
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-extrabold text-white" style={{ background: c.brand_color }}>{c.brand[0]}</span>
            <div className="flex-1"><p className="font-bold">{c.brand}</p><p className="text-xs text-ink-3">Comissão {c.pct}% por venda</p></div>
          </div>
          <div className="flex items-center gap-2"><span className="flex-1 rounded-xl bg-soft px-4 py-3 text-center font-mono text-xl font-extrabold tracking-wider">{c.code}</span><Button variant="outline" aria-label="Copiar cupom" onClick={() => copy(c.code, toast)}><CopyIcon className="h-4 w-4" /></Button></div>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-line px-3 py-2"><span className="min-w-0 flex-1 truncate text-sm text-ink-2">{c.link}</span><button className="text-sm font-bold text-brand" onClick={() => copy(c.link, toast)}>Copiar</button></div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-soft py-2"><p className="font-extrabold">{c.clicks}</p><p className="text-[11px] text-ink-3">cliques</p></div>
            <div className="rounded-xl bg-soft py-2"><p className="font-extrabold">{c.orders}</p><p className="text-[11px] text-ink-3">vendas</p></div>
            <div className="rounded-xl bg-soft py-2"><p className="font-extrabold">{compact(c.revenue)}</p><p className="text-[11px] text-ink-3">vendido R$</p></div>
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ---------------- Missões e recompensas ---------------- */
export function Missions() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/missions"));
  const [tab, setTab] = useState("missoes");
  const [proof, setProof] = useState<any>(null);
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const confirm = useConfirm();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-br from-coral to-[#e0452a] p-5 text-white">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold text-white/85">Seu nível</p>{data.position && <p className="text-sm font-bold">{data.position}º no ranking</p>}</div>
        <p className="text-[30px] font-extrabold">{data.level.name}</p>
        <p className="text-sm text-white/85">{data.points} pontos{data.level.next ? ` · faltam ${data.level.toNext} para ${data.level.next}` : ""}</p>
        <Progress value={data.level.progress} color="#fff" className="mt-2 bg-white/25" />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "missoes", label: "Missões" }, { key: "recompensas", label: "Recompensas" }, { key: "ranking", label: "Ranking" }]} />
      {tab === "missoes" && (
        <div className="space-y-2">
          {data.missions.map((m: any) => (
            <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-3.5">
              <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", m.my_status === "validada" ? "bg-ok/12 text-ok" : "bg-brand/10 text-brand")}>{m.my_status === "validada" ? <Check className="h-5 w-5" /> : <Target className="h-5 w-5" />}</span>
              <div className="min-w-0 flex-1"><p className="text-sm font-bold">{m.title}</p><p className="text-xs text-ink-3">{m.description}</p></div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-brand">+{m.points}</p>
                {m.my_status === "enviada" ? <Badge tone="yellow">Em análise</Badge> : m.my_status === "validada" ? <Badge tone="green">Feita</Badge> : m.kind === "manual" ? <button className="text-xs font-bold text-coral" onClick={() => { setProof(m); setText(""); }}>{m.my_status === "recusada" ? "Reenviar" : "Enviar"}</button> : <span className="text-[11px] text-ink-3">automática</span>}
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === "recompensas" && (
        <div className="space-y-2">
          {data.rewards.map((r: any) => (
            <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-coral/12 text-coral"><Gift className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-bold">{r.title}</p><p className="text-xs text-ink-3">{r.description}</p></div>
              <Button size="sm" variant={data.points >= r.cost ? "coral" : "outline"} disabled={data.points < r.cost} loading={busy === `r${r.id}`} onClick={async () => { if (await confirm(`Trocar ${r.cost} pontos por ${r.title}?`, "Resgatar")) { await run(`r${r.id}`, () => api.post(`/api/c/rewards/${r.id}/redeem`), "Resgate pedido! A agência te avisa."); reload(); } }}>{r.cost} pts</Button>
            </div>
          ))}
          {data.redemptions.length > 0 && <p className="pt-2 text-xs text-ink-3">Seus resgates: {data.redemptions.map((d: any) => `${d.title} (${d.status})`).join(", ")}</p>}
        </div>
      )}
      {tab === "ranking" && (
        <div className="divide-y divide-line rounded-2xl border border-line bg-panel">
          {data.top.map((t: any) => (
            <div key={t.position} className={cx("flex items-center gap-3 px-4 py-2.5", t.me && "bg-coral/8")}>
              <span className="w-6 text-center font-extrabold text-ink-3">{t.position}</span>
              <Avatar name={t.name} color={t.color} size={30} />
              <span className="flex-1 text-sm font-semibold">{t.name}{t.me && " (você)"}</span>
              <span className="text-xs text-ink-3">{t.level}</span>
              <span className="w-14 text-right text-sm font-bold">{t.points}</span>
            </div>
          ))}
        </div>
      )}
      <Modal open={Boolean(proof)} onClose={() => setProof(null)} title={proof?.title ?? ""} footer={<Button className="w-full" loading={Boolean(busy)} onClick={async () => { const ok = await run("p", () => api.post(`/api/c/missions/${proof.id}`, { proof: text }), "Enviado para a agência validar"); if (ok !== undefined) { setProof(null); reload(); } }}>Enviar</Button>}>
        <p className="mb-3 text-sm text-ink-2">{proof?.description}</p>
        <Field label="Comprovação" hint="Cole o link do post/stories ou descreva."><Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}

/* ---------------- Lives ---------------- */
export function CreatorLives() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/lives"));
  const { busy, run } = useAction();
  const confirm = useConfirm();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const upcoming = data.mine.filter((l: any) => l.status === "reservada");
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-extrabold">Lives</h1><p className="text-sm text-ink-3">Reserve um horário, faça a live e receba o cachê.</p></div>
      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-2 text-[17px] font-extrabold">Suas reservas</h2>
          {upcoming.map((l: any) => (
            <div key={l.id} className="mb-2 flex items-center gap-3 rounded-2xl bg-night p-3.5 text-white">
              <CalendarClock className="h-6 w-6 text-coral" />
              <div className="min-w-0 flex-1"><p className="text-sm font-bold">{l.brand} · {l.title}</p><p className="text-xs text-white/60">{dateTime(l.starts_at)} · {l.duration_min} min · {brl(l.fee)}</p></div>
              <button className="text-xs font-bold text-white/70" onClick={async () => { if (await confirm("Cancelar a reserva? Só dá até 24h antes.", "Cancelar reserva", true)) { await run("c", () => api.post(`/api/c/lives/${l.id}/cancel`), "Reserva cancelada"); reload(); } }}>Cancelar</button>
            </div>
          ))}
        </section>
      )}
      <section>
        <h2 className="mb-2 text-[17px] font-extrabold">Horários livres</h2>
        {data.open.length === 0 ? <Empty icon={<CalendarClock className="h-6 w-6" />} title="Sem horários abertos agora" /> : (
          <div className="space-y-2">
            {data.open.map((l: any) => (
              <div key={l.id} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-3.5">
                <div className="w-14 shrink-0 rounded-xl bg-soft py-1.5 text-center"><p className="text-[11px] font-bold text-ink-3 uppercase">{new Date(l.starts_at).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</p><p className="text-lg leading-none font-extrabold">{new Date(l.starts_at).getDate()}</p></div>
                <div className="min-w-0 flex-1"><p className="text-sm font-bold">{l.brand}</p><p className="text-xs text-ink-3">{new Date(l.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {l.duration_min} min</p>{l.rules && <p className="line-clamp-1 text-xs text-ink-3">{l.rules}</p>}</div>
                <div className="text-right"><p className="text-sm font-extrabold text-ok">{brl(l.fee)}</p><Button size="sm" loading={busy === `b${l.id}`} onClick={async () => { await run(`b${l.id}`, () => api.post(`/api/c/lives/${l.id}/book`), "Reservado! Te lembramos antes."); reload(); }}>Reservar</Button></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------------- Perfil ---------------- */
export function Profile() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("aba") ?? "perfil");
  const { logout, refresh } = useSession();
  const { data, error, loading, reload } = useApi(() => api.get("/api/c/profile"));
  const [f, setF] = useState<any>(null);
  const { busy, run } = useAction();
  const confirm = useConfirm();
  useEffect(() => { if (data) setF({ ...data.creator, address: data.creator.address ?? { cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: data.creator.city ?? "", uf: data.creator.uf ?? "SP" } }); }, [data]);
  useEffect(() => { const a = params.get("aba"); if (a) setTab(a); }, [params]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!f) return <Loading />;
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => { const ok = await run("s", () => api.put("/api/c/profile", f), "Perfil salvo"); if (ok !== undefined) { reload(); refresh(); } };
  const pendingContract = data.contracts.find((c: any) => c.status === "enviado");
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar name={f.name} color={f.color} size={56} />
        <div className="min-w-0 flex-1"><h1 className="truncate text-xl font-extrabold">{f.name}</h1><p className="text-sm text-ink-3">{data.level.name} · {f.points} pts</p></div>
        <a href={data.kit_url} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">Media kit <ExternalLink className="h-3.5 w-3.5" /></Button></a>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "perfil", label: "Perfil" }, { key: "portfolio", label: "Portfólio" }, { key: "pagamento", label: "PIX e endereço" }, { key: "contrato", label: "Contrato", count: pendingContract ? 1 : undefined }]} />
      {tab === "perfil" && (
        <Card>
          <div className="grid gap-4">
            <Field label="Bio" hint="Aparece no seu media kit para as marcas."><Textarea rows={3} value={f.bio ?? ""} onChange={(e) => set("bio", e.target.value)} /></Field>
            <Field label="Nichos"><Chips options={NICHES} value={f.niches ?? []} onChange={(v) => set("niches", v)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Instagram"><Input value={f.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} /></Field>
              <Field label="Seguidores"><Input inputMode="numeric" value={f.ig_followers ?? ""} onChange={(e) => set("ig_followers", e.target.value)} /></Field>
              <Field label="TikTok"><Input value={f.tiktok ?? ""} onChange={(e) => set("tiktok", e.target.value)} /></Field>
              <Field label="Seguidores"><Input inputMode="numeric" value={f.tt_followers ?? ""} onChange={(e) => set("tt_followers", e.target.value)} /></Field>
            </div>
            <div className="grid grid-cols-[1fr_90px] gap-3">
              <Field label="Cidade"><Input value={f.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
              <Field label="UF"><Select value={f.uf ?? "SP"} onChange={(e) => set("uf", e.target.value)}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
            </div>
            <Field label="WhatsApp"><Input inputMode="tel" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label="Seu código de indicação" hint="Também é a base dos seus cupons novos."><Input value={f.referral_code ?? ""} onChange={(e) => set("referral_code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></Field>
            <Button loading={busy === "s"} onClick={save}>Salvar</Button>
          </div>
        </Card>
      )}
      {tab === "portfolio" && (
        <div className="space-y-3">
          <Card>
            <p className="text-sm text-ink-2">Suba seus melhores vídeos. As marcas veem na vitrine e no seu media kit.</p>
            <div className="mt-3"><Uploader label="Adicionar vídeo" onDone={async (r) => { await run("pf", () => api.post("/api/c/portfolio", { title: r.filename.replace(/\.[^.]+$/, ""), file_key: r.file_key, url: r.url, thumb: r.thumb }), "Vídeo no portfólio"); reload(); }} /></div>
          </Card>
          <div className="grid grid-cols-3 gap-2">
            {data.portfolio.map((p: any) => (
              <div key={p.id} className="relative">
                <VideoThumb thumb={p.thumb} src={p.url} playable={false} />
                <button aria-label="Remover" onClick={async () => { if (await confirm("Remover este vídeo do portfólio?", "Remover", true)) { await run("d", () => api.del(`/api/c/portfolio/${p.id}`), "Removido"); reload(); } }} className="absolute top-1.5 right-1.5 rounded-full bg-black/55 p-1.5 text-white"><Trash2 className="h-3.5 w-3.5" /></button>
                <p className="mt-1 truncate text-xs font-semibold">{p.title}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === "pagamento" && (
        <Card>
          <div className="grid gap-4">
            <p className="text-sm font-bold">Chave PIX</p>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <Select value={f.pix_type ?? "cpf"} onChange={(e) => set("pix_type", e.target.value)}><option value="cpf">CPF</option><option value="email">E-mail</option><option value="telefone">Telefone</option><option value="aleatoria">Aleatória</option></Select>
              <Input value={f.pix_key ?? ""} onChange={(e) => set("pix_key", e.target.value)} placeholder="Sua chave" />
            </div>
            <Field label="CPF" hint="Precisa ser o mesmo titular da chave PIX."><Input inputMode="numeric" value={f.cpf ?? ""} onChange={(e) => set("cpf", e.target.value)} /></Field>
            <p className="pt-2 text-sm font-bold">Endereço para receber produtos</p>
            <AddressForm value={f.address} onChange={(v) => set("address", v)} />
            <Button loading={busy === "s"} onClick={save}>Salvar</Button>
          </div>
        </Card>
      )}
      {tab === "contrato" && (
        data.contracts.length === 0 ? <Empty icon={<FileSignature className="h-6 w-6" />} title="Nenhum contrato">Creators com fixo mensal recebem o contrato aqui.</Empty> : data.contracts.map((c: any) => (
          <Card key={c.id} title={`${c.brand ?? "Agência"} · ${c.kind === "mensal" ? "Fixo mensal" : c.kind === "exclusividade" ? "Exclusividade" : "Por campanha"}`} action={<Badge tone={c.status === "assinado" ? "green" : c.status === "enviado" ? "yellow" : "gray"}>{c.status === "enviado" ? "Para assinar" : c.status}</Badge>}>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-ink-3">Fixo por mês</p><p className="font-extrabold">{brl(c.monthly_fee)}</p></div>
              <div><p className="text-ink-3">Vídeos por mês</p><p className="font-extrabold">{c.videos_month}</p></div>
              <div><p className="text-ink-3">Início</p><p className="font-semibold">{date(c.starts_at)}</p></div>
              <div><p className="text-ink-3">Fim</p><p className="font-semibold">{date(c.ends_at)}</p></div>
            </div>
            {c.terms && <div className="mt-3 max-h-48 overflow-y-auto rounded-xl bg-soft p-3 text-[13px] whitespace-pre-line text-ink-2">{c.terms}</div>}
            {c.status === "enviado" && <Button className="mt-3 w-full" variant="coral" loading={busy === "sign"} onClick={async () => { if (await confirm("Assinar o contrato? Fica registrado com data, hora e IP.", "Assinar")) { await run("sign", () => api.post(`/api/c/contracts/${c.id}/sign`), "Contrato assinado!"); reload(); } }}><FileSignature className="h-4 w-4" /> Li e assino</Button>}
            {c.signed_at && <p className="mt-2 text-xs text-ink-3">Assinado em {dateTime(c.signed_at)}</p>}
          </Card>
        ))
      )}
      <div className="flex items-center justify-between pt-2">
        <p className="flex items-center gap-1.5 text-sm text-ink-3"><MessageCircle className="h-4 w-4" /> Dúvidas? Responda qualquer mensagem da agência no WhatsApp.</p>
        <button className="text-sm font-semibold text-bad" onClick={logout}>Sair</button>
      </div>
    </div>
  );
}
