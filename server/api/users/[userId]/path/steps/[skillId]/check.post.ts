/** Starts a skill check for a step: an AI quiz, or a self-check list when the AI is unavailable. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  return startSkillCheck(userId, skillId, useAi(event))
})
