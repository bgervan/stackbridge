import type { SkillId, StepStatus } from '../../shared/schemas'
import type { PathStep } from './path'

export type TrackedStep = PathStep & { status: StepStatus }

export type ProgressSummary = {
  next: TrackedStep | null
  /** Unfinished steps whose dependencies are not done yet. */
  blocked: SkillId[]
  done: number
  total: number
  percent: number
  remainingHours: number
}

export type PathDiff = {
  added: SkillId[]
  removed: SkillId[]
  /** Steps still in the path that moved relative to each other. */
  reordered: SkillId[]
  keptDone: SkillId[]
  remainingHoursBefore: number
  remainingHoursAfter: number
}

/** A dependency counts as satisfied when no unfinished step for that skill is left in the path. */
export function unmetDependencies(steps: readonly TrackedStep[], step: PathStep): SkillId[] {
  const open = new Set(steps.filter(s => s.status === 'todo').map(s => s.skillId))
  return step.dependsOn.filter(dep => open.has(dep))
}

export function summarize(steps: readonly TrackedStep[]): ProgressSummary {
  const todo = steps.filter(s => s.status === 'todo')
  const blocked = todo.filter(s => unmetDependencies(steps, s).length > 0).map(s => s.skillId)
  const doneHours = steps.filter(s => s.status === 'done').reduce((sum, s) => sum + s.estimatedHours, 0)
  const totalHours = doneHours + todo.reduce((sum, s) => sum + s.estimatedHours, 0)
  return {
    next: todo.find(s => !blocked.includes(s.skillId)) ?? null,
    blocked,
    done: steps.length - todo.length,
    total: steps.length,
    percent: totalHours === 0 ? 100 : Math.round((doneHours / totalHours) * 100),
    remainingHours: totalHours - doneHours,
  }
}

export type CompleteResult
  = | { ok: true, steps: TrackedStep[] }
    | { ok: false, reason: 'not-in-path' | 'already-done' }
    | { ok: false, reason: 'blocked', unmet: SkillId[] }

export function completeStep(steps: readonly TrackedStep[], skillId: SkillId): CompleteResult {
  const step = steps.find(s => s.skillId === skillId && s.status === 'todo')
  if (!step) {
    return steps.some(s => s.skillId === skillId) ? { ok: false, reason: 'already-done' } : { ok: false, reason: 'not-in-path' }
  }
  const unmet = unmetDependencies(steps, step)
  if (unmet.length > 0) return { ok: false, reason: 'blocked', unmet }
  return { ok: true, steps: steps.map(s => (s === step ? { ...s, status: 'done' } : s)) }
}

/**
 * Re-plans after the goal or gap changed: finished steps stay (as history, at the top),
 * the new unfinished steps follow in their new order. Returns what changed for the UI.
 */
export function replan(previous: readonly TrackedStep[], nextPath: readonly PathStep[]): { steps: TrackedStep[], diff: PathDiff } {
  const keptDone = previous.filter(s => s.status === 'done')
  const oldTodo = previous.filter(s => s.status === 'todo').map(s => s.skillId)
  const newTodo = nextPath.map(s => s.skillId)

  const kept = newTodo.filter(id => oldTodo.includes(id))
  const oldOrder = oldTodo.filter(id => kept.includes(id))
  const reordered = kept.filter((id, index) => oldOrder[index] !== id)

  const steps: TrackedStep[] = [...keptDone, ...nextPath.map(s => ({ ...s, status: 'todo' as const }))]
  return {
    steps,
    diff: {
      added: newTodo.filter(id => !oldTodo.includes(id)),
      removed: oldTodo.filter(id => !newTodo.includes(id)),
      reordered,
      keptDone: keptDone.map(s => s.skillId),
      remainingHoursBefore: summarize(previous).remainingHours,
      remainingHoursAfter: summarize(steps).remainingHours,
    },
  }
}
