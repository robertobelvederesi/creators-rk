// WhatsApp simulado (modo demonstração e protótipo): comunidades, grupos e conversas de mentira.
import type { WaGroupInfo, WaIncoming, WaProvider, WaStatus } from "./env.js";

export class MockWhatsApp implements WaProvider {
  private current: WaStatus = { state: "disconnected" };
  private msgCbs: ((m: WaIncoming) => void)[] = [];
  private statusCbs: ((s: WaStatus) => void)[] = [];
  /** Tudo que "saiu" pelo número, para o simulador de celular mostrar. */
  sent: { to: string; text: string; image?: string; at: number }[] = [];
  groups: WaGroupInfo[] = [
    { jid: "120363000000000001@g.us", name: "Comunidade RK Creators", participants: 212, isAdmin: true, announce: true, isCommunity: true, parentJid: null },
    { jid: "120363000000000002@g.us", name: "RK · Avisos", participants: 212, isAdmin: true, announce: true, isCommunity: false, parentJid: "120363000000000001@g.us" },
    { jid: "120363000000000003@g.us", name: "RK · Fitness", participants: 64, isAdmin: true, announce: false, isCommunity: false, parentJid: "120363000000000001@g.us" },
    { jid: "120363000000000004@g.us", name: "RK · Beleza & Skincare", participants: 81, isAdmin: true, announce: false, isCommunity: false, parentJid: "120363000000000001@g.us" },
    { jid: "120363000000000005@g.us", name: "RK · Casa, Pet & Família", participants: 57, isAdmin: true, announce: false, isCommunity: false, parentJid: "120363000000000001@g.us" },
    { jid: "120363000000000006@g.us", name: "Squad Vitta Nutri", participants: 9, isAdmin: true, announce: false, isCommunity: false, parentJid: null },
    { jid: "120363000000000007@g.us", name: "Família Souza", participants: 14, isAdmin: false, announce: false, isCommunity: false, parentJid: null },
  ];

  constructor(private autoConnectMs = 0) {}

  status() {
    return this.current;
  }
  private set(s: WaStatus) {
    this.current = s;
    for (const cb of this.statusCbs) cb(s);
  }
  async connect() {
    if (this.current.state === "connected") return;
    this.set({ state: "qr", qr: fakeQr() });
    if (this.autoConnectMs) setTimeout(() => this.finishScan(), this.autoConnectMs);
  }
  /** Simula a leitura do QR code pelo celular. */
  finishScan() {
    this.set({ state: "connected", phone: "55 11 95555-0000", name: "RK Creators" });
  }
  async logout() {
    this.set({ state: "disconnected" });
  }
  async listGroups() {
    return this.groups.map((g) => ({ ...g }));
  }
  async sendText(to: string, text: string) {
    this.sent.push({ to, text, at: Date.now() });
  }
  async sendImage(to: string, image: string, caption: string) {
    this.sent.push({ to, text: caption, image, at: Date.now() });
  }
  async addToGroup(jid: string, phones: string[]) {
    const g = this.groups.find((x) => x.jid === jid);
    // Um em cada cinco bloqueia ser adicionado (privacidade do WhatsApp): recebe o link
    return phones.map((phone) => {
      const ok = Number(phone.slice(-1)) % 5 !== 3;
      if (ok && g) g.participants++;
      return { phone, ok, reason: ok ? undefined : "privacidade" };
    });
  }
  async inviteLink(jid: string) {
    return `https://chat.whatsapp.com/RK${jid.slice(12, 18)}demo`;
  }
  onMessage(cb: (m: WaIncoming) => void) {
    this.msgCbs.push(cb);
  }
  onStatus(cb: (s: WaStatus) => void) {
    this.statusCbs.push(cb);
  }
  /** Simula uma mensagem chegando de um creator. */
  receive(m: WaIncoming) {
    for (const cb of this.msgCbs) cb(m);
  }
}

function fakeQr() {
  let cells = "";
  let x = 9;
  for (let r = 0; r < 25; r++)
    for (let c = 0; c < 25; c++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      const finder = (r < 7 && c < 7) || (r < 7 && c > 17) || (r > 17 && c < 7);
      const on = finder ? r % 6 === 0 || c % 6 === 0 || (r % 6 > 1 && r % 6 < 5 && c % 6 > 1 && c % 6 < 5) || (c > 17 && (c - 18) % 6 === 0) : x % 3 === 0;
      if (on) cells += `<rect x="${c}" y="${r}" width="1" height="1"/>`;
    }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 29 29" shape-rendering="crispEdges"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/><g fill="#111">${cells}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
