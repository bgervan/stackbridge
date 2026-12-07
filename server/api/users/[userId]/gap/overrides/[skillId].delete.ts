/** Undoes a manual add/remove so the skill follows the goal again. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  await resetGapSkill(userId, skillId)
  return getGapReport(userId)
})
