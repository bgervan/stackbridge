/** Marks a step done (409 if blocked), raises the skill level and returns what comes next. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const skillId = await getNumericParam(event, 'skillId')
  return completeLearningStep(userId, skillId)
})
