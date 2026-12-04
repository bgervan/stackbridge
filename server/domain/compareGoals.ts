import type { OwnedSkill } from '../../shared/schemas'
import { analyzeGap } from './gap'
import { templateRequirements, type GoalTemplate } from './goals'
import { buildPath } from './path'
import type { Prerequisites } from './prerequisites'

export type GoalFit = {
  templateId: string
  coverage: number
  missingSkills: number
  remainingHours: number
}

/**
 * How close the developer is to every template goal: same gap and path rules as the real goal,
 * so the numbers match what they would see after choosing it. Highest coverage first, then fewest hours.
 */
export function compareGoals(templates: readonly GoalTemplate[], owned: readonly OwnedSkill[], prerequisites: Prerequisites): GoalFit[] {
  return templates
    .map((template) => {
      const gap = analyzeGap({ requirements: templateRequirements(template), owned, prerequisites })
      const path = buildPath(gap.missing, prerequisites)
      return {
        templateId: template.id,
        coverage: gap.coverage,
        missingSkills: gap.missing.length,
        remainingHours: path.reduce((sum, step) => sum + step.estimatedHours, 0),
      }
    })
    .sort((a, b) => b.coverage - a.coverage || a.remainingHours - b.remainingHours || a.templateId.localeCompare(b.templateId))
}
