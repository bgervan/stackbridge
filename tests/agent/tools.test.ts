import { describe, expect, it, vi } from 'vitest'
import { learnerTools, toolErrorMessage, type LearnerActions } from '../../server/agent/tools'
import { graph, id } from '../domain/fixtures'

const actions = (): LearnerActions => ({
  getStatus: vi.fn(async () => ({})),
  listGoalTemplates: vi.fn(async () => []),
  setGoalTemplate: vi.fn(async () => ({})),
  setSkillLevel: vi.fn(async () => ({})),
  addGapSkill: vi.fn(async () => ({})),
  removeGapSkill: vi.fn(async () => ({})),
  completeStep: vi.fn(async () => ({})),
  setHoursPerWeek: vi.fn(async () => ({})),
})

describe('learnerTools', () => {
  it('has unique names and marks read-only tools', () => {
    const tools = learnerTools(actions(), graph)
    expect(new Set(tools.map(t => t.name)).size).toBe(tools.length)
    expect(tools.filter(t => t.readOnly).map(t => t.name)).toEqual(['get_status', 'search_skills', 'list_goal_templates'])
  })

  it('validates input before any action runs, whoever calls the tool', async () => {
    const a = actions()
    const hours = learnerTools(a, graph).find(t => t.name === 'set_hours_per_week')!
    const error = await hours.run({ hours: 500 }).catch((e: unknown) => e)
    expect(toolErrorMessage(error)).toMatch(/^Invalid input: hours/)
    expect(a.setHoursPerWeek).not.toHaveBeenCalled()
  })

  it('applies schema defaults and searches the graph', async () => {
    const a = actions()
    const tools = learnerTools(a, graph)
    await tools.find(t => t.name === 'set_skill_level')!.run({ skillId: id('Docker'), level: 3 })
    expect(a.setSkillLevel).toHaveBeenCalledWith(id('Docker'), 3, 0)
    const found = await tools.find(t => t.name === 'search_skills')!.run({ query: 'kube' }) as { name: string }[]
    expect(found.map(s => s.name)).toContain('Kubernetes')
  })

  it('surfaces API error messages', () => {
    expect(toolErrorMessage({ data: { message: 'Finish Docker first' } })).toBe('Finish Docker first')
  })
})
