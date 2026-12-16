// Cliente da API. No protótipo, o mesmo fetch é atendido pelo núcleo rodando no navegador.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth")) window.dispatchEvent(new Event("rk:logout"));
    throw new ApiError(res.status, data?.error || "Algo deu errado. Tente de novo.");
  }
  return data as T;
}

export const api = {
  get: <T = any>(p: string) => request<T>("GET", p),
  post: <T = any>(p: string, b: unknown = {}) => request<T>("POST", p, b),
  put: <T = any>(p: string, b: unknown = {}) => request<T>("PUT", p, b),
  del: <T = any>(p: string) => request<T>("DELETE", p),
};

export interface UploadResult {
  file_key: string;
  url: string;
  filename: string;
  size: number;
  thumb?: string;
  duration?: number;
  width?: number;
  height?: number;
}

/** Envia um arquivo. Para vídeos, lê duração, tamanho da tela e tira uma miniatura antes. */
export async function uploadFile(file: File, onProgress?: (pct: number) => void): Promise<UploadResult> {
  const meta = file.type.startsWith("video/") ? await videoMeta(file) : file.type.startsWith("image/") ? { thumb: await fileToDataUrl(file) } : {};
  const form = new FormData();
  form.append("file", file);
  const res = await new Promise<any>((resolve, reject) => {
    // XMLHttpRequest para mostrar o progresso (fetch não mostra). No protótipo, cai no fetch simulado.
    if ((window as any).__RK_PROTOTYPE__) {
      fetch("/api/upload", { method: "POST", body: form }).then((r) => r.json()).then(resolve, reject);
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      const data = JSON.parse(xhr.responseText || "{}");
      xhr.status < 300 ? resolve(data) : reject(new ApiError(xhr.status, data.error || "Falha no envio"));
    };
    xhr.onerror = () => reject(new ApiError(0, "A conexão caiu durante o envio. Tente de novo."));
    xhr.send(form);
  });
  return { ...res, ...meta };
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });
}

function videoMeta(file: File): Promise<{ duration?: number; width?: number; height?: number; thumb?: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    const done = (out: any) => {
      URL.revokeObjectURL(url);
      resolve(out);
    };
    setTimeout(() => done({}), 8000);
    v.onloadedmetadata = () => {
      const out: any = { duration: v.duration, width: v.videoWidth, height: v.videoHeight };
      v.currentTime = Math.min(1, v.duration / 3);
      v.onseeked = () => {
        try {
          const c = document.createElement("canvas");
          const scale = 360 / Math.max(1, v.videoHeight);
          c.width = Math.round(v.videoWidth * scale);
          c.height = 360;
          c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
          out.thumb = c.toDataURL("image/jpeg", 0.7);
        } catch {
          // sem miniatura
        }
        done(out);
      };
    };
    v.onerror = () => done({});
  });
}

/* Formatos */
export const brl = (n: number | null | undefined) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const num = (n: number | null | undefined) => (Number(n) || 0).toLocaleString("pt-BR");
export const compact = (n: number | null | undefined) => {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (v >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return String(v);
};
export const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
export const shortDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "") : "—");
export const dateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
export const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
export function ago(iso?: string | null) {
  if (!iso) return "";
  const diff = (Date.now() + ((window as any).__RK_CLOCK__ ?? 0) - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "agora";
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 30) return `há ${Math.floor(diff / 86400)} d`;
  return date(iso);
}
export function until(iso?: string | null) {
  if (!iso) return "";
  const diff = (new Date(iso).getTime() - Date.now() - ((window as any).__RK_CLOCK__ ?? 0)) / 86400000;
  if (diff < -1) return `atrasado ${Math.floor(-diff)} d`;
  if (diff < 0) return "atrasado";
  if (diff < 1) return "vence hoje";
  if (diff < 2) return "vence amanhã";
  return `em ${Math.floor(diff)} dias`;
}
export const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function downloadCsv(name: string, header: string[], rows: unknown[][]) {
  if ((window as any).__RK_PROTOTYPE__) {
    window.dispatchEvent(new CustomEvent("rk:download", { detail: `${name} (${rows.length} linha${rows.length === 1 ? "" : "s"})` }));
    return;
  }
  const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
}
