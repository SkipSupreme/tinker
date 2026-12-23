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

/** https://developers.cloudflare.com/d1/platform/limits/ */
const D1_MAX_BOUND_VALUES = 100;

const MIGRATIONS = join(__dirname, '../../migrations');
export const migrations = () => readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
export function migrate(sqlite: Database.Database, file: string): void {
  const statements = readFileSync(join(MIGRATIONS, file), 'utf8').split('--> statement-breakpoint');
  for (const statement of statements.map((s) => s.trim()).filter(Boolean)) sqlite.prepare(statement).run();
}

export function makeTestDb(): TestDb {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  for (const file of migrations()) migrate(sqlite, file);

  // SQLite takes thousands of values in a statement. D1 doesn't, and a test that
  // passes here has to work there.
  const prepare = sqlite.prepare.bind(sqlite);
  sqlite.prepare = ((sql: string) => {
    const bound = sql.split('?').length - 1;
    if (bound > D1_MAX_BOUND_VALUES) throw new Error(`D1_ERROR: too many SQL variables: ${bound}, and D1 takes ${D1_MAX_BOUND_VALUES}`);
    return prepare(sql);
  }) as typeof sqlite.prepare;
  return { client: drizzle(sqlite, { schema }), sqlite, close: () => sqlite.close() };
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
  return { prepare: (sql: string) => prepare(sql) } as unknown as D1Database;
}
