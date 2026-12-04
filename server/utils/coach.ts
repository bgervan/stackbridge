import { z } from 'zod'
import type { AiStatus } from '../../shared/ai'
import { ChatMessage, runCoach, type CoachAction } from '../agent/coach'
import type { LearnerActions } from '../agent/tools'
import type { AiRunner } from '../agent/runner'
import { describeSkill, goalTemplates, skillGraph } from './catalog'
import { getGapReport, setGapOverride } from './gap'
import { setGoal } from './goals'
import { completeLearningStep, getLearningPath, replanLearningPath } from './learning-path'
import { getProfile, updateUser, upsertSkill } from './profiles'

export const CoachRequest = z.object({
  messages: z.array(ChatMessage).min(1).max(30).refine(m => m.at(-1)?.role === 'user', 'The last message must be from the user'),
})

/**
 * Agent tools (in-app coach and MCP) call the same services as the HTTP API,
 * so an agent cannot do anything the UI cannot.
 */
export function learnerActions(userId: number, ai: AiRunner): LearnerActions {
  return {
    getStatus: async () => {
      const [profile, gap, path] = await Promise.all([getProfile(userId), getGapReport(userId), getLearningPath(userId)])
      return {
        user: { name: profile.user.name, hoursPerWeek: profile.user.hoursPerWeek, yearsExperience: profile.user.yearsExperience },
        skills: profile.skills.map(s => ({ skillId: s.skillId, name: s.name, level: s.level })),
        goal: gap?.goal.title ?? null,
        gap: gap ? { coverage: Math.round(gap.coverage * 100), missing: gap.missing.map(i => ({ skillId: i.skillId, name: i.name, current: i.currentLevel, required: i.requiredLevel, why: i.reason })) } : null,
        path: path
          ? {
              next: path.summary.next,
              percentDone: path.summary.percent,
              weeksLeft: path.summary.etaWeeks,
              steps: path.steps.map(s => ({ skillId: s.skillId, name: s.name, status: s.status, toLevel: s.toLevel, blockedBy: s.blockedBy })),
            }
          : null,
      }
    },
    listGoalTemplates: async () => goalTemplates.map(t => ({ templateId: t.id, type: t.type, title: t.title })),
    setGoalTemplate: async (templateId) => {
      const goal = await setGoal(userId, { kind: 'template', templateId }, ai)
      const path = await replanLearningPath(userId, `Coach changed goal to ${goal.title}`)
      return { goal: goal.title, diff: path?.path.diff }
    },
    setSkillLevel: async (skillId, level, years) => {
      await upsertSkill(userId, { skillId, level, years })
      return (await replanLearningPath(userId, `Coach updated ${describeSkill(skillId).name}`))?.path.diff
    },
    addGapSkill: async (skillId, level) => {
      await setGapOverride(userId, { action: 'add', skillId, level })
      return (await replanLearningPath(userId, `Coach added ${describeSkill(skillId).name}`))?.path.diff
    },
    removeGapSkill: async (skillId) => {
      await setGapOverride(userId, { action: 'remove', skillId })
      return (await replanLearningPath(userId, `Coach removed ${describeSkill(skillId).name}`))?.path.diff
    },
    completeStep: async (skillId) => {
      const result = await completeLearningStep(userId, skillId)
      return { completed: result.completed.name, next: result.summary.next?.name ?? null, percentDone: result.summary.percent }
    },
    setHoursPerWeek: async (hours) => {
      await updateUser(userId, { hoursPerWeek: hours })
      return { hoursPerWeek: hours }
    },
  }
}

export async function askCoach(userId: number, messages: z.infer<typeof CoachRequest>['messages'], ai: AiRunner): Promise<{ reply: string, actions: CoachAction[], ai: AiStatus }> {
  const result = await ai.run('coach', ctx => runCoach(ctx, { history: messages, actions: learnerActions(userId, ai), graph: skillGraph }))
  if (result.ok) return { ...result.value, ai: result.status }
  return { reply: await fallbackReply(userId), actions: [], ai: result.status }
}

/** Without the AI, the coach still answers with the deterministic status and what the user can do next. */
async function fallbackReply(userId: number): Promise<string> {
  const path = await getLearningPath(userId)
  if (!path) return 'The AI coach is unavailable right now. Pick a goal in the "Goal & gap" tab to get a learning path.'
  const next = path.summary.next
  return [
    'The AI coach is unavailable right now, so here is your status from the plan itself:',
    `- ${path.summary.percent}% done, about ${path.summary.etaWeeks} weeks left at ${path.summary.hoursPerWeek} h/week.`,
    next ? `- Next step: ${next.name}.` : '- All steps are done.',
    path.summary.blocked.length ? `- Waiting on prerequisites: ${path.summary.blocked.join(', ')}.` : '',
    'You can still edit your skills, change the gap and mark steps done yourself.',
  ].filter(Boolean).join('\n')
}
