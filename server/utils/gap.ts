import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { SkillId, SkillLevel } from '../../shared/schemas'
import { analyzeGap, type GapItem, type GapOverride } from '../domain/gap'
import { gapOverrides } from '../db/schema'
import { basePrerequisites, describeSkill, skillGraph } from './catalog'
import { useDb } from './db'
import { getActiveGoal, getOverrides, requireActiveGoal } from './goals'
import { getOwnedSkills } from './profiles'

export const OverrideInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add'), skillId: SkillId.refine(id => skillGraph.has(id), 'Unknown skill id'), level: SkillLevel.default(3) }),
  z.object({ action: z.literal('remove'), skillId: SkillId }),
])

/** Gap analysis for the active goal, including AI-suggested prerequisite edges accepted for that goal. */
export async function computeGap(userId: number) {
  const goal = await getActiveGoal(userId)
  if (!goal) return null

  const prerequisites = basePrerequisites.clone()
  for (const edge of goal.aiEdges) prerequisites.add(edge.skillId, edge.requires, 'ai')

  const overrides: GapOverride[] = (await getOverrides(goal.id)).map(o =>
    o.action === 'add' ? { action: 'add', skillId: o.skillId, level: o.level ?? 3 } : { action: 'remove', skillId: o.skillId })
  const owned = await getOwnedSkills(userId)
  const analysis = analyzeGap({ requirements: goal.requirements, owned, overrides, prerequisites })
  return { goal, overrides, analysis, prerequisites }
}

export async function getGapReport(userId: number) {
  const gap = await computeGap(userId)
  if (!gap) return null
  const describe = (item: GapItem) => ({ ...describeSkill(item.skillId), ...item })
  return {
    goal: { id: gap.goal.id, type: gap.goal.type, title: gap.goal.title, description: gap.goal.description, ai: gap.goal.ai },
    coverage: gap.analysis.coverage,
    missing: gap.analysis.missing.map(describe),
    met: gap.analysis.met.map(describe),
    removed: gap.overrides.filter(o => o.action === 'remove').map(o => describeSkill(o.skillId)),
  }
}

export async function setGapOverride(userId: number, input: z.infer<typeof OverrideInput>) {
  const goal = await requireActiveGoal(userId)
  const level = input.action === 'add' ? input.level : null
  await useDb().insert(gapOverrides)
    .values({ goalId: goal.id, skillId: input.skillId, action: input.action, level })
    .onConflictDoUpdate({ target: [gapOverrides.goalId, gapOverrides.skillId], set: { action: input.action, level } })
}

export async function clearGapOverride(userId: number, skillId: number) {
  const goal = await requireActiveGoal(userId)
  await useDb().delete(gapOverrides).where(and(eq(gapOverrides.goalId, goal.id), eq(gapOverrides.skillId, skillId)))
}
