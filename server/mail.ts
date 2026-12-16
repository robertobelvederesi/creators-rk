import type { Mailer } from "../core/env.js";
import { config } from "./config.js";

/** Código de acesso por e-mail. Sem serviço de e-mail configurado, o código aparece no log do servidor. */
export const mailer: Mailer = {
  async sendCode(email, code, name) {
    if (config.resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${config.resendKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: config.mailFrom,
          to: [email],
          subject: `Seu código de acesso: ${code}`,
          html: `<div style="font-family:sans-serif;font-size:16px;color:#1b1130"><p>Oi${name ? `, ${name.split(" ")[0]}` : ""}!</p><p>Seu código para entrar é:</p><p style="font-size:32px;font-weight:800;letter-spacing:6px">${code}</p><p style="color:#666">Ele vale por 15 minutos. Se não foi você, ignore este e-mail.</p></div>`,
        }),
      });
      if (!res.ok) throw new Error(`Falha ao enviar e-mail (HTTP ${res.status})`);
      return true;
    }
    // Modo demonstração: o código aparece na tela. Fora dele, só no log (nunca na resposta).
    if (config.demoMode) return false;
    console.warn(`[acesso] código de ${email}: ${code} (configure RESEND_API_KEY para enviar por e-mail)`);
    return true;
  },
};
