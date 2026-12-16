import { useEffect, useState } from "react";
import { Bot, Plus, Trash2 } from "lucide-react";
import { ago, api } from "../../api";
import { Badge, Button, Card, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Table, td, Textarea, Toggle, useAction, useApi } from "../../components/ui";
import { useSession } from "../../session";

const ROLES: Record<string, string> = { admin: "Administrador", atendimento: "Atendimento", financeiro: "Financeiro" };

export function SettingsPage() {
  const [tab, setTab] = useState("geral");
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/settings"));
  const [s, setS] = useState<any>(null);
  const { busy, run } = useAction();
  useEffect(() => { if (data) setS(data.settings); }, [data]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!s) return <Loading />;
  const set = (k: string, v: any) => setS((x: any) => ({ ...x, [k]: v }));
  const save = () => run("s", () => api.put("/api/a/settings", { settings: s }), "Configurações salvas");
  return (
    <div>
      <PageHeader title="Configurações" actions={tab !== "equipe" && tab !== "regras" && <Button loading={busy === "s"} onClick={save}>Salvar</Button>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: "geral", label: "Geral" }, { key: "equipe", label: "Equipe" }, { key: "ia", label: "IA e checagem" }, { key: "regras", label: "O que a IA aprendeu" }]} />
      {tab === "geral" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Agência">
            <div className="grid gap-4">
              <Field label="Nome que aparece para creators e marcas"><Input value={s.agency_name} onChange={(e) => set("agency_name", e.target.value)} /></Field>
              <Field label="Cachê padrão por vídeo (R$)"><Input inputMode="decimal" value={s.default_fee} onChange={(e) => set("default_fee", Number(e.target.value.replace(",", ".")) || 0)} /></Field>
              <Field label="Termos que o creator aceita em cada campanha"><Textarea rows={5} value={s.creator_terms} onChange={(e) => set("creator_terms", e.target.value)} /></Field>
            </div>
          </Card>
          <Card title="Pagamentos e indicação">
            <div className="grid gap-4">
              <Field label="Valor mínimo para o creator pedir saque (R$)"><Input inputMode="decimal" value={s.min_payout} onChange={(e) => set("min_payout", Number(e.target.value) || 0)} /></Field>
              <Field label="Indicação: % das comissões de quem o creator indicou" hint="Pago pela agência, não sai do creator indicado."><Input inputMode="decimal" value={s.referral_pct} onChange={(e) => set("referral_pct", Number(e.target.value) || 0)} /></Field>
            </div>
          </Card>
          <Card title="WhatsApp">
            <div className="grid gap-4">
              <Field label="Link da comunidade (vai na mensagem de boas-vindas)"><Input value={s.community_link} onChange={(e) => set("community_link", e.target.value)} placeholder="https://chat.whatsapp.com/..." /></Field>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><div><p className="text-sm font-bold">Pôr nos grupos ao aprovar</p><p className="text-xs text-ink-3">Usa os grupos marcados como "Auto" na Central de WhatsApp.</p></div><Toggle checked={s.wa_auto_add} onChange={(v) => set("wa_auto_add", v)} /></div>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Grupos: mín. (s)"><Input type="number" value={s.wa_group_delay_min} onChange={(e) => set("wa_group_delay_min", Number(e.target.value))} /></Field>
                <Field label="Grupos: máx. (s)"><Input type="number" value={s.wa_group_delay_max} onChange={(e) => set("wa_group_delay_max", Number(e.target.value))} /></Field>
                <Field label="Privado: intervalo (s)"><Input type="number" value={s.wa_dm_gap} onChange={(e) => set("wa_dm_gap", Number(e.target.value))} /></Field>
              </div>
            </div>
          </Card>
        </div>
      )}
      {tab === "equipe" && <Team />}
      {tab === "ia" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={<span className="flex items-center gap-2"><Bot className="h-4.5 w-4.5 text-brand" /> Parecer da IA</span>}>
            <div className="grid gap-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><div><p className="text-sm font-bold">Usar IA na fila de aprovação</p><p className="text-xs text-ink-3">Dá nota e sugere ajustes. O time sempre decide.</p></div><Toggle checked={s.ai_enabled} onChange={(v) => set("ai_enabled", v)} /></div>
              <Field label="Serviço" hint="Os dois têm plano gratuito. Gemini: aistudio.google.com · Groq: console.groq.com"><Select value={s.ai_provider} onChange={(e) => set("ai_provider", e.target.value)}><option value="gemini">Google Gemini (gratuito)</option><option value="groq">Groq (gratuito)</option><option value="none">Nenhum</option></Select></Field>
              {s.ai_provider === "gemini" && <Field label="Chave do Gemini"><Input value={s.gemini_api_key} onChange={(e) => set("gemini_api_key", e.target.value)} placeholder="AIza..." /></Field>}
              {s.ai_provider === "groq" && <Field label="Chave do Groq"><Input value={s.groq_api_key} onChange={(e) => set("groq_api_key", e.target.value)} placeholder="gsk_..." /></Field>}
              <Field label="Modelo (opcional)" hint="Em branco usa o padrão."><Input value={s.ai_model} onChange={(e) => set("ai_model", e.target.value)} /></Field>
            </div>
          </Card>
          <Card title="Checagem automática do vídeo">
            <div className="grid gap-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><p className="text-sm font-bold">Conferir se é vertical 9:16</p><Toggle checked={s.check_vertical} onChange={(v) => set("check_vertical", v)} /></div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><p className="text-sm font-bold">Conferir menção da marca na legenda</p><Toggle checked={s.check_mention} onChange={(v) => set("check_mention", v)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Duração mínima padrão (s)"><Input type="number" value={s.check_min_seconds} onChange={(e) => set("check_min_seconds", Number(e.target.value))} /></Field>
                <Field label="Duração máxima padrão (s)"><Input type="number" value={s.check_max_seconds} onChange={(e) => set("check_max_seconds", Number(e.target.value))} /></Field>
              </div>
              <p className="text-xs text-ink-3">A campanha pode ter duração própria; ela vale no lugar desta.</p>
            </div>
          </Card>
        </div>
      )}
      {tab === "regras" && <Rules />}
    </div>
  );
}

function Team() {
  const { me } = useSession();
  const { data, reload } = useApi(() => api.get("/api/a/team"));
  const [add, setAdd] = useState<any>(null);
  const { busy, run } = useAction();
  if (!data) return <Loading />;
  return (
    <>
      <div className="mb-3 flex justify-end"><Button onClick={() => setAdd({ name: "", email: "", team_role: "atendimento" })}><Plus className="h-4 w-4" /> Adicionar pessoa</Button></div>
      <Card pad={false}>
        <Table head={["Nome", "E-mail", "Papel", "Último acesso", "Ativo"]}>
          {data.map((u: any) => (
            <tr key={u.id}>
              <td className={td + " font-bold"}>{u.name} {u.id === me?.user.id && <Badge>você</Badge>}</td>
              <td className={td}>{u.email}</td>
              <td className={td}>
                <Select value={u.team_role} disabled={u.id === me?.user.id} onChange={async (e) => { await run("r", () => api.put(`/api/a/users/${u.id}`, { team_role: e.target.value }), "Papel alterado"); reload(); }} className="!w-auto !py-1.5 text-[13px]">
                  {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </td>
              <td className={td + " text-ink-3"}>{u.last_login_at ? ago(u.last_login_at) : "nunca"}</td>
              <td className={td}><Toggle checked={Boolean(u.active)} onChange={async (v) => { if (u.id === me?.user.id) return; await run("a", () => api.put(`/api/a/users/${u.id}`, { active: v }), v ? "Acesso liberado" : "Acesso bloqueado"); reload(); }} /></td>
            </tr>
          ))}
        </Table>
        <div className="border-t border-line px-5 py-3 text-[13px] text-ink-3"><b>Administrador</b>: tudo. <b>Atendimento</b>: creators, campanhas, aprovações e WhatsApp, sem financeiro e configurações. <b>Financeiro</b>: atendimento + pagamentos.</div>
      </Card>
      <Modal open={Boolean(add)} onClose={() => setAdd(null)} title="Adicionar pessoa da agência" footer={<><Button variant="ghost" onClick={() => setAdd(null)}>Cancelar</Button><Button loading={Boolean(busy)} onClick={async () => { const ok = await run("n", () => api.post("/api/a/team", add), "Pessoa adicionada. Ela entra com o e-mail."); if (ok !== undefined) { setAdd(null); reload(); } }}>Adicionar</Button></>}>
        {add && (
          <div className="grid gap-3">
            <Field label="Nome"><Input value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /></Field>
            <Field label="E-mail"><Input type="email" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} /></Field>
            <Field label="Papel"><Select value={add.team_role} onChange={(e) => setAdd({ ...add, team_role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          </div>
        )}
      </Modal>
    </>
  );
}

function Rules() {
  const { data, reload } = useApi(() => api.get("/api/a/review-rules"));
  const { run } = useAction();
  if (!data) return <Loading />;
  return (
    <Card pad={false}>
      <p className="border-b border-line px-5 py-3 text-sm text-ink-3">Cada vez que alguém liga "Ensinar a IA" na aprovação, a regra entra aqui e passa a ser usada nos próximos pareceres.</p>
      <Table head={["Regra", "Vale para", "Criada", ""]} empty={data.length === 0 ? "Nada ainda." : undefined}>
        {data.map((r: any) => (
          <tr key={r.id}>
            <td className={td}>{r.text}</td>
            <td className={td}>{r.brand ?? <Badge tone="purple">Todas as marcas</Badge>}</td>
            <td className={td + " text-ink-3"}>{ago(r.created_at)}</td>
            <td className={td}><Button size="sm" variant="ghost" aria-label="Apagar" onClick={async () => { await run("d", () => api.del(`/api/a/review-rules/${r.id}`), "Regra apagada"); reload(); }}><Trash2 className="h-3.5 w-3.5" /></Button></td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
