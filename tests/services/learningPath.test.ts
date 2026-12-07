import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getGapReport } from '../../server/utils/gap'
import { completeLearningStep, getLearningPath, getPathHistory } from '../../server/utils/learning-path'
import { addGapSkill, changeGoal, changeProfileSkill, removeGapSkill, removeProfileSkill, resetGapSkill } from '../../server/utils/plan-changes'
import { getProfile, requireUser } from '../../server/utils/profiles'
import { aiOff, phpDeveloper, skillId } from './helpers'
import { resetDb } from './testDb'

vi.mock('../../server/utils/db', () => import('./testDb'))

const nodeBackend = { kind: 'template', templateId: 'node-backend' } as const

beforeEach(resetDb)

describe('profiles', () => {
  it('answers 404 for a user that does not exist', async () => {
    await expect(requireUser(999)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('lists skills strongest first, with names from the graph', async () => {
    const user = await phpDeveloper()
    const { skills, goal } = await getProfile(user.id)
    expect(skills.map(s => [s.name, s.level])).toEqual([['PHP', 5], ['JavaScript', 2]])
    expect(goal).toBeNull()
  })
})

describe('learning path', () => {
  it('has no path until a goal is set', async () => {
    const user = await phpDeveloper()
    expect(await getLearningPath(user.id)).toBeNull()
    expect(await changeProfileSkill(user.id, { skillId: skillId('Docker'), level: 2, years: 1 })).toBeNull()
  })

  it('plans the goal in prerequisite order, starting from what the user knows', async () => {
    const user = await phpDeveloper(6)
    const { goal, path } = await changeGoal(user.id, nodeBackend, aiOff)
    expect(goal.title).toBe('Node.js Backend Developer')
    expect(path!.path.version).toBe(1)

    const names = path!.steps.map(s => s.name)
    expect(names.indexOf('JavaScript')).toBeLessThan(names.indexOf('Node.js'))
    expect(names.indexOf('Node.js')).toBeLessThan(names.indexOf('Express.js'))
    expect(path!.steps.find(s => s.name === 'JavaScript')).toMatchObject({ fromLevel: 2, status: 'todo', blockedBy: [] })
    expect(path!.steps.find(s => s.name === 'Express.js')!.blockedBy).toContain('Node.js')
    expect(path!.summary).toMatchObject({ percent: 0, hoursPerWeek: 6, next: { name: 'JavaScript' } })
    expect(path!.summary.etaWeeks).toBe(Math.ceil(path!.summary.remainingHours / 6))
  })

  it('re-plans after every change and records why in the history', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    await removeGapSkill(user.id, skillId('Nest.js'))
    const after = await addGapSkill(user.id, skillId('Kubernetes'), 3)

    expect(after!.steps.map(s => s.name)).not.toContain('Nest.js')
    expect(after!.path.diff!.added).toContain('Kubernetes')
    expect((await getPathHistory(user.id)).map(v => v.reason)).toEqual([
      'Added Kubernetes in gap analysis',
      'Removed Nest.js in gap analysis',
      'Goal changed to Node.js Backend Developer',
    ])

    const reset = await resetGapSkill(user.id, skillId('Nest.js'))
    expect(reset!.steps.map(s => s.name)).toContain('Nest.js')
    expect((await getGapReport(user.id))!.removed).toEqual([])
  })

  it('drops a step once the profile already meets it', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    const path = await changeProfileSkill(user.id, { skillId: skillId('TypeScript'), level: 4, years: 2 }, name => `Coach updated ${name}`)
    expect(path!.steps.map(s => s.name)).not.toContain('TypeScript')
    expect(path!.path).toMatchObject({ version: 2, reason: 'Coach updated TypeScript' })
    expect(path!.path.diff!.removed).toContain('TypeScript')

    const restored = await removeProfileSkill(user.id, skillId('TypeScript'))
    expect(restored!.steps.map(s => s.name)).toContain('TypeScript')
  })

  it('rejects unknown skill ids before storing anything', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    await expect(changeProfileSkill(user.id, { skillId: 987654, level: 3, years: 0 })).rejects.toMatchObject({ statusCode: 404 })
    await expect(addGapSkill(user.id, 987654, 3)).rejects.toMatchObject({ statusCode: 404 })
    await expect(removeProfileSkill(user.id, 987654)).rejects.toMatchObject({ statusCode: 404 })
    // Nothing was stored, so every view still works.
    expect((await getProfile(user.id)).skills).toHaveLength(2)
    expect(await getGapReport(user.id)).not.toBeNull()
    expect((await getPathHistory(user.id))).toHaveLength(1)
  })
})

describe('completing steps', () => {
  it('refuses a blocked step and names what to finish first', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    await expect(completeLearningStep(user.id, skillId('Express.js')))
      .rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/^Finish .*Node\.js.* first$/) })
  })

  it('marks the step done, raises the skill and moves on', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    const result = await completeLearningStep(user.id, skillId('JavaScript'))

    expect(result.completed.name).toBe('JavaScript')
    expect(result.steps.find(s => s.name === 'JavaScript')!.status).toBe('done')
    expect(result.summary.next!.name).not.toBe('JavaScript')
    expect(result.summary.percent).toBeGreaterThan(0)
    const js = (await getProfile(user.id)).skills.find(s => s.name === 'JavaScript')!
    expect(js).toMatchObject({ level: 3, source: 'progress' })

    await expect(completeLearningStep(user.id, skillId('JavaScript'))).rejects.toMatchObject({ statusCode: 409, data: { reason: 'already-done' } })
    await expect(completeLearningStep(user.id, skillId('Python'))).rejects.toMatchObject({ statusCode: 409, data: { reason: 'not-in-path' } })
  })

  it('keeps finished steps through a re-plan', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, nodeBackend, aiOff)
    await completeLearningStep(user.id, skillId('JavaScript'))
    const path = await addGapSkill(user.id, skillId('Kubernetes'), 3)
    expect(path!.steps.find(s => s.name === 'JavaScript')!.status).toBe('done')
    expect(path!.path.diff!.keptDone).toContain('JavaScript')
  })

  it('answers 409 when there is no path yet', async () => {
    const user = await phpDeveloper()
    await expect(completeLearningStep(user.id, skillId('JavaScript'))).rejects.toMatchObject({ statusCode: 409 })
  })
})
