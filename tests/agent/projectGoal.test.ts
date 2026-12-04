import { describe, expect, it } from 'vitest'
import { interpretProject, validateProjectAnalysis } from '../../server/agent/projectGoal'
import { createAiRunner } from '../../server/agent/runner'
import { graph, id, prerequisites } from '../domain/fixtures'
import { fakeClient } from './fakeClient'

describe('validateProjectAnalysis', () => {
  it('drops unknown skills and bad levels, rejects cyclic edges, keeps the rest', () => {
    const notes: string[] = []
    const result = validateProjectAnalysis({
      title: 'Realtime chat',
      requirements: [
        { skillId: id('Node.js'), level: 4, reason: 'server' },
        { skillId: 424242, level: 3, reason: 'hallucinated skill' },
        { skillId: id('Redis'), level: 9, reason: 'bad level' },
      ],
      prerequisites: [
        { skillId: id('Redis'), requires: id('Docker'), why: 'run it locally' },
        { skillId: id('Linux'), requires: id('Kubernetes'), why: 'cycle' },
      ],
    }, graph, prerequisites, notes)

    expect(result.requirements).toEqual([{ skillId: id('Node.js'), level: 4, source: 'ai', reason: 'server' }])
    expect(result.aiEdges).toEqual([{ skillId: id('Redis'), requires: id('Docker'), why: 'run it locally' }])
    expect(notes).toEqual([
      'Ignored 2 suggested skill(s) that are not in the skill graph',
      'Rejected 1 prerequisite suggestion(s) (unknown skill or cycle)',
      'Added 1 prerequisite relation(s) the graph does not have',
    ])
  })

  it('fails the task when nothing valid is left, so the caller falls back', async () => {
    const { client } = fakeClient(() => ({
      stop_reason: 'end_turn',
      parsed_output: { title: 'x', requirements: [{ skillId: 1_000_000, level: 3, reason: '' }], prerequisites: [] },
    }))
    const runner = createAiRunner({ mode: 'live', model: 'm', getClient: () => client, log: () => {} })
    const result = await runner.run('interpret', ctx => interpretProject(ctx, { description: 'something', owned: [], graph, prerequisites }))
    expect(result).toMatchObject({ ok: false, status: { reason: 'invalid_output' } })
  })

  it('sends the skill catalog and the project to the model', async () => {
    const { client, calls } = fakeClient(() => ({
      stop_reason: 'end_turn',
      parsed_output: { title: 'Shop', requirements: [{ skillId: id('Next.js'), level: 3, reason: 'frontend' }], prerequisites: [] },
    }))
    const runner = createAiRunner({ mode: 'live', model: 'm', getClient: () => client })
    const result = await runner.run('interpret', ctx => interpretProject(ctx, { description: 'An online shop', owned: [], graph, prerequisites }))
    expect(result.ok).toBe(true)
    const system = (calls[0]!.system as Array<{ text: string }>)[0]!.text
    expect(system).toContain('113 | Next.js | Node.js')
    expect(calls[0]!.messages).toEqual([{ role: 'user', content: expect.stringContaining('An online shop') }])
  })
})
