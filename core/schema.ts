import type { Db } from "./db.js";

// Datas: texto ISO em UTC gerado pelo núcleo (clock.ts), para o protótipo poder "avançar o tempo".
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL,                -- agency | brand | creator
  team_role TEXT,                    -- admin | atendimento | financeiro (agência); gestor | aprovador (marca)
  brand_id INTEGER,
  creator_id INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_codes (email TEXT PRIMARY KEY, code TEXT NOT NULL, expires_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  segment TEXT,
  site TEXT,
  store_url TEXT,
  instagram TEXT,
  color TEXT NOT NULL DEFAULT '#5b3fd6',
  contact_name TEXT, contact_email TEXT, contact_phone TEXT,
  commission_pct REAL NOT NULL DEFAULT 10,
  release_days INTEGER NOT NULL DEFAULT 30,
  link_days INTEGER NOT NULL DEFAULT 30,
  cpm REAL NOT NULL DEFAULT 25,
  revisions_limit INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'ativa',
  webhook_token TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS creators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  cpf TEXT, birth TEXT, gender TEXT,
  city TEXT, uf TEXT,
  bio TEXT,
  niches TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  instagram TEXT, ig_followers INTEGER NOT NULL DEFAULT 0,
  tiktok TEXT, tt_followers INTEGER NOT NULL DEFAULT 0,
  youtube TEXT,
  engagement REAL,
  pix_type TEXT, pix_key TEXT,
  address TEXT,
  price_video REAL,
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente | ativo | recusado | pausado
  status_note TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT UNIQUE,
  referred_by INTEGER,
  wa_status TEXT NOT NULL DEFAULT 'fora',  -- fora | convidado | na_comunidade
  color TEXT NOT NULL DEFAULT '#5b3fd6',
  notes TEXT,
  created_at TEXT NOT NULL,
  approved_at TEXT
);

CREATE TABLE IF NOT EXISTS portfolio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  file_key TEXT, url TEXT, thumb TEXT,
  niche TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rule TEXT NOT NULL DEFAULT '{}',
  color TEXT NOT NULL DEFAULT '#5b3fd6',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ugc',          -- ugc | influencia | live
  status TEXT NOT NULL DEFAULT 'solicitada', -- solicitada | aberta | producao | concluida | cancelada
  briefing TEXT,
  goal TEXT,
  refs TEXT NOT NULL DEFAULT '[]',
  deliverables TEXT NOT NULL DEFAULT '[]',
  creators_needed INTEGER NOT NULL DEFAULT 1,
  deadline TEXT,
  price REAL,
  creator_fee REAL,
  usage_type TEXT NOT NULL DEFAULT 'organico',   -- organico | anuncios | ambos
  usage_months INTEGER NOT NULL DEFAULT 6,
  revisions_limit INTEGER NOT NULL DEFAULT 2,
  ships_product INTEGER NOT NULL DEFAULT 1,
  product TEXT,
  segment_id INTEGER,
  suggested TEXT NOT NULL DEFAULT '[]',
  points INTEGER NOT NULL DEFAULT 100,
  requested_by INTEGER,
  created_at TEXT NOT NULL,
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  creator_id INTEGER NOT NULL,
  stage TEXT NOT NULL DEFAULT 'convidado',
  -- convidado | aceito | produto_enviado | gravando | revisao_interna | revisao_marca | ajustes | aprovado | recusou
  fee REAL,
  suggested_by_brand INTEGER NOT NULL DEFAULT 0,
  ship_status TEXT,            -- a_enviar | enviado | entregue
  tracking TEXT,
  shipped_at TEXT, delivered_at TEXT,
  accepted_at TEXT,
  due_at TEXT,
  reminded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (campaign_id, creator_id)
);

CREATE TABLE IF NOT EXISTS contents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  campaign_id INTEGER NOT NULL,
  creator_id INTEGER NOT NULL,
  brand_id INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT,
  file_key TEXT, url TEXT, thumb TEXT, filename TEXT,
  size INTEGER, duration REAL, width INTEGER, height INTEGER,
  caption TEXT,
  post_url TEXT,
  status TEXT NOT NULL DEFAULT 'revisao_interna', -- revisao_interna | revisao_marca | ajustes | aprovado | recusado | substituido
  auto_check TEXT,
  ai_review TEXT,
  scores TEXT,
  team_note TEXT,
  brand_note TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  usage_type TEXT, usage_months INTEGER, usage_start TEXT, usage_end TEXT, usage_alerted INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS content_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_id INTEGER NOT NULL,
  user_id INTEGER,
  author TEXT NOT NULL,
  side TEXT NOT NULL,          -- agencia | marca | creator
  at_seconds REAL,
  text TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS review_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER, text TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  brand_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  link_code TEXT NOT NULL UNIQUE,
  commission_pct REAL,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (creator_id, brand_id),
  UNIQUE (brand_id, code)
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL,
  order_id TEXT NOT NULL,
  coupon_id INTEGER,
  creator_id INTEGER,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'pago',  -- pago | cancelado
  source TEXT NOT NULL DEFAULT 'cupom', -- cupom | link | planilha
  ordered_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (brand_id, order_id)
);

-- Livro de ganhos do creator: cachê, comissão, indicação, fixo de contrato, bônus
CREATE TABLE IF NOT EXISTS earnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  brand_id INTEGER,
  kind TEXT NOT NULL,           -- cache | comissao | indicacao | fixo | bonus
  ref TEXT,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'a_liberar', -- a_liberar | liberado | em_pagamento | pago | cancelado
  release_at TEXT,
  payout_id INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'solicitado', -- solicitado | aprovado | pago | recusado
  origin TEXT NOT NULL DEFAULT 'creator',    -- creator | fechamento
  pix_key TEXT,
  note TEXT,
  receipt_key TEXT, receipt_url TEXT,
  invoice_key TEXT, invoice_url TEXT,
  requested_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  brand_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'avulso',  -- avulso | mensal | exclusividade
  monthly_fee REAL NOT NULL DEFAULT 0,
  commission_pct REAL,
  videos_month INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT, ends_at TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho', -- rascunho | enviado | assinado | encerrado
  terms TEXT,
  signed_at TEXT, signed_ip TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  points INTEGER NOT NULL DEFAULT 50,
  kind TEXT NOT NULL DEFAULT 'manual',   -- manual | conteudos | vendas
  target INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mission_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mission_id INTEGER NOT NULL,
  creator_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'enviada', -- enviada | validada | recusada
  proof TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  UNIQUE (mission_id, creator_id)
);
CREATE TABLE IF NOT EXISTS rewards (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT, cost INTEGER NOT NULL, stock INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS redemptions (id INTEGER PRIMARY KEY AUTOINCREMENT, reward_id INTEGER NOT NULL, creator_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'solicitado', created_at TEXT NOT NULL, decided_at TEXT);
CREATE TABLE IF NOT EXISTS points_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, creator_id INTEGER NOT NULL, points INTEGER NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS lives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  fee REAL NOT NULL DEFAULT 0,
  rules TEXT,
  creator_id INTEGER,
  status TEXT NOT NULL DEFAULT 'aberta', -- aberta | reservada | realizada | cancelada
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ratings (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL, creator_id INTEGER NOT NULL, campaign_id INTEGER, stars INTEGER NOT NULL, comment TEXT, created_at TEXT NOT NULL, UNIQUE (brand_id, creator_id, campaign_id));
CREATE TABLE IF NOT EXISTS favorites (brand_id INTEGER NOT NULL, creator_id INTEGER NOT NULL, PRIMARY KEY (brand_id, creator_id));

CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT, read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, creator_id INTEGER, campaign_id INTEGER, brand_id INTEGER, actor TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL);

-- WhatsApp: comunidades e grupos, conversas 1:1, envios aos grupos
CREATE TABLE IF NOT EXISTS wa_groups (
  jid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_community INTEGER NOT NULL DEFAULT 0,
  parent_jid TEXT,
  participants INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  announce INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 0,
  purpose TEXT NOT NULL DEFAULT 'livre', -- livre | geral | marca | segmento
  brand_id INTEGER,
  segment_id INTEGER,
  auto_add INTEGER NOT NULL DEFAULT 0,
  invite_link TEXT,
  synced_at TEXT
);
CREATE TABLE IF NOT EXISTS wa_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat TEXT NOT NULL,           -- telefone (1:1) ou jid do grupo
  creator_id INTEGER,
  direction TEXT NOT NULL,      -- in | out
  text TEXT NOT NULL,
  author TEXT,
  status TEXT NOT NULL DEFAULT 'fila', -- fila | enviada | lida | erro | recebida
  event TEXT,
  error TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE TABLE IF NOT EXISTS wa_broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  image_url TEXT,
  group_jids TEXT NOT NULL DEFAULT '[]',
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendado', -- agendado | enviando | concluido | cancelado
  sent INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  next_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wa_templates (event TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, text TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS idx_assign_creator ON assignments (creator_id);
CREATE INDEX IF NOT EXISTS idx_contents_status ON contents (status);
CREATE INDEX IF NOT EXISTS idx_earn_creator ON earnings (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_creator ON sales (creator_id);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications (user_id, read);
CREATE INDEX IF NOT EXISTS idx_wa_chat ON wa_messages (chat, id);
`;

export function migrate(db: Db) {
  db.exec(SCHEMA);
}
