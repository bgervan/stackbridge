import { describe, expect, it } from 'vitest'
import { compareGoals } from '../../server/domain/compareGoals'
import { goalTemplates, id, prerequisites } from './fixtures'

describe('compareGoals', () => {
  it('ranks the closest goal first for a frontend developer', () => {
    const owned = [
      { skillId: id('JavaScript'), level: 4 as const, years: 5 },
      { skillId: id('Vue.js'), level: 4 as const, years: 4 },
      { skillId: id('CSS'), level: 4 as const, years: 5 },
      { skillId: id('HTML'), level: 4 as const, years: 5 },
      { skillId: id('TypeScript'), level: 3 as const, years: 2 },
    ]
    const fits = compareGoals(goalTemplates, owned, prerequisites)
    expect(fits).toHaveLength(goalTemplates.length)
    expect(fits[0]!.templateId).toBe('frontend-vue')
    expect(fits.map(f => f.coverage)).toEqual([...fits.map(f => f.coverage)].sort((a, b) => b - a))
    expect(fits.every(f => f.coverage >= 0 && f.coverage <= 1)).toBe(true)
  })
})
