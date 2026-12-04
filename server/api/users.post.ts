export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, UserInput.parse)
  setResponseStatus(event, 201)
  return createUser(input)
})
