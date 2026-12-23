import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../../src/server/schema';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface TestDb {
  client: ReturnType<typeof drizzle<typeof schema>>;
  sqlite: Database.Database;
  close: () => void;
}

export function makeTestDb(): TestDb {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const client = drizzle(sqlite, { schema });
  const dir = join(__dirname, '../../migrations');
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  } catch {
    files = [];
  }
  for (const f of files) {
    const sql = readFileSync(join(dir, f), 'utf8');
    for (const stmt of sql.split('--> statement-breakpoint').map((s) => s.trim()).filter(Boolean)) {
      sqlite.prepare(stmt).run();
    }
  }
  return { client, sqlite, close: () => sqlite.close() };
}

/** The parts of Cloudflare's D1 that drizzle uses, on top of the same in-memory database. */
export function asD1({ sqlite }: TestDb): D1Database {
  const prepare = (sql: string, args: unknown[] = []) => {
    const statement = () => sqlite.prepare(sql);
    const run = async () => {
      const s = statement();
      if (s.reader) return { success: true, results: s.all(...args), meta: {} };
      const { changes, lastInsertRowid } = s.run(...args);
      return { success: true, results: [], meta: { changes, last_row_id: Number(lastInsertRowid) } };
    };
    return {
      bind: (...bound: unknown[]) => prepare(sql, bound.map((x) => (typeof x === 'boolean' ? Number(x) : x))),
      run,
      all: run,
      first: async () => statement().get(...args) ?? null,
      raw: async () => {
        const s = statement();
        if (s.reader) return s.raw().all(...args);
        s.run(...args);
        return [];
      },
    };
  };
  const d1 = {
    prepare: (sql: string) => prepare(sql),
    batch: (statements: { all: () => Promise<unknown> }[]) => Promise.all(statements.map((s) => s.all())),
  };
  return d1 as unknown as D1Database;
}
