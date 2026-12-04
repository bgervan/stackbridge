import { CheckAnswers } from '#shared/ai'

/** Grades a skill check; a pass completes the step and returns the updated path. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const checkId = await getNumericParam(event, 'checkId')
  const body = await readValidatedBody(event, CheckAnswers.parse)
  return submitSkillCheck(userId, checkId, body, useAi(event))
})
