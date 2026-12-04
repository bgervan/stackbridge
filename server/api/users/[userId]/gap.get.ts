export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  await requireUser(userId)
  const report = await getGapReport(userId)
  if (!report) throw createError({ statusCode: 404, message: 'No goal yet: set a goal to get a gap analysis' })
  return report
})
