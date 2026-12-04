import type Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { runCoach } from '../../server/agent/coach'
import type { LearnerActions } from '../../server/agent/tools'
import { createAiRunner } from '../../server/agent/runner'
import { graph, id } from '../domain/fixtures'

type RunnableTool = { name: string, run: (args: unknown) => Promise<string> }

/** Fake tool runner: calls the given tools in order, then ends the turn with `final`. */
function scriptedClient(calls: Array<[name: string, args: unknown]>, final: { stop_reason: string, text: string }) {
  const results: string[] = []
  const client = {
    beta: {
      messages: {
        toolRunner: async (params: { tools: RunnableTool[] }) => {
          for (const [name, args] of calls) {
            const tool = params.tools.find(t => t.name === name)!
            results.push(await tool.run(args))
          }
          return { stop_reason: final.stop_reason, content: [{ type: 'text', text: final.text }] }
        },
      },
    },
  }
  return { client: client as unknown as Anthropic, results }
}

function fakeActions(): LearnerActions {
  return {
    getStatus: vi.fn(async () => ({ goal: 'Node.js Backend Developer' })),
    listGoalTemplates: vi.fn(async () => []),
    setGoalTemplate: vi.fn(async () => ({})),
    setSkillLevel: vi.fn(async () => ({ added: [] })),
    addGapSkill: vi.fn(async () => ({})),
    removeGapSkill: vi.fn(async () => ({})),
    completeStep: vi.fn(async () => {
      throw Object.assign(new Error('409'), { data: { message: 'Finish Docker first' } })
    }),
    setHoursPerWeek: vi.fn(async () => ({})),
  }
}

const history = [{ role: 'user' as const, content: 'I learned Docker basics and I am done with Kubernetes' }]

describe('runCoach', () => {
  it('executes tool calls through the shared actions and reports them', async () => {
    const actions = fakeActions()
    const { client, results } = scriptedClient([
      ['get_status', {}],
      ['set_skill_level', { skillId: id('Docker'), level: 2, years: 0 }],
      ['complete_step', { skillId: id('Kubernetes') }],
    ], { stop_reason: 'end_turn', text: 'Docker is now level 2. Kubernetes still needs Docker first.' })

    const runner = createAiRunner({ mode: 'live', model: 'm', getClient: () => client })
    const result = await runner.run('coach', ctx => runCoach(ctx, { history, actions, graph }))

    expect(actions.setSkillLevel).toHaveBeenCalledWith(id('Docker'), 2, 0)
    expect(results[2]).toBe(JSON.stringify({ error: 'Finish Docker first' }))
    expect(result).toMatchObject({
      ok: true,
      value: {
        reply: 'Docker is now level 2. Kubernetes still needs Docker first.',
        actions: [
          { tool: 'get_status', ok: true, summary: 'Read your profile and path' },
          { tool: 'set_skill_level', ok: true, summary: 'Set Docker to level 2' },
          { tool: 'complete_step', ok: false, summary: 'Marked Kubernetes done failed: Finish Docker first' },
        ],
      },
    })
  })

  it('falls back when the coach refuses', async () => {
    const { client } = scriptedClient([], { stop_reason: 'refusal', text: '' })
    const runner = createAiRunner({ mode: 'live', model: 'm', getClient: () => client, log: () => {} })
    const result = await runner.run('coach', ctx => runCoach(ctx, { history, actions: fakeActions(), graph }))
    expect(result).toMatchObject({ ok: false, status: { reason: 'refusal' } })
  })
})
