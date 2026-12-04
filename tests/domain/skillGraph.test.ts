import { describe, expect, it } from 'vitest'
import { SkillGraph, SkillGraphError } from '../../server/domain/skillGraph'
import { graph, id } from './fixtures'

describe('SkillGraph', () => {
  it('loads the challenge skill graph', () => {
    expect(graph.size).toBe(100)
  })

  it('walks ancestors from parent to root', () => {
    expect(graph.ancestors(id('Next.js')).map(s => s.name)).toEqual(['Node.js', 'JavaScript'])
    expect(graph.breadcrumb(id('Next.js'))).toBe('JavaScript › Node.js › Next.js')
  })

  it('finds skills by loose name and by substring', () => {
    expect(graph.findByName('nodejs')?.name).toBe('Node.js')
    expect(graph.findByName('POSTGRESQL')?.id).toBe(14)
    expect(graph.search('sql').map(s => s.name)[0]).toBe('SQL')
  })

  it('rejects broken graphs', () => {
    expect(() => SkillGraph.fromJson([{ id: 1, name: 'A', parent_id: 2 }])).toThrow(SkillGraphError)
    expect(() => SkillGraph.fromJson([
      { id: 1, name: 'A', parent_id: 2 },
      { id: 2, name: 'B', parent_id: 1 },
    ])).toThrow(/Cycle/)
    expect(() => SkillGraph.fromJson([{ id: 'x', name: 'A', parent_id: null }])).toThrow()
  })
})
