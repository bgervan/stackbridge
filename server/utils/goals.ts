import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { SkillId, SkillLevel } from '../../shared/schemas'
import type { AiStatus, SuggestedEdge } from '../../shared/ai'
import { keywordRequirements, skillTargetRequirements, templateRequirements, type Requirement } from '../domain/goals'
import { gapOverrides, goals } from '../db/schema'
import { findTemplate, skillGraph } from './catalog'
import { useDb } from './db'
import { requireUser } from './profiles'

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

/**
 * Turns a free-text project into requirements. The agent layer registers the LLM version;
 * until then (or when it fails) the keyword matcher is used.
 */
export type ProjectInterpreter = (description: string, userId: number) => Promise<ResolvedGoal>

export const keywordProjectInterpreter: ProjectInterpreter = async (description) => {
  const requirements = keywordRequirements(skillGraph, description)
  return {
    type: 'project',
    title: summarizeTitle(description),
    requirements,
    aiEdges: [],
    ai: null,
  }
}

let projectInterpreter: ProjectInterpreter = keywordProjectInterpreter

export function useProjectInterpreter(interpreter: ProjectInterpreter) {
  projectInterpreter = interpreter
}

async function resolveGoal(input: GoalInput, userId: number): Promise<ResolvedGoal> {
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
      return projectInterpreter(input.description, userId)
  }
}

export async function setGoal(userId: number, input: GoalInput) {
  await requireUser(userId)
  const resolved = await resolveGoal(input, userId)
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

function summarizeTitle(description: string): string {
  // Split on sentence ends only, so "Next.js" stays whole.
  const firstLine = description.split(/[.!?](?=\s|$)|\n/)[0]!.trim()
  return firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine
}
