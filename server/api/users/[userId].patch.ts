export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, UserInput.partial().parse)
  return updateUser(userId, input)
})
