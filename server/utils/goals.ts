import { and, eq } from 'drizzle-orm'
import { createError } from 'h3'
import { z } from 'zod'
import { SkillId, SkillLevel } from '../../shared/schemas'
import type { AiStatus, SuggestedEdge } from '../../shared/ai'
import { keywordRequirements, skillTargetRequirements, templateRequirements, type Requirement } from '../domain/goals'
import { gapOverrides, goals } from '../db/schema'
import { basePrerequisites, findTemplate, skillGraph } from './catalog'
import { useDb } from './db'
import { getOwnedSkills, requireUser } from './profiles'
import type { AiRunner } from '../agent/runner'
import { interpretProject } from '../agent/projectGoal'

export const GoalInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('template'), templateId: z.string() }),
  z.object({
    kind: z.literal('skill'),
    skillId: SkillId.refine(id => skillGraph.has(id), 'Unknown skill id'),
    level: SkillLevel.default(3),
  }),
  z.object({ kind: z.literal('project'), description: z.string().trim().min(10).max(2000) }),
])
export type GoalInput = z.infer<typeof GoalInput>

export type ResolvedGoal = {
  type: 'role' | 'stack' | 'project'
  title: string
  requirements: Requirement[]
  aiEdges: SuggestedEdge[]
  ai: AiStatus | null
}

async function resolveGoal(input: GoalInput, userId: number, ai: AiRunner): Promise<ResolvedGoal> {
  switch (input.kind) {
    case 'template': {
      const template = findTemplate(input.templateId)
      if (!template) throw createError({ statusCode: 400, message: `Unknown goal template ${input.templateId}` })
      return { type: template.type, title: template.title, requirements: templateRequirements(template), aiEdges: [], ai: null }
    }
    case 'skill':
      return {
        type: 'stack',
        title: skillGraph.get(input.skillId).name,
        requirements: skillTargetRequirements(skillGraph, input.skillId, input.level),
        aiEdges: [],
        ai: null,
      }
    case 'project':
      return resolveProjectGoal(input.description, userId, ai)
  }
}

export async function setGoal(userId: number, input: GoalInput, ai: AiRunner) {
  await requireUser(userId)
  const resolved = await resolveGoal(input, userId, ai)
  if (resolved.requirements.length === 0) {
    throw createError({
      statusCode: 422,
      message: 'No known skills found in this goal. Mention technologies (e.g. "a Next.js app on PostgreSQL") or pick a role.',
      data: { ai: resolved.ai },
    })
  }
  const db = useDb()
  return db.transaction(async (tx) => {
    await tx.update(goals).set({ active: false }).where(eq(goals.userId, userId))
    const [goal] = await tx.insert(goals).values({
      userId,
      type: resolved.type,
      title: resolved.title,
      templateId: input.kind === 'template' ? input.templateId : null,
      skillId: input.kind === 'skill' ? input.skillId : null,
      description: input.kind === 'project' ? input.description : null,
      requirements: resolved.requirements,
      aiEdges: resolved.aiEdges,
      ai: resolved.ai,
    }).returning()
    return goal!
  })
}

export async function getActiveGoal(userId: number) {
  const [goal] = await useDb().select().from(goals).where(and(eq(goals.userId, userId), eq(goals.active, true)))
  return goal ?? null
}

export async function requireActiveGoal(userId: number) {
  const goal = await getActiveGoal(userId)
  if (!goal) throw createError({ statusCode: 409, message: 'Set a goal first' })
  return goal
}

export async function getOverrides(goalId: number) {
  return useDb().select().from(gapOverrides).where(eq(gapOverrides.goalId, goalId))
}

/**
 * Free-text project: the AI maps it onto the skill graph (validated ids, acyclic edges).
 * If the AI is off or fails, a keyword match on skill names is used and the reason is kept.
 */
async function resolveProjectGoal(description: string, userId: number, ai: AiRunner): Promise<ResolvedGoal> {
  const owned = await getOwnedSkills(userId)
  const result = await ai.run('interpret-project', ctx =>
    interpretProject(ctx, { description, owned, graph: skillGraph, prerequisites: basePrerequisites }))
  if (result.ok) {
    return { type: 'project', ...result.value, ai: result.status }
  }
  const requirements = keywordRequirements(skillGraph, description, basePrerequisites.umbrellas)
  if (requirements.length === 0) {
    // An empty goal would silently give an empty path; say what happened and what still works.
    throw createError({
      statusCode: 422,
      message: `${result.status.detail}, and no technology is named in the description. Name the tools you want to use (for example "Next.js and PostgreSQL"), or pick a role or stack.`,
      data: { ai: result.status },
    })
  }
  return {
    type: 'project',
    title: fallbackTitle(description, requirements.map(r => skillGraph.get(r.skillId).name)),
    requirements,
    aiEdges: [],
    ai: result.status,
  }
}

/** Without the AI's short title: name the project by its main skills, else by its first words. */
function fallbackTitle(description: string, skillNames: readonly string[]): string {
  if (skillNames.length > 0) {
    const shown = skillNames.slice(0, 3).join(', ')
    return skillNames.length > 3 ? `Project: ${shown} +${skillNames.length - 3}` : `Project: ${shown}`
  }
  // Split on sentence ends only, so "Next.js" stays whole; cut at a word boundary.
  const firstLine = description.split(/[.!?](?=\s|$)|\n/)[0]!.trim()
  if (firstLine.length <= 48) return firstLine
  return `${firstLine.slice(0, 48).replace(/\s+\S*$/, '')}…`
}
