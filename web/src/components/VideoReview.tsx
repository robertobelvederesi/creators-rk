import { useEffect, useRef, useState } from "react";
import { Clock, MessageSquare, Pause, Play } from "lucide-react";
import { ago, fmtSec } from "../api";
import { Avatar, Button, cx, Textarea } from "./ui";

export interface Comment {
  id: number;
  author: string;
  side: string;
  at_seconds: number | null;
  text: string;
  created_at: string;
  content_id: number;
}

const SIDE: Record<string, { label: string; color: string }> = {
  agencia: { label: "Agência", color: "#5b3fd6" },
  marca: { label: "Marca", color: "#ff6b4a" },
  creator: { label: "Creator", color: "#0e9f8a" },
};

/** Player do vídeo com comentários marcados no tempo (estilo Frame.io). */
export function VideoReview({ content, comments, onComment, canComment = true, compact }: { content: any; comments: Comment[]; onComment?: (text: string, at: number | null) => Promise<void>; canComment?: boolean; compact?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [text, setText] = useState("");
  const [atTime, setAtTime] = useState(true);
  const [sending, setSending] = useState(false);
  const [broken, setBroken] = useState(false);
  const real = Boolean(content.url) && !broken;
  const duration = content.duration || 30;

  // Sem arquivo de vídeo (exemplos do protótipo): simula a reprodução sobre a miniatura
  useEffect(() => {
    if (real || !playing) return;
    const id = setInterval(() => setT((x) => (x + 0.25 >= duration ? (setPlaying(false), duration) : x + 0.25)), 250);
    return () => clearInterval(id);
  }, [real, playing, duration]);

  const seek = (s: number) => {
    setT(s);
    if (video.current) video.current.currentTime = s;
  };
  const toggle = () => {
    if (real && video.current) video.current.paused ? void video.current.play() : video.current.pause();
    else {
      if (t >= duration) setT(0);
      setPlaying(!playing);
    }
  };
  const mine = comments.filter((c) => c.content_id === content.id || comments.every((x) => x.content_id !== content.id));
  const timed = mine.filter((c) => c.at_seconds !== null);

  return (
    <div className={cx("grid gap-4", !compact && "lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]")}>
      <div className="mx-auto w-full max-w-[340px]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-night shadow-lg">
          {real ? (
            <video ref={video} src={content.url} poster={content.thumb ?? undefined} className="h-full w-full object-contain" playsInline onError={() => setBroken(true)} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onClick={toggle} />
          ) : (
            <button onClick={toggle} className="relative block h-full w-full" aria-label={playing ? "Pausar" : "Reproduzir"}>
              {content.thumb && <img src={content.thumb} alt="" className="h-full w-full object-cover" />}
              {!playing && (
                <span className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-night shadow-lg">
                  <Play className="ml-1 h-6 w-6 fill-current" />
                </span>
              )}
            </button>
          )}
          {timed.filter((c) => Math.abs((c.at_seconds ?? 0) - t) < 1.2).slice(0, 1).map((c) => (
            <div key={c.id} className="pointer-events-none absolute right-3 bottom-3 left-3 rounded-xl bg-night/85 px-3 py-2 text-[13px] text-white backdrop-blur">
              <b style={{ color: SIDE[c.side]?.color }}>{c.author}:</b> {c.text}
            </div>
          ))}
        </div>
        {/* Linha do tempo com os comentários marcados */}
        <div className="mt-3 flex items-center gap-2">
          <button onClick={toggle} className="rounded-full bg-night p-2 text-white" aria-label={playing ? "Pausar" : "Reproduzir"}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <div
            className="relative h-8 flex-1 cursor-pointer"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              seek(((e.clientX - r.left) / r.width) * duration);
            }}
          >
            <div className="absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full bg-ink/10" />
            <div className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-brand" style={{ width: `${(t / duration) * 100}%` }} />
            {timed.map((c) => (
              <span key={c.id} title={c.text} className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${((c.at_seconds ?? 0) / duration) * 100}%`, background: SIDE[c.side]?.color }} />
            ))}
          </div>
          <span className="w-20 text-right text-xs font-semibold text-ink-3 tabular-nums">{fmtSec(t)} / {fmtSec(duration)}</span>
        </div>
        {!real && content.thumb?.startsWith("data:image/svg") && <p className="mt-1 text-center text-[11px] text-ink-3">Vídeo de exemplo: a reprodução é simulada.</p>}
      </div>

      <div className="flex min-h-0 flex-col">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"><MessageSquare className="h-4 w-4 text-brand" /> Comentários ({mine.length})</p>
        <div className="mb-3 max-h-[380px] space-y-2 overflow-y-auto">
          {mine.length === 0 && <p className="rounded-xl bg-soft px-4 py-6 text-center text-sm text-ink-3">Pause o vídeo no ponto certo e deixe um comentário. Ele fica marcado na linha do tempo.</p>}
          {[...mine].sort((a, b) => (a.at_seconds ?? 9e9) - (b.at_seconds ?? 9e9)).map((c) => (
            <div key={c.id} className="flex gap-2.5 rounded-xl border border-line p-3">
              <Avatar name={c.author} color={SIDE[c.side]?.color} size={30} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px]">
                  <b>{c.author}</b> <span className="text-ink-3">· {SIDE[c.side]?.label} · {ago(c.created_at)}</span>
                </p>
                <p className="mt-0.5 text-sm">
                  {c.at_seconds !== null && (
                    <button onClick={() => seek(c.at_seconds!)} className="mr-1.5 inline-flex items-center gap-1 rounded-md bg-brand/10 px-1.5 text-[12px] font-bold text-brand">
                      <Clock className="h-3 w-3" /> {fmtSec(c.at_seconds)}
                    </button>
                  )}
                  {c.text}
                </p>
              </div>
            </div>
          ))}
        </div>
        {canComment && onComment && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!text.trim()) return;
              setSending(true);
              try {
                await onComment(text.trim(), atTime ? Math.round(t * 10) / 10 : null);
                setText("");
              } finally {
                setSending(false);
              }
            }}
            className="rounded-xl border border-line p-3"
          >
            <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva um comentário" className="border-0 p-0 focus:ring-0" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[13px] text-ink-2">
                <input type="checkbox" checked={atTime} onChange={(e) => setAtTime(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
                Marcar em {fmtSec(t)}
              </label>
              <Button size="sm" type="submit" loading={sending} disabled={!text.trim()}>Comentar</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
