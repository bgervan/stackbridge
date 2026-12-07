import { describe, expect, it } from 'vitest'
import { enrichSteps } from '../../server/agent/enrichPath'
import { createAiRunner } from '../../server/agent/runner'
import type { PathStep } from '../../server/domain/path'
import { skillGraph } from '../../server/utils/catalog'
import { fakeClient } from './fakeClient'

const NODE = 33
const EXPRESS = 49

const steps: PathStep[] = [
  { skillId: NODE, fromLevel: 0, toLevel: 3, estimatedHours: 40, dependsOn: [], source: 'goal', reason: 'Required for the goal' },
  { skillId: EXPRESS, fromLevel: 0, toLevel: 3, estimatedHours: 30, dependsOn: [NODE], source: 'goal', reason: 'Required for the goal' },
]

const note = (skillId: number, resources = 2) => ({
  skillId,
  summary: `Learn ${skillId}`,
  whyNow: 'Builds on PHP',
  resources: Array.from({ length: resources }, (_, i) => ({ title: `Resource ${i}`, kind: 'docs' })),
  milestone: 'Ship something small',
})

function enrich(parsed_output: unknown) {
  const fake = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output }))
  const runner = createAiRunner({ mode: 'live', model: 'test-model', getClient: () => fake.client, log: () => {} })
  const result = runner.run('enrich', ctx => enrichSteps(ctx, { graph: skillGraph, goalTitle: 'Node.js Backend Developer', steps, owned: [{ skillId: 1, level: 5, years: 7 }] }))
  return { result, calls: fake.calls }
}

describe('enrichSteps', () => {
  it('returns notes per step and tells the model the order and what the developer knows', async () => {
    const { result, calls } = enrich({ steps: [note(NODE), note(EXPRESS)] })
    const outcome = await result
    expect(outcome.ok && [...outcome.value.keys()]).toEqual([NODE, EXPRESS])
    const prompt = JSON.stringify(calls[0])
    expect(prompt).toContain('Express.js: none -> ')
    expect(prompt).toContain('after Node.js')
    expect(prompt).toContain('PHP')
  })

  it('ignores notes for skills that are not steps and trims long resource lists', async () => {
    const outcome = await enrich({ steps: [note(NODE, 7), note(1)] }).result
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect([...outcome.value.keys()]).toEqual([NODE])
    expect(outcome.value.get(NODE)!.resources).toHaveLength(4)
    expect(outcome.status.notes).toEqual(['No AI notes for 1 step(s)'])
  })

  it('fails as invalid output when no note matches a step, so the path keeps no notes', async () => {
    const outcome = await enrich({ steps: [note(1)] }).result
    expect(outcome).toMatchObject({ ok: false, status: { reason: 'invalid_output' } })
  })
})
