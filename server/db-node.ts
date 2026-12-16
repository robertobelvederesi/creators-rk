import { DatabaseSync } from "node:sqlite";
import type { Db, Param } from "../core/db.js";

/** Banco SQLite do Node (arquivo único em data/rk.db). */
export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000;");
  const cache = new Map<string, ReturnType<DatabaseSync["prepare"]>>();
  const stmt = (sql: string) => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };
  return {
    all: (sql, params: Param[] = []) => stmt(sql).all(...params) as any[],
    get: (sql, params: Param[] = []) => stmt(sql).get(...params) as any,
    run: (sql, params: Param[] = []) => {
      const r = stmt(sql).run(...params);
      return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
    },
    exec: (sql) => db.exec(sql),
  };
}
