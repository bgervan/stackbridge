import { LEVEL_LABELS, type SkillLevel } from '../../shared/schemas'
import { compareGoals } from '../domain/compareGoals'
import { scheduleSteps, toICalendar } from '../domain/schedule'
import { basePrerequisites, describeSkill, goalTemplates } from './catalog'
import { getActiveGoal } from './goals'
import { loadLatestPath } from './learning-path'
import { getOwnedSkills, requireUser } from './profiles'

/** Every template goal with how close this developer is to it. */
export async function getGoalComparison(userId: number) {
  await requireUser(userId)
  const owned = await getOwnedSkills(userId)
  const byId = new Map(goalTemplates.map(t => [t.id, t]))
  return compareGoals(goalTemplates, owned, basePrerequisites).map((fit) => {
    const template = byId.get(fit.templateId)!
    return { ...fit, title: template.title, type: template.type, coverage: Math.round(fit.coverage * 100) }
  })
}

/** Open steps with calendar dates at the user's hours per week, starting today. */
export async function getPathSchedule(userId: number, today = new Date()) {
  const user = await requireUser(userId)
  const latest = await loadLatestPath(userId)
  if (!latest) throw createError({ statusCode: 404, message: 'No learning path yet' })
  return { user, latest, schedule: scheduleSteps(latest.steps, user.hoursPerWeek, today) }
}

export async function exportPathCalendar(userId: number) {
  const now = new Date()
  const { latest, schedule } = await getPathSchedule(userId, now)
  const steps = new Map(latest.steps.map(s => [s.skillId, s]))
  return toICalendar(schedule.map((item) => {
    const step = steps.get(item.skillId)!
    const name = describeSkill(item.skillId).name
    return {
      uid: `stackbridge-path${latest.path.id}-skill${item.skillId}`,
      title: `Learn ${name} (to ${LEVEL_LABELS[step.toLevel as SkillLevel]})`,
      description: [step.reason, step.enrichment?.milestone && `Milestone: ${step.enrichment.milestone}`].filter(Boolean).join('\n'),
      start: item.start,
      end: item.end,
    }
  }), now)
}

export async function exportPathMarkdown(userId: number) {
  const { user, latest, schedule } = await getPathSchedule(userId)
  const goal = await getActiveGoal(userId)
  const dates = new Map(schedule.map(s => [s.skillId, s]))
  const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const open = latest.steps.filter(s => s.status === 'todo')
  const hours = open.reduce((sum, s) => sum + s.estimatedHours, 0)

  const lines = [
    `# Learning path: ${goal?.title ?? 'Goal'}`,
    '',
    `${user.name}, version ${latest.path.version}. ${open.length} open step(s), about ${hours} h at ${user.hoursPerWeek} h/week.`,
    '',
  ]
  for (const [index, step] of latest.steps.entries()) {
    const { name } = describeSkill(step.skillId)
    const when = dates.get(step.skillId)
    const status = step.status === 'done' ? ' (done)' : when ? ` (${day(when.start)} to ${day(when.end)})` : ''
    lines.push(`## ${index + 1}. ${name}${status}`, '')
    lines.push(`- Level: ${step.fromLevel === 0 ? 'new' : LEVEL_LABELS[step.fromLevel as SkillLevel]} → ${LEVEL_LABELS[step.toLevel as SkillLevel]}, about ${step.estimatedHours} h`)
    lines.push(`- Why: ${step.reason}`)
    if (step.dependsOn.length) lines.push(`- After: ${step.dependsOn.map(id => describeSkill(id).name).join(', ')}`)
    const notes = step.enrichment
    if (notes) {
      lines.push(`- What to learn: ${notes.summary}`, `- Milestone: ${notes.milestone}`)
      for (const r of notes.resources) lines.push(`  - ${r.url ? `[${r.title}](${r.url})` : r.title} (${r.kind})`)
    }
    lines.push('')
  }
  return lines.join('\n')
}
