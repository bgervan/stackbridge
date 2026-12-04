import { describe, expect, it } from 'vitest'
import { keywordRequirements, templateRequirements } from '../../server/domain/goals'
import { goalTemplates, graph, id } from './fixtures'

describe('goals', () => {
  it('loads templates whose skills all exist', () => {
    expect(goalTemplates.length).toBeGreaterThan(5)
    const backend = goalTemplates.find(t => t.id === 'node-backend')!
    expect(templateRequirements(backend).every(r => r.source === 'template')).toBe(true)
  })

  it('maps free-text project descriptions to skills without an LLM', () => {
    const found = keywordRequirements(graph, 'A React Native app with a NestJS API on Postgres, deployed with k8s')
      .map(r => graph.get(r.skillId).name)
    expect(found).toEqual(expect.arrayContaining(['React Native', 'Nest.js', 'PostgreSQL', 'Kubernetes']))
    expect(found).not.toContain('React.js')
  })

  it('ignores ordinary words', () => {
    expect(keywordRequirements(graph, 'I want to go and rest')).toEqual([])
    expect(keywordRequirements(graph, 'java and javascript').map(r => r.skillId).sort()).toEqual([id('Java'), id('JavaScript')].sort())
  })
})
