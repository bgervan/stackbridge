import skillsJson from '../../data/skills.json'
import prerequisitesJson from '../../data/prerequisites.json'
import templatesJson from '../../data/goal-templates.json'
import { SkillGraph } from '../domain/skillGraph'
import { Prerequisites } from '../domain/prerequisites'
import { parseGoalTemplates, type GoalTemplate } from '../domain/goals'
import type { SkillId } from '../../shared/schemas'

/** Static reference data, validated once at startup. Invalid data fails fast. */
export const skillGraph = SkillGraph.fromJson(skillsJson)
export const basePrerequisites = Prerequisites.fromJson(skillGraph, prerequisitesJson)
export const goalTemplates: readonly GoalTemplate[] = parseGoalTemplates(skillGraph, templatesJson)

export function findTemplate(templateId: string): GoalTemplate | undefined {
  return goalTemplates.find(t => t.id === templateId)
}

/** Name and breadcrumb for API responses, so the UI never has to know the graph. */
export function describeSkill(skillId: SkillId) {
  const skill = skillGraph.get(skillId)
  return { skillId, name: skill.name, breadcrumb: skillGraph.breadcrumb(skillId) }
}
