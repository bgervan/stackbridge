import { LEVEL_LABELS, type OwnedSkill } from '../../shared/schemas'
import type { SkillGraph } from '../domain/skillGraph'

/** Compact, stable listing of the skill graph ("id | name | parent"), placed first so it can be cached. */
export function skillCatalog(graph: SkillGraph): string {
  return graph.all()
    .sort((a, b) => a.id - b.id)
    .map(s => `${s.id} | ${s.name} | ${s.parentId === null ? '-' : graph.get(s.parentId).name}`)
    .join('\n')
}

export const LEVEL_SCALE = Object.entries(LEVEL_LABELS).map(([level, label]) => `${level} = ${label}`).join(', ')

export function describeOwned(graph: SkillGraph, owned: readonly OwnedSkill[]): string {
  if (owned.length === 0) return 'No skills recorded yet.'
  return owned
    .map(s => `- ${graph.get(s.skillId).name} (id ${s.skillId}): level ${s.level}, ${s.years} years`)
    .join('\n')
}

export function catalogSystemPrompt(graph: SkillGraph, role: string): string {
  return `${role}

You only work with skills from this skill graph. Always refer to skills by their numeric id.
Skill levels: ${LEVEL_SCALE}.

Skill graph (id | name | parent):
${skillCatalog(graph)}`
}
