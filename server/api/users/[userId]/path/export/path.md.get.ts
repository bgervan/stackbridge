/** The whole path as Markdown, with dates for open steps and the AI notes when present. */
export default defineEventHandler(async (event) => {
  const userId = await getNumericParam(event, 'userId')
  const body = await exportPathMarkdown(userId)
  setResponseHeaders(event, {
    'content-type': 'text/markdown; charset=utf-8',
    'content-disposition': 'attachment; filename="learning-path.md"',
  })
  return body
})
