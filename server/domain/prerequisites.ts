import { z } from 'zod'
import type { SkillId } from '../../shared/schemas'
import type { SkillGraph } from './skillGraph'

export type EdgeOrigin = 'graph' | 'curated' | 'ai'

export type PrerequisiteEdge = {
  readonly skillId: SkillId
  readonly requires: SkillId
  readonly origin: EdgeOrigin
}

const CuratedFile = z.object({
  umbrellas: z.array(z.number().int().positive()).default([]),
  edges: z.record(z.string().regex(/^\d+$/), z.array(z.number().int().positive())),
})

export type AddEdgeResult
  = | { ok: true }
    | { ok: false, reason: 'unknown-skill' | 'self-loop' | 'cycle' | 'duplicate' }

/**
 * "Learn B before A" edges: every parent in the skill tree (except umbrella categories such as
 * DevOps or API, which only group skills), plus curated edges from data/prerequisites.json,
 * plus edges the AI suggests at runtime (validated, never cyclic).
 */
export class Prerequisites {
  readonly #edges = new Map<SkillId, PrerequisiteEdge[]>()

  private constructor(readonly graph: SkillGraph, readonly umbrellas: ReadonlySet<SkillId>) {
    for (const skill of graph.all()) {
      if (skill.parentId !== null && !umbrellas.has(skill.parentId)) {
        this.#push({ skillId: skill.id, requires: skill.parentId, origin: 'graph' })
      }
    }
  }

  static fromJson(graph: SkillGraph, data: unknown): Prerequisites {
    const { umbrellas, edges } = CuratedFile.parse(data)
    const unknown = umbrellas.filter(id => !graph.has(id))
    if (unknown.length > 0) throw new Error(`Unknown umbrella skill ids: ${unknown.join(', ')}`)
    const prerequisites = new Prerequisites(graph, new Set(umbrellas))
    for (const [key, requires] of Object.entries(edges)) {
      for (const required of requires) {
        const result = prerequisites.add(Number(key), required, 'curated')
        if (!result.ok && result.reason !== 'duplicate') {
          throw new Error(`Invalid curated prerequisite ${key} -> ${required}: ${result.reason}`)
        }
      }
    }
    return prerequisites
  }

  /** Returns a copy, so per-request AI edges never leak into the shared instance. */
  clone(): Prerequisites {
    const copy = new Prerequisites(this.graph, this.umbrellas)
    copy.#edges.clear()
    for (const [skillId, edges] of this.#edges) copy.#edges.set(skillId, [...edges])
    return copy
  }

  add(skillId: SkillId, requires: SkillId, origin: EdgeOrigin): AddEdgeResult {
    if (!this.graph.has(skillId) || !this.graph.has(requires)) return { ok: false, reason: 'unknown-skill' }
    if (skillId === requires) return { ok: false, reason: 'self-loop' }
    if (this.direct(skillId).includes(requires)) return { ok: false, reason: 'duplicate' }
    if (this.transitive(requires).has(skillId)) return { ok: false, reason: 'cycle' }
    this.#push({ skillId, requires, origin })
    return { ok: true }
  }

  direct(skillId: SkillId): SkillId[] {
    return (this.#edges.get(skillId) ?? []).map(e => e.requires)
  }

  edgesOf(skillId: SkillId): readonly PrerequisiteEdge[] {
    return this.#edges.get(skillId) ?? []
  }

  /** Every skill that must come before `skillId`, at any distance. */
  transitive(skillId: SkillId): Set<SkillId> {
    const result = new Set<SkillId>()
    const stack = [...this.direct(skillId)]
    while (stack.length > 0) {
      const next = stack.pop()!
      if (result.has(next)) continue
      result.add(next)
      stack.push(...this.direct(next))
    }
    return result
  }

  #push(edge: PrerequisiteEdge): void {
    const list = this.#edges.get(edge.skillId) ?? []
    list.push(edge)
    this.#edges.set(edge.skillId, list)
  }
}
