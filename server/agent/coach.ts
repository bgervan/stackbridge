import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { SkillGraph } from '../domain/skillGraph'
import { AiOutputError, type AiTaskContext } from './runner'
import { learnerTools, toolErrorMessage, type LearnerActions } from './tools'

export const ChatMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
})
export type ChatMessage = z.infer<typeof ChatMessage>

export type CoachAction = { tool: string, input: unknown, ok: boolean, summary: string }
export type CoachReply = { reply: string, actions: CoachAction[] }

const SYSTEM = `You are StackBridge's learning coach. You help one developer move into a new stack.
You can read their profile, goal, gap analysis and learning path with get_status, and change them with tools.
Rules:
- Call get_status before giving advice, and again after making changes, so you describe the real state.
- Only use skill ids returned by tools. Use search_skills to find an id by name.
- When the developer says they learned something, update the skill level or complete the step; mark a step done only if they say so.
- After a change, explain briefly what changed in their path (added/removed steps, new next step, effort).
- Be concise and practical: short paragraphs or a few bullets, no more than 150 words.
- Formatting: plain text, "- " bullets, **bold** and \`code\` only. No headings, tables or links.`

/**
 * Runs the coach as a tool-using agent: the SDK's tool runner loops until the model stops calling tools.
 * Tool failures are returned to the model as text, so one rejected action does not end the conversation.
 */
export async function runCoach(
  ctx: AiTaskContext,
  input: { history: readonly ChatMessage[], actions: LearnerActions, graph: SkillGraph },
): Promise<CoachReply> {
  const { actions, graph } = input
  const log: CoachAction[] = []

  const tools = learnerTools(actions, graph).map(spec => betaZodTool({
    name: spec.name,
    description: spec.description,
    inputSchema: spec.inputSchema,
    run: async (args) => {
      try {
        const result = await spec.run(args)
        log.push({ tool: spec.name, input: args, ok: true, summary: summarizeAction(spec.name, args, graph) })
        return JSON.stringify(result ?? { ok: true })
      }
      catch (error) {
        const message = toolErrorMessage(error)
        log.push({ tool: spec.name, input: args, ok: false, summary: `${summarizeAction(spec.name, args, graph)} failed: ${message}` })
        return JSON.stringify({ error: message })
      }
    },
  }))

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
