import { useState } from "react";
import { Link } from "react-router-dom";
import { Gift, Medal, Plus, Target, Trophy } from "lucide-react";
import { api, ago, brl } from "../../api";
import { LevelBadge } from "../../components/domain";
import { Avatar, Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Progress, Select, Tabs, Table, td, Textarea, Toggle, useAction, useApi } from "../../components/ui";

const KIND: Record<string, string> = { manual: "Com comprovação", conteudos: "Conteúdos aprovados", vendas: "Vendas com cupom" };

export function Engagement() {
  const { data, error, loading, reload } = useApi(() => api.get("/api/a/engagement"));
  const [tab, setTab] = useState("ranking");
  const [mission, setMission] = useState<any>(null);
  const [reward, setReward] = useState<any>(null);
  const { busy, run } = useAction();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const pendingRed = data.redemptions.filter((d: any) => d.status === "solicitado");
  const act = async (key: string, fn: () => Promise<any>, ok: string) => {
    await run(key, fn, ok);
    reload();
  };
  return (
    <div>
      <PageHeader title="Engajamento" subtitle="Pontos, níveis, missões e recompensas para manter a comunidade ativa." />
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {data.levels.map((l: any, i: number) => (
          <div key={l.name} className="min-w-36 flex-1 rounded-2xl border border-line bg-panel p-3">
            <LevelBadge level={l} />
            <p className="mt-1.5 text-sm font-bold">{l.min} pts{data.levels[i + 1] ? ` a ${data.levels[i + 1].min - 1}` : "+"}</p>
            <p className="text-xs text-ink-3">{data.ranking.filter((r: any) => r.level.name === l.name).length} creator(s)</p>
          </div>
        ))}
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[
        { key: "ranking", label: "Ranking" },
        { key: "missoes", label: "Missões", count: data.pending.length || undefined },
        { key: "recompensas", label: "Recompensas", count: pendingRed.length || undefined },
      ]} />
      {tab === "ranking" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.6fr]">
          <div className="space-y-3">
            {data.ranking.slice(0, 3).map((r: any, i: number) => (
              <div key={r.id} className={cx("flex items-center gap-3 rounded-2xl p-4", i === 0 ? "bg-night text-white" : "border border-line bg-panel")}>
                <span className={cx("flex h-10 w-10 items-center justify-center rounded-full text-lg font-extrabold", i === 0 ? "bg-coral text-white" : "bg-soft")}>{i + 1}º</span>
                <Avatar name={r.name} color={r.color} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{r.name}</p>
                  <p className={cx("text-xs", i === 0 ? "text-white/60" : "text-ink-3")}>{r.points} pts · +{r.month_points} nos últimos 30 dias</p>
                </div>
                <Medal className={cx("h-6 w-6", i === 0 ? "text-coral" : "text-ink-3")} />
              </div>
            ))}
          </div>
          <Card pad={false}>
            <Table head={["#", "Creator", "Nível", "Pontos", "30 dias", "Vídeos", "Vendas"]}>
              {data.ranking.map((r: any) => (
                <tr key={r.id}>
                  <td className={td + " font-bold text-ink-3"}>{r.position}</td>
                  <td className={td}><Link to={`/agencia/creators/${r.id}`} className="flex items-center gap-2 font-bold whitespace-nowrap"><Avatar name={r.name} color={r.color} size={28} />{r.name}</Link></td>
                  <td className={td}><LevelBadge level={r.level} /><Progress value={r.level.progress} color={r.level.color} className="mt-1 w-20" /></td>
                  <td className={td + " font-bold"}>{r.points}</td>
                  <td className={td + " text-ok"}>+{r.month_points}</td>
                  <td className={td}>{r.videos}</td>
                  <td className={td + " whitespace-nowrap"}>{brl(r.sales)}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>
      )}
      {tab === "missoes" && (
        <div className="space-y-5">
          {data.pending.length > 0 && (
            <Card title="Comprovações para validar">
              <div className="space-y-2">
                {data.pending.map((p: any) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-soft p-3">
                    <Avatar name={p.creator} color={p.color} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{p.creator} · {p.title}</p>
                      <p className="text-[13px] break-all text-ink-2">{p.proof}</p>
                      <p className="text-[11px] text-ink-3">{ago(p.created_at)}</p>
                    </div>
                    <Button size="sm" loading={busy === `v${p.id}`} onClick={() => act(`v${p.id}`, () => api.post(`/api/a/missions/progress/${p.id}`, { decision: "validar" }), `+${p.points} pontos para ${p.creator}`)}>Validar +{p.points}</Button>
                    <Button size="sm" variant="ghost" onClick={() => act(`r${p.id}`, () => api.post(`/api/a/missions/progress/${p.id}`, { decision: "recusar" }), "Comprovação recusada")}>Recusar</Button>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <div className="flex justify-end"><Button onClick={() => setMission({ title: "", description: "", points: 100, kind: "manual", target: 1 })}><Plus className="h-4 w-4" /> Nova missão</Button></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.missions.map((m: any) => (
              <Card key={m.id} className={cx(!m.active && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand"><Target className="h-5 w-5" /></span>
                  <Toggle checked={Boolean(m.active)} onChange={(v) => act(`m${m.id}`, () => api.put(`/api/a/missions/${m.id}`, { active: v }), v ? "Missão ativada" : "Missão pausada")} />
                </div>
                <p className="mt-2 font-bold">{m.title}</p>
                <p className="text-sm text-ink-2">{m.description}</p>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <Badge tone="purple">+{m.points} pts</Badge>
                  <span className="text-ink-3">{KIND[m.kind]}{m.kind !== "manual" ? ` · meta ${m.target}` : ""}</span>
                </div>
                <p className="mt-2 text-xs text-ink-3">{m.done} creator(s) concluíram</p>
              </Card>
            ))}
          </div>
        </div>
      )}
      {tab === "recompensas" && (
        <div className="space-y-5">
          {pendingRed.length > 0 && (
            <Card title="Resgates para entregar">
              {pendingRed.map((d: any) => (
                <div key={d.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <Avatar name={d.creator} color={d.color} size={32} />
                  <p className="min-w-0 flex-1 text-sm"><b>{d.creator}</b> resgatou <b>{d.title}</b> ({d.cost} pts) · {ago(d.created_at)}</p>
                  <Button size="sm" onClick={() => act(`e${d.id}`, () => api.post(`/api/a/redemptions/${d.id}`, { decision: "entregar" }), "Marcado como entregue")}>Entregue</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(`x${d.id}`, () => api.post(`/api/a/redemptions/${d.id}`, { decision: "recusar" }), "Resgate recusado, pontos devolvidos")}>Recusar</Button>
                </div>
              ))}
            </Card>
          )}
          <div className="flex justify-end"><Button onClick={() => setReward({ title: "", description: "", cost: 500, stock: "" })}><Plus className="h-4 w-4" /> Nova recompensa</Button></div>
          {data.rewards.length === 0 ? <Card><Empty icon={<Gift className="h-6 w-6" />} title="Nenhuma recompensa" /></Card> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {data.rewards.map((r: any) => (
                <Card key={r.id} className={cx(!r.active && "opacity-60")}>
                  <div className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-coral/12 text-coral"><Trophy className="h-5 w-5" /></span>
                    <Toggle checked={Boolean(r.active)} onChange={(v) => act(`w${r.id}`, () => api.put(`/api/a/rewards/${r.id}`, { active: v }), v ? "Recompensa ativa" : "Recompensa pausada")} />
                  </div>
                  <p className="mt-2 font-bold">{r.title}</p>
                  <p className="text-sm text-ink-2">{r.description}</p>
                  <p className="mt-2 text-lg font-extrabold text-brand">{r.cost} pts</p>
                  <p className="text-xs text-ink-3">{r.stock === null ? "Sem limite" : `${r.stock} em estoque`} · {r.redeemed} resgate(s)</p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
      <Modal open={Boolean(mission)} onClose={() => setMission(null)} title="Nova missão" footer={<><Button variant="ghost" onClick={() => setMission(null)}>Cancelar</Button><Button onClick={async () => { const ok = await run("nm", () => api.post("/api/a/missions", mission), "Missão criada. Os creators já veem no app."); if (ok !== undefined) { setMission(null); reload(); } }}>Criar</Button></>}>
        {mission && (
          <div className="grid gap-3">
            <Field label="Nome"><Input value={mission.title} onChange={(e) => setMission({ ...mission, title: e.target.value })} placeholder="Ex.: Poste um stories com o seu cupom" /></Field>
            <Field label="Como funciona"><Textarea rows={2} value={mission.description} onChange={(e) => setMission({ ...mission, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tipo"><Select value={mission.kind} onChange={(e) => setMission({ ...mission, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Pontos"><Input type="number" value={mission.points} onChange={(e) => setMission({ ...mission, points: e.target.value })} /></Field>
            </div>
            {mission.kind !== "manual" && <Field label={mission.kind === "vendas" ? "Meta de vendas no mês" : "Meta de conteúdos aprovados"} hint="A plataforma valida sozinha quando o creator bate a meta."><Input type="number" value={mission.target} onChange={(e) => setMission({ ...mission, target: e.target.value })} /></Field>}
          </div>
        )}
      </Modal>
      <Modal open={Boolean(reward)} onClose={() => setReward(null)} title="Nova recompensa" footer={<><Button variant="ghost" onClick={() => setReward(null)}>Cancelar</Button><Button onClick={async () => { const ok = await run("nr", () => api.post("/api/a/rewards", reward), "Recompensa criada"); if (ok !== undefined) { setReward(null); reload(); } }}>Criar</Button></>}>
        {reward && (
          <div className="grid gap-3">
            <Field label="Nome"><Input value={reward.title} onChange={(e) => setReward({ ...reward, title: e.target.value })} placeholder="Ex.: Kit de iluminação" /></Field>
            <Field label="Descrição"><Textarea rows={2} value={reward.description} onChange={(e) => setReward({ ...reward, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Custo em pontos"><Input type="number" value={reward.cost} onChange={(e) => setReward({ ...reward, cost: e.target.value })} /></Field>
              <Field label="Estoque" hint="Em branco = sem limite"><Input type="number" value={reward.stock} onChange={(e) => setReward({ ...reward, stock: e.target.value })} /></Field>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
