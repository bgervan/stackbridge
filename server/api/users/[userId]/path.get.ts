export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const path = await getLearningPath(userId)
  if (!path) throw createError({ statusCode: 404, message: 'No goal yet: set a goal to get a learning path' })
  return path
})
