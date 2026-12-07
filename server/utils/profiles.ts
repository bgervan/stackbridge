import { and, asc, eq } from 'drizzle-orm'
import { createError } from 'h3'
import { z } from 'zod'
import { SkillId, SkillLevel } from '../../shared/schemas'
import { goals, userSkills, users } from '../db/schema'
import { describeSkill, skillGraph } from './catalog'
import { useDb } from './db'

export const UserInput = z.object({
  name: z.string().trim().min(1).max(80),
  headline: z.string().trim().max(160).default(''),
  yearsExperience: z.number().int().min(0).max(50).default(0),
  hoursPerWeek: z.number().int().min(1).max(60).default(6),
})
export type UserInput = z.infer<typeof UserInput>

export const SkillInput = z.object({
  skillId: SkillId.refine(id => skillGraph.has(id), 'Unknown skill id'),
  level: SkillLevel,
  years: z.number().int().min(0).max(50).default(0),
})
export type SkillInput = z.infer<typeof SkillInput>

export async function listUsers() {
  return useDb().select().from(users).orderBy(asc(users.id))
}

export async function requireUser(userId: number) {
  const [user] = await useDb().select().from(users).where(eq(users.id, userId))
  if (!user) throw createError({ statusCode: 404, message: `User ${userId} not found` })
  return user
}

export async function createUser(input: UserInput) {
  const [user] = await useDb().insert(users).values(input).returning()
  return user!
}

export async function updateUser(userId: number, input: Partial<UserInput>) {
  await requireUser(userId)
  const [user] = await useDb().update(users).set(input).where(eq(users.id, userId)).returning()
  return user!
}

export async function getOwnedSkills(userId: number) {
  return useDb().select().from(userSkills).where(eq(userSkills.userId, userId))
}

export async function getProfile(userId: number) {
  const user = await requireUser(userId)
  const skills = await getOwnedSkills(userId)
  const [goal] = await useDb().select().from(goals).where(and(eq(goals.userId, userId), eq(goals.active, true)))
  return {
    user,
    skills: skills
      .map(s => ({ ...describeSkill(s.skillId), level: s.level, years: s.years, source: s.source }))
      .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)),
    goal: goal ?? null,
  }
}

export async function upsertSkill(userId: number, input: SkillInput, source: 'manual' | 'import' | 'progress' = 'manual') {
  await requireUser(userId)
  await useDb().insert(userSkills)
    .values({ userId, ...input, source })
    .onConflictDoUpdate({ target: [userSkills.userId, userSkills.skillId], set: { level: input.level, years: input.years, source } })
}

export async function removeSkill(userId: number, skillId: number) {
  await useDb().delete(userSkills).where(and(eq(userSkills.userId, userId), eq(userSkills.skillId, skillId)))
}
