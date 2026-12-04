import { z } from 'zod'
import { LEVEL_LABELS, type OwnedSkill, type SkillLevel } from '../../shared/schemas'
import { Resource, StepEnrichment } from '../../shared/ai'
import type { SkillGraph } from '../domain/skillGraph'
import type { PathStep } from '../domain/path'
import { catalogSystemPrompt, describeOwned } from './prompts'
import { AiOutputError, type AiTaskContext } from './runner'
import { parseStructured } from './structured'

const EnrichmentResponse = z.object({
  steps: z.array(z.object({
    skillId: z.number().int(),
    summary: z.string().describe('What to learn in this step, 1-2 sentences, specific to the target level'),
    whyNow: z.string().describe('Why this step comes at this point of the path, building on what the developer knows'),
    resources: z.array(Resource).describe('2-3 well-known resources; prefer official docs. Only include a url if you are sure it exists'),
    milestone: z.string().describe('A small, concrete thing to build or do that proves the step is done'),
  })),
})

const SYSTEM = (graph: SkillGraph) => catalogSystemPrompt(graph, `You are a senior engineering mentor writing a personal learning plan.
For every step you get, write short, concrete guidance for this developer. Relate new skills to skills they already have
(for example "like Laravel middleware, Express middleware..."). Keep each field brief. Do not reorder or add steps.`)

export async function enrichSteps(
  ctx: AiTaskContext,
  input: { graph: SkillGraph, goalTitle: string, steps: readonly PathStep[], owned: readonly OwnedSkill[] },
): Promise<Map<number, StepEnrichment>> {
  const { graph, steps } = input
  const listing = steps.map((s, i) => {
    const from = s.fromLevel === 0 ? 'none' : LEVEL_LABELS[s.fromLevel as SkillLevel]
    const deps = s.dependsOn.length ? `; after ${s.dependsOn.map(id => graph.get(id).name).join(', ')}` : ''
    return `${i + 1}. skillId ${s.skillId} ${graph.get(s.skillId).name}: ${from} -> ${LEVEL_LABELS[s.toLevel]} (${s.reason}${deps})`
  }).join('\n')

  const response = await parseStructured(ctx.client, {
    model: ctx.model,
    system: SYSTEM(graph),
    prompt: `Goal: ${input.goalTitle}

Developer's current skills:
${describeOwned(graph, input.owned)}

Steps of the learning path, in order:
${listing}

Return one entry per step, using the same skillId.`,
    schema: EnrichmentResponse,
    effort: 'low',
  })

  const wanted = new Set(steps.map(s => s.skillId))
  const result = new Map<number, StepEnrichment>()
  for (const item of response.steps) {
    if (!wanted.has(item.skillId)) continue
    const parsed = StepEnrichment.safeParse({ ...item, resources: item.resources.slice(0, 4) })
    if (parsed.success) result.set(item.skillId, parsed.data)
  }
  const missing = steps.length - result.size
  if (result.size === 0) throw new AiOutputError('invalid_output', 'The AI notes did not match any step')
  if (missing > 0) ctx.notes.push(`No AI notes for ${missing} step(s)`)
  return result
}
