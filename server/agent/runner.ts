import Anthropic from '@anthropic-ai/sdk'
import type { AiFailureReason, AiStatus } from '../../shared/ai'

export type AiMode = 'live' | 'off' | 'chaos'

const RELIANCE: Record<AiMode, number> = { live: 2, chaos: 1, off: 0 }

/**
 * The mode for one request: the server's setting, unless the browser's demo switch asks for *less* AI.
 * A cookie can turn the AI off or into chaos, never back on when the server has it off.
 */
export function resolveAiMode(configured: AiMode, requested: AiMode | undefined): AiMode {
  return requested && RELIANCE[requested] < RELIANCE[configured] ? requested : configured
}

/** The model stopped in a way that leaves no usable output (refusal, cut off, schema mismatch). */
export class AiOutputError extends Error {
  override name = 'AiOutputError'
  constructor(readonly reason: Extract<AiFailureReason, 'refusal' | 'truncated' | 'invalid_output'>, message: string) {
    super(message)
  }
}

/** Injected failure for LLM_MODE=chaos, so the fallback path can be demoed and tested on demand. */
export class ChaosError extends Error {
  override name = 'ChaosError'
  constructor(readonly reason: AiFailureReason) {
    super(`Simulated ${reason.replace('_', ' ')} (LLM_MODE=chaos)`)
  }
}

const CHAOS_REASONS: AiFailureReason[] = ['timeout', 'rate_limited', 'invalid_output', 'refusal', 'connection']

export type AiFailure = { reason: AiFailureReason, detail: string }

/** Maps anything thrown by an AI call to a reason the UI can show. Most specific SDK class first. */
export function classifyAiError(error: unknown): AiFailure {
  if (error instanceof ChaosError || error instanceof AiOutputError) return { reason: error.reason, detail: error.message }
  if (error instanceof Anthropic.APIConnectionTimeoutError) return { reason: 'timeout', detail: 'The AI did not answer in time' }
  if (error instanceof Anthropic.APIConnectionError) return { reason: 'connection', detail: 'Could not reach the AI service' }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return { reason: 'no_credentials', detail: 'AI credentials are missing or invalid' }
  }
  if (error instanceof Anthropic.RateLimitError) return { reason: 'rate_limited', detail: 'The AI service is rate limiting requests' }
  if (error instanceof Anthropic.APIError) return { reason: 'api_error', detail: `AI service error${error.status ? ` (${error.status})` : ''}` }
  if (error instanceof Anthropic.AnthropicError) {
    // Includes CredentialsError, raised before any request when no credentials can be resolved.
    return { reason: 'no_credentials', detail: 'No AI credentials configured (set ANTHROPIC_API_KEY or run `ant auth login`)' }
  }
  return { reason: 'api_error', detail: error instanceof Error ? error.message : 'Unknown AI error' }
}

export type AiResult<T>
  = | { ok: true, value: T, status: AiStatus & { status: 'ok' } }
    | { ok: false, status: AiStatus & { status: 'fallback' } }

export type AiTaskContext = { client: Anthropic, model: string, notes: string[] }

export type AiRunner = {
  readonly mode: AiMode
  readonly model: string
  run<T>(task: string, fn: (ctx: AiTaskContext) => Promise<T>): Promise<AiResult<T>>
}

export type AiRunnerOptions = {
  mode: AiMode
  model: string
  getClient: () => Anthropic
  random?: () => number
  log?: (message: string) => void
}

/**
 * Runs one AI task and never throws: every failure becomes `{ ok: false, status }` so callers
 * can fall back to the deterministic result and tell the user why.
 */
export function createAiRunner(options: AiRunnerOptions): AiRunner {
  const { mode, model, getClient, random = Math.random, log = console.warn } = options
  return {
    mode,
    model,
    async run<T>(task: string, fn: (ctx: AiTaskContext) => Promise<T>): Promise<AiResult<T>> {
      if (mode === 'off') {
        return { ok: false, status: { status: 'fallback', reason: 'disabled', detail: 'AI is switched off (LLM_MODE=off)' } }
      }
      const notes: string[] = []
      try {
        if (mode === 'chaos' && random() < 0.6) {
          throw new ChaosError(CHAOS_REASONS[Math.floor(random() * CHAOS_REASONS.length)]!)
        }
        const value = await fn({ client: getClient(), model, notes })
        return { ok: true, value, status: { status: 'ok', model, notes } }
      }
      catch (error) {
        const failure = classifyAiError(error)
        log(`[ai] ${task} failed: ${failure.reason} - ${failure.detail}`)
        return { ok: false, status: { status: 'fallback', ...failure } }
      }
    },
  }
}
