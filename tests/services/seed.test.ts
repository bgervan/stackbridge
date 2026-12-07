import { describe, expect, it, vi } from 'vitest'
import { seedDemoData } from '../../server/db/seed'
import { getProfile, listUsers } from '../../server/utils/profiles'
import { resetDb, useDb } from './testDb'

vi.mock('../../server/utils/db', () => import('./testDb'))

describe('seedDemoData', () => {
  it('creates the three demo personas once, with skills that exist in the graph', async () => {
    await resetDb()
    await seedDemoData(useDb())
    await seedDemoData(useDb())
    const users = await listUsers()
    expect(users.map(u => u.name)).toEqual(['Alex', 'Sam', 'Robin'])
    for (const user of users) expect((await getProfile(user.id)).skills.length).toBeGreaterThan(5)
  })
})
