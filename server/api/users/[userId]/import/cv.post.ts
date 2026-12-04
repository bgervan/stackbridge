/** Reads pasted CV text into suggested skills (AI, or keyword match as fallback). Saves nothing. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const { text } = await readValidatedBody(event, CvInput.parse)
  return previewCvImport(userId, text, useAi(event))
})
