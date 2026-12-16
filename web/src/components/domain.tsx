import { useRef, useState, type ReactNode } from "react";
import { Bell, Film, Loader2, Play, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { ago, api, uploadFile, type UploadResult } from "../api";
import { Badge, Button, cx, useApi, useToast, type Tone } from "./ui";

export const NICHES = ["Fitness", "Beleza", "Skincare", "Moda", "Lifestyle", "Culinária", "Casa", "Organização", "Pet", "Maternidade", "Tech", "Humor", "Viagem", "Games", "Finanças"];
export const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");

export const STAGE: Record<string, { label: string; tone: Tone }> = {
  convidado: { label: "Convidado", tone: "gray" },
  aceito: { label: "Aceito", tone: "blue" },
  produto_enviado: { label: "Produto enviado", tone: "blue" },
  gravando: { label: "Gravando", tone: "purple" },
  revisao_interna: { label: "Revisão da agência", tone: "yellow" },
  revisao_marca: { label: "Com a marca", tone: "coral" },
  ajustes: { label: "Ajustes", tone: "red" },
  aprovado: { label: "Aprovado", tone: "green" },
  recusou: { label: "Recusou", tone: "gray" },
};
export const CAMPAIGN: Record<string, { label: string; tone: Tone }> = {
  solicitada: { label: "Pedido da marca", tone: "coral" },
  aberta: { label: "Convites abertos", tone: "blue" },
  producao: { label: "Em produção", tone: "purple" },
  concluida: { label: "Concluída", tone: "green" },
  cancelada: { label: "Cancelada", tone: "gray" },
};
export const CONTENT: Record<string, { label: string; tone: Tone }> = {
  revisao_interna: { label: "Revisão da agência", tone: "yellow" },
  revisao_marca: { label: "Com a marca", tone: "coral" },
  ajustes: { label: "Ajustes pedidos", tone: "red" },
  aprovado: { label: "Aprovado", tone: "green" },
  recusado: { label: "Recusado", tone: "gray" },
  substituido: { label: "Versão anterior", tone: "gray" },
};
export const PAYOUT: Record<string, { label: string; tone: Tone }> = {
  solicitado: { label: "Pedido", tone: "yellow" },
  aprovado: { label: "Aprovado", tone: "blue" },
  pago: { label: "Pago", tone: "green" },
  recusado: { label: "Recusado", tone: "red" },
};
export const EARN: Record<string, string> = { cache: "Cachê", comissao: "Comissão", indicacao: "Indicação", fixo: "Fixo do contrato", bonus: "Bônus" };
export const EARN_STATUS: Record<string, { label: string; tone: Tone }> = {
  a_liberar: { label: "A liberar", tone: "yellow" },
  liberado: { label: "Disponível", tone: "green" },
  em_pagamento: { label: "Em pagamento", tone: "blue" },
  pago: { label: "Pago", tone: "gray" },
  cancelado: { label: "Cancelado", tone: "red" },
};
export const USAGE: Record<string, string> = { organico: "Orgânico", anuncios: "Anúncios", ambos: "Orgânico e anúncios" };
export const CREATOR_STATUS: Record<string, { label: string; tone: Tone }> = {
  pendente: { label: "Em análise", tone: "yellow" },
  ativo: { label: "Ativo", tone: "green" },
  pausado: { label: "Pausado", tone: "gray" },
  recusado: { label: "Recusado", tone: "red" },
};
export const WA_STATUS: Record<string, { label: string; tone: Tone }> = {
  fora: { label: "Fora da comunidade", tone: "gray" },
  convidado: { label: "Convite enviado", tone: "yellow" },
  na_comunidade: { label: "Na comunidade", tone: "green" },
};

export const StatusBadge = ({ map, value }: { map: Record<string, { label: string; tone: Tone }>; value: string }) => <Badge tone={map[value]?.tone ?? "gray"}>{map[value]?.label ?? value}</Badge>;

export function LevelBadge({ level }: { level: { name: string; color: string } }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold" style={{ background: `${level.color}1f`, color: level.color }}>
      ◆ {level.name}
    </span>
  );
}

export function BrandTag({ name, color }: { name: string; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color ?? "#5b3fd6" }} />
      {name}
    </span>
  );
}

/** Miniatura vertical do vídeo. */
export function VideoThumb({ src, thumb, className, children, onClick, playable = true }: { src?: string | null; thumb?: string | null; className?: string; children?: ReactNode; onClick?: () => void; playable?: boolean }) {
  return (
    <div onClick={onClick} className={cx("group relative aspect-[9/16] overflow-hidden rounded-xl bg-gradient-to-b from-brand to-night", onClick && "cursor-pointer", className)}>
      {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" /> : src ? <video src={src} className="h-full w-full object-cover" muted preload="metadata" /> : <Film className="absolute inset-0 m-auto h-8 w-8 text-white/40" />}
      {playable && onClick && (
        <span className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-night opacity-90 shadow transition group-hover:scale-105">
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </span>
      )}
      {children}
    </div>
  );
}

/** Botão de envio de arquivo com progresso. */
export function Uploader({ accept = "video/*", label = "Enviar vídeo", onDone, variant = "primary", size = "md" }: { accept?: string; label?: string; onDone: (r: UploadResult & { file: File }) => void; variant?: "primary" | "outline" | "coral"; size?: "sm" | "md" | "lg" }) {
  const ref = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const toast = useToast();
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setPct(0);
          try {
            const r = await uploadFile(file, setPct);
            onDone({ ...r, file });
          } catch (err) {
            toast.error(err);
          } finally {
            setPct(null);
          }
        }}
      />
      <Button variant={variant} size={size} onClick={() => ref.current?.click()} disabled={pct !== null}>
        {pct !== null ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {pct !== null ? `Enviando ${pct}%` : label}
      </Button>
    </>
  );
}

export function NotificationsBell({ dark, base }: { dark?: boolean; base?: string }) {
  const [open, setOpen] = useState(false);
  const { data, reload } = useApi<any[]>(() => api.get("/api/notifications"), [], 30000);
  const unread = (data ?? []).filter((n) => !n.read).length;
  return (
    <div className="relative">
      <button
        aria-label="Avisos"
        onClick={async () => {
          setOpen(!open);
          if (!open && unread) {
            await api.post("/api/notifications/read");
            setTimeout(reload, 1500);
          }
        }}
        className={cx("relative rounded-xl p-2 transition", dark ? "text-white/80 hover:bg-white/10" : "text-ink-2 hover:bg-soft")}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-line bg-panel text-ink shadow-2xl">
            <p className="border-b border-line px-4 py-3 text-sm font-bold">Avisos</p>
            <div className="max-h-[60vh] overflow-y-auto">
              {(data ?? []).length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-3">Convites, aprovações e novidades aparecem aqui.</p>}
              {(data ?? []).map((n) => (
                <Link key={n.id} to={(base ?? "") + (n.link ?? "")} onClick={() => setOpen(false)} className={cx("block border-b border-line px-4 py-3 last:border-0 hover:bg-soft", !n.read && "bg-brand/5")}>
                  <p className="text-sm font-semibold">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-[13px] text-ink-3">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-ink-3">{ago(n.created_at)}</p>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Barras simples (HTML) para séries curtas. */
export function Bars({ data, color = "var(--color-brand)", format = (v: number) => String(v), height = 140 }: { data: { label: string; value: number }[]; color?: string; format?: (v: number) => string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-1.5 sm:gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[10.5px] font-semibold whitespace-nowrap text-ink-3">{d.value ? format(d.value) : ""}</span>
          <div className="w-full max-w-10 rounded-t-md" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 4 : 2, background: d.value ? color : "var(--color-line)" }} />
          <span className="truncate text-[10.5px] text-ink-3">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Endereço do creator em uma linha (chaves: cep, rua, numero, complemento, bairro, cidade, uf). */
export function addressText(a: any, city?: string, uf?: string) {
  if (!a) return "Endereço não informado";
  return [`${a.rua ?? ""}, ${a.numero ?? ""}${a.complemento ? ` ${a.complemento}` : ""}`, a.bairro, `${a.cidade ?? city ?? ""}/${a.uf ?? uf ?? ""}`, a.cep && `CEP ${a.cep}`].filter(Boolean).join(" · ");
}
