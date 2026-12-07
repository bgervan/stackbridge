import { createError } from 'h3'
import { buildPathMap } from '../domain/pathMap'
import { describeSkill } from './catalog'
import { computeGap } from './gap'
import { requireLatestPath } from './learning-path'

/** The current path as a layered graph for the map view, including the AI edges of the goal. */
export async function getPathMap(userId: number) {
  const [latest, gap] = await Promise.all([requireLatestPath(userId), computeGap(userId)])
  if (!gap) throw createError({ statusCode: 409, message: 'No learning path yet: set a goal first' })
  const map = buildPathMap(latest.steps, gap.analysis.met.map(m => m.skillId), gap.prerequisites)
  const steps = new Map(latest.steps.map(s => [s.skillId, s]))
  return {
    nodes: map.nodes.map(node => ({
      ...describeSkill(node.skillId),
      ...node,
      toLevel: steps.get(node.skillId)?.toLevel ?? null,
      estimatedHours: steps.get(node.skillId)?.estimatedHours ?? 0,
    })),
    edges: map.edges,
  }
}
