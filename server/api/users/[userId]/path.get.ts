export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  return getLearningPath(userId)
})
