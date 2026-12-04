import { describe, expect, it } from 'vitest'
import { checkOutcome, selfCheckStatements } from '../../server/domain/skillCheck'

describe('selfCheckStatements', () => {
  it('adds one statement per level gained, plus the milestone', () => {
    const statements = selfCheckStatements('Docker', 1, 3, 'Containerise the demo API')
    expect(statements).toHaveLength(3)
    expect(statements[0]).toContain('set up a small Docker example')
    expect(statements.at(-1)).toBe('Milestone done: Containerise the demo API')
  })

  it('starts at level 1 for a new skill', () => {
    expect(selfCheckStatements('Redis', 0, 2)).toHaveLength(2)
  })
})

describe('checkOutcome', () => {
  it('passes with at least two thirds right', () => {
    expect(checkOutcome([true, true, false])).toEqual({ passed: true, correct: 2, total: 3 })
    expect(checkOutcome([true, false, false]).passed).toBe(false)
    expect(checkOutcome([]).passed).toBe(false)
  })
})
