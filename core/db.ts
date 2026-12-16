// Acesso ao banco, igual no servidor (node:sqlite) e no protótipo (sql.js no navegador).
// Tudo é síncrono: as duas implementações do SQLite são síncronas.

export type Param = string | number | null;
export type Row = Record<string, any>;

export interface Db {
  all<T = Row>(sql: string, params?: Param[]): T[];
  get<T = Row>(sql: string, params?: Param[]): T | undefined;
  run(sql: string, params?: Param[]): { changes: number; lastId: number };
  exec(sql: string): void;
}

export function tx<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/** Colunas guardadas como JSON (texto) que voltam como objeto. */
const JSON_COLS = new Set([
  "niches", "tags", "address", "deliverables", "refs", "rule", "auto_check", "ai_review", "scores",
  "group_jids", "suggested", "meta", "data", "comments", "permissions", "networks",
]);

export function parseRow<T = Row>(row: Row | undefined): T | undefined {
  if (!row) return row as undefined;
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    if (JSON_COLS.has(k) && typeof v === "string") {
      try {
        out[k] = JSON.parse(v);
      } catch {
        out[k] = v;
      }
    } else out[k] = v;
  }
  return out as T;
}

export const rows = <T = Row>(db: Db, sql: string, params: Param[] = []) => db.all(sql, params).map((r) => parseRow<T>(r)!);
export const one = <T = Row>(db: Db, sql: string, params: Param[] = []) => parseRow<T>(db.get(sql, params));

/** INSERT a partir de um objeto; objetos e arrays viram JSON, booleanos viram 0/1. */
export function insert(db: Db, table: string, data: Row): number {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  const sql = `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`;
  return db.run(sql, keys.map((k) => toParam(data[k]))).lastId;
}

export function update(db: Db, table: string, id: number | string, data: Row, idCol = "id") {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  if (!keys.length) return;
  db.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE ${idCol} = ?`, [...keys.map((k) => toParam(data[k])), id]);
}

export function toParam(v: unknown): Param {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number" || typeof v === "string") return v;
  return JSON.stringify(v);
}
