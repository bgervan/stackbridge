import { resolve } from 'node:path'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { seedDemoData } from '../db/seed'

/** Applies migrations and seeds demo users on first start, so `pnpm dev` is the only setup step. */
export default defineNitroPlugin(async () => {
  const db = useDb()
  await migrate(db, { migrationsFolder: resolve(process.cwd(), 'server/db/migrations') })
  await seedDemoData(db)
})
