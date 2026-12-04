import { describe, expect, it } from 'vitest'
import { analyzeGap } from '../../server/domain/gap'
import { buildPath } from '../../server/domain/path'
import { buildPathMap } from '../../server/domain/pathMap'
import type { Requirement } from '../../server/domain/goals'
import { id, prerequisites } from './fixtures'

describe('buildPathMap', () => {
  const requirements: Requirement[] = [{ skillId: id('Kubernetes'), level: 3, source: 'template', reason: 'test' }]
  const owned = [{ skillId: id('Linux'), level: 3 as const, years: 2 }]
  const gap = analyzeGap({ requirements, owned, prerequisites })
  const steps = buildPath(gap.missing, prerequisites).map(s => ({ ...s, status: 'todo' as const }))
  const map = buildPathMap(steps, gap.met.map(m => m.skillId), prerequisites)
  const node = (name: string) => map.nodes.find(n => n.skillId === id(name))!

  it('shows met skills, the next step and blocked steps', () => {
    expect(node('Linux').status).toBe('met')
    expect(node('Docker').status).toBe('next')
    expect(node('Kubernetes').status).toBe('blocked')
  })

  it('keeps only the nearest links and puts prerequisites in earlier columns', () => {
    const links = map.edges.map(e => `${e.from}->${e.to}`)
    expect(links).toContain(`${id('Linux')}->${id('Docker')}`)
    expect(links).toContain(`${id('Docker')}->${id('Kubernetes')}`)
    expect(links).not.toContain(`${id('Linux')}->${id('Kubernetes')}`) // implied through Docker
    for (const edge of map.edges) {
      expect(map.nodes.find(n => n.skillId === edge.from)!.layer).toBeLessThan(map.nodes.find(n => n.skillId === edge.to)!.layer)
    }
    expect(map.edges.find(e => e.to === id('Docker'))!.origin).toBe('curated')
  })
})
