import { describe, expect, it } from 'vitest'
import { readCv } from '../../server/agent/cvImport'
import { createAiRunner } from '../../server/agent/runner'
import { SAMPLE_CV } from '../../shared/sampleCv'
import { graph, id } from '../domain/fixtures'
import { fakeClient } from './fakeClient'

const run = (parsed_output: unknown) => {
  const fake = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output }))
  const runner = createAiRunner({ mode: 'live', model: 'test-model', getClient: () => fake.client, log: () => {} })
  return { calls: fake.calls, result: runner.run('cv', ctx => readCv(ctx, { graph, text: SAMPLE_CV })) }
}

describe('readCv', () => {
  it('keeps known skills, drops hallucinated ids and bad levels, and fences the CV', async () => {
    const { calls, result } = run({
      headline: 'Senior PHP developer',
      yearsExperience: 7,
      skills: [
        { skillId: id('Laravel'), level: 5, years: 6, evidence: 'Owns the Laravel monolith' },
        { skillId: 777_777, level: 3, years: 1, evidence: 'made up' },
        { skillId: id('Docker'), level: 8, years: 2, evidence: 'bad level' },
      ],
    })
    const outcome = await result
    expect(outcome.ok && outcome.value.skills).toEqual([{ skillId: id('Laravel'), level: 5, years: 6, evidence: 'Owns the Laravel monolith' }])
    expect(outcome.ok && outcome.status.notes).toEqual(['Ignored 2 skill(s) that are not in the skill graph'])
    expect((calls[0]!.messages as { content: string }[])[0]!.content).toMatch(/^<cv>\n[\s\S]*\n<\/cv>$/)
  })

  it('falls back when nothing usable comes back', async () => {
    const outcome = await run({ headline: '', yearsExperience: 0, skills: [{ skillId: 1, level: 9, years: 0, evidence: '' }] }).result
    expect(!outcome.ok && outcome.status.reason).toBe('invalid_output')
  })
})
