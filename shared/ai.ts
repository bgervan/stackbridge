import { z } from 'zod'
import { SkillId } from './schemas'

export const AiFailureReason = z.enum([
  'disabled',
  'no_credentials',
  'timeout',
  'rate_limited',
  'connection',
  'api_error',
  'refusal',
  'truncated',
  'invalid_output',
])
export type AiFailureReason = z.infer<typeof AiFailureReason>

/** Attached to every response the AI could have touched, so the UI can say what happened. */
export const AiStatus = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), model: z.string(), notes: z.array(z.string()).default([]) }),
  z.object({ status: z.literal('fallback'), reason: AiFailureReason, detail: z.string() }),
])
export type AiStatus = z.infer<typeof AiStatus>

export const SuggestedEdge = z.object({
  skillId: SkillId,
  requires: SkillId,
  why: z.string(),
})
export type SuggestedEdge = z.infer<typeof SuggestedEdge>

export const Resource = z.object({
  title: z.string(),
  kind: z.enum(['docs', 'course', 'book', 'video', 'project', 'article']),
  url: z.string().optional(),
})
export type Resource = z.infer<typeof Resource>

export const StepEnrichment = z.object({
  summary: z.string(),
  whyNow: z.string(),
  resources: z.array(Resource).max(4),
  milestone: z.string(),
})
export type StepEnrichment = z.infer<typeof StepEnrichment>
