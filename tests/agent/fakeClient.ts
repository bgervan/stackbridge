import type Anthropic from '@anthropic-ai/sdk'

type FakeResponse = { stop_reason: string, parsed_output: unknown }

/** Minimal stand-in for the SDK client: `beta.messages.parse` returns or throws what the test says. */
export function fakeClient(respond: (params: Record<string, unknown>) => FakeResponse | Promise<FakeResponse>) {
  const calls: Record<string, unknown>[] = []
  const client = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          calls.push(params)
          return respond(params)
        },
      },
    },
  }
  return { client: client as unknown as Anthropic, calls }
}
