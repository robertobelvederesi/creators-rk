import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";

export function cx(...c: (string | false | null | undefined | 0)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className, title, action, pad = true }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode; pad?: boolean }) {
  return (
    <section className={cx("rounded-2xl border border-line bg-panel shadow-[0_1px_2px_rgba(27,17,48,0.04)]", className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-[15px] font-bold text-ink">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-4 sm:p-5" : ""}>{children}</div>
    </section>
  );
}

type Variant = "primary" | "outline" | "ghost" | "danger" | "coral" | "dark";
export function Button({ children, variant = "primary", loading, className, size = "md", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "sm" | "md" | "lg" }) {
  const v: Record<Variant, string> = {
    primary: "bg-brand text-white hover:bg-brand-2 shadow-sm",
    coral: "bg-coral text-white hover:brightness-95 shadow-sm",
    dark: "bg-night text-white hover:bg-night-2",
    outline: "border border-line bg-panel text-ink hover:border-brand/50 hover:text-brand",
    ghost: "text-ink-2 hover:bg-soft hover:text-ink",
    danger: "border border-bad/30 bg-bad/5 text-bad hover:bg-bad/10",
  };
  const s = { sm: "h-8 px-3 text-xs rounded-lg", md: "h-10 px-4 text-sm rounded-xl", lg: "h-12 px-5 text-[15px] rounded-xl" }[size];
  return (
    <button type="button" {...props} disabled={props.disabled || loading} className={cx("inline-flex shrink-0 items-center justify-center gap-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50", s, v[variant], className)}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export type Tone = "gray" | "green" | "yellow" | "red" | "purple" | "coral" | "blue";
const tones: Record<Tone, string> = {
  gray: "bg-ink/5 text-ink-2",
  green: "bg-ok/10 text-ok",
  yellow: "bg-warn/12 text-[#9a6200]",
  red: "bg-bad/10 text-bad",
  purple: "bg-brand/10 text-brand",
  coral: "bg-coral/12 text-[#d2482a]",
  blue: "bg-[#1c7ed6]/10 text-[#1864ab]",
};
export function Badge({ children, tone = "gray", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold", tones[tone], className)}>{children}</span>;
}

export function Avatar({ name, color, size = 36, src }: { name: string; color?: string; size?: number; src?: string }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return src ? (
    <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ width: size, height: size, background: color ?? "#5b3fd6", fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition", checked ? "bg-brand" : "bg-ink/15")}>
      <span className={cx("inline-block h-5 w-5 rounded-full bg-white shadow transition", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}
export const inputCls = "w-full rounded-xl border border-line bg-panel px-3.5 py-2.5 text-[15px] text-ink placeholder:text-ink-3/80 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/15 sm:text-sm";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={4} {...p} className={cx(inputCls, "resize-y", p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, "pr-8", p.className)} />;

/** Seleção múltipla em "pílulas". */
export function Chips({ options, value, onChange, single }: { options: string[]; value: string[]; onChange: (v: string[]) => void; single?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" onClick={() => onChange(single ? [o] : on ? value.filter((x) => x !== o) : [...value, o])} className={cx("rounded-full border px-3 py-1.5 text-[13px] font-semibold transition", on ? "border-brand bg-brand text-white" : "border-line bg-panel text-ink-2 hover:border-brand/50")}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { key: T; label: ReactNode; count?: number }[]; value: T; onChange: (k: T) => void; className?: string }) {
  return (
    <div className={cx("scroll-x no-scrollbar -mx-1 flex gap-1 border-b border-line px-1", className)}>
      {tabs.map((t) => (
        <button key={t.key} type="button" onClick={() => onChange(t.key)} className={cx("-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition", value === t.key ? "border-brand text-brand" : "border-transparent text-ink-3 hover:text-ink")}>
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className={cx("rounded-full px-1.5 text-[11px]", value === t.key ? "bg-brand text-white" : "bg-ink/8 text-ink-2")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean | "xl"; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-night/50 backdrop-blur-[2px] sm:items-start sm:overflow-y-auto sm:p-4" onMouseDown={onClose}>
      <div className={cx("flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-panel shadow-2xl sm:my-10 sm:max-h-none sm:rounded-2xl", wide === "xl" ? "sm:max-w-5xl" : wide ? "sm:max-w-3xl" : "sm:max-w-lg")} onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h3 className="text-base font-bold">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-3 hover:bg-soft hover:text-ink" aria-label="Fechar">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="mb-1 rounded-2xl bg-soft p-3.5 text-brand">{icon}</div>
      <p className="font-bold">{title}</p>
      {children && <div className="max-w-md text-sm text-ink-3">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        {back}
        <h1 className="text-[26px] leading-tight font-extrabold tracking-tight sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon, onClick }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "brand" | "coral" | "ok" | "warn" | "bad"; icon?: ReactNode; onClick?: () => void }) {
  const color = { brand: "text-brand", coral: "text-coral", ok: "text-ok", warn: "text-warn", bad: "text-bad" }[tone ?? "brand"];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={cx("flex flex-col rounded-2xl border border-line bg-panel p-4 text-left", onClick && "transition hover:border-brand/40 hover:shadow-sm")}>
      <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-3">
        {icon && <span className={color}>{icon}</span>}
        {label}
      </span>
      <span className="mt-1.5 text-2xl font-extrabold tracking-tight">{value}</span>
      {hint && <span className="mt-0.5 text-xs text-ink-3">{hint}</span>}
    </Tag>
  );
}

export function Progress({ value, color = "var(--color-brand)", className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cx("h-2 overflow-hidden rounded-full bg-ink/8", className)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, background: color }} />
    </div>
  );
}

export function Loading({ label = "Carregando…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-3">
      <Loader2 className="h-5 w-5 animate-spin text-brand" /> {label}
    </div>
  );
}
export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-bad/25 bg-bad/5 p-4 text-sm text-bad">
      <AlertTriangle className="h-5 w-5" /> {error}
      {retry && <Button size="sm" variant="outline" onClick={retry}>Tentar de novo</Button>}
    </div>
  );
}

/** Tabela que vira lista de cartões no celular. */
export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="scroll-x">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line text-[12px] font-semibold text-ink-3">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2.5 whitespace-nowrap first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export const td = "px-3 py-3 align-middle first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5";

/* ---------- Avisos rápidos ---------- */
type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };
const ToastCtx = createContext<(k: Toast["kind"], t: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-3), { id, kind, text }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), kind === "info" ? 9000 : 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed top-3 right-3 left-3 z-[70] flex flex-col items-end gap-2 sm:left-auto">
        {list.map((t) => (
          <div key={t.id} className={cx("pointer-events-auto flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-xl", t.kind === "error" ? "bg-bad text-white" : t.kind === "info" ? "bg-night text-white" : "bg-ok text-white")}>
            {t.kind === "error" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span className="whitespace-pre-line">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export function useToast() {
  const push = useContext(ToastCtx);
  return {
    ok: (t: string) => push("ok", t),
    info: (t: string) => push("info", t),
    error: (e: unknown) => push("error", e instanceof Error ? e.message : String(e)),
  };
}

/* ---------- Confirmação ---------- */
type Ask = { text: ReactNode; action: string; danger?: boolean; resolve: (ok: boolean) => void };
const ConfirmCtx = createContext<(text: ReactNode, action?: string, danger?: boolean) => Promise<boolean>>(async () => false);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<Ask | null>(null);
  const ask = useCallback((text: ReactNode, action = "Confirmar", danger = false) => new Promise<boolean>((resolve) => setReq({ text, action, danger, resolve })), []);
  const close = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Modal open={Boolean(req)} onClose={() => close(false)} title="Confirme" footer={<><Button variant="ghost" onClick={() => close(false)}>Voltar</Button><Button variant={req?.danger ? "danger" : "primary"} onClick={() => close(true)}>{req?.action}</Button></>}>
        <div className="text-[15px] text-ink-2">{req?.text}</div>
      </Modal>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/** Carrega dados e recarrega quando as dependências mudam (ou a cada pollMs). */
export function useApi<T = any>(loader: () => Promise<T>, deps: unknown[] = [], pollMs?: number) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const ref = useRef(loader);
  ref.current = loader;
  const reload = useCallback(async () => {
    try {
      setData(await ref.current());
      setError(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    setLoading(true);
    void reload();
    const onRefresh = () => void reload();
    window.addEventListener("rk:refresh", onRefresh);
    const t = pollMs ? setInterval(reload, pollMs) : undefined;
    return () => {
      window.removeEventListener("rk:refresh", onRefresh);
      if (t) clearInterval(t);
    };
  }, [reload, pollMs]);
  return { data, error, loading, reload, setData };
}

/** Executa uma ação com aviso de sucesso/erro e estado de carregando. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<T>, okText?: string): Promise<T | undefined> => {
      setBusy(key);
      try {
        const out = await fn();
        if (okText) toast.ok(okText);
        window.dispatchEvent(new Event("rk:changed"));
        return out;
      } catch (e) {
        toast.error(e);
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );
  return { busy, run };
}

export function Copy({ text, label = "Copiar" }: { text: string; label?: string }) {
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(
          () => toast.ok("Copiado"),
          () => toast.error("Não deu para copiar. Selecione e copie o texto."),
        ) ?? toast.error("Não deu para copiar. Selecione e copie o texto.")
      }
    >
      {label}
    </Button>
  );
}

export function Section({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-extrabold">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}
