import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, CheckCircle2, Download, FileSpreadsheet, Plus, Receipt, Upload, Wallet } from "lucide-react";
import { api, brl, compact, date, downloadCsv, num } from "../../api";
import { Bars, EARN, EARN_STATUS, PAYOUT, StatusBadge } from "../../components/domain";
import { Avatar, Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Stat, Tabs, Table, td, Textarea, useAction, useApi, useConfirm, useToast } from "../../components/ui";

function months() {
  const now = new Date(Date.now() + ((window as any).__RK_CLOCK__ ?? 0));
  return [...Array(12)].map((_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) };
  });
}

/* ---------------- Financeiro ---------------- */
export function Finance() {
  const [month, setMonth] = useState(months()[0]!.key);
  const [tab, setTab] = useState("repasses");
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/finance?month=${month}`), [month]);
  const { busy, run } = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const [reject, setReject] = useState<any>(null);
  const [note, setNote] = useState("");
  const [bonus, setBonus] = useState<any>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const s = data.summary;
  const open = data.payouts.filter((p: any) => ["solicitado", "aprovado"].includes(p.status));
  const approved = data.payouts.filter((p: any) => p.status === "aprovado");
  const act = async (key: string, fn: () => Promise<any>, ok: string) => {
    await run(key, fn, ok);
    reload();
  };
  return (
    <div>
      <PageHeader
        title="Financeiro"
        subtitle="Receita das marcas, cachês e comissões dos creators e repasses via PIX."
        actions={<>
          <Select value={month} onChange={(e) => setMonth(e.target.value)} className="!w-auto capitalize">{months().map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select>
          <Button variant="outline" onClick={() => setBonus({ creator_id: "", amount: "", description: "", kind: "bonus" })}><Plus className="h-4 w-4" /> Lançar valor</Button>
        </>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Receita com marcas" value={brl(s.receita)} hint="campanhas do mês" icon={<Banknote className="h-4.5 w-4.5" />} tone="brand" />
        <Stat label="Cachês + fixos" value={brl(s.caches + s.fixos)} hint={`comissões ${brl(s.comissoes)}`} icon={<Wallet className="h-4.5 w-4.5" />} tone="coral" />
        <div className="rounded-2xl bg-night p-4 text-white"><p className="text-[13px] font-semibold text-white/60">Margem da agência</p><p className="mt-1 text-2xl font-extrabold text-coral">{brl(s.receita - s.caches - s.fixos)}</p><p className="text-xs text-white/50">{s.receita ? `${Math.round(((s.receita - s.caches - s.fixos) / s.receita) * 100)}% da receita` : "sem receita no mês"}</p></div>
        <Stat label="Vendas com cupom" value={brl(s.vendas)} hint="pedidos pagos no mês" icon={<Receipt className="h-4.5 w-4.5" />} tone="ok" />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniBox label="A liberar" value={brl(s.a_liberar)} hint="comissões no prazo de devolução" />
        <MiniBox label="Disponível para os creators" value={brl(s.disponivel)} hint="ainda não pedido" />
        <MiniBox label="Repasses abertos" value={brl(s.a_pagar)} hint={`${open.length} repasse(s)`} accent />
        <MiniBox label="Pago no mês" value={brl(s.pago_mes)} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "repasses", label: "Repasses", count: open.length }, { key: "saldos", label: "Saldos por creator" }, { key: "lancamentos", label: "Lançamentos" }]} />
      {tab === "repasses" && (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button variant="outline" loading={busy === "close"} onClick={async () => { if (await confirm("Fechar o mês cria um repasse para cada creator com saldo disponível.", "Fechar o mês")) { const r: any = await run("close", () => api.post("/api/a/payouts/close-month")); if (r) { toast.ok(`${r.created} repasse(s) criado(s)`); reload(); } } }}>Fechar o mês</Button>
            <Button variant="outline" disabled={!approved.length} onClick={async () => { const r = await api.get("/api/a/payouts-sheet"); downloadCsv("repasses-pix.csv", r.header, r.rows); }}><Download className="h-4 w-4" /> Planilha PIX</Button>
            <Button disabled={!approved.length} loading={busy === "all"} onClick={async () => { if (await confirm(`Marcar ${approved.length} repasse(s) aprovados como pagos? Cada creator recebe aviso no app e no WhatsApp.`, "Marcar como pagos")) { const r: any = await run("all", () => api.post("/api/a/payouts/pay-all")); if (r) { toast.ok(`${r.paid} pago(s)`); reload(); } } }}><CheckCircle2 className="h-4 w-4" /> Pagar aprovados ({approved.length})</Button>
          </div>
          <Card pad={false}>
            {data.payouts.length === 0 ? <Empty icon={<Wallet className="h-6 w-6" />} title="Nenhum repasse ainda" /> : (
              <Table head={["Creator", "Valor", "PIX", "Origem", "Pedido em", "Situação", ""]}>
                {data.payouts.map((p: any) => (
                  <tr key={p.id}>
                    <td className={td}><div className="flex items-center gap-2"><Avatar name={p.creator} color={p.color} size={30} /><span className="font-bold whitespace-nowrap">{p.creator}</span></div></td>
                    <td className={td + " font-extrabold whitespace-nowrap"}>{brl(p.amount)}</td>
                    <td className={td + " text-[13px] break-all"}>{p.pix_key ?? <span className="text-bad">sem PIX</span>}</td>
                    <td className={td + " text-ink-3"}>{p.origin === "creator" ? "Pedido do creator" : "Fechamento"}</td>
                    <td className={td + " whitespace-nowrap text-ink-3"}>{date(p.created_at)}</td>
                    <td className={td}><StatusBadge map={PAYOUT} value={p.status} />{p.note && p.status === "recusado" && <p className="text-xs text-ink-3">{p.note}</p>}</td>
                    <td className={td}>
                      <div className="flex justify-end gap-1">
                        {p.status === "solicitado" && <Button size="sm" variant="outline" onClick={() => act(`a${p.id}`, () => api.post(`/api/a/payouts/${p.id}/approve`), "Repasse aprovado")}>Aprovar</Button>}
                        {["solicitado", "aprovado"].includes(p.status) && <Button size="sm" onClick={() => act(`p${p.id}`, () => api.post(`/api/a/payouts/${p.id}/pay`), "Marcado como pago. Creator avisado.")}>Pago</Button>}
                        {["solicitado", "aprovado"].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => { setReject(p); setNote(""); }}>Recusar</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      )}
      {tab === "saldos" && (
        <Card pad={false}>
          <Table head={["Creator", "Disponível", "A liberar", "Em pagamento", "PIX"]} empty={data.balances.length === 0 ? "Ninguém com saldo." : undefined}>
            {data.balances.map((b: any) => (
              <tr key={b.id}>
                <td className={td}><Link to={`/agencia/creators/${b.id}`} className="flex items-center gap-2 font-bold"><Avatar name={b.name} color={b.color} size={28} />{b.name}</Link></td>
                <td className={td + " font-bold text-ok"}>{brl(b.disponivel)}</td>
                <td className={td}>{brl(b.a_liberar)}</td>
                <td className={td}>{brl(b.em_pagamento)}</td>
                <td className={td + " text-[13px]"}>{b.pix_key ?? <Badge tone="red">sem PIX</Badge>}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "lancamentos" && <EarningsList />}
      <Modal open={Boolean(reject)} onClose={() => setReject(null)} title="Recusar repasse" footer={<><Button variant="ghost" onClick={() => setReject(null)}>Voltar</Button><Button variant="danger" onClick={async () => { const ok = await run("rej", () => api.post(`/api/a/payouts/${reject.id}/reject`, { note }), "Repasse recusado. O saldo voltou para o creator."); if (ok !== undefined) { setReject(null); reload(); } }}>Recusar</Button></>}>
        <Field label="Motivo (o creator vê)"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: a chave PIX não está no CPF do titular." /></Field>
      </Modal>
      <BonusModal value={bonus} onClose={() => setBonus(null)} onDone={reload} />
    </div>
  );
}

function MiniBox({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <div className={cx("rounded-2xl border p-3.5", accent ? "border-coral/40 bg-coral/6" : "border-line bg-panel")}>
      <p className="text-[12.5px] font-semibold text-ink-3">{label}</p>
      <p className="text-lg font-extrabold">{value}</p>
      {hint && <p className="text-[11.5px] text-ink-3">{hint}</p>}
    </div>
  );
}

function EarningsList() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const { data } = useApi(() => api.get(`/api/a/earnings?${new URLSearchParams({ kind, status })}`), [kind, status]);
  const { run } = useAction();
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <Select value={kind} onChange={(e) => setKind(e.target.value)} className="!w-auto"><option value="">Todos os tipos</option>{Object.entries(EARN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="!w-auto"><option value="">Todas as situações</option>{Object.entries(EARN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
      </div>
      <Card pad={false}>
        {!data ? <Loading /> : (
          <Table head={["Data", "Creator", "Tipo", "Descrição", "Valor", "Situação", ""]} empty={data.length === 0 ? "Nenhum lançamento." : undefined}>
            {data.map((e: any) => (
              <tr key={e.id}>
                <td className={td + " whitespace-nowrap text-ink-3"}>{date(e.created_at)}</td>
                <td className={td + " font-semibold whitespace-nowrap"}>{e.creator}</td>
                <td className={td}>{EARN[e.kind]}</td>
                <td className={td + " text-[13px]"}>{e.description}{e.brand && <span className="text-ink-3"> · {e.brand}</span>}</td>
                <td className={td + " font-bold whitespace-nowrap"}>{brl(e.amount)}</td>
                <td className={td}><StatusBadge map={EARN_STATUS} value={e.status} />{e.status === "a_liberar" && e.release_at && <p className="text-[11px] text-ink-3">libera {date(e.release_at)}</p>}</td>
                <td className={td}>{["a_liberar", "liberado"].includes(e.status) && <Button size="sm" variant="ghost" onClick={() => run("c", () => api.post(`/api/a/earnings/${e.id}/cancel`), "Lançamento cancelado").then(() => window.dispatchEvent(new Event("rk:refresh")))}>Cancelar</Button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}

function BonusModal({ value, onClose, onDone }: { value: any; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>(value);
  const { data: creators } = useApi(() => (value ? api.get("/api/a/creators?status=ativo") : Promise.resolve([])), [Boolean(value)]);
  const { busy, run } = useAction();
  useEffect(() => { setF(value); }, [value]);
  return (
    <Modal open={Boolean(value)} onClose={onClose} title="Lançar valor para um creator" footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("b", () => api.post("/api/a/earnings", f), "Valor lançado como disponível"); if (ok !== undefined) { onClose(); onDone(); } }}>Lançar</Button></>}>
      {f && (
        <div className="grid gap-3">
          <Field label="Creator"><Select value={f.creator_id} onChange={(e) => setF({ ...f, creator_id: e.target.value })}><option value="">Escolha</option>{(creators ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Tipo"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(EARN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Valor (R$)"><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(",", ".") })} /></Field>
          <Field label="Descrição"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ex.: Bônus por meta batida" /></Field>
        </div>
      )}
    </Modal>
  );
}

/* ---------------- Vendas ---------------- */
export function Sales() {
  const [brand, setBrand] = useState("");
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/sales${brand ? `?brand_id=${brand}` : ""}`), [brand]);
  const [manual, setManual] = useState(false);
  const [imp, setImp] = useState(false);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const paid = data.filter((s: any) => s.status === "pago");
  return (
    <div>
      <PageHeader
        title="Vendas"
        subtitle="Pedidos das lojas das marcas. Chegam sozinhos pelo webhook da loja ou por planilha, e viram comissão do creator dono do cupom."
        actions={<><Button variant="outline" onClick={() => setImp(true)}><Upload className="h-4 w-4" /> Importar planilha</Button><Button onClick={() => setManual(true)}><Plus className="h-4 w-4" /> Lançar pedido</Button></>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Pedidos" value={num(paid.length)} />
        <Stat label="Vendido" value={brl(paid.reduce((s: number, x: any) => s + x.amount, 0))} tone="ok" />
        <Stat label="Com creator" value={`${paid.length ? Math.round((paid.filter((s: any) => s.creator_id).length / paid.length) * 100) : 0}%`} hint="pedidos atribuídos" />
        <Stat label="Cancelados" value={num(data.length - paid.length)} tone="bad" />
      </div>
      <Select value={brand} onChange={(e) => setBrand(e.target.value)} className="mb-3 !w-auto"><option value="">Todas as marcas</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
      <Card pad={false}>
        <Table head={["Data", "Pedido", "Marca", "Valor", "Cupom", "Creator", "Origem", "Situação"]} empty={data.length === 0 ? "Nenhuma venda ainda." : undefined}>
          {data.map((s: any) => (
            <tr key={s.id}>
              <td className={td + " whitespace-nowrap text-ink-3"}>{date(s.ordered_at)}</td>
              <td className={td + " font-mono text-[13px]"}>#{s.order_id}</td>
              <td className={td}>{s.brand}</td>
              <td className={td + " font-bold whitespace-nowrap"}>{brl(s.amount)}</td>
              <td className={td + " font-mono text-[13px] font-bold"}>{s.coupon ?? "—"}</td>
              <td className={td + " whitespace-nowrap"}>{s.creator ?? <span className="text-ink-3">sem creator</span>}</td>
              <td className={td + " text-ink-3"}>{{ cupom: "Cupom", link: "Link", planilha: "Planilha" }[s.source as string] ?? s.source}</td>
              <td className={td}><Badge tone={s.status === "pago" ? "green" : "red"}>{s.status === "pago" ? "Pago" : "Cancelado"}</Badge></td>
            </tr>
          ))}
        </Table>
      </Card>
      <ManualSale open={manual} onClose={() => setManual(false)} brands={brands ?? []} onDone={reload} />
      <ImportSales open={imp} onClose={() => setImp(false)} brands={brands ?? []} onDone={reload} />
    </div>
  );
}

function ManualSale({ open, onClose, brands, onDone }: { open: boolean; onClose: () => void; brands: any[]; onDone: () => void }) {
  const [f, setF] = useState({ brand_id: "", order_id: "", amount: "", coupon: "" });
  const { busy, run } = useAction();
  const toast = useToast();
  return (
    <Modal open={open} onClose={onClose} title="Lançar pedido" footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const r: any = await run("m", () => api.post("/api/a/sales", { ...f, amount: f.amount.replace(",", ".") })); if (r) { toast.ok(r.duplicated ? "Esse pedido já estava lançado" : r.attributed ? `Venda atribuída ao creator do cupom${r.commission ? ` · comissão ${brl(r.commission)}` : ""}` : "Venda lançada sem creator"); setF({ brand_id: "", order_id: "", amount: "", coupon: "" }); onClose(); onDone(); } }}>Lançar</Button></>}>
      <div className="grid gap-3">
        <Field label="Marca"><Select value={f.brand_id} onChange={(e) => setF({ ...f, brand_id: e.target.value })}><option value="">Escolha</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Número do pedido"><Input value={f.order_id} onChange={(e) => setF({ ...f, order_id: e.target.value })} /></Field>
        <Field label="Valor (R$)"><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Cupom usado"><Input value={f.coupon} onChange={(e) => setF({ ...f, coupon: e.target.value.toUpperCase() })} placeholder="Ex.: ANA10" /></Field>
      </div>
    </Modal>
  );
}

function ImportSales({ open, onClose, brands, onDone }: { open: boolean; onClose: () => void; brands: any[]; onDone: () => void }) {
  const [brand, setBrand] = useState("");
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const toast = useToast();
  const parse = () => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const sep = lines[0]!.includes(";") ? ";" : lines[0]!.includes("\t") ? "\t" : ",";
    const head = lines[0]!.split(sep).map((h) => h.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    return lines.slice(1).map((l) => Object.fromEntries(l.split(sep).map((v, i) => [head[i] ?? `c${i}`, v.trim()])));
  };
  const rows = parse();
  return (
    <Modal open={open} onClose={onClose} title="Importar vendas por planilha" wide footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={Boolean(busy)} disabled={!rows.length || !brand} onClick={async () => { const r: any = await run("i", () => api.post("/api/a/sales/import", { brand_id: brand, rows })); if (r) { toast.ok(`${r.imported} pedido(s) importado(s), ${r.attributed} com creator`); setText(""); onClose(); onDone(); } }}>Importar {rows.length || ""}</Button></>}>
      <div className="grid gap-3">
        <Field label="Marca"><Select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Escolha</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Cole a planilha (com cabeçalho)" hint="Colunas: pedido, valor, cupom, data, status. Copie do Excel ou Google Planilhas e cole aqui.">
          <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"pedido;valor;cupom;data;status\n10231;189,90;ANA10;02/12/2026;pago\n10232;94,50;;02/12/2026;pago"} className="font-mono text-[13px]" />
        </Field>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-brand">
            <FileSpreadsheet className="h-4 w-4" /> Ou escolha um arquivo .csv
            <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); e.target.value = ""; }} />
          </label>
        </div>
        {rows.length > 0 && <p className="text-sm text-ink-3">{rows.length} linha(s) prontas para importar.</p>}
      </div>
    </Modal>
  );
}

/* ---------------- Resultados ---------------- */
export function Results() {
  const [brand, setBrand] = useState("");
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/results${brand ? `?brand_id=${brand}` : ""}`), [brand]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const t = data.totals;
  return (
    <div>
      <PageHeader
        title="Resultados"
        subtitle={`Retorno = vendas com cupom + mídia equivalente (visualizações × CPM de ${brl(data.cpm)}) ÷ custo com creators.`}
        actions={<Select value={brand} onChange={(e) => setBrand(e.target.value)} className="!w-auto"><option value="">Todas as marcas</option>{(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Vídeos aprovados" value={num(t.videos)} />
        <Stat label="Visualizações" value={compact(t.views)} hint={`mídia ${brl(t.media)}`} />
        <Stat label="Vendas" value={brl(t.revenue)} hint={`${num(t.orders)} pedidos · ${num(t.clicks)} cliques`} tone="ok" />
        <Stat label="Custo com creators" value={brl(t.cost)} tone="coral" />
        <div className="rounded-2xl bg-night p-4 text-white"><p className="text-[13px] font-semibold text-white/60">Retorno</p><p className="mt-1 text-3xl font-extrabold text-coral">{t.roi ? `${t.roi}×` : "—"}</p><p className="text-xs text-white/50">para cada R$ 1 investido</p></div>
      </div>
      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card title="Vendas por mês"><Bars data={data.months.map((m: any) => ({ label: m.label, value: m.revenue }))} format={(v) => compact(v)} color="var(--color-ok)" /></Card>
        <Card title="Vídeos aprovados por mês"><Bars data={data.months.map((m: any) => ({ label: m.label, value: m.videos }))} /></Card>
      </div>
      <Card pad={false} title={<span className="px-1">Por creator</span>} action={<Button size="sm" variant="outline" onClick={() => downloadCsv("resultados.csv", ["Creator", "Vídeos", "Visualizações", "Cliques", "Pedidos", "Vendas", "Mídia", "Custo", "Retorno"], data.creators.map((c: any) => [c.name, c.videos, c.views, c.clicks, c.orders, c.revenue, c.media, c.cost, c.roi]))}><Download className="h-3.5 w-3.5" /> CSV</Button>}>
        <Table head={["Creator", "Vídeos", "Visualizações", "Cliques", "Pedidos", "Vendas", "Custo", "Retorno"]} empty={data.creators.length === 0 ? "Sem resultados ainda." : undefined}>
          {data.creators.map((c: any) => (
            <tr key={c.id}>
              <td className={td}><Link to={`/agencia/creators/${c.id}`} className="flex items-center gap-2 font-bold whitespace-nowrap"><Avatar name={c.name} color={c.color} size={28} />{c.name}</Link></td>
              <td className={td}>{c.videos}</td>
              <td className={td}>{compact(c.views)}</td>
              <td className={td}>{num(c.clicks)}</td>
              <td className={td}>{num(c.orders)}</td>
              <td className={td + " font-bold whitespace-nowrap"}>{brl(c.revenue)}</td>
              <td className={td + " whitespace-nowrap"}>{brl(c.cost)}</td>
              <td className={td}>{c.roi ? <Badge tone={c.roi >= 3 ? "green" : c.roi >= 1 ? "yellow" : "red"}>{c.roi}×</Badge> : "—"}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
