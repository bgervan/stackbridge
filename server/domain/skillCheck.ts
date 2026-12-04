import type { SkillLevel } from '../../shared/schemas'

/**
 * Deterministic "can you do this?" statements per level, used when the AI quiz is unavailable.
 * Each level adds what a developer at that level can typically show.
 */
const CAN_DO: ReadonlyMap<number, (skill: string) => string> = new Map([
  [1, (skill: string) => `I can explain what ${skill} is for and when I would choose it.`],
  [2, (skill: string) => `I have set up a small ${skill} example from scratch, following the docs.`],
  [3, (skill: string) => `I built something real with ${skill} without a step-by-step tutorial, and debugged its errors myself.`],
  [4, (skill: string) => `I have used ${skill} with tests, error handling and configuration, as I would in production.`],
  [5, (skill: string) => `I could teach ${skill} to a colleague and review their ${skill} code.`],
])

/** Statements for every level the step adds, plus the step's milestone when the AI wrote one. */
export function selfCheckStatements(skill: string, fromLevel: number, toLevel: SkillLevel, milestone?: string): string[] {
  const statements: string[] = []
  for (let level = Math.max(fromLevel + 1, 1); level <= toLevel; level++) {
    const statement = CAN_DO.get(level)
    if (statement) statements.push(statement(skill))
  }
  if (milestone) statements.push(`Milestone done: ${milestone}`)
  return statements
}

/** Share of questions that must be answered well. Shared by the AI quiz and the self-check. */
export const PASS_RATIO = 2 / 3

export type CheckOutcome = { passed: boolean, correct: number, total: number }

/** The pass rule is ours, not the model's: the AI only judges each answer. */
export function checkOutcome(results: readonly boolean[]): CheckOutcome {
  const correct = results.filter(Boolean).length
  const total = results.length
  return { passed: total > 0 && correct / total >= PASS_RATIO - 1e-9, correct, total }
}
