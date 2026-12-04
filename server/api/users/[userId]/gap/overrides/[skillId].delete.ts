/** Undoes a manual add/remove so the skill follows the goal again. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  await clearGapOverride(userId, skillId)
  await replanLearningPath(userId, `Reset ${describeSkill(skillId).name} in gap analysis`)
  return getGapReport(userId)
})
