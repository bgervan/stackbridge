/**
 * Eval: free-text project -> required skills. Scores the keyword fallback always (offline) and the
 * AI interpretation when credentials exist (EVAL_AI=1). Run with `pnpm eval`.
 */
import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import cases from './project-goals.json'
import { keywordRequirements } from '../server/domain/goals'
import { interpretProject } from '../server/agent/projectGoal'
import { createAiRunner } from '../server/agent/runner'
import { graph, prerequisites } from '../tests/domain/fixtures'

type Score = { id: string, hits: number, predicted: number, expected: number, missed: string[], extra: string[] }

function score(id: string, expectedNames: readonly string[], predictedIds: readonly number[]): Score {
  const expected = new Set(expectedNames.map((name) => {
    const skill = graph.findByName(name)
    if (!skill) throw new Error(`Eval case ${id} names unknown skill ${name}`)
    return skill.id
  }))
  const predicted = new Set(predictedIds)
  const hits = [...predicted].filter(skill => expected.has(skill)).length
  return {
    id,
    hits,
    predicted: predicted.size,
    expected: expected.size,
    missed: [...expected].filter(skill => !predicted.has(skill)).map(skill => graph.get(skill).name),
    extra: [...predicted].filter(skill => !expected.has(skill)).map(skill => graph.get(skill).name),
  }
}

/** Micro-averaged over all skills, so a case with no prediction does not count as "0% precise". */
function totals(scores: readonly Score[]) {
  const hits = scores.reduce((sum, s) => sum + s.hits, 0)
  const predicted = scores.reduce((sum, s) => sum + s.predicted, 0)
  const expected = scores.reduce((sum, s) => sum + s.expected, 0)
  const precision = predicted === 0 ? 0 : hits / predicted
  const recall = hits / expected
  return { precision, recall, f1: precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall) }
}

const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(5)

function report(label: string, scores: readonly Score[]) {
  const all = totals(scores)
  const line = (name: string, t: ReturnType<typeof totals>) => `  ${name.padEnd(10)} precision ${pct(t.precision)}  recall ${pct(t.recall)}  F1 ${pct(t.f1)}`
  console.log(`\n${label}`)
  console.log(line('all', all))
  console.log(line('explicit', totals(scores.filter(s => s.id.startsWith('explicit')))))
  console.log(line('implicit', totals(scores.filter(s => s.id.startsWith('implicit')))))
  for (const s of scores) {
    console.log(`    ${s.id.padEnd(24)} ${s.hits}/${s.expected} found, ${s.predicted - s.hits} extra${s.missed.length ? `  missed: ${s.missed.join(', ')}` : ''}${s.extra.length ? `  extra: ${s.extra.join(', ')}` : ''}`)
  }
  return all
}

describe('project goal eval', () => {
  it('keyword fallback (offline baseline)', () => {
    const scores = cases.cases.map(c =>
      score(c.id, c.expected, keywordRequirements(graph, c.description, prerequisites.umbrellas).map(r => r.skillId)))
    const { precision } = report('Keyword fallback', scores)
    // Name matching is precise when it fires; recall on implicit descriptions is the AI's job.
    expect(precision).toBeGreaterThan(0.75)
  })

  it.runIf(process.env.EVAL_AI === '1')('AI interpretation (live API)', { timeout: 600_000 }, async () => {
    const ai = createAiRunner({
      mode: 'live',
      model: process.env.NUXT_ANTHROPIC_MODEL ?? 'claude-opus-5-5',
      getClient: () => new Anthropic({ timeout: 120_000, maxRetries: 2 }),
    })
    const scores: Score[] = []
    for (const c of cases.cases) {
      const result = await ai.run('eval', ctx => interpretProject(ctx, { description: c.description, owned: [], graph, prerequisites }))
      if (!result.ok) throw new Error(`${c.id}: ${result.status.reason} - ${result.status.detail}`)
      scores.push(score(c.id, c.expected, result.value.requirements.map(r => r.skillId)))
    }
    report(`AI (${ai.model})`, scores)
  })
})
