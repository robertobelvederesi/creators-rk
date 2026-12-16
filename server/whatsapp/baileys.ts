import fs from "node:fs";
import QRCode from "qrcode";
import pino from "pino";
import makeWASocket, { Browsers, DisconnectReason, areJidsSameUser, fetchLatestBaileysVersion, useMultiFileAuthState, type WASocket } from "@whiskeysockets/baileys";
import type { WaGroupInfo, WaIncoming, WaProvider, WaStatus } from "../../core/env.js";

const toJid = (to: string) => (to.includes("@") ? to : `${to.replace(/\D/g, "")}@s.whatsapp.net`);

/** Conexão real com o WhatsApp da agência por QR code (Baileys, não oficial). */
export class BaileysWhatsApp implements WaProvider {
  private sock?: WASocket;
  private current: WaStatus = { state: "disconnected" };
  private timer?: NodeJS.Timeout;
  private logger = pino({ level: process.env.WA_LOG_LEVEL || "warn" });
  private msgCbs: ((m: WaIncoming) => void)[] = [];
  private statusCbs: ((s: WaStatus) => void)[] = [];

  constructor(private authDir: string) {}

  status() {
    return this.current;
  }
  private set(s: WaStatus) {
    this.current = s;
    for (const cb of this.statusCbs) cb(s);
  }
  hasSavedSession() {
    return fs.existsSync(`${this.authDir}/creds.json`);
  }

  async connect() {
    if (this.current.state === "connected" || this.current.state === "connecting") return;
    clearTimeout(this.timer);
    this.set({ state: "connecting" });
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    let version: [number, number, number] | undefined;
    try {
      version = (await fetchLatestBaileysVersion()).version;
    } catch {
      // usa a versão embutida
    }
    const sock = makeWASocket({ auth: state, version, logger: this.logger, browser: Browsers.macOS("Desktop"), markOnlineOnConnect: false, syncFullHistory: false });
    this.sock = sock;
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      if (sock !== this.sock) return;
      if (qr) this.set({ state: "qr", qr: await QRCode.toDataURL(qr, { margin: 1, width: 320 }) });
      if (connection === "open") {
        const me = sock.user;
        this.set({ state: "connected", name: me?.name || me?.notify || undefined, phone: me?.id.split(":")[0]?.split("@")[0] });
      }
      if (connection === "close") {
        const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        this.sock = undefined;
        if (code === DisconnectReason.loggedOut) {
          fs.rmSync(this.authDir, { recursive: true, force: true });
          this.set({ state: "disconnected", error: "A sessão foi encerrada no celular. Conecte de novo." });
          return;
        }
        this.set({ state: "connecting" });
        this.timer = setTimeout(() => {
          this.current = { state: "disconnected" };
          this.connect().catch((err) => this.set({ state: "disconnected", error: String(err) }));
        }, 3000);
      }
    });
    sock.ev.on("messages.upsert", ({ messages, type }) => {
      if (type !== "notify") return;
      for (const m of messages) {
        const key: any = m.key;
        if (key.fromMe || !key.remoteJid || key.remoteJid.endsWith("@g.us") || key.remoteJid === "status@broadcast") continue;
        // Contas novas do WhatsApp usam "@lid"; o telefone vem no campo alternativo
        const jid: string = key.remoteJid.endsWith("@lid") ? key.remoteJidAlt ?? key.senderPn ?? key.remoteJid : key.remoteJid;
        const msg: any = m.message ?? {};
        const text = msg.conversation ?? msg.extendedTextMessage?.text ?? msg.imageMessage?.caption ?? msg.videoMessage?.caption ?? (msg.audioMessage ? "🎤 Áudio" : msg.imageMessage ? "📷 Foto" : msg.videoMessage ? "🎬 Vídeo" : msg.documentMessage ? "📄 Documento" : "");
        if (!text) continue;
        for (const cb of this.msgCbs) cb({ phone: jid.split("@")[0]!.split(":")[0]!, name: m.pushName ?? undefined, text });
      }
    });
  }

  async logout() {
    clearTimeout(this.timer);
    const sock = this.sock;
    this.sock = undefined;
    try {
      await sock?.logout();
    } catch {
      sock?.end(undefined);
    }
    fs.rmSync(this.authDir, { recursive: true, force: true });
    this.set({ state: "disconnected" });
  }

  private s(): WASocket {
    if (!this.sock || this.current.state !== "connected") throw new Error("WhatsApp não está conectado");
    return this.sock;
  }

  async listGroups(): Promise<WaGroupInfo[]> {
    const me = this.sock?.user;
    const groups = await this.s().groupFetchAllParticipating();
    return Object.values(groups).map((g: any) => {
      const mine = g.participants.find((p: any) => areJidsSameUser(p.id, me?.id) || (me?.lid && areJidsSameUser(p.id, me.lid)) || (p.phoneNumber && areJidsSameUser(p.phoneNumber, me?.id)));
      return {
        jid: g.id, name: g.subject, participants: g.size ?? g.participants.length, isAdmin: Boolean(mine?.admin), announce: Boolean(g.announce),
        isCommunity: Boolean(g.isCommunity), parentJid: g.linkedParent ?? null,
      };
    });
  }
  async sendText(to: string, text: string) {
    await this.s().sendMessage(toJid(to), { text });
  }
  async sendImage(to: string, imageUrl: string, caption: string) {
    await this.s().sendMessage(toJid(to), { image: { url: imageUrl }, caption });
  }
  async addToGroup(jid: string, phones: string[]) {
    const res = await this.s().groupParticipantsUpdate(jid, phones.map(toJid), "add");
    return phones.map((phone) => {
      const r = res.find((x: any) => String(x.jid ?? "").startsWith(phone));
      const status = String(r?.status ?? "");
      return { phone, ok: status === "200" || status === "409", reason: status === "403" ? "privacidade" : status };
    });
  }
  async inviteLink(jid: string) {
    const code = await this.s().groupInviteCode(jid);
    if (!code) throw new Error("Não foi possível gerar o link (o número precisa ser admin do grupo).");
    return `https://chat.whatsapp.com/${code}`;
  }
  onMessage(cb: (m: WaIncoming) => void) {
    this.msgCbs.push(cb);
  }
  onStatus(cb: (s: WaStatus) => void) {
    this.statusCbs.push(cb);
  }
}
