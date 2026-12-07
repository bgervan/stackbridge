import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getActiveGoal } from '../../server/utils/goals'
import { enrichLearningPath, getLearningPath } from '../../server/utils/learning-path'
import { exportPathCalendar, exportPathMarkdown, getGoalComparison, getPathSchedule } from '../../server/utils/path-export'
import { getPathMap } from '../../server/utils/path-map'
import { changeGoal } from '../../server/utils/plan-changes'
import { applyImport, previewCvImport } from '../../server/utils/profile-import'
import { getProfile } from '../../server/utils/profiles'
import { aiAnswering, aiOff, phpDeveloper, skillId } from './helpers'
import { resetDb } from './testDb'

vi.mock('../../server/utils/db', () => import('./testDb'))

beforeEach(resetDb)

const CV = 'Senior PHP developer, 7 years. Built a Laravel monolith with MySQL and Redis, deployed with Docker. Some Vue.js.'

describe('goals', () => {
  it('keeps one active goal and refuses unknown templates', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    await changeGoal(user.id, { kind: 'skill', skillId: skillId('Docker'), level: 3 }, aiOff)
    expect((await getActiveGoal(user.id))!).toMatchObject({ type: 'stack', title: 'Docker' })
    await expect(changeGoal(user.id, { kind: 'template', templateId: 'no-such-role' }, aiOff)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('maps a project with the AI, keeping only known skills', async () => {
    const user = await phpDeveloper()
    const { ai } = aiAnswering(() => ({
      title: 'Containerised services',
      requirements: [
        { skillId: skillId('Docker'), level: 3, reason: 'Every service ships as an image' },
        { skillId: skillId('Kubernetes'), level: 3, reason: 'Autoscaling' },
        { skillId: 987654, level: 3, reason: 'Made up' },
      ],
      prerequisites: [{ skillId: skillId('Kubernetes'), requires: skillId('Docker'), why: 'Kubernetes runs images' }],
    }))
    const { goal, path } = await changeGoal(user.id, { kind: 'project', description: 'Run our services in containers that scale on their own' }, ai)
    expect(goal).toMatchObject({ type: 'project', title: 'Containerised services', ai: { status: 'ok' } })
    expect(goal.requirements.map(r => r.skillId)).not.toContain(987654)
    const names = path!.steps.map(s => s.name)
    expect(names.indexOf('Docker')).toBeLessThan(names.indexOf('Kubernetes'))
  })

  it('falls back to named technologies without the AI, and explains an empty result', async () => {
    const user = await phpDeveloper()
    const { goal } = await changeGoal(user.id, { kind: 'project', description: 'A small shop on Docker and Kubernetes' }, aiOff)
    expect(goal).toMatchObject({ type: 'project', ai: { status: 'fallback' } })
    expect(goal.title).toMatch(/^Project: (Docker, Kubernetes|Kubernetes, Docker)$/)

    await expect(changeGoal(user.id, { kind: 'project', description: 'Something that makes customers happy' }, aiOff))
      .rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('no technology is named') })
  })
})

describe('CV import', () => {
  it('previews without saving, then applies only what the user kept and re-plans once', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const preview = await previewCvImport(user.id, CV, aiOff)
    expect(preview.ai.status).toBe('fallback')
    expect(preview.yearsExperience).toBe(7)
    expect(preview.suggestions.map(s => s.name)).toEqual(expect.arrayContaining(['Laravel', 'Docker']))
    expect((await getProfile(user.id)).skills).toHaveLength(2)

    const laravel = preview.suggestions.find(s => s.name === 'Laravel')!
    const profile = await applyImport(user.id, { skills: [{ skillId: laravel.skillId, level: 4, years: 5 }], headline: 'Senior PHP developer' })
    expect(profile.user.headline).toBe('Senior PHP developer')
    expect(profile.skills.find(s => s.name === 'Laravel')).toMatchObject({ level: 4, source: 'import' })
    expect((await getLearningPath(user.id))!.path).toMatchObject({ version: 2, reason: 'Imported 1 skill(s) from a CV' })
  })

  it('uses the AI reading when it answers', async () => {
    const user = await phpDeveloper()
    const { ai } = aiAnswering(() => ({
      headline: 'Senior PHP developer',
      yearsExperience: 7,
      skills: [{ skillId: skillId('Laravel'), level: 4, years: 5, evidence: 'Built a Laravel monolith' }],
    }))
    const preview = await previewCvImport(user.id, CV, ai)
    expect(preview).toMatchObject({ headline: 'Senior PHP developer', ai: { status: 'ok' } })
    expect(preview.suggestions).toEqual([expect.objectContaining({ name: 'Laravel', level: 4, change: 'new' })])
  })
})

describe('AI notes on the path', () => {
  it('stores notes for open steps and records the AI status on the path', async () => {
    const user = await phpDeveloper()
    const { path } = await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const first = path!.steps[0]!
    const { ai } = aiAnswering(() => ({
      steps: [{ skillId: first.skillId, summary: 'Async JavaScript', whyNow: 'Node builds on it', resources: [{ title: 'MDN', kind: 'docs' }], milestone: 'A small CLI' }],
    }))
    const enriched = await enrichLearningPath(user.id, ai)
    expect(enriched!.steps[0]!.enrichment).toMatchObject({ summary: 'Async JavaScript', milestone: 'A small CLI' })
    expect(enriched!.path.ai).toMatchObject({ status: 'ok', notes: [expect.stringMatching(/^No AI notes for \d+ step/)] })
  })

  it('keeps the path as it is when the AI fails, and says why', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const enriched = await enrichLearningPath(user.id, aiOff)
    expect(enriched!.steps.every(s => s.enrichment === null)).toBe(true)
    expect(enriched!.path.ai).toMatchObject({ status: 'fallback', reason: 'disabled' })
  })
})

describe('exports and views', () => {
  it('dates open steps back to back at the user\'s hours per week', async () => {
    const user = await phpDeveloper(6)
    await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const { schedule, latest } = await getPathSchedule(user.id, new Date(2027, 0, 4, 15, 30))
    expect(schedule).toHaveLength(latest.steps.length)
    expect(schedule[0]!.start).toEqual(new Date(2027, 0, 4))
    for (const [i, item] of schedule.entries()) if (i > 0) expect(item.start.getTime()).toBeGreaterThanOrEqual(schedule[i - 1]!.end.getTime())
  })

  it('exports the path as Markdown and as one calendar event per open step', async () => {
    const user = await phpDeveloper()
    const { path } = await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const markdown = await exportPathMarkdown(user.id)
    expect(markdown).toMatch(/^# Learning path: Node\.js Backend Developer/)
    expect(markdown).toContain('## 1. JavaScript')
    expect(markdown).toContain('- After: JavaScript')

    const ics = await exportPathCalendar(user.id)
    expect(ics).toMatch(/^BEGIN:VCALENDAR/)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(path!.steps.length)
    expect(ics).toContain('SUMMARY:Learn JavaScript')
  })

  it('maps the path as a layered prerequisite graph', async () => {
    const user = await phpDeveloper()
    await changeGoal(user.id, { kind: 'template', templateId: 'node-backend' }, aiOff)
    const map = await getPathMap(user.id)
    const node = (name: string) => map.nodes.find(n => n.name === name)!
    expect(node('Express.js').layer).toBeGreaterThan(node('Node.js').layer)
    expect(map.edges).toEqual(expect.arrayContaining([{ from: skillId('Node.js'), to: skillId('Express.js'), origin: expect.any(String) }]))
  })

  it('answers 409 for path views before a goal is set', async () => {
    const user = await phpDeveloper()
    await expect(getPathMap(user.id)).rejects.toMatchObject({ statusCode: 409 })
    await expect(exportPathMarkdown(user.id)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('ranks every template goal by how close the user is', async () => {
    const user = await phpDeveloper()
    const comparison = await getGoalComparison(user.id)
    expect(comparison.map(c => c.templateId)).toContain('laravel')
    expect(comparison[0]!.coverage).toBeGreaterThanOrEqual(comparison.at(-1)!.coverage)
  })
})
