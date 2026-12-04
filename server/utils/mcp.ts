import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { AiRunner } from '../agent/runner'
import { learnerTools, toolErrorMessage } from '../agent/tools'
import { skillGraph } from './catalog'
import { learnerActions } from './coach'
import { requireUser } from './profiles'

/**
 * An MCP server for one learner, exposing the coach's tools. Lets Claude Code (or any MCP client)
 * read and change the plan with the same rules as the UI. Tool errors are returned as tool results,
 * so a refused action (e.g. a blocked step) is something the client agent can react to.
 */
export async function createLearnerMcpServer(userId: number, ai: AiRunner): Promise<McpServer> {
  const user = await requireUser(userId)
  const server = new McpServer(
    { name: 'stackbridge', version: '1.0.0' },
    { instructions: `Learning plan of ${user.name}. Call get_status first; use skill ids from get_status or search_skills.` },
  )
  for (const spec of learnerTools(learnerActions(userId, ai), skillGraph)) {
    server.registerTool(spec.name, {
      description: spec.description,
      inputSchema: spec.inputSchema,
      annotations: { readOnlyHint: spec.readOnly, openWorldHint: false },
    }, async (args) => {
      try {
        const result = await spec.run(args)
        return { content: [{ type: 'text', text: JSON.stringify(result ?? { ok: true }, null, 2) }] }
      }
      catch (error) {
        return { isError: true, content: [{ type: 'text', text: toolErrorMessage(error) }] }
      }
    })
  }
  return server
}
