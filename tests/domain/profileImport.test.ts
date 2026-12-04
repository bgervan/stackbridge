import { describe, expect, it } from 'vitest'
import { compareWithProfile, readCvWithoutAi } from '../../server/domain/profileImport'
import { SAMPLE_CV } from '../../shared/sampleCv'
import { graph, id, prerequisites } from './fixtures'

describe('readCvWithoutAi', () => {
  it('finds named skills at a cautious level and the total experience', () => {
    const { skills, yearsExperience } = readCvWithoutAi(graph, SAMPLE_CV, prerequisites.umbrellas)
    const names = skills.map(s => graph.get(s.skillId).name)
    expect(names).toEqual(expect.arrayContaining(['PHP', 'Laravel', 'MySQL', 'Redis', 'Docker', 'Vue.js', 'REST API']))
    expect(names).not.toContain('Node.js')
    expect(names).not.toContain('Mobile') // "mobile apps": umbrella names are too vague to match
    expect(skills.every(s => s.level === 2)).toBe(true)
    expect(yearsExperience).toBe(7)
  })
})

describe('compareWithProfile', () => {
  it('pre-selects new skills and raises, never lowers', () => {
    const suggestions = compareWithProfile(
      [
        { skillId: id('PHP'), level: 5, years: 7, evidence: '' },
        { skillId: id('Laravel'), level: 3, years: 5, evidence: '' },
        { skillId: id('Docker'), level: 2, years: 2, evidence: '' },
        { skillId: id('Git'), level: 3, years: 7, evidence: '' },
      ],
      [
        { skillId: id('PHP'), level: 4, years: 6 },
        { skillId: id('Laravel'), level: 4, years: 5 },
        { skillId: id('Git'), level: 3, years: 6 },
      ],
    )
    const byName = Object.fromEntries(suggestions.map(s => [graph.get(s.skillId).name, s]))
    expect(byName.PHP).toMatchObject({ change: 'raise', selected: true, currentLevel: 4 })
    expect(byName.Laravel).toMatchObject({ change: 'lower', selected: false })
    expect(byName.Git).toMatchObject({ change: 'same', selected: false })
    expect(byName.Docker).toMatchObject({ change: 'new', selected: true })
  })
})
