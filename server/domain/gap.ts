import type { OwnedSkill, RequirementSource, SkillId, SkillLevel } from '../../shared/schemas'
import type { Requirement } from './goals'
import type { Prerequisites } from './prerequisites'

export type GapOverride
  = | { action: 'add', skillId: SkillId, level: SkillLevel }
    | { action: 'remove', skillId: SkillId }

export type GapItem = {
  skillId: SkillId
  requiredLevel: SkillLevel
  currentLevel: number
  source: RequirementSource
  reason: string
}

export type GapAnalysis = {
  /** Skills to learn or level up, in no particular order (see path.ts for ordering). */
  missing: GapItem[]
  /** Requirements the user already meets. */
  met: GapItem[]
  /** Share of requirement levels already covered, 0..1. */
  coverage: number
}

/** Implied prerequisites never need more than working knowledge. */
const MAX_IMPLIED_LEVEL: SkillLevel = 3

const SOURCE_PRIORITY: Record<RequirementSource, number> = { manual: 3, template: 2, ai: 1, graph: 0 }

export function analyzeGap(input: {
  requirements: readonly Requirement[]
  owned: readonly OwnedSkill[]
  overrides?: readonly GapOverride[]
  prerequisites: Prerequisites
}): GapAnalysis {
  const { owned, prerequisites, overrides = [] } = input
  const removed = new Set(overrides.filter(o => o.action === 'remove').map(o => o.skillId))
  const added: Requirement[] = overrides
    .filter(o => o.action === 'add')
    .map(o => ({ skillId: o.skillId, level: o.level, source: 'manual', reason: 'Added by you' }))

  const levels = new Map(owned.map(s => [s.skillId, s.level]))
  const base = [...input.requirements, ...added].filter(r => !removed.has(r.skillId))
  // A skill the user already has at the required level needs no prerequisites learned for it.
  const isUnmet = (r: Requirement) => (levels.get(r.skillId) ?? 0) < r.level
  const expanded = expandWithPrerequisites(base, prerequisites, isUnmet).filter(r => !removed.has(r.skillId))

  const items = expanded.map((r): GapItem => ({
    skillId: r.skillId,
    requiredLevel: r.level,
    currentLevel: levels.get(r.skillId) ?? 0,
    source: r.source,
    reason: r.reason,
  }))

  const totalRequired = items.reduce((sum, i) => sum + i.requiredLevel, 0)
  const totalCovered = items.reduce((sum, i) => sum + Math.min(i.currentLevel, i.requiredLevel), 0)

  return {
    missing: items.filter(i => i.currentLevel < i.requiredLevel),
    met: items.filter(i => i.currentLevel >= i.requiredLevel),
    coverage: totalRequired === 0 ? 1 : totalCovered / totalRequired,
  }
}

/**
 * Adds every transitive prerequisite (tree parents + curated/AI edges) of each requirement that
 * `needsPrerequisites` accepts (all by default). Duplicates merge: highest level wins; the most
 * explicit source and its reason win.
 */
export function expandWithPrerequisites(
  requirements: readonly Requirement[],
  prerequisites: Prerequisites,
  needsPrerequisites: (requirement: Requirement) => boolean = () => true,
): Requirement[] {
  const merged = new Map<SkillId, Requirement>()
  const put = (req: Requirement) => {
    const existing = merged.get(req.skillId)
    if (!existing) {
      merged.set(req.skillId, req)
      return
    }
    const winner = SOURCE_PRIORITY[req.source] > SOURCE_PRIORITY[existing.source] ? req : existing
    merged.set(req.skillId, { ...winner, level: Math.max(existing.level, req.level) as SkillLevel })
  }

  for (const req of requirements) put(req)
  for (const req of requirements.filter(needsPrerequisites)) {
    const name = prerequisites.graph.get(req.skillId).name
    for (const skillId of prerequisites.transitive(req.skillId)) {
      put({
        skillId,
        level: Math.min(req.level, MAX_IMPLIED_LEVEL) as SkillLevel,
        source: 'graph',
        reason: `Prerequisite of ${name}`,
      })
    }
  }
  return [...merged.values()]
}
