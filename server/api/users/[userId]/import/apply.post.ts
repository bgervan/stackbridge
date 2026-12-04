/** Saves the imported skills the user kept and re-plans once. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const input = await readValidatedBody(event, ImportInput.parse)
  return applyImport(userId, input)
})
