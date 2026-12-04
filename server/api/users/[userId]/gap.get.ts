export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  await requireUser(userId)
  return getGapReport(userId)
})
