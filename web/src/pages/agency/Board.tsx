import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Package } from "lucide-react";
import { api, until } from "../../api";
import { BrandTag } from "../../components/domain";
import { Avatar, Badge, cx, ErrorBox, Loading, PageHeader, Select, useAction, useApi } from "../../components/ui";

const COLORS: Record<string, string> = {
  convidado: "#847e9b", aceito: "#1c7ed6", produto_enviado: "#1c7ed6", gravando: "#5b3fd6", revisao_interna: "#d98a00", revisao_marca: "#ff6b4a", ajustes: "#d9363e", aprovado: "#0f9d58",
};

export function Board() {
  const nav = useNavigate();
  const [brand, setBrand] = useState("");
  const { data, error, loading, reload } = useApi(() => api.get(`/api/a/board${brand ? `?brand_id=${brand}` : ""}`), [brand], 20000);
  const { data: brands } = useApi(() => api.get("/api/a/brands"));
  const { run } = useAction();
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const move = async (id: number, stage: string) => {
    await run("move", () => api.post(`/api/a/assignments/${id}/stage`, { stage }));
    reload();
  };
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const nowMs = Date.now() + ((window as any).__RK_CLOCK__ ?? 0);
  return (
    <div>
      <PageHeader
        title="Quadro de produção"
        subtitle="Cada cartão é um creator numa campanha. Arraste para mudar de etapa; o creator e a marca acompanham pelo app."
        actions={
          <Select value={brand} onChange={(e) => setBrand(e.target.value)} className="w-48" aria-label="Filtrar por marca">
            <option value="">Todas as marcas</option>
            {(brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        }
      />
      <div className="scroll-x -mx-4 px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex gap-3" style={{ minWidth: data.stages.length * 250 }}>
          {data.stages.map((s: any) => {
            const items = data.items.filter((i: any) => i.stage === s.key);
            return (
              <div
                key={s.key}
                onDragOver={(e) => (e.preventDefault(), setOver(s.key))}
                onDragLeave={() => setOver(null)}
                onDrop={() => {
                  if (drag) void move(drag, s.key);
                  setDrag(null);
                  setOver(null);
                }}
                className={cx("flex w-[250px] shrink-0 flex-col rounded-2xl bg-ink/[0.035] p-2 transition", over === s.key && "bg-brand/10 ring-2 ring-brand/30")}
              >
                <div className="mb-2 flex items-center justify-between px-2 pt-1">
                  <span className="flex items-center gap-2 text-[13px] font-extrabold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[s.key] }} />{s.label}</span>
                  <span className="text-xs font-bold text-ink-3">{items.length}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {items.map((i: any) => {
                    const late = i.due_at && new Date(i.due_at).getTime() < nowMs && !["aprovado", "revisao_interna", "revisao_marca"].includes(i.stage);
                    return (
                      <div
                        key={i.id}
                        draggable
                        onDragStart={() => setDrag(i.id)}
                        onClick={() => nav(i.content_id && ["revisao_interna", "revisao_marca", "ajustes"].includes(i.stage) ? `/agencia/aprovacoes/${i.content_id}` : `/agencia/campanhas/${i.campaign_id}`)}
                        className="cursor-pointer rounded-xl border border-line bg-panel p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-brand/40"
                      >
                        <div className="flex items-start gap-2.5">
                          {i.thumb ? <img src={i.thumb} alt="" className="h-14 w-8 shrink-0 rounded-md object-cover" /> : <Avatar name={i.creator} color={i.creator_color} size={32} />}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13.5px] font-bold">{i.creator}</p>
                            <p className="line-clamp-2 text-[12.5px] text-ink-2">{i.campaign}</p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                          <BrandTag name={i.brand} color={i.brand_color} />
                          {i.stage !== "aprovado" && i.due_at && <Badge tone={late ? "red" : "gray"}>{until(i.due_at)}</Badge>}
                        </div>
                        {i.ship_status === "a_enviar" && <p className="mt-2 flex items-center gap-1 text-[12px] font-semibold text-coral"><Package className="h-3.5 w-3.5" /> Produto a enviar</p>}
                        <select
                          aria-label="Mover para"
                          value={i.stage}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => void move(i.id, e.target.value)}
                          className="mt-2 w-full rounded-lg border border-line bg-bg px-2 py-1 text-xs font-semibold text-ink-2 lg:hidden"
                        >
                          {data.stages.map((x: any) => <option key={x.key} value={x.key}>{x.label}</option>)}
                        </select>
                      </div>
                    );
                  })}
                  {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-ink-3">Nada aqui</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
