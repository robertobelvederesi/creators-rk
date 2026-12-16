// Dados de exemplo (modo demonstração e protótipo). Nomes, marcas e números são fictícios.
import { insert, one, tx, update } from "./db.js";
import type { Env } from "./env.js";
import { ingestSale, levelOf } from "./services.js";
import { addDays, addMonths, now, randomToken } from "./util.js";

let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));

/** Miniatura vertical (9:16) desenhada em SVG, para os vídeos de exemplo. */
export function thumb(label: string, color: string, accent: string, shape = 0) {
  const shapes = [
    `<rect x="70" y="150" width="60" height="110" rx="14" fill="${accent}"/><rect x="78" y="135" width="44" height="22" rx="6" fill="#fff" opacity=".85"/>`,
    `<circle cx="100" cy="200" r="52" fill="${accent}"/><circle cx="100" cy="200" r="30" fill="#fff" opacity=".5"/>`,
    `<rect x="55" y="165" width="90" height="80" rx="10" fill="${accent}"/><rect x="70" y="150" width="60" height="22" rx="8" fill="#fff" opacity=".8"/>`,
    `<path d="M60 250 Q100 120 140 250 Z" fill="${accent}"/><circle cx="100" cy="175" r="14" fill="#fff" opacity=".8"/>`,
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 356"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#1b1130"/></linearGradient></defs><rect width="200" height="356" fill="url(#g)"/><circle cx="160" cy="60" r="70" fill="#fff" opacity=".07"/>${shapes[shape % shapes.length]}<rect x="0" y="292" width="200" height="64" fill="#000" opacity=".25"/><text x="14" y="322" font-family="sans-serif" font-size="15" font-weight="700" fill="#fff">${label.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text><text x="14" y="342" font-family="sans-serif" font-size="11" fill="#fff" opacity=".75">vídeo de exemplo</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const BRANDS = [
  { name: "Vitta Nutri", segment: "Suplementos", color: "#0e9f6e", accent: "#a7f3d0", instagram: "vittanutri", store_url: "https://vittanutri.example.com", commission_pct: 12 },
  { name: "Lumi Skin", segment: "Skincare", color: "#d6336c", accent: "#fbcfe8", instagram: "lumiskin", store_url: "https://lumiskin.example.com", commission_pct: 15 },
  { name: "Casa Pura", segment: "Casa e limpeza", color: "#1c7ed6", accent: "#bfdbfe", instagram: "casapura", store_url: "https://casapura.example.com", commission_pct: 10 },
  { name: "Patas & Co", segment: "Pet", color: "#e8590c", accent: "#fed7aa", instagram: "patasco", store_url: "https://patasco.example.com", commission_pct: 10 },
];

const CREATORS: [string, string, string, string[], number, number][] = [
  ["Ana Ribeiro", "São Paulo", "SP", ["Fitness", "Lifestyle"], 48200, 12100],
  ["Bruno Tavares", "Curitiba", "PR", ["Fitness", "Culinária"], 23100, 54000],
  ["Camila Nunes", "Belo Horizonte", "MG", ["Beleza", "Skincare"], 91500, 30200],
  ["Diego Moura", "Recife", "PE", ["Tech", "Lifestyle"], 15400, 88000],
  ["Elisa Prado", "Porto Alegre", "RS", ["Maternidade", "Casa"], 37800, 6400],
  ["Fernanda Lopes", "Rio de Janeiro", "RJ", ["Beleza", "Moda"], 126000, 41000],
  ["Gabriel Rocha", "Florianópolis", "SC", ["Pet", "Lifestyle"], 19800, 27500],
  ["Helena Duarte", "Salvador", "BA", ["Culinária", "Casa"], 54300, 9800],
  ["Igor Matos", "Goiânia", "GO", ["Fitness"], 8700, 15200],
  ["Júlia Campos", "São Paulo", "SP", ["Skincare", "Maternidade"], 66100, 22800],
  ["Kaio Freitas", "Fortaleza", "CE", ["Pet", "Humor"], 31200, 120400],
  ["Larissa Melo", "Campinas", "SP", ["Casa", "Organização"], 42700, 11300],
  ["Marcos Vieira", "Brasília", "DF", ["Fitness", "Tech"], 12900, 7400],
  ["Natália Costa", "Niterói", "RJ", ["Beleza", "Lifestyle"], 5400, 3100],
  ["Otávio Lima", "Manaus", "AM", ["Culinária"], 3900, 8800],
  ["Paula Reis", "Vitória", "ES", ["Pet", "Maternidade"], 7200, 2600],
];
const COLORS = ["#5b3fd6", "#ef5a3c", "#0e9f8a", "#d9480f", "#3b5bdb", "#c2255c", "#2b8a3e", "#7048e8"];

export function seedDemo(env: Env) {
  if (env.db.get("SELECT 1 FROM users LIMIT 1")) return false;
  return tx(env.db, () => seed(env));
}

function seed(env: Env) {
  const db = env.db;
  s = 7;
  const t0 = now();
  const ago = (d: number) => addDays(t0, -d);

  // Equipe da agência
  insert(db, "users", { email: "marina@rkcreators.com.br", name: "Marina Alves", role: "agency", team_role: "admin", phone: "11955550101", created_at: ago(200) });
  insert(db, "users", { email: "caio@rkcreators.com.br", name: "Caio Mendes", role: "agency", team_role: "atendimento", created_at: ago(150) });
  insert(db, "users", { email: "bia@rkcreators.com.br", name: "Beatriz Souza", role: "agency", team_role: "financeiro", created_at: ago(120) });

  // Marcas e seus acessos
  const brandIds = BRANDS.map((b, i) => {
    const id = insert(db, "brands", {
      name: b.name, segment: b.segment, color: b.color, instagram: b.instagram, store_url: b.store_url, site: b.store_url.replace("https://", ""),
      commission_pct: b.commission_pct, release_days: 30, link_days: 30, cpm: 25 + i * 3, revisions_limit: 2, status: "ativa",
      contact_name: ["Rafael Pinto", "Sofia Martins", "Tiago Barros", "Vanessa Cruz"][i], contact_email: `contato@${b.instagram}.example.com`,
      webhook_token: randomToken(16), created_at: ago(180 - i * 20),
    });
    insert(db, "users", { email: `marketing@${b.instagram}.example.com`, name: ["Rafael Pinto", "Sofia Martins", "Tiago Barros", "Vanessa Cruz"][i], role: "brand", team_role: "gestor", brand_id: id, created_at: ago(170 - i * 20) });
    return id;
  });

  // Creators
  const creatorIds = CREATORS.map(([name, city, uf, niches, ig, tt], i) => {
    const pending = i >= 13;
    const first = name.split(" ")[0]!.toUpperCase();
    const id = insert(db, "creators", {
      slug: name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-"), name,
      email: `${name.split(" ")[0]!.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}@email.example.com`,
      phone: `${["11", "41", "31", "81", "51", "21", "48", "71", "62", "11", "85", "19", "61", "21", "92", "27"][i]}95555${String(1000 + i).slice(-4)}`,
      cpf: `000.000.0${String(10 + i).padStart(2, "0")}-00`, birth: `199${i % 10}-0${(i % 9) + 1}-1${i % 9}`, gender: [0, 2, 4, 5, 7, 8, 9, 11, 13, 15].includes(i) ? "feminino" : "masculino",
      city, uf, niches, tags: i % 4 === 0 ? ["Top entrega"] : i % 5 === 0 ? ["Faz live"] : [],
      bio: `Creator de ${niches.join(" e ").toLowerCase()} em ${city}. Vídeos com rotina real, sem roteiro engessado.`,
      instagram: `@${first.toLowerCase()}${[".fit", ".mood", "nunes", ".tech", "prado", "lopes", "rocha", "nacozinha", "matos", "campos", "freitas", "organiza", "vieira", "costa", "lima", "reis"][i]}`,
      ig_followers: ig, tiktok: `@${first.toLowerCase()}tt`, tt_followers: tt, engagement: Math.round((2 + rnd() * 6) * 10) / 10,
      pix_type: "CPF", pix_key: `000.000.0${String(10 + i).padStart(2, "0")}-00`,
      address: { cep: "01000-000", rua: "Rua Exemplo", numero: String(100 + i), bairro: "Centro", cidade: city, uf },
      price_video: 200 + int(0, 6) * 50, status: pending ? "pendente" : "ativo", points: pending ? 0 : int(150, 5200),
      referral_code: `${first}${10 + i}`, referred_by: i === 8 || i === 13 ? 1 : i === 15 ? 3 : null,
      wa_status: pending ? "fora" : i % 6 === 5 ? "convidado" : "na_comunidade", color: COLORS[i % COLORS.length],
      created_at: ago(pending ? 2 + i - 13 : 170 - i * 9), approved_at: pending ? null : ago(165 - i * 9),
    });
    insert(db, "users", { email: `${name.split(" ")[0]!.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}@email.example.com`, name, role: "creator", creator_id: id, created_at: ago(170 - i * 9) });
    return id;
  });
  const active = creatorIds.slice(0, 13);

  // Portfólio
  active.forEach((cid, i) => {
    const [name, , , niches] = CREATORS[i]!;
    for (let k = 0; k < 3; k++) {
      const b = BRANDS[(i + k) % 4]!;
      insert(db, "portfolio", { creator_id: cid, title: `${niches[k % niches.length]} · ${["Rotina", "Review", "Unboxing"][k]}`, thumb: thumb(`${name.split(" ")[0]} · ${["Rotina", "Review", "Unboxing"][k]}`, COLORS[(i + k) % 8]!, b.accent, i + k), niche: niches[k % niches.length], created_at: ago(100 - k) });
    }
  });

  // Segmentos
  insert(db, "segments", { name: "Fitness até 50 mil", rule: { niches: ["Fitness"], max_followers: 60000 }, color: "#0e9f6e", created_at: ago(90) });
  insert(db, "segments", { name: "Beleza e skincare", rule: { niches: ["Beleza", "Skincare"] }, color: "#d6336c", created_at: ago(80) });
  insert(db, "segments", { name: "Casa, pet e família", rule: { niches: ["Casa", "Pet", "Maternidade", "Organização"] }, color: "#1c7ed6", created_at: ago(70) });
  insert(db, "segments", { name: "Sudeste · Ouro ou mais", rule: { ufs: ["SP", "RJ", "MG", "ES"], levels: ["Ouro", "Diamante"] }, color: "#d49b12", created_at: ago(40) });
  // Grupos do WhatsApp da agência já com regra (a leitura do WhatsApp atualiza nomes e participantes)
  const G = (n: number) => `12036300000000000${n}@g.us`;
  const group = (n: number, name: string, extra: Record<string, unknown>) =>
    insert(db, "wa_groups", { jid: G(n), name, is_community: 0, parent_jid: n >= 2 && n <= 5 ? G(1) : null, participants: 0, is_admin: n !== 7 ? 1 : 0, announce: 0, visible: 0, purpose: "livre", auto_add: 0, ...extra });
  group(1, "Comunidade RK Creators", { is_community: 1, announce: 1, visible: 1 });
  group(2, "RK · Avisos", { purpose: "geral", auto_add: 1, announce: 1 });
  group(3, "RK · Fitness", { purpose: "segmento", segment_id: 1, auto_add: 1 });
  group(4, "RK · Beleza & Skincare", { purpose: "segmento", segment_id: 2, auto_add: 1 });
  group(5, "RK · Casa, Pet & Família", { purpose: "segmento", segment_id: 3, auto_add: 1 });
  group(6, "Squad Vitta Nutri", { purpose: "marca", brand_id: 1, auto_add: 1, visible: 1 });
  group(7, "Família Souza", {});

  // Campanhas
  const D = (title: string, min = 20, max = 60) => [{ tipo: "Vídeo vertical 9:16", rede: "Instagram Reels e TikTok", qtd: 1, min_seconds: min, max_seconds: max, descricao: title }];
  const camps = [
    { b: 0, title: "Whey Zero · Rotina de treino", status: "concluida", fee: 350, price: 4800, need: 4, ago: 75, creators: [0, 1, 8, 12] },
    { b: 1, title: "Sérum Vitamina C · Antes e depois", status: "producao", fee: 400, price: 6200, need: 4, ago: 28, creators: [2, 5, 9, 13 - 1] },
    { b: 2, title: "Limpador Multiuso · Faxina real", status: "producao", fee: 300, price: 3900, need: 3, ago: 18, creators: [4, 7, 11] },
    { b: 3, title: "Petisco Natural · Reação do pet", status: "producao", fee: 280, price: 3600, need: 3, ago: 12, creators: [6, 10] },
    { b: 0, title: "Creatina Vitta · Desafio 30 dias", status: "aberta", fee: 450, price: 7500, need: 5, ago: 4, creators: [0, 1, 8, 12, 3] },
    { b: 1, title: "Protetor Solar Toque Seco", status: "solicitada", fee: 380, price: 0, need: 3, ago: 1, creators: [] },
    { b: 2, title: "Kit Organização · Lavanderia", status: "concluida", fee: 300, price: 3500, need: 2, ago: 110, creators: [11, 4] },
  ];
  const campIds: number[] = [];
  for (const c of camps) {
    const brand = BRANDS[c.b]!;
    const id = insert(db, "campaigns", {
      brand_id: brandIds[c.b], title: c.title, kind: "ugc", status: c.status, creators_needed: c.need,
      briefing: `Mostrar ${c.title.split("·")[0]!.trim().toLowerCase()} no dia a dia, com fala natural e sem cara de anúncio. Comece com um gancho forte nos 3 primeiros segundos, mostre o produto em uso e termine com o cupom.\n\nPontos obrigatórios:\n• Citar @${brand.instagram}\n• Mostrar a embalagem de perto\n• Falar o cupom no final`,
      goal: "Gerar vídeos para anúncios e orgânico", refs: ["https://www.tiktok.com/@exemplo/video/1", "https://www.instagram.com/reel/exemplo"],
      deliverables: D(c.title), deadline: addDays(t0, c.status === "concluida" ? -c.ago + 20 : 10 - (c.ago % 7)), price: c.price || null, creator_fee: c.fee,
      usage_type: c.b === 1 ? "ambos" : "anuncios", usage_months: c.b === 2 ? 3 : 6, revisions_limit: 2, ships_product: 1,
      product: `Kit ${brand.name}: ${c.title.split("·")[0]!.trim()}`, points: 150, suggested: c.status === "solicitada" ? [creatorIds[2], creatorIds[9]] : [],
      requested_by: 4 + c.b, created_at: ago(c.ago), published_at: c.status === "solicitada" ? null : ago(c.ago - 1),
    });
    campIds.push(id);
  }

  // Participações e conteúdos
  type Plan = { camp: number; cr: number; stage: string; content?: string; ver?: number };
  const plan: Plan[] = [
    { camp: 0, cr: 0, stage: "aprovado", content: "aprovado" }, { camp: 0, cr: 1, stage: "aprovado", content: "aprovado" },
    { camp: 0, cr: 8, stage: "aprovado", content: "aprovado", ver: 2 }, { camp: 0, cr: 12, stage: "aprovado", content: "aprovado" },
    { camp: 6, cr: 11, stage: "aprovado", content: "aprovado" }, { camp: 6, cr: 4, stage: "aprovado", content: "aprovado" },
    { camp: 1, cr: 2, stage: "aprovado", content: "aprovado" }, { camp: 1, cr: 5, stage: "revisao_marca", content: "revisao_marca" },
    { camp: 1, cr: 9, stage: "revisao_interna", content: "revisao_interna" }, { camp: 1, cr: 12, stage: "ajustes", content: "ajustes" },
    { camp: 2, cr: 4, stage: "revisao_interna", content: "revisao_interna", ver: 2 }, { camp: 2, cr: 7, stage: "gravando" },
    { camp: 2, cr: 11, stage: "revisao_marca", content: "revisao_marca" },
    { camp: 3, cr: 6, stage: "produto_enviado" }, { camp: 3, cr: 10, stage: "revisao_interna", content: "revisao_interna" },
    { camp: 4, cr: 0, stage: "aceito" }, { camp: 4, cr: 1, stage: "convidado" }, { camp: 4, cr: 8, stage: "convidado" },
    { camp: 4, cr: 12, stage: "aceito" }, { camp: 4, cr: 3, stage: "recusou" },
  ];
  for (const p of plan) {
    const c = camps[p.camp]!;
    const brandIdx = c.b;
    const cid = creatorIds[p.cr]!;
    const campaignId = campIds[p.camp]!;
    const created = ago(c.ago - 1);
    const shipped = !["convidado", "aceito", "recusou"].includes(p.stage);
    const aid = insert(db, "assignments", {
      campaign_id: campaignId, creator_id: cid, stage: p.stage, fee: c.fee, accepted_at: p.stage === "convidado" || p.stage === "recusou" ? null : addDays(created, 1),
      ship_status: p.stage === "aceito" ? "a_enviar" : shipped ? (p.stage === "produto_enviado" ? "enviado" : "entregue") : null,
      tracking: shipped ? `BR${100000000 + p.cr * 1311}BR` : null, shipped_at: shipped ? addDays(created, 2) : null, delivered_at: shipped && p.stage !== "produto_enviado" ? addDays(created, 5) : null,
      due_at: p.camp === 2 && p.cr === 7 ? addDays(t0, -1) : addDays(t0, c.status === "concluida" ? -c.ago + 20 : 3 + (p.cr % 6)),
      created_at: created, updated_at: addDays(created, 6),
    });
    if (!db.get("SELECT 1 FROM coupons WHERE creator_id = ? AND brand_id = ?", [cid, brandIds[brandIdx]!])) insert(db, "coupons", { creator_id: cid, brand_id: brandIds[brandIdx], code: `${CREATORS[p.cr]![0].split(" ")[0]!.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}${10 + p.cr}`, link_code: `${["a", "b", "c", "d"][brandIdx]}${p.cr}x${int(100, 999)}`, clicks: p.content ? int(80, 900) : int(0, 40), created_at: created });
    if (!p.content) continue;
    const versions = p.ver ?? 1;
    for (let v = 1; v <= versions; v++) {
      const last = v === versions;
      const status = last ? p.content : "substituido";
      const approved = status === "aprovado";
      const decided = approved ? addDays(created, 10 + p.cr % 5) : null;
      const months = c.b === 2 ? 3 : 6;
      const usageEnd = approved ? (p.camp === 6 && p.cr === 11 ? addDays(t0, 12) : addMonths(decided!, months)) : null;
      const w = p.camp === 2 && p.cr === 4 && last ? 1080 : 1080;
      const h = p.camp === 2 && p.cr === 4 && last ? 1350 : 1920;
      const label = `${CREATORS[p.cr]![0].split(" ")[0]} · ${c.title.split("·")[0]!.trim()}`;
      const brand = BRANDS[brandIdx]!;
      const caption = p.camp === 1 && p.cr === 9 ? `Minha rotina de skincare mudou com esse sérum ✨ Testei por 15 dias e olha o resultado!` : `${c.title.split("·")[1]?.trim() ?? "Testei"} com @${brand.instagram} 💚 Use o cupom ${CREATORS[p.cr]![0].split(" ")[0]!.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}${10 + p.cr} e ganhe desconto!`;
      const duration = p.camp === 3 && p.cr === 10 ? 104 : 28 + int(0, 25);
      const auto = {
        items: [
          { key: "arquivo", label: "Arquivo ou link do post", ok: true, detail: "video.mp4" },
          { key: "vertical", label: "Formato vertical 9:16", ok: h / w > 1.6, detail: `${w}×${h}` },
          { key: "duracao", label: "Duração entre 20s e 60s", ok: duration <= 60, detail: `${duration}s` },
          { key: "mencao", label: "Menção da marca na legenda", ok: caption.includes("@"), detail: `@${brand.instagram}` },
          { key: "cupom", label: "Cupom na legenda", ok: caption.toUpperCase().includes("CUPOM"), detail: `${CREATORS[p.cr]![0].split(" ")[0]!.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}${10 + p.cr}` },
        ],
      } as any;
      auto.passed = auto.items.filter((x: any) => x.ok).length;
      auto.total = auto.items.length;
      const fails = auto.items.filter((x: any) => !x.ok);
      const crit = ["Gancho nos 3 primeiros segundos", "Produto em evidência", "Roteiro do briefing", "Qualidade de imagem e áudio", "Chamada para ação"].map((nome, k) => ({ nome, nota: Math.max(5, Math.min(10, (fails.length ? 6 : 8) + ((p.cr + k) % 3) - (k === 4 && fails.length ? 1 : 0))), obs: k === 0 ? "Começa mostrando o produto: bom gancho." : k === 4 && fails.length ? "Falta o cupom ou a menção na legenda." : "Atende ao briefing." }));
      const nota = Math.round((crit.reduce((a, b) => a + b.nota, 0) / crit.length) * 10) / 10;
      const ctId = insert(db, "contents", {
        assignment_id: aid, campaign_id: campaignId, creator_id: cid, brand_id: brandIds[brandIdx], version: v, title: label,
        thumb: thumb(label, COLORS[(p.cr + v) % 8]!, brand.accent, p.cr + p.camp), filename: `${label.replace(/\W+/g, "_").toLowerCase()}_v${v}.mp4`,
        size: int(18, 80) * 1_000_000, duration, width: w, height: h, caption, status,
        auto_check: auto, ai_review: { nota, resumo: fails.length ? `Pontos a corrigir: ${fails.map((f: any) => f.label.toLowerCase()).join(", ")}.` : "Atende ao briefing e à checagem. Pode seguir para a marca.", criterios: crit, sugestao: fails.length ? "ajustes" : "aprovar", fonte: "IA (simulação)" },
        views: approved ? int(4000, 180000) : 0, likes: approved ? int(200, 9000) : 0, post_url: approved ? `https://www.instagram.com/reel/exemplo${ctId0()}` : null,
        usage_type: approved ? c.b === 1 ? "ambos" : "anuncios" : null, usage_months: approved ? months : null, usage_start: decided, usage_end: usageEnd,
        tags: approved ? [pick(["Anúncio", "Orgânico", "Depoimento", "Unboxing"])] : [],
        created_at: addDays(created, 6 + v), decided_at: approved || status === "ajustes" ? decided ?? addDays(created, 8) : null,
      });
      if (status === "ajustes") {
        insert(db, "content_comments", { content_id: ctId, author: "Sofia Martins", side: "marca", at_seconds: 3.5, text: "O frasco aparece de cabeça para baixo aqui. Dá para regravar este trecho?", created_at: addDays(created, 8) });
        insert(db, "content_comments", { content_id: ctId, author: "Sofia Martins", side: "marca", at_seconds: 21, text: "Falar o cupom com mais calma no final.", created_at: addDays(created, 8) });
      }
      if (status === "revisao_marca" && p.cr === 5) insert(db, "content_comments", { content_id: ctId, author: "Caio Mendes", side: "agencia", at_seconds: 12, text: "Ótima luz neste trecho, sugerimos usar como corte para anúncio.", created_at: addDays(created, 9) });
      if (approved) {
        insert(db, "earnings", { creator_id: cid, brand_id: brandIds[brandIdx], kind: "cache", ref: `cache:${aid}`, description: `Cachê · ${c.title}`, amount: c.fee, status: c.ago > 60 ? "pago" : "liberado", release_at: decided, created_at: decided });
        db.run("UPDATE creators SET points = points + 150 WHERE id = ?", [cid]);
        insert(db, "points_ledger", { creator_id: cid, points: 150, reason: `Conteúdo aprovado · ${c.title}`, created_at: decided });
        insert(db, "ratings", { brand_id: brandIds[brandIdx], creator_id: cid, campaign_id: campaignId, stars: pick([4, 5, 5]), comment: pick(["Entrega rápida e natural.", "Vídeo ótimo para anúncio.", "Seguiu o briefing direitinho."]), created_at: decided });
      }
    }
  }

  // Vendas dos últimos 6 meses pelos cupons
  const coupons = db.all<any>("SELECT * FROM coupons");
  let order = 10200;
  for (let d = 170; d >= 0; d--) {
    const n = int(0, 3);
    for (let k = 0; k < n; k++) {
      const cp = pick(coupons);
      if (cp.clicks < 50) continue;
      ingestSale(env, cp.brand_id, { order_id: `#${order++}`, amount: int(89, 389) + 0.9, coupon: cp.code, ordered_at: addDays(ago(d), rnd()), source: "cupom", status: rnd() < 0.05 ? "cancelado" : "pago" });
    }
  }
  // Algumas vendas sem cupom de creator (não atribuídas)
  for (let k = 0; k < 6; k++) ingestSale(env, brandIds[k % 4]!, { order_id: `#${order++}`, amount: int(70, 300), ordered_at: ago(int(1, 40)), source: "link" });
  db.run("UPDATE earnings SET status = 'liberado' WHERE status = 'a_liberar' AND release_at <= ?", [t0]);

  // Pagamentos: meses anteriores pagos e pedidos em aberto
  for (const cid of active) {
    const old = db.get<any>("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE creator_id = ? AND status = 'liberado' AND created_at < ?", [cid, ago(45)]);
    if (old?.s > 0) {
      const pid = insert(db, "payouts", { creator_id: cid, amount: Math.round(old.s * 100) / 100, status: "pago", origin: "fechamento", pix_key: "CPF", requested_at: ago(40), paid_at: ago(38) });
      db.run("UPDATE earnings SET status = 'pago', payout_id = ? WHERE creator_id = ? AND status = 'liberado' AND created_at < ?", [pid, cid, ago(45)]);
    }
  }
  for (const cid of [creatorIds[0]!, creatorIds[2]!]) {
    const bal = db.get<any>("SELECT COALESCE(SUM(amount),0) s FROM earnings WHERE creator_id = ? AND status = 'liberado'", [cid]);
    if (bal?.s > 50) {
      const pid = insert(db, "payouts", { creator_id: cid, amount: Math.round(bal.s * 100) / 100, status: "solicitado", origin: "creator", pix_key: "CPF: 000.000.0xx-00", requested_at: ago(1) });
      db.run("UPDATE earnings SET status = 'em_pagamento', payout_id = ? WHERE creator_id = ? AND status = 'liberado'", [pid, cid]);
    }
  }

  // Contratos
  insert(db, "contracts", { creator_id: creatorIds[0], brand_id: brandIds[0], kind: "mensal", monthly_fee: 1200, commission_pct: 15, videos_month: 4, starts_at: ago(60), status: "assinado", signed_at: ago(58), signed_ip: "177.0.0.1", terms: "4 vídeos por mês para a Vitta Nutri, com comissão de 15% nas vendas do cupom.", created_at: ago(62) });
  insert(db, "contracts", { creator_id: creatorIds[5], kind: "exclusividade", monthly_fee: 2500, commission_pct: null, videos_month: 6, starts_at: ago(30), status: "assinado", signed_at: ago(29), signed_ip: "177.0.0.2", terms: "Exclusividade em skincare: não faz conteúdo para marcas concorrentes durante o contrato.", created_at: ago(31) });
  insert(db, "contracts", { creator_id: creatorIds[2], brand_id: brandIds[1], kind: "mensal", monthly_fee: 900, commission_pct: 18, videos_month: 3, status: "enviado", terms: "3 vídeos por mês para a Lumi Skin, com comissão de 18% nas vendas do cupom.", created_at: ago(2) });

  // Engajamento
  const m1 = insert(db, "missions", { title: "Primeiro vídeo aprovado", description: "Tenha um conteúdo aprovado pela marca.", points: 200, kind: "conteudos", target: 1, created_at: ago(120) });
  insert(db, "missions", { title: "5 vídeos aprovados", description: "Chegue a 5 conteúdos aprovados.", points: 600, kind: "conteudos", target: 5, created_at: ago(120) });
  insert(db, "missions", { title: "10 vendas com o seu cupom", description: "Some 10 vendas pagas com cupom ou link.", points: 400, kind: "vendas", target: 10, created_at: ago(100) });
  const m4 = insert(db, "missions", { title: "Marque a agência no story", description: "Poste um story marcando @rkcreators e envie o link.", points: 80, kind: "manual", target: 1, created_at: ago(30) });
  insert(db, "missions", { title: "Complete o portfólio", description: "Suba pelo menos 3 vídeos no seu portfólio.", points: 100, kind: "manual", target: 1, created_at: ago(30) });
  insert(db, "mission_progress", { mission_id: m4, creator_id: creatorIds[3], status: "enviada", proof: "https://instagram.com/stories/exemplo/1", created_at: ago(1) });
  insert(db, "mission_progress", { mission_id: m4, creator_id: creatorIds[7], status: "enviada", proof: "Postei ontem às 19h, marcando vocês", created_at: ago(0.5) });
  void m1;
  const r1 = insert(db, "rewards", { title: "Ring light profissional", description: "Para gravar com luz boa em qualquer lugar.", cost: 1500, stock: 3, created_at: ago(90) });
  insert(db, "rewards", { title: "Vale-compras R$ 100", description: "Crédito em uma das marcas parceiras.", cost: 800, stock: null, created_at: ago(90) });
  insert(db, "rewards", { title: "Mentoria de roteiro (1h)", description: "Uma hora com o time criativo da agência.", cost: 2500, stock: 5, created_at: ago(60) });
  insert(db, "rewards", { title: "Microfone de lapela", description: "Áudio limpo nos seus vídeos.", cost: 1100, stock: 4, created_at: ago(60) });
  insert(db, "redemptions", { reward_id: r1, creator_id: creatorIds[5], status: "solicitado", created_at: ago(1) });

  // Lives da Vitta Nutri (terças e quintas)
  for (let k = 0; k < 8; k++) {
    const day = addDays(t0, 1 + Math.floor(k / 2) * 3 + (k % 2));
    const date = new Date(day);
    date.setUTCHours(22, 0, 0, 0);
    insert(db, "lives", { brand_id: brandIds[0], title: "Live de vendas Vitta", starts_at: date.toISOString(), duration_min: 60, fee: 250, rules: "Live na conta da Vitta Nutri. Chegar 15 minutos antes para teste de áudio.", creator_id: k === 0 ? creatorIds[0] : k === 3 ? creatorIds[1] : null, status: k === 0 || k === 3 ? "reservada" : "aberta", created_at: ago(5) });
  }

  // Regras que o time ensinou para a IA
  insert(db, "review_rules", { brand_id: null, text: "Vídeo sem o produto nos 3 primeiros segundos volta para ajuste.", created_at: ago(50) });
  insert(db, "review_rules", { brand_id: brandIds[1], text: "Lumi Skin: nunca prometer resultado médico; falar em 'pele com aparência mais uniforme'.", created_at: ago(20) });
  insert(db, "review_rules", { brand_id: brandIds[0], text: "Vitta Nutri: em vídeo de treino o link do site não é obrigatório; o cupom é.", created_at: ago(15) });

  // Modelos de mensagens automáticas
  db.run("INSERT INTO wa_templates (event, enabled, text) VALUES ('venda', 0, ?) ON CONFLICT(event) DO NOTHING", ["{nome}, venda nova com o seu cupom {cupom} ({marca})! Comissão de {valor} a liberar."]);

  // Avisos de exemplo
  db.run("DELETE FROM notifications");
  db.run("DELETE FROM wa_messages");
  const nt = (uid: number, title: string, body: string, link: string, d: number) => insert(db, "notifications", { user_id: uid, title, body, link, read: d > 1 ? 1 : 0, created_at: ago(d) });
  nt(1, "Cadastro novo de creator", "Paula Reis quer entrar na agência.", `/agencia/creators/${creatorIds[15]}`, 0.2);
  nt(1, "Pedido novo de campanha", "Lumi Skin: Protetor Solar Toque Seco", `/agencia/campanhas/${campIds[5]}`, 0.6);
  nt(1, "Marca pediu ajuste", "Sérum Vitamina C: frasco de cabeça para baixo", "/agencia/aprovacoes", 1.5);
  const brandUser = (i: number) => db.get<any>("SELECT id FROM users WHERE brand_id = ?", [brandIds[i]])!.id;
  nt(brandUser(1), "Conteúdo para aprovar", "Sérum Vitamina C: Fernanda", "/marca/aprovar", 0.4);
  nt(brandUser(2), "Conteúdo para aprovar", "Limpador Multiuso: Larissa", "/marca/aprovar", 0.3);
  const creatorUser = (i: number) => db.get<any>("SELECT id FROM users WHERE creator_id = ?", [creatorIds[i]])!.id;
  nt(creatorUser(0), "Convite novo", "Vitta Nutri: Creatina Vitta · Desafio 30 dias", `/app/oportunidades/${campIds[4]}`, 0.3);
  nt(creatorUser(0), "Venda com o cupom ANA10", "Comissão a liberar.", "/app/ganhos", 0.8);

  // Conversas no WhatsApp
  const chat = (i: number, msgs: [string, string, number][]) => {
    const c = one<any>(db, "SELECT id, name, phone FROM creators WHERE id = ?", [creatorIds[i]])!;
    const phone = `55${c.phone}`;
    for (const [dir, text, h] of msgs)
      insert(db, "wa_messages", { chat: phone, creator_id: c.id, direction: dir, text, author: dir === "in" ? c.name : "Caio Mendes", status: dir === "in" ? "recebida" : "enviada", read: dir === "in" && h < 3 ? 0 : 1, created_at: new Date(new Date(t0).getTime() - h * 3600_000).toISOString(), sent_at: dir === "out" ? new Date(new Date(t0).getTime() - h * 3600_000).toISOString() : null });
  };
  chat(7, [["out", "Helena, tudo certo com o limpador? O prazo é amanhã.", 30], ["in", "Oi! Chegou sim, vou gravar hoje à tarde 🙌", 29], ["in", "Posso gravar na cozinha em vez da lavanderia?", 2]]);
  chat(12, [["out", "Marcos, a Lumi pediu um ajuste no vídeo. Os comentários estão no app.", 26], ["in", "Vi aqui, regravo o trecho do frasco hoje", 25], ["in", "Mandei a nova versão!", 1]]);
  chat(0, [["in", "Bom dia! Já posso reservar a live de quinta?", 20], ["out", "Pode sim, Ana! Já está aberta no app em Lives.", 19], ["in", "Reservei ✅", 18]]);
  chat(15, [["in", "Oi, fiz o cadastro ontem. Quanto tempo demora a análise?", 1.2]]);
  chat(10, [["out", "Kaio, seu vídeo do petisco chegou! Em revisão.", 4], ["in", "Show! Ficou um pouco longo, se precisar corto", 3.5]]);

  const lvl = levelOf(0);
  void lvl;
  update(db, "creators", creatorIds[0]!, { notes: "Entrega sempre antes do prazo. Prefere receber briefing com referências." });
  return true;
}

let ctr = 0;
const ctId0 = () => ++ctr;
