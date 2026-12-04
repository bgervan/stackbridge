/** Calendar dates for the open steps at the user's hours per week, starting today. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const { schedule } = await getPathSchedule(userId)
  return schedule
})
