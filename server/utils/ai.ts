import Anthropic from '@anthropic-ai/sdk'
import type { H3Event } from 'h3'
import { createAiRunner, resolveAiMode, type AiMode, type AiRunner } from '../agent/runner'

const MODES: readonly AiMode[] = ['live', 'off', 'chaos']

let client: Anthropic | undefined

/**
 * The AI runner for this request. Mode comes from NUXT_LLM_MODE, and the demo switch in the UI
 * can lower it per browser with the `llm_mode` cookie: off or chaos, never back to live (see resolveAiMode).
 */
export function useAi(event?: H3Event): AiRunner {
  const config = useRuntimeConfig()
  const cookie = event ? getCookie(event, 'llm_mode') : undefined
  const configured = MODES.includes(config.llmMode as AiMode) ? config.llmMode as AiMode : 'live'
  const mode = resolveAiMode(configured, MODES.includes(cookie as AiMode) ? cookie as AiMode : undefined)

  return createAiRunner({
    mode,
    model: config.anthropicModel,
    // Credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile; the SDK resolves them.
    getClient: () => (client ??= new Anthropic({ timeout: Number(config.llmTimeoutMs), maxRetries: 1 })),
  })
}
