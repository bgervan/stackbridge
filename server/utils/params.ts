import { getValidatedRouterParams, type H3Event } from 'h3'
import { z } from 'zod'

const PositiveInt = z.coerce.number().int().positive()

/** Reads a numeric route param such as `[userId]`, `[skillId]` or `[checkId]`, answering 400 when malformed. */
export async function getNumericParam(event: H3Event, name: 'userId' | 'skillId' | 'checkId'): Promise<number> {
  const params = await getValidatedRouterParams(event, z.object({ [name]: PositiveInt }).parse)
  return params[name] as number
}
