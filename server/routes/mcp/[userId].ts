import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'

/**
 * MCP endpoint for one learner (Streamable HTTP, stateless: a fresh server per request).
 *   claude mcp add --transport http stackbridge http://localhost:3000/mcp/1
 * Local use only: like the rest of the app, it has no authentication.
 */
export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    setResponseHeader(event, 'allow', 'POST')
    throw createError({ statusCode: 405, message: 'This MCP endpoint is stateless: use POST' })
  }
  const userId = await getNumericParam(event, 'userId')
  const server = await createLearnerMcpServer(userId, useAi(event))
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  event.node.res.on('close', () => {
    void transport.close()
    void server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(event.node.req, event.node.res, await readBody(event))
})
