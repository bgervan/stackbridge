import { describe, expect, it } from 'vitest'
import { graph, id, prerequisites } from './fixtures'

describe('Prerequisites', () => {
  it('combines tree parents with curated edges', () => {
    const k8s = prerequisites.transitive(id('Kubernetes'))
    expect(k8s).toContain(id('DevOps')) // tree parent
    expect(k8s).toContain(id('Docker')) // curated
    expect(k8s).toContain(id('Linux')) // curated, also via Docker
  })

  it('accepts new acyclic AI edges only on a clone', () => {
    const local = prerequisites.clone()
    expect(local.add(id('Redis'), id('Docker'), 'ai')).toEqual({ ok: true })
    expect(prerequisites.direct(id('Redis'))).not.toContain(id('Docker'))
  })

  it('rejects cycles, self loops, duplicates and unknown ids', () => {
    const local = prerequisites.clone()
    expect(local.add(id('Linux'), id('Kubernetes'), 'ai')).toEqual({ ok: false, reason: 'cycle' })
    expect(local.add(id('Linux'), id('Linux'), 'ai')).toEqual({ ok: false, reason: 'self-loop' })
    expect(local.add(id('Kubernetes'), id('Docker'), 'ai')).toEqual({ ok: false, reason: 'duplicate' })
    expect(local.add(999_999, id('Docker'), 'ai')).toEqual({ ok: false, reason: 'unknown-skill' })
    expect(graph.has(999_999)).toBe(false)
  })
})
