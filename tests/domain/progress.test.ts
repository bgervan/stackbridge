import { describe, expect, it } from 'vitest'
import { analyzeGap } from '../../server/domain/gap'
import { buildPath } from '../../server/domain/path'
import { completeStep, replan, summarize, type TrackedStep } from '../../server/domain/progress'
import type { Requirement } from '../../server/domain/goals'
import { id, prerequisites } from './fixtures'

const req = (name: string, level: 1 | 2 | 3 | 4 | 5): Requirement =>
  ({ skillId: id(name), level, source: 'template', reason: 'test' })

const track = (requirements: Requirement[], owned = [] as { skillId: number, level: 1 | 2 | 3 | 4 | 5, years: number }[]): TrackedStep[] =>
  buildPath(analyzeGap({ requirements, owned, prerequisites }).missing, prerequisites).map(s => ({ ...s, status: 'todo' }))

describe('progress', () => {
  it('starts with the first unblocked step and blocks the rest', () => {
    const steps = track([req('Kubernetes', 3)])
    const summary = summarize(steps)
    expect(summary.next?.skillId).toBe(id('DevOps'))
    expect(summary.blocked).toContain(id('Kubernetes'))
    expect(summary.percent).toBe(0)
  })

  it('refuses to complete a blocked step and says why', () => {
    const steps = track([req('Kubernetes', 3)])
    expect(completeStep(steps, id('Kubernetes'))).toEqual({ ok: false, reason: 'blocked', unmet: expect.arrayContaining([id('DevOps'), id('Docker')]) })
    expect(completeStep(steps, id('PHP'))).toEqual({ ok: false, reason: 'not-in-path' })
  })

  it('moves to the next step when one is done', () => {
    let steps = track([req('Docker', 3)])
    const first = summarize(steps).next!
    const result = completeStep(steps, first.skillId)
    expect(result.ok).toBe(true)
    if (result.ok) steps = result.steps
    expect(summarize(steps).next?.skillId).not.toBe(first.skillId)
    expect(summarize(steps).done).toBe(1)
    expect(completeStep(steps, first.skillId)).toEqual({ ok: false, reason: 'already-done' })
  })

  it('keeps finished steps and reports the diff when the path changes', () => {
    const before = track([req('Docker', 3)])
    const done = completeStep(before, id('Linux'))
    if (!done.ok) throw new Error('expected Linux to be completable')

    // The user finished Linux (now owned) and switched goal to Kubernetes.
    const nextPath = buildPath(
      analyzeGap({ requirements: [req('Kubernetes', 3)], owned: [{ skillId: id('Linux'), level: 3, years: 0 }], prerequisites }).missing,
      prerequisites,
    )
    const { steps, diff } = replan(done.steps, nextPath)

    expect(steps[0]).toMatchObject({ skillId: id('Linux'), status: 'done' })
    expect(diff.keptDone).toEqual([id('Linux')])
    expect(diff.added).toEqual(expect.arrayContaining([id('Kubernetes'), id('DevOps')]))
    expect(diff.removed).toEqual([])
    expect(diff.remainingHoursAfter).toBeGreaterThan(diff.remainingHoursBefore)
  })
})
