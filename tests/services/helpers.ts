import { createAiRunner, type AiRunner } from '../../server/agent/runner'
import { skillGraph } from '../../server/utils/catalog'
import { createUser, upsertSkill } from '../../server/utils/profiles'
import { fakeClient } from '../agent/fakeClient'

/** An AI runner that is switched off: every task takes the deterministic fallback. */
export const aiOff: AiRunner = createAiRunner({
  mode: 'off',
  model: 'test-model',
  getClient: () => {
    throw new Error('AI is off')
  },
})

/** A live AI runner whose structured-output calls answer with `respond(params)`. */
export function aiAnswering(respond: (params: Record<string, unknown>) => unknown) {
  const fake = fakeClient(params => ({ stop_reason: 'end_turn', parsed_output: respond(params) }))
  return { ...fake, ai: createAiRunner({ mode: 'live', model: 'test-model', getClient: () => fake.client, log: () => {} }) }
}

/** The id of a skill by its exact name in the graph. */
export function skillId(name: string): number {
  const skill = skillGraph.search(name, 20).find(s => s.name === name)
  if (!skill) throw new Error(`No skill named ${name}`)
  return skill.id
}

/** A PHP developer who knows some JavaScript and no Node.js, like the demo's Jordan. */
export async function phpDeveloper(hoursPerWeek = 6) {
  const user = await createUser({ name: 'Test learner', headline: 'PHP developer', yearsExperience: 7, hoursPerWeek })
  await upsertSkill(user.id, { skillId: skillId('PHP'), level: 5, years: 7 })
  await upsertSkill(user.id, { skillId: skillId('JavaScript'), level: 2, years: 3 })
  return user
}
