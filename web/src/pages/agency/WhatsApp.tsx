import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, CheckCheck, Clock, Link2, Megaphone, MessageCircle, QrCode, RefreshCw, Search, Send, Smartphone, UserPlus, Users, Wifi, WifiOff, Zap } from "lucide-react";
import { ago, api, dateTime, time } from "../../api";
import { CREATOR_STATUS, StatusBadge } from "../../components/domain";
import { Avatar, Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Table, td, Textarea, Toggle, useAction, useApi, useConfirm, useToast } from "../../components/ui";

type Tab = "conversas" | "grupos" | "envios" | "automaticas" | "conexao";

export function WhatsAppCentral() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get("creator") ? "conversas" : ((params.get("aba") as Tab) ?? "conversas"));
  const { data: st, reload } = useApi(() => api.get("/api/a/wa/status"), [], 4000);
  const { data: chats } = useApi(() => api.get("/api/a/wa/chats"), [], 5000);
  const unread = (chats ?? []).reduce((s: number, c: any) => s + (c.unread ?? 0), 0);
  const connected = st?.state === "connected";
  return (
    <div>
      <PageHeader
        title="Central de WhatsApp"
        subtitle="Comunidade, grupos e conversas com os creators num número só da agência."
        actions={
          <button onClick={() => setTab("conexao")} className={cx("flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold", connected ? "bg-ok/12 text-ok" : "bg-bad/10 text-bad")}>
            {connected ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {connected ? `Conectado${st?.phone ? ` · ${st.phone}` : ""}` : "Desconectado"}
            {st?.queue > 0 && <span className="rounded-full bg-white px-1.5 text-[11px] text-ink-2">{st.queue} na fila</span>}
          </button>
        }
      />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[
        { key: "conversas", label: "Conversas", count: unread || undefined },
        { key: "grupos", label: "Comunidade e grupos" },
        { key: "envios", label: "Envios aos grupos" },
        { key: "automaticas", label: "Mensagens automáticas" },
        { key: "conexao", label: "Conexão" },
      ]} />
      {!connected && tab !== "conexao" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bad/25 bg-bad/6 px-4 py-3 text-sm">
          <span className="font-semibold text-bad">O WhatsApp da agência está desconectado. As mensagens ficam na fila até reconectar.</span>
          <Button size="sm" onClick={() => setTab("conexao")}>Conectar agora</Button>
        </div>
      )}
      {tab === "conversas" && <Chats chats={chats} creatorParam={params.get("creator")} />}
      {tab === "grupos" && <Groups connected={connected} />}
      {tab === "envios" && <Broadcasts />}
      {tab === "automaticas" && <Templates />}
      {tab === "conexao" && <Connection st={st} reload={reload} />}
    </div>
  );
}

/* ---------------- Conversas ---------------- */
function Chats({ chats, creatorParam }: { chats: any[] | undefined; creatorParam: string | null }) {
  const [sel, setSel] = useState<{ chat?: string; creator_id?: number } | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("todas");
  const [newChat, setNewChat] = useState(false);
  useEffect(() => {
    if (!creatorParam || !chats) return;
    const found = chats.find((c) => String(c.creator_id) === creatorParam);
    setSel(found ? { chat: found.chat } : { creator_id: Number(creatorParam) });
  }, [creatorParam, chats === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = (chats ?? []).filter((c) => (filter === "nao_lidas" ? c.unread > 0 : true) && (!q || `${c.creator ?? ""} ${c.chat} ${c.last_text}`.toLowerCase().includes(q.toLowerCase())));
  if (!chats) return <Loading />;
  return (
    <div className="grid h-[calc(100dvh-230px)] min-h-[480px] overflow-hidden rounded-2xl border border-line bg-panel md:grid-cols-[320px_1fr]">
      <div className={cx("flex min-h-0 flex-col border-r border-line", sel && "hidden md:flex")}>
        <div className="space-y-2 border-b border-line p-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar conversa" className="pl-9" />
            </div>
            <Button variant="outline" aria-label="Nova conversa" onClick={() => setNewChat(true)}><MessageCircle className="h-4 w-4" /></Button>
          </div>
          <div className="flex gap-1">
            {[["todas", "Todas"], ["nao_lidas", "Não lidas"]].map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={cx("rounded-full px-3 py-1 text-xs font-bold", filter === k ? "bg-ink text-white" : "bg-soft text-ink-2")}>{l}</button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 && <p className="p-6 text-center text-sm text-ink-3">Nenhuma conversa.</p>}
          {list.map((c) => (
            <button key={c.chat} onClick={() => setSel({ chat: c.chat })} className={cx("flex w-full items-center gap-3 border-b border-line/60 px-3 py-3 text-left hover:bg-soft", sel?.chat === c.chat && "bg-brand/6")}>
              <Avatar name={c.creator ?? c.chat} color={c.color} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold">{c.creator ?? `+${c.chat}`}</p>
                  <span className={cx("shrink-0 text-[11px]", c.unread ? "font-bold text-ok" : "text-ink-3")}>{ago(c.last_at)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] text-ink-3">{c.last_dir === "out" && "Você: "}{c.last_text}</p>
                  {c.unread > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ok px-1 text-[11px] font-bold text-white">{c.unread}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className={cx("min-h-0", !sel && "hidden md:block")}>
        {sel ? <ChatView key={sel.chat ?? `c${sel.creator_id}`} sel={sel} onBack={() => setSel(null)} onStarted={(chat) => setSel({ chat })} /> : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-[#f4f1ec] p-6 text-center">
            <MessageCircle className="h-10 w-10 text-ink-3/50" />
            <p className="font-bold">Escolha uma conversa</p>
            <p className="max-w-xs text-sm text-ink-3">As respostas dos creators chegam aqui. As mensagens automáticas (convites, prazos, pagamentos) também aparecem no histórico.</p>
          </div>
        )}
      </div>
      <NewChat open={newChat} onClose={() => setNewChat(false)} onPick={(creator_id) => { setNewChat(false); const f = chats.find((c) => c.creator_id === creator_id); setSel(f ? { chat: f.chat } : { creator_id }); }} />
    </div>
  );
}

const QUICK = ["Oi! Tudo certo com a gravação?", "Seu produto já chegou?", "Lembrete: o prazo da entrega é amanhã 😉", "Recebemos seu vídeo, já estamos revisando!"];

function ChatView({ sel, onBack, onStarted }: { sel: { chat?: string; creator_id?: number }; onBack: () => void; onStarted: (chat: string) => void }) {
  const { data, reload } = useApi(() => (sel.chat ? api.get(`/api/a/wa/chats/${encodeURIComponent(sel.chat)}`) : api.get(`/api/a/creators/${sel.creator_id}`).then((d) => ({ messages: [], creator: d.creator }))), [sel.chat, sel.creator_id], 3000);
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = end.current?.parentElement; if (el) el.scrollTop = el.scrollHeight; }, [data?.messages?.length]);
  const send = async (t = text) => {
    if (!t.trim()) return;
    const r: any = await run("send", () => api.post("/api/a/wa/send", { chat: sel.chat, creator_id: sel.creator_id ?? data?.creator?.id, text: t }));
    if (r) {
      setText("");
      if (!sel.chat) onStarted(r.chat);
      else reload();
    }
  };
  const c = data?.creator;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line bg-panel px-3 py-2.5">
        <button onClick={onBack} className="rounded-lg p-1 md:hidden" aria-label="Voltar"><ArrowLeft className="h-5 w-5" /></button>
        <Avatar name={c?.name ?? sel.chat ?? "?"} color={c?.color} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{c?.name ?? `+${sel.chat}`}</p>
          {c && <p className="truncate text-xs text-ink-3">{c.city}/{c.uf} · {c.open_jobs ?? 0} job(s) em aberto · código {c.referral_code}</p>}
        </div>
        {c && <StatusBadge map={CREATOR_STATUS} value={c.status} />}
        {c && <Link to={`/agencia/creators/${c.id}`} className="hidden text-sm font-semibold text-brand sm:block">Ver ficha</Link>}
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-[#efeae2] px-3 py-4 sm:px-6">
        {!data && <Loading />}
        {data?.messages.length === 0 && <p className="mx-auto w-fit rounded-lg bg-white/80 px-3 py-1.5 text-xs text-ink-3">Comece a conversa. A mensagem sai pelo número da agência.</p>}
        {data?.messages.map((m: any) => (
          <div key={m.id} className={cx("max-w-[85%] rounded-xl px-3 py-1.5 text-[14px] shadow-sm sm:max-w-[70%]", m.direction === "out" ? "ml-auto rounded-tr-sm bg-[#d9fdd3]" : "rounded-tl-sm bg-white")}>
            {m.event && m.event !== "manual" && <p className="mb-0.5 flex items-center gap-1 text-[11px] font-bold text-brand"><Zap className="h-3 w-3" /> Automática</p>}
            {m.direction === "out" && m.author && m.event === "manual" && <p className="mb-0.5 text-[11px] font-bold text-[#0e7a5f]">{m.author}</p>}
            <p className="break-words whitespace-pre-line">{m.text}</p>
            <p className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-ink-3">
              {time(m.created_at)}
              {m.direction === "out" && (m.status === "fila" ? <Clock className="h-3 w-3" /> : m.status === "erro" ? <span className="text-bad">erro</span> : m.status === "lida" ? <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" /> : <Check className="h-3.5 w-3.5" />)}
            </p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="border-t border-line bg-panel p-2.5">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
          {QUICK.map((qk) => <button key={qk} onClick={() => setText(qk)} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-soft">{qk}</button>)}
        </div>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <Textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Escreva uma mensagem" className="max-h-32 min-h-11" />
          <Button type="submit" loading={busy === "send"} aria-label="Enviar" className="h-11 w-11 shrink-0 rounded-full !px-0"><Send className="h-4.5 w-4.5" /></Button>
        </form>
      </div>
    </div>
  );
}

function NewChat({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: number) => void }) {
  const { data } = useApi(() => (open ? api.get("/api/a/creators?status=ativo") : Promise.resolve([])), [open]);
  const [q, setQ] = useState("");
  return (
    <Modal open={open} onClose={onClose} title="Nova conversa">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar creator" className="mb-3" />
      <div className="max-h-[50vh] space-y-1 overflow-y-auto">
        {(data ?? []).filter((c: any) => !q || c.name.toLowerCase().includes(q.toLowerCase())).map((c: any) => (
          <button key={c.id} onClick={() => onPick(c.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-soft">
            <Avatar name={c.name} color={c.color} size={34} />
            <div><p className="text-sm font-bold">{c.name}</p><p className="text-xs text-ink-3">{c.phone ?? "sem WhatsApp"}</p></div>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/* ---------------- Comunidade e grupos ---------------- */
const PURPOSE: Record<string, string> = { livre: "Sem regra", geral: "Todos os creators", segmento: "Um segmento", marca: "Creators de uma marca" };

function Groups({ connected }: { connected: boolean }) {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/wa/groups"));
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { data: segments } = useApi(() => api.get("/api/a/segments"));
  const { busy, run } = useAction();
  const toast = useToast();
  const [showHidden, setShowHidden] = useState(false);
  const [adding, setAdding] = useState<any>(null);
  const [msgs, setMsgs] = useState<any>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const communities = data.filter((g: any) => g.is_community);
  const others = data.filter((g: any) => !g.is_community && !g.parent_jid && (showHidden || g.visible));
  const childrenOf = (jid: string) => data.filter((g: any) => g.parent_jid === jid);
  const save = async (g: any, patch: any) => {
    await run(`g${g.jid}`, () => api.put(`/api/a/wa/groups/${encodeURIComponent(g.jid)}`, { ...patch }));
    reload();
  };
  const row = (g: any) => (
    <div key={g.jid} className="flex flex-col gap-3 border-b border-line/70 px-4 py-3 last:border-0 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d9fdd3] text-[#0e7a5f]"><Users className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="truncate font-bold">{g.name}</p>
          <p className="text-xs text-ink-3">{g.participants} participantes {g.announce ? "· só admins enviam" : ""} {!g.is_admin && <span className="font-semibold text-bad">· agência não é admin</span>}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={g.purpose} onChange={(e) => save(g, { purpose: e.target.value, brand_id: g.brand_id, segment_id: g.segment_id })} className="!w-auto !py-1.5 text-[13px]">
          {Object.entries(PURPOSE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        {g.purpose === "marca" && <Select value={g.brand_id ?? ""} onChange={(e) => save(g, { purpose: "marca", brand_id: e.target.value })} className="!w-auto !py-1.5 text-[13px]"><option value="">Marca…</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
        {g.purpose === "segmento" && <Select value={g.segment_id ?? ""} onChange={(e) => save(g, { purpose: "segmento", segment_id: e.target.value })} className="!w-auto !py-1.5 text-[13px]"><option value="">Segmento…</option>{(segments ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}
        <label className="flex items-center gap-2 text-[13px] font-semibold text-ink-2" title="Quem combina com a regra entra sozinho ao ser aprovado">
          <Toggle checked={Boolean(g.auto_add)} onChange={(v) => save(g, { auto_add: v })} /> Auto
        </label>
        <Button size="sm" variant="outline" disabled={!g.is_admin || !connected} onClick={() => setAdding(g)}><UserPlus className="h-3.5 w-3.5" /> Adicionar</Button>
        <Button size="sm" variant="ghost" disabled={!g.is_admin || !connected} loading={busy === `l${g.jid}`} onClick={async () => { const r: any = await run(`l${g.jid}`, () => api.post(`/api/a/wa/groups/${encodeURIComponent(g.jid)}/link`)); if (r?.link) { navigator.clipboard?.writeText(r.link).catch(() => {}); toast.ok("Link de convite copiado"); reload(); } }}><Link2 className="h-3.5 w-3.5" /> Link</Button>
        <Button size="sm" variant="ghost" onClick={() => setMsgs(g)}>Mensagens</Button>
        {!g.parent_jid && !g.is_community && <Button size="sm" variant="ghost" onClick={() => save(g, { visible: !g.visible })}>{g.visible ? "Ocultar" : "Mostrar"}</Button>}
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-night p-4 text-white">
        <div className="max-w-xl">
          <p className="font-bold">Como funciona</p>
          <p className="mt-1 text-sm text-white/70">A plataforma lê as comunidades e grupos do número da agência. Diga para que serve cada grupo e ligue o "Auto": quando um creator é aprovado (ou entra numa campanha da marca), ele entra sozinho. Se a privacidade dele não deixar, recebe o link no privado.</p>
        </div>
        <Button variant="coral" disabled={!connected} loading={busy === "sync"} onClick={async () => { const r: any = await run("sync", () => api.post("/api/a/wa/groups/sync")); if (r) { toast.ok(`${r.groups} grupos atualizados`); reload(); } }}><RefreshCw className="h-4 w-4" /> Ler grupos do WhatsApp</Button>
      </div>
      {data.length === 0 && <Card><Empty icon={<Users className="h-6 w-6" />} title="Nenhum grupo lido ainda">Conecte o WhatsApp e clique em "Ler grupos do WhatsApp".</Empty></Card>}
      {communities.map((cm: any) => (
        <Card key={cm.jid} pad={false} title={<span className="flex items-center gap-2 px-1"><Megaphone className="h-4.5 w-4.5 text-[#0e7a5f]" /> {cm.name} <Badge tone="green">Comunidade</Badge></span>} action={<span className="text-sm text-ink-3">{cm.participants || Math.max(0, ...childrenOf(cm.jid).map((g: any) => g.participants))} membros</span>}>
          {childrenOf(cm.jid).map(row)}
          {childrenOf(cm.jid).length === 0 && <p className="px-5 py-4 text-sm text-ink-3">Sem grupos ligados a esta comunidade.</p>}
        </Card>
      ))}
      {others.length > 0 && <Card pad={false} title={<span className="px-1">Outros grupos</span>} action={<button className="text-sm font-semibold text-brand" onClick={() => setShowHidden(!showHidden)}>{showHidden ? "Esconder ocultos" : "Ver ocultos"}</button>}>{others.map(row)}</Card>}
      {others.length === 0 && data.some((g: any) => !g.visible && !g.parent_jid && !g.is_community) && <button className="text-sm font-semibold text-brand" onClick={() => setShowHidden(true)}>Ver grupos ocultos</button>}
      <AddToGroup group={adding} onClose={() => setAdding(null)} onDone={reload} segments={segments ?? []} />
      <Modal open={Boolean(msgs)} onClose={() => setMsgs(null)} title={msgs?.name ?? ""}>{msgs && <GroupMessages jid={msgs.jid} />}</Modal>
    </div>
  );
}

function GroupMessages({ jid }: { jid: string }) {
  const { data } = useApi(() => api.get(`/api/a/wa/group-messages/${encodeURIComponent(jid)}`), [jid], 4000);
  if (!data) return <Loading />;
  return (
    <div className="max-h-[60vh] space-y-1.5 overflow-y-auto rounded-xl bg-[#efeae2] p-3">
      {data.length === 0 && <p className="text-center text-sm text-ink-3">Nenhuma mensagem enviada pela plataforma neste grupo.</p>}
      {data.map((m: any) => (
        <div key={m.id} className={cx("max-w-[85%] rounded-xl px-3 py-1.5 text-sm shadow-sm", m.direction === "out" ? "ml-auto bg-[#d9fdd3]" : "bg-white")}>
          {m.author && <p className="text-[11px] font-bold text-[#0e7a5f]">{m.author}</p>}
          <p className="whitespace-pre-line">{m.text}</p>
          <p className="text-right text-[10.5px] text-ink-3">{dateTime(m.created_at)}</p>
        </div>
      ))}
    </div>
  );
}

function AddToGroup({ group, onClose, onDone, segments }: { group: any; onClose: () => void; onDone: () => void; segments: any[] }) {
  const { data: creators } = useApi(() => (group ? api.get("/api/a/creators?status=ativo") : Promise.resolve([])), [group?.jid]);
  const [sel, setSel] = useState<number[]>([]);
  const [seg, setSeg] = useState("");
  const { busy, run } = useAction();
  const toast = useToast();
  return (
    <Modal open={Boolean(group)} onClose={onClose} title={`Adicionar em ${group?.name ?? ""}`} wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} disabled={!sel.length && !seg} onClick={async () => { const r: any = await run("a", () => api.post(`/api/a/wa/groups/${encodeURIComponent(group.jid)}/add`, { creator_ids: sel, segment_id: seg || null })); if (r) { toast.ok(`${r.added} adicionado(s)${r.invited ? ` · ${r.invited} recebeu(ram) o link no privado` : ""}`); setSel([]); setSeg(""); onClose(); onDone(); } }}>Adicionar</Button></>}>
      <Field label="Um segmento inteiro" className="mb-3"><Select value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">Nenhum</option>{segments.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.members})</option>)}</Select></Field>
      <p className="mb-2 text-sm font-semibold text-ink-2">Ou escolha:</p>
      <div className="grid max-h-[45vh] gap-1.5 overflow-y-auto sm:grid-cols-2">
        {(creators ?? []).map((c: any) => (
          <label key={c.id} className={cx("flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5", sel.includes(c.id) ? "border-brand bg-brand/5" : "border-line")}>
            <input type="checkbox" checked={sel.includes(c.id)} onChange={() => setSel((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]))} className="accent-[var(--color-brand)]" />
            <Avatar name={c.name} color={c.color} size={28} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
            <StatusBadge map={{ fora: { label: "Fora", tone: "gray" }, convidado: { label: "Convidado", tone: "yellow" }, na_comunidade: { label: "Dentro", tone: "green" } }} value={c.wa_status} />
          </label>
        ))}
      </div>
    </Modal>
  );
}

/* ---------------- Envios aos grupos ---------------- */
function Broadcasts() {
  const { data, reload } = useApi(() => api.get("/api/a/wa/broadcasts"), [], 4000);
  const { data: groups } = useApi(() => api.get("/api/a/wa/groups"));
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();
  const { run } = useAction();
  const names = useMemo(() => Object.fromEntries((groups ?? []).map((g: any) => [g.jid, g.name])), [groups]);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-ink-3">Avisos, campanhas novas e lives para vários grupos de uma vez. Para proteger o número, a plataforma envia um grupo por vez, com intervalo de 30 a 90 segundos.</p>
        <Button onClick={() => setOpen(true)}><Megaphone className="h-4 w-4" /> Novo envio</Button>
      </div>
      <Card pad={false}>
        {!data ? <Loading /> : data.length === 0 ? <Empty icon={<Megaphone className="h-6 w-6" />} title="Nenhum envio ainda" /> : (
          <Table head={["Mensagem", "Grupos", "Quando", "Progresso", "Situação", ""]}>
            {data.map((b: any) => (
              <tr key={b.id}>
                <td className={td + " max-w-80"}><p className="line-clamp-2 text-[13px]">{b.text}</p><p className="text-xs text-ink-3">por {b.created_by}</p></td>
                <td className={td + " text-[13px] text-ink-2"}>{b.group_jids.map((j: string) => names[j] ?? j).join(", ")}</td>
                <td className={td + " whitespace-nowrap text-ink-3"}>{dateTime(b.scheduled_at)}</td>
                <td className={td + " whitespace-nowrap"}>{b.sent}/{b.group_jids.length}{b.failed ? <span className="text-bad"> · {b.failed} erro</span> : null}</td>
                <td className={td}><Badge tone={b.status === "concluido" ? "green" : b.status === "enviando" ? "blue" : b.status === "cancelado" ? "gray" : "yellow"}>{{ agendado: "Agendado", enviando: "Enviando", concluido: "Concluído", cancelado: "Cancelado" }[b.status as string]}</Badge></td>
                <td className={td}>{["agendado", "enviando"].includes(b.status) && <Button size="sm" variant="ghost" onClick={async () => { if (await confirm("Cancelar o envio? Os grupos que já receberam continuam com a mensagem.", "Cancelar envio", true)) { await run("x", () => api.post(`/api/a/wa/broadcasts/${b.id}/cancel`), "Envio cancelado"); reload(); } }}>Cancelar</Button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <NewBroadcast open={open} onClose={() => setOpen(false)} groups={(groups ?? []).filter((g: any) => !g.is_community && (g.visible || g.parent_jid))} onDone={reload} />
    </div>
  );
}

function NewBroadcast({ open, onClose, groups, onDone }: { open: boolean; onClose: () => void; groups: any[]; onDone: () => void }) {
  const [text, setText] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [when, setWhen] = useState("");
  const { busy, run } = useAction();
  return (
    <Modal open={open} onClose={onClose} title="Novo envio aos grupos" wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const r = await run("b", () => api.post("/api/a/wa/broadcasts", { text, group_jids: sel, scheduled_at: when || null }), when ? "Envio agendado" : "Envio começou"); if (r) { setText(""); setSel([]); setWhen(""); onClose(); onDone(); } }}>{when ? "Agendar" : "Enviar agora"}</Button></>}>
      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          <Field label="Mensagem" hint="Use *negrito* e _itálico_ como no WhatsApp."><Textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={"🚨 Campanha nova no app!\n*Vitta Nutri · Whey na rotina*\n3 vagas, cachê + comissão. Corre lá: rkcreators.com.br/app"} /></Field>
          <Field label="Agendar para (opcional)"><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
          <div>
            <p className="mb-2 text-sm font-semibold">Grupos ({sel.length})</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {groups.map((g) => (
                <label key={g.jid} className={cx("flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm", sel.includes(g.jid) ? "border-brand bg-brand/5" : "border-line")}>
                  <input type="checkbox" checked={sel.includes(g.jid)} onChange={() => setSel((s) => (s.includes(g.jid) ? s.filter((x) => x !== g.jid) : [...s, g.jid]))} className="accent-[var(--color-brand)]" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span>
                  <span className="text-xs text-ink-3">{g.participants}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Como fica</p>
          <div className="rounded-2xl bg-[#efeae2] p-3">
            <div className="ml-auto max-w-[95%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[13.5px] whitespace-pre-line shadow-sm">{waFormat(text) || <span className="text-ink-3">Sua mensagem aparece aqui</span>}</div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function waFormat(t: string) {
  if (!t) return null;
  return t.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((p, i) => (p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <b key={i}>{p.slice(1, -1)}</b> : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : p));
}

/* ---------------- Mensagens automáticas ---------------- */
function Templates() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/settings"));
  const [tpls, setTpls] = useState<any[] | null>(null);
  const { busy, run } = useAction();
  useEffect(() => { if (data) setTpls(data.templates); }, [data]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error.includes("permissão") ? "Só administradores editam as mensagens automáticas." : error} retry={reload} />;
  const set = (i: number, patch: any) => setTpls((t) => t!.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div>
      <p className="mb-4 max-w-2xl text-sm text-ink-3">A plataforma avisa o creator no WhatsApp a cada passo. Você escolhe o texto e o que fica ligado. Variáveis: <code className="rounded bg-soft px-1">{"{nome}"}</code> <code className="rounded bg-soft px-1">{"{campanha}"}</code> <code className="rounded bg-soft px-1">{"{marca}"}</code> <code className="rounded bg-soft px-1">{"{link}"}</code> <code className="rounded bg-soft px-1">{"{valor}"}</code> <code className="rounded bg-soft px-1">{"{prazo}"}</code> <code className="rounded bg-soft px-1">{"{rastreio}"}</code> <code className="rounded bg-soft px-1">{"{cupom}"}</code> <code className="rounded bg-soft px-1">{"{nota}"}</code></p>
      <div className="grid gap-3 lg:grid-cols-2">
        {(tpls ?? []).map((t, i) => (
          <Card key={t.event}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="font-bold">{t.label}</p>
              <Toggle checked={t.enabled} onChange={(v) => set(i, { enabled: v })} />
            </div>
            <Textarea rows={3} value={t.text} disabled={!t.enabled} onChange={(e) => set(i, { text: e.target.value })} />
            {t.text !== t.default && <button className="mt-1 text-xs font-semibold text-brand" onClick={() => set(i, { text: t.default })}>Voltar ao texto padrão</button>}
          </Card>
        ))}
      </div>
      <div className="sticky bottom-3 mt-4 flex justify-end">
        <Button loading={Boolean(busy)} onClick={() => run("s", () => api.put("/api/a/settings", { templates: tpls }), "Mensagens salvas")}>Salvar mensagens</Button>
      </div>
    </div>
  );
}

/* ---------------- Conexão ---------------- */
function Connection({ st, reload }: { st: any; reload: () => void }) {
  const { busy, run } = useAction();
  const confirm = useConfirm();
  if (!st) return <Loading />;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <Card>
        <div className="flex flex-col items-center py-4 text-center">
          {st.state === "connected" ? (
            <>
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ok/12 text-ok"><Smartphone className="h-8 w-8" /></span>
              <p className="mt-3 text-lg font-extrabold">WhatsApp conectado</p>
              <p className="text-sm text-ink-3">{st.name} {st.phone && `· +${st.phone}`}</p>
              <Button variant="outline" className="mt-5" loading={busy === "out"} onClick={async () => { if (await confirm("Desconectar o WhatsApp da agência? As mensagens ficam na fila até conectar de novo.", "Desconectar", true)) { await run("out", () => api.post("/api/a/wa/logout"), "Desconectado"); reload(); } }}>Desconectar</Button>
            </>
          ) : st.state === "qr" && st.qr ? (
            <>
              <p className="text-lg font-extrabold">Escaneie com o WhatsApp da agência</p>
              <img src={st.qr} alt="QR code para conectar" className="mt-4 h-60 w-60 rounded-2xl border border-line bg-white p-2" />
              <p className="mt-3 max-w-xs text-sm text-ink-3">No celular: WhatsApp → Aparelhos conectados → Conectar um aparelho.</p>
            </>
          ) : (
            <>
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-soft text-ink-3"><QrCode className="h-8 w-8" /></span>
              <p className="mt-3 text-lg font-extrabold">{st.state === "connecting" ? "Conectando…" : "WhatsApp desconectado"}</p>
              {st.error && <p className="text-sm text-bad">{st.error}</p>}
              <Button className="mt-5" loading={busy === "c" || st.state === "connecting"} onClick={async () => { await run("c", () => api.post("/api/a/wa/connect")); reload(); }}>Gerar QR code</Button>
            </>
          )}
        </div>
      </Card>
      <Card title="Boas práticas para não ser bloqueado">
        <ul className="space-y-2.5 text-sm text-ink-2">
          <li>• Use um número só da agência (WhatsApp Business), com foto e nome.</li>
          <li>• A plataforma espaça as mensagens: privadas a cada poucos segundos e grupos a cada 30–90 segundos.</li>
          <li>• Prefira avisos na comunidade em vez de mandar a mesma mensagem no privado de todo mundo.</li>
          <li>• Esta conexão é como o WhatsApp Web. Para volume muito alto, dá para trocar pela API oficial (Meta) depois.</li>
        </ul>
        <div className="mt-4 rounded-xl bg-soft p-3 text-sm">
          <p className="font-semibold">Fila agora: {st.queue} mensagem(ns)</p>
          <p className="text-xs text-ink-3">Elas saem sozinhas, na ordem, assim que o número estiver conectado.</p>
        </div>
      </Card>
    </div>
  );
}
