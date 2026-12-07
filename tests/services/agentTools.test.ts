import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { learnerTools } from '../../server/agent/tools'
import { skillGraph } from '../../server/utils/catalog'
import { askCoach, learnerActions } from '../../server/utils/coach'
import { getPathHistory } from '../../server/utils/learning-path'
import { createLearnerMcpServer } from '../../server/utils/mcp'
import { changeGoal } from '../../server/utils/plan-changes'
import { getProfile } from '../../server/utils/profiles'
import { aiOff, phpDeveloper, skillId } from './helpers'
import { resetDb } from './testDb'

vi.mock('../../server/utils/db', () => import('./testDb'))

beforeEach(resetDb)

async function learnerWithPath() {
  const user = await phpDeveloper(6)
  await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
  return user.id
}

type Status = {
  goal: string | null
  gap: { missing: Array<{ name: string }> } | null
  path: { next: { name: string } | null, steps: Array<{ name: string, blockedBy: string[] }> } | null
}

describe('learner actions (coach and MCP tools)', () => {
  it('reports profile, gap and path in one status', async () => {
    const userId = await learnerWithPath()
    const status = await learnerActions(userId, aiOff).getStatus() as Status
    expect(status.goal).toBe('Node.js Backend Developer')
    expect(status.gap!.missing.map(m => m.name)).toContain('Node.js')
    expect(status.path!.next!.name).toBe('JavaScript')
    expect(status.path!.steps.find(s => s.name === 'Express.js')!.blockedBy).toContain('Node.js')
  })

  it('changes the plan through the same services as the UI, with the coach named in the history', async () => {
    const userId = await learnerWithPath()
    const actions = learnerActions(userId, aiOff)
    await actions.removeGapSkill(skillId('Nest.js'))
    await actions.setSkillLevel(skillId('TypeScript'), 4, 1)
    await actions.setHoursPerWeek(10)

    expect((await getPathHistory(userId)).slice(0, 2).map(v => v.reason)).toEqual(['Coach updated TypeScript', 'Coach removed Nest.js'])
    expect((await getProfile(userId)).user.hoursPerWeek).toBe(10)
  })

  it('switches the goal and adds gap skills for the coach', async () => {
    const userId = await learnerWithPath()
    const actions = learnerActions(userId, aiOff)
    expect(await actions.listGoalTemplates()).toEqual(expect.arrayContaining([expect.objectContaining({ templateId: 'devops' })]))
    expect(await actions.setGoalTemplate('devops')).toMatchObject({ goal: 'DevOps Engineer' })
    const diff = await actions.addGapSkill(skillId('Python'), 2) as { added: string[] }
    expect(diff.added).toContain('Python')
    expect((await getPathHistory(userId)).slice(0, 2).map(v => v.reason)).toEqual(['Coach added Python', 'Coach changed goal to DevOps Engineer'])
  })

  it('validates tool input and refuses unknown skills without storing them', async () => {
    const userId = await learnerWithPath()
    const tools = new Map(learnerTools(learnerActions(userId, aiOff), skillGraph).map(t => [t.name, t]))
    await expect(tools.get('set_skill_level')!.run({ skillId: 1, level: 9 })).rejects.toThrow()
    await expect(tools.get('set_skill_level')!.run({ skillId: 987654, level: 3 })).rejects.toMatchObject({ statusCode: 404 })
    expect((await getProfile(userId)).skills).toHaveLength(2)
  })
})

describe('coach without the AI', () => {
  it('answers from the plan itself and says the AI is unavailable', async () => {
    const userId = await learnerWithPath()
    const reply = await askCoach(userId, [{ role: 'user', content: 'What next?' }], aiOff)
    expect(reply.ai).toMatchObject({ status: 'fallback', reason: 'disabled' })
    expect(reply.actions).toEqual([])
    expect(reply.reply).toContain('Next step: JavaScript.')
    expect(reply.reply).toMatch(/0% done, about \d+ weeks left at 6 h\/week/)
  })

  it('points to the goal tab when there is no plan yet', async () => {
    const user = await phpDeveloper()
    const reply = await askCoach(user.id, [{ role: 'user', content: 'Help' }], aiOff)
    expect(reply.reply).toContain('Pick a goal')
  })
})

describe('MCP server', () => {
  async function connect(userId: number) {
    const server = await createLearnerMcpServer(userId, aiOff)
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
    const client = new Client({ name: 'test-client', version: '1.0.0' })
    await Promise.all([server.connect(serverSide), client.connect(clientSide)])
    return client
  }
  const text = (result: Awaited<ReturnType<Client['callTool']>>) => (result.content as Array<{ text: string }>)[0]!.text

  it('lists the coach tools with read-only hints', async () => {
    const client = await connect(await learnerWithPath())
    const { tools } = await client.listTools()
    expect(tools.map(t => t.name)).toEqual(expect.arrayContaining(['get_status', 'search_skills', 'complete_step', 'set_hours_per_week']))
    expect(tools.find(t => t.name === 'get_status')!.annotations?.readOnlyHint).toBe(true)
    expect(tools.find(t => t.name === 'complete_step')!.annotations?.readOnlyHint).toBe(false)
  })

  it('runs tools and returns refusals as tool errors the client can act on', async () => {
    const client = await connect(await learnerWithPath())
    const status = JSON.parse(text(await client.callTool({ name: 'get_status', arguments: {} }))) as Status
    expect(status.path!.next!.name).toBe('JavaScript')

    const blocked = await client.callTool({ name: 'complete_step', arguments: { skillId: skillId('Express.js') } })
    expect(blocked.isError).toBe(true)
    expect(text(blocked)).toMatch(/^Finish .* first$/)

    const done = JSON.parse(text(await client.callTool({ name: 'complete_step', arguments: { skillId: skillId('JavaScript') } })))
    expect(done).toMatchObject({ completed: 'JavaScript' })
  })

  it('refuses an unknown learner', async () => {
    await expect(createLearnerMcpServer(999, aiOff)).rejects.toMatchObject({ statusCode: 404 })
  })
})
