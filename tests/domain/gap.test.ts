import { describe, expect, it } from 'vitest'
import { analyzeGap } from '../../server/domain/gap'
import type { Requirement } from '../../server/domain/goals'
import { id, prerequisites } from './fixtures'

const req = (name: string, level: 1 | 2 | 3 | 4 | 5): Requirement =>
  ({ skillId: id(name), level, source: 'template', reason: 'test' })

describe('analyzeGap', () => {
  it('adds graph prerequisites and splits met from missing', () => {
    const gap = analyzeGap({
      requirements: [req('Next.js', 4)],
      owned: [{ skillId: id('JavaScript'), level: 4, years: 5 }],
      prerequisites,
    })
    const missing = gap.missing.map(i => i.skillId)
    expect(missing).toEqual(expect.arrayContaining([id('Next.js'), id('Node.js'), id('React.js')]))
    expect(gap.met.map(i => i.skillId)).toContain(id('JavaScript'))
    const node = gap.missing.find(i => i.skillId === id('Node.js'))!
    expect(node).toMatchObject({ source: 'graph', requiredLevel: 3, reason: 'Prerequisite of Next.js' })
  })

  it('does not add prerequisites of skills the user already has', () => {
    const gap = analyzeGap({
      requirements: [req('REST API', 3), req('Kubernetes', 3)],
      owned: [{ skillId: id('REST API'), level: 3, years: 2 }],
      prerequisites,
    })
    const all = [...gap.missing, ...gap.met].map(i => i.skillId)
    expect(all).not.toContain(id('JSON')) // only needed for REST API, which is met
    expect(gap.missing.map(i => i.skillId)).toEqual(expect.arrayContaining([id('Docker'), id('Linux')]))
  })

  it('keeps the explicit requirement when a skill is also a prerequisite', () => {
    const gap = analyzeGap({ requirements: [req('Next.js', 3), req('Node.js', 5)], owned: [], prerequisites })
    expect(gap.missing.find(i => i.skillId === id('Node.js'))).toMatchObject({ source: 'template', requiredLevel: 5 })
  })

  it('applies manual add and remove overrides, including the removed skill prerequisites', () => {
    const gap = analyzeGap({
      requirements: [req('Node.js', 3)],
      owned: [],
      overrides: [
        { action: 'add', skillId: id('Kubernetes'), level: 2 },
        { action: 'remove', skillId: id('Linux') },
      ],
      prerequisites,
    })
    const missing = gap.missing.map(i => i.skillId)
    expect(missing).toContain(id('Kubernetes'))
    expect(missing).toContain(id('Docker'))
    expect(missing).not.toContain(id('Linux'))
    expect(gap.missing.find(i => i.skillId === id('Kubernetes'))?.source).toBe('manual')
  })

  it('reports coverage', () => {
    const none = analyzeGap({ requirements: [req('PHP', 4)], owned: [], prerequisites })
    const half = analyzeGap({ requirements: [req('PHP', 4)], owned: [{ skillId: id('PHP'), level: 2, years: 1 }], prerequisites })
    expect(none.coverage).toBe(0)
    expect(half.coverage).toBe(0.5)
  })
})
