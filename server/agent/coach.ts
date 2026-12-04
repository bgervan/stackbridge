import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { SkillGraph } from '../domain/skillGraph'
import { LEVEL_SCALE } from './prompts'
import { AiOutputError, type AiTaskContext } from './runner'

/** What the coach may do. Implemented by server/utils/coach.ts on top of the same services the UI uses. */
export type CoachActions = {
  getStatus: () => Promise<unknown>
  listGoalTemplates: () => Promise<unknown>
  setGoalTemplate: (templateId: string) => Promise<unknown>
  setSkillLevel: (skillId: number, level: number, years: number) => Promise<unknown>
  addGapSkill: (skillId: number, level: number) => Promise<unknown>
  removeGapSkill: (skillId: number) => Promise<unknown>
  completeStep: (skillId: number) => Promise<unknown>
  setHoursPerWeek: (hours: number) => Promise<unknown>
}

export const ChatMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
})
export type ChatMessage = z.infer<typeof ChatMessage>

export type CoachAction = { tool: string, input: unknown, ok: boolean, summary: string }
export type CoachReply = { reply: string, actions: CoachAction[] }

const SkillIdInput = z.number().int().describe('Skill id from search_skills or get_status')
const Level = z.number().int().min(1).max(5).describe(`Skill level: ${LEVEL_SCALE}`)

const SYSTEM = `You are StackBridge's learning coach. You help one developer move into a new stack.
You can read their profile, goal, gap analysis and learning path with get_status, and change them with tools.
Rules:
- Call get_status before giving advice, and again after making changes, so you describe the real state.
- Only use skill ids returned by tools. Use search_skills to find an id by name.
- When the developer says they learned something, update the skill level or complete the step; mark a step done only if they say so.
- After a change, explain briefly what changed in their path (added/removed steps, new next step, effort).
- Be concise and practical: short paragraphs or a few bullets, no more than 150 words.`

/**
 * Runs the coach as a tool-using agent: the SDK's tool runner loops until the model stops calling tools.
 * Tool failures are returned to the model as text, so one rejected action does not end the conversation.
 */
export async function runCoach(
  ctx: AiTaskContext,
  input: { history: readonly ChatMessage[], actions: CoachActions, graph: SkillGraph },
): Promise<CoachReply> {
  const { actions, graph } = input
  const log: CoachAction[] = []

  const tool = <S extends z.ZodType>(name: string, description: string, inputSchema: S, run: (args: z.infer<S>) => Promise<unknown>) =>
    betaZodTool({
      name,
      description,
      inputSchema,
      run: async (args) => {
        try {
          const result = await run(args)
          log.push({ tool: name, input: args, ok: true, summary: summarizeAction(name, args, graph) })
          return JSON.stringify(result ?? { ok: true })
        }
        catch (error) {
          const message = (error as { data?: { message?: string } }).data?.message ?? (error as Error).message
          log.push({ tool: name, input: args, ok: false, summary: `${summarizeAction(name, args, graph)} failed: ${message}` })
          return JSON.stringify({ error: message })
        }
      },
    })

  const tools = [
    tool('get_status', 'Profile, active goal, gap analysis and learning path with progress.', z.object({}), () => actions.getStatus()),
    tool('search_skills', 'Find skills in the skill graph by name.', z.object({ query: z.string() }), async ({ query }) =>
      graph.search(query, 8).map(s => ({ skillId: s.id, name: s.name, breadcrumb: graph.breadcrumb(s.id) }))),
    tool('list_goal_templates', 'Available role and stack goals.', z.object({}), () => actions.listGoalTemplates()),
    tool('set_goal_template', 'Switch the active goal to a role or stack template. Re-plans the path.', z.object({ templateId: z.string() }), ({ templateId }) => actions.setGoalTemplate(templateId)),
    tool('set_skill_level', 'Add a skill to the profile or change its level. Re-plans the path.', z.object({ skillId: SkillIdInput, level: Level, years: z.number().int().min(0).max(50).default(0) }), ({ skillId, level, years }) => actions.setSkillLevel(skillId, level, years)),
    tool('add_gap_skill', 'Add a skill the developer also wants to learn. Re-plans the path.', z.object({ skillId: SkillIdInput, level: Level }), ({ skillId, level }) => actions.addGapSkill(skillId, level)),
    tool('remove_gap_skill', 'Remove a skill the developer does not need from the gap. Re-plans the path.', z.object({ skillId: SkillIdInput }), ({ skillId }) => actions.removeGapSkill(skillId)),
    tool('complete_step', 'Mark a learning path step as done. Fails if prerequisites are unfinished.', z.object({ skillId: SkillIdInput }), ({ skillId }) => actions.completeStep(skillId)),
    tool('set_hours_per_week', 'Change how many hours per week the developer can learn.', z.object({ hours: z.number().int().min(1).max(60) }), ({ hours }) => actions.setHoursPerWeek(hours)),
  ]

  const final = await ctx.client.beta.messages.toolRunner({
    model: ctx.model,
    max_tokens: 16000,
    max_iterations: 8,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tools,
    messages: input.history.map(m => ({ role: m.role, content: m.content })),
  })

  if (final.stop_reason === 'refusal') throw new AiOutputError('refusal', 'The AI coach declined this request')
  const reply = final.content.flatMap(block => (block.type === 'text' ? [block.text] : [])).join('\n').trim()
  if (!reply) throw new AiOutputError('invalid_output', 'The AI coach did not answer')
  if (final.stop_reason === 'tool_use') ctx.notes.push('Stopped after the maximum number of tool calls')
  return { reply, actions: log }
}

export function summarizeAction(name: string, args: unknown, graph: SkillGraph): string {
  const a = args as Record<string, number | string | undefined>
  const skill = typeof a.skillId === 'number' && graph.has(a.skillId) ? graph.get(a.skillId).name : String(a.skillId)
  switch (name) {
    case 'get_status': return 'Read your profile and path'
    case 'search_skills': return `Searched skills for "${a.query}"`
    case 'list_goal_templates': return 'Listed goal templates'
    case 'set_goal_template': return `Changed goal to ${a.templateId}`
    case 'set_skill_level': return `Set ${skill} to level ${a.level}`
    case 'add_gap_skill': return `Added ${skill} to your gap`
    case 'remove_gap_skill': return `Removed ${skill} from your gap`
    case 'complete_step': return `Marked ${skill} done`
    case 'set_hours_per_week': return `Set learning time to ${a.hours} h/week`
    default: return name
  }
}
