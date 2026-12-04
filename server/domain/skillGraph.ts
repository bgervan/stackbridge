import { z } from 'zod'
import { RawSkill, type SkillId } from '../../shared/schemas'

export type Skill = {
  readonly id: SkillId
  readonly name: string
  readonly parentId: SkillId | null
}

export class SkillGraphError extends Error {
  override name = 'SkillGraphError'
}

/**
 * In-memory view of the challenge skill graph (a forest: every skill has at most one parent).
 * The parent edge means "specialisation of", so a parent is learned before its children.
 */
export class SkillGraph {
  readonly #byId = new Map<SkillId, Skill>()
  readonly #children = new Map<SkillId, SkillId[]>()
  readonly #byName = new Map<string, SkillId>()

  private constructor(skills: readonly Skill[]) {
    for (const skill of skills) {
      if (this.#byId.has(skill.id)) throw new SkillGraphError(`Duplicate skill id ${skill.id}`)
      this.#byId.set(skill.id, skill)
      this.#byName.set(normalize(skill.name), skill.id)
    }
    for (const skill of skills) {
      if (skill.parentId === null) continue
      if (!this.#byId.has(skill.parentId)) {
        throw new SkillGraphError(`Skill ${skill.id} (${skill.name}) has unknown parent ${skill.parentId}`)
      }
      const siblings = this.#children.get(skill.parentId) ?? []
      siblings.push(skill.id)
      this.#children.set(skill.parentId, siblings)
    }
    for (const skill of skills) this.ancestors(skill.id) // throws on cycles
  }

  /** Validates raw JSON (e.g. data/skills.json) and builds the graph. */
  static fromJson(data: unknown): SkillGraph {
    const raw = z.array(RawSkill).parse(data)
    return new SkillGraph(raw.map(s => ({ id: s.id, name: s.name, parentId: s.parent_id })))
  }

  get size(): number {
    return this.#byId.size
  }

  all(): Skill[] {
    return [...this.#byId.values()]
  }

  has(id: SkillId): boolean {
    return this.#byId.has(id)
  }

  get(id: SkillId): Skill {
    const skill = this.#byId.get(id)
    if (!skill) throw new SkillGraphError(`Unknown skill id ${id}`)
    return skill
  }

  /** Case- and punctuation-insensitive exact name lookup ("nodejs" finds "Node.js"). */
  findByName(name: string): Skill | undefined {
    const id = this.#byName.get(normalize(name))
    return id === undefined ? undefined : this.get(id)
  }

  /** Substring search on normalized names, exact matches first, then shorter names. */
  search(query: string, limit = 10): Skill[] {
    const q = normalize(query)
    if (!q) return []
    return this.all()
      .filter(s => normalize(s.name).includes(q))
      .sort((a, b) => Number(normalize(b.name) === q) - Number(normalize(a.name) === q)
        || a.name.length - b.name.length)
      .slice(0, limit)
  }

  /** Ancestors from the direct parent up to the root. */
  ancestors(id: SkillId): Skill[] {
    const result: Skill[] = []
    const seen = new Set<SkillId>([id])
    let current = this.get(id).parentId
    while (current !== null) {
      if (seen.has(current)) throw new SkillGraphError(`Cycle in skill graph at ${current}`)
      seen.add(current)
      const parent = this.get(current)
      result.push(parent)
      current = parent.parentId
    }
    return result
  }

  children(id: SkillId): Skill[] {
    return (this.#children.get(id) ?? []).map(childId => this.get(childId))
  }

  depth(id: SkillId): number {
    return this.ancestors(id).length
  }

  /** Human-readable breadcrumb, e.g. "JavaScript › Node.js › Next.js". */
  breadcrumb(id: SkillId): string {
    return [...this.ancestors(id).reverse(), this.get(id)].map(s => s.name).join(' › ')
  }
}

function normalize(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9+#]/g, '')
}
