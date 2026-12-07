import { beforeEach, describe, expect, it, vi } from 'vitest'
import { changeGoal } from '../../server/utils/plan-changes'
import { completeLearningStep, getLearningPath } from '../../server/utils/learning-path'
import { startSkillCheck, submitSkillCheck } from '../../server/utils/skill-check'
import { aiAnswering, aiOff, phpDeveloper, skillId } from './helpers'
import { resetDb } from './testDb'

vi.mock('../../server/utils/db', () => import('./testDb'))

const questions = [
  { question: 'Why does forEach not wait for async callbacks?', lookFor: 'promises ignored; Promise.all or for...of' },
  { question: 'What does `this` refer to in a detached method?', lookFor: 'undefined in strict mode; bind or arrow' },
  { question: 'How do you copy a nested object?', lookFor: 'structuredClone; spread is shallow' },
]
const graded = (correct: boolean[]) => ({
  results: correct.map((ok, index) => ({ index, correct: ok, feedback: ok ? 'Right' : 'Missing the key point' })),
  summary: 'Graded',
})

async function learnerWithPath() {
  const user = await phpDeveloper()
  await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
  return user.id
}

beforeEach(resetDb)

describe('skill checks without the AI', () => {
  it('falls back to a self-check list and says why', async () => {
    const userId = await learnerWithPath()
    const check = await startSkillCheck(userId, skillId('JavaScript'), aiOff)
    expect(check.kind).toBe('self')
    expect(check.questions.length).toBeGreaterThan(0)
    expect(check.ai).toMatchObject({ status: 'fallback', reason: 'disabled' })
  })

  it('passes only when every statement is confirmed, then completes the step', async () => {
    const userId = await learnerWithPath()
    const check = await startSkillCheck(userId, skillId('JavaScript'), aiOff)
    const confirmed = check.questions.map(() => true)

    const partial = await startSkillCheck(userId, skillId('JavaScript'), aiOff)
    const failed = await submitSkillCheck(userId, partial.checkId, { kind: 'self', confirmed: confirmed.map((_, i) => i > 0) }, aiOff)
    expect(failed).toMatchObject({ graded: true, result: { passed: false }, completed: null })

    const passed = await submitSkillCheck(userId, check.checkId, { kind: 'self', confirmed }, aiOff)
    expect(passed).toMatchObject({ graded: true, result: { passed: true } })
    expect(passed.graded && passed.completed!.completed.name).toBe('JavaScript')
  })

  it('refuses a resubmission, the wrong answer kind and another user', async () => {
    const userId = await learnerWithPath()
    const check = await startSkillCheck(userId, skillId('JavaScript'), aiOff)
    await expect(submitSkillCheck(userId, check.checkId, { kind: 'quiz', answers: ['x'] }, aiOff)).rejects.toMatchObject({ statusCode: 400 })
    await expect(submitSkillCheck(userId + 1, check.checkId, { kind: 'self', confirmed: [true] }, aiOff)).rejects.toMatchObject({ statusCode: 404 })
    await submitSkillCheck(userId, check.checkId, { kind: 'self', confirmed: [false] }, aiOff)
    await expect(submitSkillCheck(userId, check.checkId, { kind: 'self', confirmed: [true] }, aiOff)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('only checks open, unblocked steps', async () => {
    const userId = await learnerWithPath()
    await expect(startSkillCheck(userId, skillId('Express.js'), aiOff)).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/^Finish /) })
    await expect(startSkillCheck(userId, skillId('Python'), aiOff)).rejects.toMatchObject({ statusCode: 409 })
  })
})

describe('skill checks with the AI', () => {
  it('stores the quiz, grades it and completes the step on a pass', async () => {
    const userId = await learnerWithPath()
    const writer = aiAnswering(() => ({ questions }))
    const check = await startSkillCheck(userId, skillId('JavaScript'), writer.ai)
    expect(check).toMatchObject({ kind: 'quiz', questions: questions.map(q => q.question), ai: { status: 'ok' } })

    const grader = aiAnswering(() => graded([true, true, true]))
    const result = await submitSkillCheck(userId, check.checkId, { kind: 'quiz', answers: ['a', 'b', 'c'] }, grader.ai)
    expect(result).toMatchObject({ graded: true, result: { passed: true, correct: 3, total: 3 } })
    // The grader saw what a good answer must mention, which the developer never sees.
    expect(JSON.stringify(grader.calls[0])).toContain('structuredClone')
    expect((await getLearningPath(userId))!.steps.find(s => s.name === 'JavaScript')!.status).toBe('done')
  })

  it('stores nothing when grading fails, so the user can retry', async () => {
    const userId = await learnerWithPath()
    const check = await startSkillCheck(userId, skillId('JavaScript'), aiAnswering(() => ({ questions })).ai)
    const failed = await submitSkillCheck(userId, check.checkId, { kind: 'quiz', answers: ['a', 'b', 'c'] }, aiOff)
    expect(failed).toEqual({ graded: false, ai: expect.objectContaining({ status: 'fallback' }) })

    const retry = await submitSkillCheck(userId, check.checkId, { kind: 'quiz', answers: ['a', 'b', 'c'] }, aiAnswering(() => graded([true, false, false])).ai)
    expect(retry).toMatchObject({ graded: true, result: { passed: false, correct: 1 }, completed: null })
  })

  it('still records a pass when the step was marked done while the quiz was open', async () => {
    const userId = await learnerWithPath()
    const check = await startSkillCheck(userId, skillId('JavaScript'), aiAnswering(() => ({ questions })).ai)
    await completeLearningStep(userId, skillId('JavaScript'))
    const result = await submitSkillCheck(userId, check.checkId, { kind: 'quiz', answers: ['a', 'b', 'c'] }, aiAnswering(() => graded([true, true, true])).ai)
    expect(result).toMatchObject({ graded: true, result: { passed: true }, completed: null })
  })
})
