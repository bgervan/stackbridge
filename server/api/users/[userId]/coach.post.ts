/** One chat turn with the AI coach. The client keeps the history; the coach may change the plan through tools. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  await requireUser(userId)
  const { messages } = await readValidatedBody(event, CoachRequest.parse)
  return askCoach(userId, messages, useAi(event))
})
