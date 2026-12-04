import type { Database } from '../utils/db'
import { userSkills, users } from './schema'

type Persona = {
  name: string
  headline: string
  yearsExperience: number
  hoursPerWeek: number
  skills: Array<[skillId: number, level: number, years: number]>
}

/** Fictional demo personas. No real people or client data. */
const PERSONAS: Persona[] = [
  {
    name: 'Alex',
    headline: 'Laravel developer moving to Node.js',
    yearsExperience: 6,
    hoursPerWeek: 8,
    skills: [[1, 4, 6], [4, 4, 5], [5, 4, 6], [92, 3, 6], [7, 3, 4], [10, 2, 2], [21, 4, 6], [22, 3, 5], [233, 4, 6], [377, 3, 4], [256, 3, 4], [13, 2, 1]],
  },
  {
    name: 'Sam',
    headline: 'React frontend developer curious about DevOps',
    yearsExperience: 4,
    hoursPerWeek: 5,
    skills: [[7, 4, 4], [9, 4, 3], [26, 3, 2], [21, 4, 4], [22, 4, 4], [129, 3, 2], [233, 3, 4], [204, 2, 1]],
  },
  {
    name: 'Robin',
    headline: 'Python backend developer heading into AI engineering',
    yearsExperience: 5,
    hoursPerWeek: 10,
    skills: [[75, 4, 5], [57, 3, 3], [14, 3, 4], [92, 3, 5], [233, 3, 5], [13, 2, 2], [377, 3, 4]],
  },
]

export async function seedDemoData(db: Database): Promise<void> {
  const existing = await db.select({ id: users.id }).from(users).limit(1)
  if (existing.length > 0) return

  for (const persona of PERSONAS) {
    const [user] = await db.insert(users).values({
      name: persona.name,
      headline: persona.headline,
      yearsExperience: persona.yearsExperience,
      hoursPerWeek: persona.hoursPerWeek,
    }).returning({ id: users.id })
    await db.insert(userSkills).values(persona.skills.map(([skillId, level, years]) => ({
      userId: user!.id,
      skillId,
      level,
      years,
    })))
  }
}
