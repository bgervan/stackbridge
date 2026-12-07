import type { SkillLevel } from '../../shared/schemas'
import type { AiRunner } from '../agent/runner'
import { describeSkill, requireSkill } from './catalog'
import { clearGapOverride, setGapOverride } from './gap'
import { setGoal, type GoalInput } from './goals'
import { replanLearningPath } from './learning-path'
import { removeSkill, upsertSkill } from './profiles'

/**
 * Every change that affects the plan, followed by the re-plan it needs. The HTTP routes and the
 * agent tools (in-app coach and MCP) both go through here, so they validate the same way, re-plan
 * the same way and only differ in the reason shown in the path history.
 */

type Reason = (skillName: string) => string

export async function changeProfileSkill(
  userId: number,
  input: { skillId: number, level: SkillLevel, years: number },
  reason: Reason = name => `Profile updated: ${name}`,
) {
  requireSkill(input.skillId)
  await upsertSkill(userId, input)
  return replanLearningPath(userId, reason(describeSkill(input.skillId).name))
}

export async function removeProfileSkill(userId: number, skillId: number, reason: Reason = name => `Profile updated: removed ${name}`) {
  requireSkill(skillId)
  await removeSkill(userId, skillId)
  return replanLearningPath(userId, reason(describeSkill(skillId).name))
}

export async function addGapSkill(userId: number, skillId: number, level: SkillLevel, reason: Reason = name => `Added ${name} in gap analysis`) {
  requireSkill(skillId)
  await setGapOverride(userId, { action: 'add', skillId, level })
  return replanLearningPath(userId, reason(describeSkill(skillId).name))
}

export async function removeGapSkill(userId: number, skillId: number, reason: Reason = name => `Removed ${name} in gap analysis`) {
  requireSkill(skillId)
  await setGapOverride(userId, { action: 'remove', skillId })
  return replanLearningPath(userId, reason(describeSkill(skillId).name))
}

export async function resetGapSkill(userId: number, skillId: number) {
  requireSkill(skillId)
  await clearGapOverride(userId, skillId)
  return replanLearningPath(userId, `Reset ${describeSkill(skillId).name} in gap analysis`)
}

export async function changeGoal(userId: number, input: GoalInput, ai: AiRunner, reason: Reason = title => `Goal changed to ${title}`) {
  const goal = await setGoal(userId, input, ai)
  const path = await replanLearningPath(userId, reason(goal.title))
  return { goal, path }
}
