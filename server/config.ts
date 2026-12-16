import fs from "node:fs";
import path from "node:path";

function loadDotEnv() {
  const file = path.resolve(".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]!] !== undefined) continue;
    process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}
loadDotEnv();

const dataDir = path.resolve(process.env.DATA_DIR || "./data");
fs.mkdirSync(dataDir, { recursive: true });

export const config = {
  port: Number(process.env.PORT || 3000),
  publicUrl: (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, ""),
  dataDir,
  dbFile: path.join(dataDir, "rk.db"),
  filesDir: path.join(dataDir, "arquivos"),
  waAuthDir: path.join(dataDir, "whatsapp-auth"),
  demoMode: process.env.DEMO_MODE === "true",
  isProduction: process.env.NODE_ENV === "production",
  /** Primeiro acesso da agência (criado se o banco estiver vazio) */
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  adminName: process.env.ADMIN_NAME || "Administrador",
  /** Envio do código de acesso por e-mail (Resend: resend.com, tem plano gratuito) */
  resendKey: process.env.RESEND_API_KEY || "",
  mailFrom: process.env.MAIL_FROM || "RK Creators <acesso@seudominio.com.br>",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 1024),
  gemini: process.env.GEMINI_API_KEY || "",
  groq: process.env.GROQ_API_KEY || "",
};
