export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  return replanLearningPath(userId, 'Re-planned on request')
})
