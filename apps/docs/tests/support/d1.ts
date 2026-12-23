import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, type DB } from '../../src/server/db';

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface TestDb {
  /** What the server uses, on the driver it uses. */
  client: DB;
  /** The same database without the driver, for looking inside. */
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
  return { client: getDb(asD1(sqlite)), sqlite, close: () => sqlite.close() };
}

/**
 * The parts of Cloudflare's D1 that drizzle uses, on a database in memory. It has
 * D1's limit on bound values, its wording for errors, and batches that are one
 * transaction. A test that passes here has to work there.
 */
export function asD1(sqlite: Database.Database): D1Database {
  const complain = <T>(run: () => T): T => {
    try {
      return run();
    } catch (e) {
      const { message, code } = e as Error & { code?: string };
      throw new Error(`D1_ERROR: ${message}: ${code ?? 'SQLITE_ERROR'}`, { cause: e });
    }
  };
  interface Statement extends D1PreparedStatement {
    now(): D1Result;
  }
  const prepare = (sql: string, args: unknown[] = []): Statement => {
    if (args.length > D1_MAX_BOUND_VALUES) throw new Error(`D1_ERROR: too many SQL variables: ${args.length}, and D1 takes ${D1_MAX_BOUND_VALUES}`);
    const now = () =>
      complain(() => {
        const s = sqlite.prepare(sql);
        if (s.reader) return { success: true, results: s.all(...args), meta: {} };
        const { changes, lastInsertRowid } = s.run(...args);
        return { success: true, results: [], meta: { changes, last_row_id: Number(lastInsertRowid) } };
      }) as unknown as D1Result;
    return {
      bind: (...bound: unknown[]) => prepare(sql, bound.map((x) => (typeof x === 'boolean' ? Number(x) : x))),
      now,
      run: async () => now(),
      all: async () => now(),
      first: async () => now().results[0] ?? null,
      raw: async () =>
        complain(() => {
          const s = sqlite.prepare(sql);
          if (s.reader) return s.raw().all(...args);
          s.run(...args);
          return [];
        }),
    } as unknown as Statement;
  };
  return {
    prepare: (sql: string) => prepare(sql),
    batch: async (statements: Statement[]) => sqlite.transaction(() => statements.map((s) => s.now()))(),
  } as unknown as D1Database;
}
