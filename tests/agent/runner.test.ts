import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { AiOutputError, classifyAiError, createAiRunner, resolveAiMode } from '../../server/agent/runner'
import { fakeClient } from './fakeClient'

const quiet = { log: () => {} }

describe('classifyAiError', () => {
  it.each([
    [new Anthropic.APIConnectionTimeoutError(), 'timeout'],
    [new Anthropic.APIConnectionError({ message: 'down' }), 'connection'],
    [new Anthropic.RateLimitError(429, {}, 'slow down', new Headers()), 'rate_limited'],
    [new Anthropic.AuthenticationError(401, {}, 'bad key', new Headers()), 'no_credentials'],
    [new Anthropic.InternalServerError(500, {}, 'boom', new Headers()), 'api_error'],
    [new AiOutputError('refusal', 'declined'), 'refusal'],
    [new Error('anything else'), 'api_error'],
  ])('maps %o to %s', (error, reason) => {
    expect(classifyAiError(error).reason).toBe(reason)
  })
})

describe('createAiRunner', () => {
  it('returns the value and model when the task succeeds', async () => {
    const { client } = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output: {} }))
    const runner = createAiRunner({ mode: 'live', model: 'test-model', getClient: () => client, ...quiet })
    const result = await runner.run('task', async ({ notes }) => {
      notes.push('a note')
      return 42
    })
    expect(result).toEqual({ ok: true, value: 42, status: { status: 'ok', model: 'test-model', notes: ['a note'] } })
  })

  it('never throws: failures become a fallback status', async () => {
    const getClient = () => {
      throw new Anthropic.AnthropicError('no creds')
    }
    const runner = createAiRunner({ mode: 'live', model: 'm', getClient, ...quiet })
    const result = await runner.run('task', async () => 1)
    expect(result).toMatchObject({ ok: false, status: { status: 'fallback', reason: 'no_credentials' } })
  })

  it('does not call the model when switched off', async () => {
    const getClient = vi.fn()
    const runner = createAiRunner({ mode: 'off', model: 'm', getClient, ...quiet })
    const result = await runner.run('task', async () => 1)
    expect(result).toMatchObject({ ok: false, status: { reason: 'disabled' } })
    expect(getClient).not.toHaveBeenCalled()
  })

  it('injects failures in chaos mode', async () => {
    const { client } = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output: {} }))
    const failing = createAiRunner({ mode: 'chaos', model: 'm', getClient: () => client, random: () => 0, ...quiet })
    const passing = createAiRunner({ mode: 'chaos', model: 'm', getClient: () => client, random: () => 0.99, ...quiet })
    expect(await failing.run('task', async () => 1)).toMatchObject({ ok: false, status: { reason: 'timeout' } })
    expect(await passing.run('task', async () => 1)).toMatchObject({ ok: true, value: 1 })
  })
})

describe('resolveAiMode', () => {
  it('lets the demo switch lower the mode but never raise it', () => {
    expect(resolveAiMode('live', 'off')).toBe('off')
    expect(resolveAiMode('live', 'chaos')).toBe('chaos')
    expect(resolveAiMode('live', undefined)).toBe('live')
    expect(resolveAiMode('off', 'live')).toBe('off')
    expect(resolveAiMode('off', 'chaos')).toBe('off')
    expect(resolveAiMode('chaos', 'live')).toBe('chaos')
  })
})
