import { describe, expect, it } from 'vitest'
import { analyzeGap } from '../../server/domain/gap'
import { buildPath, estimateHours } from '../../server/domain/path'
import { templateRequirements } from '../../server/domain/goals'
import { goalTemplates, graph, id, prerequisites } from './fixtures'

describe('buildPath', () => {
  const devops = goalTemplates.find(t => t.id === 'devops')!
  const gap = analyzeGap({ requirements: templateRequirements(devops), owned: [], prerequisites })
  const path = buildPath(gap.missing, prerequisites)
  const position = (name: string) => path.findIndex(s => s.skillId === id(name))

  it('includes every missing skill once', () => {
    expect(path).toHaveLength(gap.missing.length)
    expect(new Set(path.map(s => s.skillId)).size).toBe(path.length)
  })

  it('puts every prerequisite before the skill that needs it', () => {
    for (const [index, step] of path.entries()) {
      for (const dep of prerequisites.transitive(step.skillId)) {
        const depIndex = path.findIndex(s => s.skillId === dep)
        if (depIndex !== -1) expect(depIndex, `${graph.get(dep).name} before ${graph.get(step.skillId).name}`).toBeLessThan(index)
      }
    }
    expect(position('Linux')).toBeLessThan(position('Docker'))
    expect(position('Docker')).toBeLessThan(position('Kubernetes'))
  })

  it('lists only direct dependencies on each step', () => {
    const k8s = path.find(s => s.skillId === id('Kubernetes'))!
    expect(k8s.dependsOn).toContain(id('Docker'))
    expect(k8s.dependsOn).not.toContain(id('Linux')) // implied through Docker
  })

  it('is deterministic', () => {
    expect(buildPath([...gap.missing].reverse(), prerequisites)).toEqual(path)
  })

  it('estimates hours per level gained', () => {
    expect(estimateHours(0, 1)).toBe(6)
    expect(estimateHours(2, 3)).toBe(25)
    expect(estimateHours(3, 3)).toBe(0)
  })
})
