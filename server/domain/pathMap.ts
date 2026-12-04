import type { SkillId } from '../../shared/schemas'
import type { EdgeOrigin, Prerequisites } from './prerequisites'
import { unmetDependencies, type TrackedStep } from './progress'

export type MapNodeStatus = 'met' | 'done' | 'next' | 'todo' | 'blocked'

export type MapNode = { skillId: SkillId, status: MapNodeStatus, layer: number }
export type MapEdge = { from: SkillId, to: SkillId, origin: EdgeOrigin }

/**
 * The path as a layered graph: every step plus the requirements already met, joined by their
 * nearest prerequisite links. A node's layer is its longest chain of prerequisites in the map,
 * so arrows always point to a later column.
 */
export function buildPathMap(steps: readonly TrackedStep[], met: readonly SkillId[], prerequisites: Prerequisites): { nodes: MapNode[], edges: MapEdge[] } {
  const ids = [...new Set([...met, ...steps.map(s => s.skillId)])]
  const inMap = new Set(ids)
  const within = (id: SkillId) => [...prerequisites.transitive(id)].filter(dep => inMap.has(dep))

  // Nearest links only: drop A -> C when A -> B -> C exists inside the map.
  const edges: MapEdge[] = []
  for (const id of ids) {
    const deps = within(id)
    const reach = new Map(deps.map(dep => [dep, new Set(within(dep))]))
    for (const dep of deps) {
      if (deps.some(other => other !== dep && reach.get(other)!.has(dep))) continue
      const direct = prerequisites.edgesOf(id).find(e => e.requires === dep)
      edges.push({ from: dep, to: id, origin: direct?.origin ?? 'graph' })
    }
  }

  const layer = new Map<SkillId, number>()
  const layerOf = (id: SkillId): number => {
    const known = layer.get(id)
    if (known !== undefined) return known
    const value = Math.max(-1, ...edges.filter(e => e.to === id).map(e => layerOf(e.from))) + 1
    layer.set(id, value)
    return value
  }

  const next = steps.find(s => s.status === 'todo' && unmetDependencies(steps, s).length === 0)
  const status = (id: SkillId): MapNodeStatus => {
    const step = steps.find(s => s.skillId === id)
    if (!step) return 'met'
    if (step.status === 'done') return 'done'
    if (step === next) return 'next'
    return unmetDependencies(steps, step).length > 0 ? 'blocked' : 'todo'
  }

  return { nodes: ids.map(id => ({ skillId: id, status: status(id), layer: layerOf(id) })), edges }
}
