import { and, asc, desc, eq } from 'drizzle-orm'
import type { SkillLevel } from '../../shared/schemas'
import type { StepEnrichment } from '../../shared/ai'
import type { AiRunner } from '../agent/runner'
import { enrichSteps } from '../agent/enrichPath'
import { buildPath } from '../domain/path'
import { completeStep, replan, summarize, unmetDependencies, type PathDiff, type TrackedStep } from '../domain/progress'
import { learningPaths, pathSteps, userSkills } from '../db/schema'
import { describeSkill, skillGraph } from './catalog'
import { useDb } from './db'
import { computeGap } from './gap'
import { getActiveGoal } from './goals'
import { getOwnedSkills, requireUser } from './profiles'

type StoredStep = TrackedStep & { position: number, enrichment: StepEnrichment | null, completedAt: Date | null }

async function loadLatest(userId: number) {
  const db = useDb()
  const [path] = await db.select().from(learningPaths)
    .where(eq(learningPaths.userId, userId))
    .orderBy(desc(learningPaths.version))
    .limit(1)
  if (!path) return null
  const rows = await db.select().from(pathSteps).where(eq(pathSteps.pathId, path.id)).orderBy(asc(pathSteps.position))
  const steps: StoredStep[] = rows.map(r => ({
    skillId: r.skillId,
    fromLevel: r.fromLevel,
    toLevel: r.toLevel as SkillLevel,
    estimatedHours: r.estimatedHours,
    dependsOn: r.dependsOn,
    source: r.source,
    reason: r.reason,
    status: r.status,
    position: r.position,
    enrichment: r.enrichment,
    completedAt: r.completedAt,
  }))
  return { path, steps }
}

/**
 * Builds a new path version from the current gap. Finished steps from the previous version are
 * kept, AI notes are carried over for unchanged steps, and the diff is stored for the UI.
 */
export async function replanLearningPath(userId: number, reason: string) {
  await requireUser(userId)
  const gap = await computeGap(userId)
  if (!gap) return null

  const previous = await loadLatest(userId)
  const nextPath = buildPath(gap.analysis.missing, gap.prerequisites)
  const { steps, diff } = previous
    ? replan(previous.steps, nextPath)
    : { steps: nextPath.map((s): TrackedStep => ({ ...s, status: 'todo' })), diff: null }

  const carried = new Map((previous?.steps ?? []).map(s => [`${s.skillId}:${s.toLevel}`, s]))

  await useDb().transaction(async (tx) => {
    const [path] = await tx.insert(learningPaths).values({
      userId,
      goalId: gap.goal.id,
      version: (previous?.path.version ?? 0) + 1,
      reason,
      diff,
    }).returning({ id: learningPaths.id })
    if (steps.length === 0) return
    await tx.insert(pathSteps).values(steps.map((step, position) => {
      const old = carried.get(`${step.skillId}:${step.toLevel}`)
      return {
        pathId: path!.id,
        position,
        skillId: step.skillId,
        fromLevel: step.fromLevel,
        toLevel: step.toLevel,
        estimatedHours: step.estimatedHours,
        dependsOn: step.dependsOn,
        source: step.source,
        reason: step.reason,
        status: step.status,
        completedAt: step.status === 'done' ? (old?.completedAt ?? new Date()) : null,
        enrichment: old?.enrichment ?? null,
      }
    }))
  })
  return getLearningPath(userId)
}

/** Current path with progress. Creates version 1 the first time a goal exists. */
export async function getLearningPath(userId: number) {
  const user = await requireUser(userId)
  let latest = await loadLatest(userId)
  if (!latest) {
    const created = await replanLearningPath(userId, 'First plan for your goal')
    if (!created) return null
    latest = await loadLatest(userId)
  }
  if (!latest) return null

  const summary = summarize(latest.steps)
  const name = (id: number) => describeSkill(id).name
  return {
    path: {
      id: latest.path.id,
      version: latest.path.version,
      reason: latest.path.reason,
      createdAt: latest.path.createdAt,
      ai: latest.path.ai,
      diff: latest.path.diff ? describeDiff(latest.path.diff) : null,
    },
    steps: latest.steps.map(step => ({
      ...describeSkill(step.skillId),
      ...step,
      dependsOnNames: step.dependsOn.map(name),
      blockedBy: step.status === 'todo' ? unmetDependencies(latest.steps, step).map(name) : [],
    })),
    summary: {
      ...summary,
      next: summary.next ? { ...describeSkill(summary.next.skillId), toLevel: summary.next.toLevel } : null,
      blocked: summary.blocked.map(name),
      hoursPerWeek: user.hoursPerWeek,
      etaWeeks: Math.ceil(summary.remainingHours / user.hoursPerWeek),
    },
  }
}

export async function completeLearningStep(userId: number, skillId: number) {
  const latest = await loadLatest(userId)
  if (!latest) throw createError({ statusCode: 409, message: 'No learning path yet' })

  const result = completeStep(latest.steps, skillId)
  if (!result.ok) {
    const messages = {
      'not-in-path': 'This skill is not in your current path',
      'already-done': 'This step is already done',
      'blocked': `Finish ${result.reason === 'blocked' ? result.unmet.map(id => describeSkill(id).name).join(', ') : ''} first`,
    }
    throw createError({ statusCode: 409, message: messages[result.reason], data: { reason: result.reason } })
  }

  const step = latest.steps.find(s => s.skillId === skillId && s.status === 'todo')!
  const db = useDb()
  await db.transaction(async (tx) => {
    await tx.update(pathSteps)
      .set({ status: 'done', completedAt: new Date() })
      .where(and(eq(pathSteps.pathId, latest.path.id), eq(pathSteps.position, step.position)))
    // Finishing a step raises the skill in the profile, never lowers it.
    const [owned] = await tx.select().from(userSkills).where(and(eq(userSkills.userId, userId), eq(userSkills.skillId, skillId)))
    if (!owned) {
      await tx.insert(userSkills).values({ userId, skillId, level: step.toLevel, source: 'progress' })
    }
    else if (owned.level < step.toLevel) {
      await tx.update(userSkills).set({ level: step.toLevel, source: 'progress' })
        .where(and(eq(userSkills.userId, userId), eq(userSkills.skillId, skillId)))
    }
  })
  return { completed: describeSkill(skillId), ...(await getLearningPath(userId))! }
}

export async function getPathHistory(userId: number) {
  await requireUser(userId)
  const rows = await useDb().select().from(learningPaths)
    .where(eq(learningPaths.userId, userId))
    .orderBy(desc(learningPaths.version))
  return rows.map(r => ({ version: r.version, reason: r.reason, createdAt: r.createdAt, diff: r.diff ? describeDiff(r.diff) : null }))
}

/**
 * Asks the AI for notes on unfinished steps that have none yet. The path itself never depends
 * on this: on failure the deterministic path stays as it is and the failure is recorded on it.
 */
export async function enrichLearningPath(userId: number, ai: AiRunner) {
  const latest = await loadLatest(userId)
  if (!latest) throw createError({ statusCode: 409, message: 'No learning path yet' })
  const pending = latest.steps.filter(s => s.status === 'todo' && !s.enrichment)
  if (pending.length === 0) return getLearningPath(userId)

  const goal = await getActiveGoal(userId)
  const owned = await getOwnedSkills(userId)
  const result = await ai.run('enrich-path', ctx =>
    enrichSteps(ctx, { graph: skillGraph, goalTitle: goal?.title ?? 'Learning path', steps: pending, owned }))

  const db = useDb()
  await db.transaction(async (tx) => {
    if (result.ok) {
      for (const step of pending) {
        const enrichment = result.value.get(step.skillId)
        if (!enrichment) continue
        await tx.update(pathSteps).set({ enrichment })
          .where(and(eq(pathSteps.pathId, latest.path.id), eq(pathSteps.position, step.position)))
      }
    }
    await tx.update(learningPaths).set({ ai: result.status }).where(eq(learningPaths.id, latest.path.id))
  })
  return getLearningPath(userId)
}

function describeDiff(diff: PathDiff) {
  const names = (ids: number[]) => ids.map(id => describeSkill(id).name)
  return {
    added: names(diff.added),
    removed: names(diff.removed),
    reordered: names(diff.reordered),
    keptDone: names(diff.keptDone),
    remainingHoursBefore: diff.remainingHoursBefore,
    remainingHoursAfter: diff.remainingHoursAfter,
  }
}

export { loadLatest as loadLatestPath }
