import { and, eq } from 'drizzle-orm'
import { createError } from 'h3'
import type { SkillLevel } from '../../shared/schemas'
import type { AiStatus, CheckAnswers, CheckResult } from '../../shared/ai'
import type { AiRunner } from '../agent/runner'
import { gradeQuiz, writeQuiz, type QuizQuestion } from '../agent/quiz'
import { checkOutcome, selfCheckStatements } from '../domain/skillCheck'
import { unmetDependencies } from '../domain/progress'
import { skillChecks } from '../db/schema'
import { describeSkill, skillGraph } from './catalog'
import { useDb } from './db'
import { blockedMessage, completeLearningStep, requireLatestPath } from './learning-path'
import { getOwnedSkills } from './profiles'

/**
 * Starts a check for an open, unblocked step: an AI quiz when the AI answers, otherwise
 * a deterministic self-check list. Either way the user can prove the step and move on.
 */
export async function startSkillCheck(userId: number, skillId: number, ai: AiRunner) {
  const latest = await requireLatestPath(userId)
  const step = latest.steps.find(s => s.skillId === skillId && s.status === 'todo')
  if (!step) throw createError({ statusCode: 409, message: 'This skill is not an open step of your path' })
  const unmet = unmetDependencies(latest.steps, step)
  if (unmet.length > 0) throw createError({ statusCode: 409, message: blockedMessage(unmet) })

  const skill = skillGraph.get(skillId).name
  const toLevel = step.toLevel as SkillLevel
  const owned = await getOwnedSkills(userId)
  const quiz = await ai.run('write-quiz', ctx => writeQuiz(ctx, {
    skill,
    toLevel,
    knownSkills: owned.map(s => skillGraph.get(s.skillId).name),
    milestone: step.enrichment?.milestone,
  }))

  const kind = quiz.ok ? 'quiz' as const : 'self' as const
  const questions: QuizQuestion[] = quiz.ok
    ? quiz.value
    : selfCheckStatements(skill, step.fromLevel, toLevel, step.enrichment?.milestone).map(question => ({ question, lookFor: '' }))

  const [check] = await useDb().insert(skillChecks).values({
    userId,
    pathId: latest.path.id,
    skillId,
    toLevel,
    kind,
    questions,
    ai: quiz.status,
  }).returning({ id: skillChecks.id })

  return {
    checkId: check!.id,
    kind,
    skill: describeSkill(skillId),
    toLevel,
    questions: questions.map(q => q.question),
    ai: quiz.status,
  }
}

/**
 * Grades a check. Passing completes the step through the same rule as "Mark done".
 * If the AI cannot grade, nothing is stored, so the user can retry or use the self-check.
 */
export async function submitSkillCheck(userId: number, checkId: number, input: CheckAnswers, ai: AiRunner) {
  const db = useDb()
  const [check] = await db.select().from(skillChecks).where(and(eq(skillChecks.id, checkId), eq(skillChecks.userId, userId)))
  if (!check) throw createError({ statusCode: 404, message: 'Check not found' })
  if (check.result) throw createError({ statusCode: 409, message: 'This check was already submitted' })
  if (check.kind !== input.kind) throw createError({ statusCode: 400, message: `This check expects ${check.kind} answers` })

  const skill = skillGraph.get(check.skillId).name
  let result: CheckResult
  let aiStatus: AiStatus | null = null

  if (input.kind === 'quiz') {
    const graded = await ai.run('grade-quiz', ctx =>
      gradeQuiz(ctx, { skill, toLevel: check.toLevel as SkillLevel, questions: check.questions, answers: input.answers }))
    if (!graded.ok) return { graded: false as const, ai: graded.status }
    aiStatus = graded.status
    const outcome = checkOutcome(graded.value.answers.map(a => a.correct))
    result = { ...outcome, summary: graded.value.summary, feedback: graded.value.answers }
  }
  else {
    const confirmed = check.questions.map((_, i) => input.confirmed[i] === true)
    const correct = confirmed.filter(Boolean).length
    const passed = correct === confirmed.length
    result = {
      passed,
      correct,
      total: confirmed.length,
      summary: passed ? `You confirmed every statement for ${skill}.` : `Come back when you can confirm every statement for ${skill}.`,
      feedback: [],
    }
  }

  await db.update(skillChecks).set({ result }).where(eq(skillChecks.id, checkId))
  // The step may have been marked done by hand while the quiz was open: the pass still counts, nothing to complete.
  const stillOpen = (await requireLatestPath(userId)).steps.some(s => s.skillId === check.skillId && s.status === 'todo')
  const completed = result.passed && stillOpen ? await completeLearningStep(userId, check.skillId) : null
  return { graded: true as const, result, ai: aiStatus, completed }
}
