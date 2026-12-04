import type Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { z } from 'zod'
import { AiOutputError } from './runner'

export type Effort = 'low' | 'medium' | 'high'

/**
 * One structured-output request: the response is parsed and validated against `schema`.
 * Refusals, truncation and schema mismatches become AiOutputError so the runner can fall back.
 * Server-side fallbacks let the API retry a refused request on another model within the same call.
 */
export async function parseStructured<S extends z.ZodType>(
  client: Anthropic,
  params: {
    model: string
    system: string
    prompt: string
    schema: S
    effort?: Effort
    maxTokens?: number
  },
): Promise<z.infer<S>> {
  const response = await client.beta.messages.parse({
    model: params.model,
    max_tokens: params.maxTokens ?? 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: params.system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: params.prompt }],
    output_config: { effort: params.effort ?? 'medium', format: betaZodOutputFormat(params.schema) },
  })

  if (response.stop_reason === 'refusal') {
    throw new AiOutputError('refusal', 'The AI declined this request')
  }
  if (response.stop_reason === 'max_tokens') {
    throw new AiOutputError('truncated', 'The AI answer was cut off')
  }
  if (response.parsed_output == null) {
    throw new AiOutputError('invalid_output', 'The AI answer did not match the expected format')
  }
  return response.parsed_output as z.infer<S>
}
