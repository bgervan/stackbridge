import type { OwnedSkill, SkillId, SkillLevel } from '../../shared/schemas'
import { findMentionedSkills } from './goals'
import type { SkillGraph } from './skillGraph'

export type ImportedSkill = { skillId: SkillId, level: SkillLevel, years: number, evidence: string }

export type ImportChange = 'new' | 'raise' | 'same' | 'lower'

export type ImportSuggestion = ImportedSkill & { currentLevel: number, change: ImportChange, selected: boolean }

/**
 * CV reading without the AI: every skill named in the text at level 2 (a mention is not proof of
 * depth), and total experience from the largest "N years" phrase.
 */
export function readCvWithoutAi(graph: SkillGraph, text: string, ignore?: ReadonlySet<SkillId>): { skills: ImportedSkill[], yearsExperience: number | null } {
  const skills = findMentionedSkills(graph, text, ignore).map(({ skillId, alias }): ImportedSkill =>
    ({ skillId, level: 2, years: 0, evidence: `Mentioned in CV: "${alias}"` }))
  const years = [...text.matchAll(/(\d{1,2})\+?\s*(?:years|yrs)/gi)].map(m => Number(m[1])).filter(n => n <= 50)
  return { skills, yearsExperience: years.length > 0 ? Math.max(...years) : null }
}

/**
 * Compares imported skills with the profile. An import never lowers a level on its own:
 * only new skills and raises are pre-selected, the user decides the rest.
 */
export function compareWithProfile(imported: readonly ImportedSkill[], owned: readonly OwnedSkill[]): ImportSuggestion[] {
  const current = new Map(owned.map(s => [s.skillId, s.level]))
  return imported.map((skill) => {
    const currentLevel = current.get(skill.skillId) ?? 0
    const change: ImportChange = currentLevel === 0
      ? 'new'
      : skill.level > currentLevel ? 'raise' : skill.level === currentLevel ? 'same' : 'lower'
    return { ...skill, currentLevel, change, selected: change === 'new' || change === 'raise' }
  }).sort((a, b) => b.level - a.level || a.skillId - b.skillId)
}
