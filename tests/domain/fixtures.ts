import skills from '../../data/skills.json'
import curated from '../../data/prerequisites.json'
import templates from '../../data/goal-templates.json'
import { SkillGraph } from '../../server/domain/skillGraph'
import { Prerequisites } from '../../server/domain/prerequisites'
import { parseGoalTemplates } from '../../server/domain/goals'

export const graph = SkillGraph.fromJson(skills)
export const prerequisites = Prerequisites.fromJson(graph, curated)
export const goalTemplates = parseGoalTemplates(graph, templates)

/** Looks a skill id up by name so tests read like the domain, not like magic numbers. */
export function id(name: string): number {
  const skill = graph.findByName(name)
  if (!skill) throw new Error(`No skill named ${name}`)
  return skill.id
}
