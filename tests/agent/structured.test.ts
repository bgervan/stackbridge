import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { parseStructured } from '../../server/agent/structured'
import { fakeClient } from './fakeClient'

const schema = z.object({ answer: z.string() })
const request = { model: 'm', system: 'sys', prompt: 'p', schema }

describe('parseStructured', () => {
  it('returns parsed output and sends schema, effort and server-side fallbacks', async () => {
    const { client, calls } = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output: { answer: 'yes' } }))
    await expect(parseStructured(client, { ...request, effort: 'low' })).resolves.toEqual({ answer: 'yes' })
    expect(calls[0]).toMatchObject({ fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'], output_config: { effort: 'low' } })
  })

  it.each([
    ['refusal', { answer: 'x' }, 'refusal'],
    ['max_tokens', null, 'truncated'],
    ['end_turn', null, 'invalid_output'],
  ])('turns stop_reason %s into %s errors', async (stop_reason, parsed_output, reason) => {
    const { client } = fakeClient(() => ({ stop_reason, parsed_output }))
    await expect(parseStructured(client, request)).rejects.toMatchObject({ name: 'AiOutputError', reason })
  })
})
