import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from '../db/schema'

export type Database = ReturnType<typeof createDb>

let instance: Database | undefined

function createDb(url: string) {
  if (url.startsWith('file:')) mkdirSync(dirname(url.slice('file:'.length)), { recursive: true })
  return drizzle({ connection: { url }, schema })
}

/** Lazily opens the SQLite database configured in `runtimeConfig.dbUrl` (NUXT_DB_URL). */
export function useDb(): Database {
  instance ??= createDb(useRuntimeConfig().dbUrl)
  return instance
}

export { schema }
