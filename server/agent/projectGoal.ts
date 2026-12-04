import { z } from 'zod'
import { SkillLevel, type OwnedSkill } from '../../shared/schemas'
import type { SuggestedEdge } from '../../shared/ai'
import type { Requirement } from '../domain/goals'
import type { Prerequisites } from '../domain/prerequisites'
import type { SkillGraph } from '../domain/skillGraph'
import { catalogSystemPrompt, describeOwned } from './prompts'
import type { AiTaskContext } from './runner'
import { AiOutputError } from './runner'
import { parseStructured } from './structured'

/** What we ask the model for. Ranges are checked afterwards, item by item, so one bad item never sinks the rest. */
export const ProjectAnalysis = z.object({
  title: z.string().describe('Short goal title, at most 6 words'),
  requirements: z.array(z.object({
    skillId: z.number().int(),
    level: z.number().int().describe('Target level 1-5'),
    reason: z.string().describe('One short sentence: why this project needs it'),
  })),
  prerequisites: z.array(z.object({
    skillId: z.number().int(),
    requires: z.number().int().describe('Skill id that should be learned before skillId'),
    why: z.string(),
  })).describe('Only "learn before" relations that are missing from the graph parents'),
})
export type ProjectAnalysis = z.infer<typeof ProjectAnalysis>

const SYSTEM = (graph: SkillGraph) => catalogSystemPrompt(graph, `You are a senior engineering mentor. A developer describes a project they want to be able to build.
Decide which skills from the graph the project really needs and at what level. Prefer 4-10 skills.
Pick concrete technologies over umbrella categories when the description names them.
Then list missing prerequisite relations between the chosen skills (and skills they depend on) that the graph's parent links do not already express.`)

export type InterpretedProject = {
  title: string
  requirements: Requirement[]
  aiEdges: SuggestedEdge[]
}

/** Keeps only valid, known skills and acyclic edges. Records what was dropped in `notes`. */
export function validateProjectAnalysis(
  analysis: ProjectAnalysis,
  graph: SkillGraph,
  prerequisites: Prerequisites,
  notes: string[],
): InterpretedProject {
  const requirements = new Map<number, Requirement>()
  let dropped = 0
  for (const item of analysis.requirements) {
    const level = SkillLevel.safeParse(item.level)
    if (!graph.has(item.skillId) || !level.success) {
      dropped++
      continue
    }
    requirements.set(item.skillId, { skillId: item.skillId, level: level.data, source: 'ai', reason: item.reason })
  }
  if (dropped > 0) notes.push(`Ignored ${dropped} suggested skill(s) that are not in the skill graph`)

  const local = prerequisites.clone()
  const aiEdges: SuggestedEdge[] = []
  let rejected = 0
  for (const edge of analysis.prerequisites) {
    const result = local.add(edge.skillId, edge.requires, 'ai')
    if (result.ok) aiEdges.push(edge)
    else if (result.reason !== 'duplicate') rejected++
  }
  if (rejected > 0) notes.push(`Rejected ${rejected} prerequisite suggestion(s) (unknown skill or cycle)`)
  if (aiEdges.length > 0) notes.push(`Added ${aiEdges.length} prerequisite relation(s) the graph does not have`)

  if (requirements.size === 0) throw new AiOutputError('invalid_output', 'The AI did not name any known skill')
  return { title: analysis.title.trim() || 'Project goal', requirements: [...requirements.values()], aiEdges }
}

export async function interpretProject(
  ctx: AiTaskContext,
  input: { description: string, owned: readonly OwnedSkill[], graph: SkillGraph, prerequisites: Prerequisites },
): Promise<InterpretedProject> {
  const analysis = await parseStructured(ctx.client, {
    model: ctx.model,
    system: SYSTEM(input.graph),
    prompt: `Project description:
<project>
${input.description}
</project>

The developer's current skills (for context; still list a skill if the project needs a higher level):
${describeOwned(input.graph, input.owned)}`,
    schema: ProjectAnalysis,
    effort: 'medium',
  })
  return validateProjectAnalysis(analysis, input.graph, input.prerequisites, ctx.notes)
}
