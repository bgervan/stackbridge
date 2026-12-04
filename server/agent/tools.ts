import { z } from 'zod'
import type { SkillGraph } from '../domain/skillGraph'
import { LEVEL_SCALE } from './prompts'

/** What an agent may do for one learner. Implemented by server/utils/coach.ts on top of the same services the UI uses. */
export type LearnerActions = {
  getStatus: () => Promise<unknown>
  listGoalTemplates: () => Promise<unknown>
  setGoalTemplate: (templateId: string) => Promise<unknown>
  setSkillLevel: (skillId: number, level: number, years: number) => Promise<unknown>
  addGapSkill: (skillId: number, level: number) => Promise<unknown>
  removeGapSkill: (skillId: number) => Promise<unknown>
  completeStep: (skillId: number) => Promise<unknown>
  setHoursPerWeek: (hours: number) => Promise<unknown>
}

/**
 * One tool, independent of who calls it: the in-app coach (Anthropic tool runner) and the MCP
 * server both turn this list into their own tool format, so they cannot drift apart.
 */
export type ToolSpec = {
  name: string
  description: string
  inputSchema: z.ZodObject
  readOnly: boolean
  /** Validates `args` against `inputSchema` before running, whoever the caller is. */
  run: (args: unknown) => Promise<unknown>
}

function defineTool<S extends z.ZodObject>(spec: {
  name: string
  description: string
  inputSchema: S
  readOnly?: boolean
  run: (args: z.infer<S>) => Promise<unknown>
}): ToolSpec {
  return { ...spec, readOnly: spec.readOnly ?? false, run: async args => spec.run(spec.inputSchema.parse(args)) }
}

const SkillIdInput = z.number().int().describe('Skill id from search_skills or get_status')
const Level = z.number().int().min(1).max(5).describe(`Skill level: ${LEVEL_SCALE}`)

export function learnerTools(actions: LearnerActions, graph: SkillGraph): ToolSpec[] {
  return [
    defineTool({
      name: 'get_status',
      description: 'Profile, active goal, gap analysis and learning path with progress.',
      inputSchema: z.object({}),
      readOnly: true,
      run: () => actions.getStatus(),
    }),
    defineTool({
      name: 'search_skills',
      description: 'Find skills in the skill graph by name.',
      inputSchema: z.object({ query: z.string() }),
      readOnly: true,
      run: async ({ query }) => graph.search(query, 8).map(s => ({ skillId: s.id, name: s.name, breadcrumb: graph.breadcrumb(s.id) })),
    }),
    defineTool({
      name: 'list_goal_templates',
      description: 'Available role and stack goals.',
      inputSchema: z.object({}),
      readOnly: true,
      run: () => actions.listGoalTemplates(),
    }),
    defineTool({
      name: 'set_goal_template',
      description: 'Switch the active goal to a role or stack template. Re-plans the path.',
      inputSchema: z.object({ templateId: z.string() }),
      run: ({ templateId }) => actions.setGoalTemplate(templateId),
    }),
    defineTool({
      name: 'set_skill_level',
      description: 'Add a skill to the profile or change its level. Re-plans the path.',
      inputSchema: z.object({ skillId: SkillIdInput, level: Level, years: z.number().int().min(0).max(50).default(0) }),
      run: ({ skillId, level, years }) => actions.setSkillLevel(skillId, level, years),
    }),
    defineTool({
      name: 'add_gap_skill',
      description: 'Add a skill the developer also wants to learn. Re-plans the path.',
      inputSchema: z.object({ skillId: SkillIdInput, level: Level }),
      run: ({ skillId, level }) => actions.addGapSkill(skillId, level),
    }),
    defineTool({
      name: 'remove_gap_skill',
      description: 'Remove a skill the developer does not need from the gap. Re-plans the path.',
      inputSchema: z.object({ skillId: SkillIdInput }),
      run: ({ skillId }) => actions.removeGapSkill(skillId),
    }),
    defineTool({
      name: 'complete_step',
      description: 'Mark a learning path step as done. Fails if prerequisites are unfinished.',
      inputSchema: z.object({ skillId: SkillIdInput }),
      run: ({ skillId }) => actions.completeStep(skillId),
    }),
    defineTool({
      name: 'set_hours_per_week',
      description: 'Change how many hours per week the developer can learn.',
      inputSchema: z.object({ hours: z.number().int().min(1).max(60) }),
      run: ({ hours }) => actions.setHoursPerWeek(hours),
    }),
  ]
}

/** Error text a tool caller can act on: our API errors carry a user-facing message in `data`. */
export function toolErrorMessage(error: unknown): string {
  if (error instanceof z.ZodError) return `Invalid input: ${error.issues.map(i => `${i.path.join('.') || 'input'} ${i.message}`).join('; ')}`
  return (error as { data?: { message?: string } }).data?.message ?? (error as Error).message ?? 'Tool failed'
}
