import type { RequirementSource, SkillId, SkillLevel } from '../../shared/schemas'
import type { GapItem } from './gap'
import type { Prerequisites } from './prerequisites'

export type PathStep = {
  skillId: SkillId
  fromLevel: number
  toLevel: SkillLevel
  estimatedHours: number
  /** Other skills in this path that must be finished first. */
  dependsOn: SkillId[]
  source: RequirementSource
  reason: string
}

/** Rough effort in hours to reach level N (index) from the level below it. */
const HOURS_TO_REACH = [0, 6, 12, 25, 45, 80] as const

export function estimateHours(fromLevel: number, toLevel: SkillLevel): number {
  let hours = 0
  for (let level = Math.max(fromLevel, 0) + 1; level <= toLevel; level++) {
    hours += HOURS_TO_REACH[level] ?? 0
  }
  return hours
}

/**
 * Orders the missing skills so every prerequisite comes first (Kahn's topological sort).
 * Among ready steps: the one that unlocks the most other steps first (the foundation of the
 * goal, e.g. JavaScript and Node.js before Redis), then bigger gaps, then by name, so the
 * result is deterministic. Edges are acyclic by construction (see Prerequisites.add).
 */
export function buildPath(missing: readonly GapItem[], prerequisites: Prerequisites): PathStep[] {
  const inPath = new Set(missing.map(i => i.skillId))
  const deps = new Map<SkillId, SkillId[]>(missing.map(item => [
    item.skillId,
    [...prerequisites.transitive(item.skillId)].filter(id => inPath.has(id)),
  ]))

  const unlocks = new Map<SkillId, number>(missing.map(item => [item.skillId, 0]))
  for (const list of deps.values()) {
    for (const dep of list) unlocks.set(dep, unlocks.get(dep)! + 1)
  }

  const graph = prerequisites.graph
  const rank = (a: GapItem, b: GapItem) =>
    unlocks.get(b.skillId)! - unlocks.get(a.skillId)!
    || (b.requiredLevel - b.currentLevel) - (a.requiredLevel - a.currentLevel)
    || graph.get(a.skillId).name.localeCompare(graph.get(b.skillId).name)

  const done = new Set<SkillId>()
  const pending = [...missing]
  const ordered: PathStep[] = []

  while (pending.length > 0) {
    const ready = pending.filter(i => deps.get(i.skillId)!.every(d => done.has(d)))
    const next = (ready.length > 0 ? ready : pending).sort(rank)[0]!
    pending.splice(pending.indexOf(next), 1)
    done.add(next.skillId)
    ordered.push({
      skillId: next.skillId,
      fromLevel: next.currentLevel,
      toLevel: next.requiredLevel,
      estimatedHours: estimateHours(next.currentLevel, next.requiredLevel),
      dependsOn: directDependencies(next.skillId, deps),
      source: next.source,
      reason: next.reason,
    })
  }
  return ordered
}

/** Keeps only the nearest dependencies: drops any dep that is itself a dep of another dep. */
function directDependencies(skillId: SkillId, deps: ReadonlyMap<SkillId, SkillId[]>): SkillId[] {
  const all = deps.get(skillId) ?? []
  return all.filter(candidate => !all.some(other => other !== candidate && deps.get(other)?.includes(candidate)))
}
