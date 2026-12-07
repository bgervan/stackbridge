import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from '../../server/db/schema'

/**
 * Stands in for server/utils/db.ts in service tests: a real SQLite file per test file, with the real
 * migrations, so queries, transactions and constraints run as in the app. (A `:memory:` database
 * would not do: libsql opens a fresh, empty connection for each transaction.)
 *
 *   vi.mock('../../server/utils/db', () => import('./testDb'))
 */
const dir = mkdtempSync(join(tmpdir(), 'stackbridge-test-'))
const db = drizzle({ connection: { url: `file:${join(dir, 'test.db')}` }, schema })
await migrate(db, { migrationsFolder: resolve(import.meta.dirname, '../../server/db/migrations') })

export type Database = typeof db
export const useDb = (): Database => db
export { schema }

/** Empties every table, children first, so each test starts from a clean database. */
export async function resetDb(): Promise<void> {
  const { skillChecks, pathSteps, learningPaths, gapOverrides, goals, userSkills, users } = schema
  for (const table of [skillChecks, pathSteps, learningPaths, gapOverrides, goals, userSkills, users]) await db.delete(table)
}
