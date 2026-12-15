/**
 * The Model Context Protocol, as much of it as Howzit needs: a stateless
 * server over Streamable HTTP that offers tools. No sessions, no server-sent
 * events, no resources or prompts. Every request is one JSON-RPC message in
 * and, unless it was a notification, one JSON response out.
 *
 * Nothing here touches Convex, so the protocol can be tested on its own.
 * `convex/mcp.ts` supplies the tools and does the authentication.
 */

/** Newest first. The first one is what a client asking for another gets. */
export const PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const

export type JsonSchema = {
  type?: string
  description?: string
  properties?: Record<string, JsonSchema>
  required?: string[]
  items?: JsonSchema
  enum?: readonly string[]
  additionalProperties?: boolean
  anyOf?: JsonSchema[]
}

export type ToolDefinition = {
  name: string
  title: string
  description: string
  inputSchema: JsonSchema & { type: 'object' }
  annotations: {
    readOnlyHint: boolean
    destructiveHint?: boolean
    idempotentHint?: boolean
    /** True only for a tool that reaches outside Howzit, such as Garmin. */
    openWorldHint: boolean
  }
}

export type ToolResult = {
  content: { type: 'text'; text: string }[]
  isError?: boolean
}

export type McpServer = {
  info: { name: string; title: string; version: string }
  instructions: string
  tools: readonly ToolDefinition[]
  /** Only ever called with the name of one of `tools`. */
  callTool: (name: string, args: Record<string, unknown>) => Promise<ToolResult>
}

type JsonRpcId = string | number | null

export type JsonRpcResponse =
  | { jsonrpc: '2.0'; id: JsonRpcId; result: unknown }
  | {
      jsonrpc: '2.0'
      id: JsonRpcId
      error: { code: number; message: string }
    }

export const RPC_ERRORS = {
  parse: -32_700,
  invalidRequest: -32_600,
  methodNotFound: -32_601,
  invalidParams: -32_602,
  internal: -32_603,
} as const

export function rpcError(
  id: JsonRpcId,
  code: number,
  message: string,
): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

/** The version to answer `initialize` with, per the spec's negotiation. */
export function negotiateVersion(requested: unknown): string {
  return (
    PROTOCOL_VERSIONS.find((version) => version === requested) ??
    PROTOCOL_VERSIONS[0]
  )
}

/**
 * Whether a request's `MCP-Protocol-Version` header names something this
 * server speaks. A missing header is allowed: the spec says to assume the
 * oldest version then, and the tool calls are the same in all of them.
 */
export function isSupportedVersionHeader(header: string | null): boolean {
  return (
    header === null || PROTOCOL_VERSIONS.some((version) => version === header)
  )
}

/**
 * Answer one JSON-RPC message. Returns null for a notification, which gets
 * no response body at all.
 */
export async function handleMessage(
  message: unknown,
  server: McpServer,
): Promise<JsonRpcResponse | null> {
  if (!isRecord(message) || message['jsonrpc'] !== '2.0') {
    return rpcError(null, RPC_ERRORS.invalidRequest, 'Expected JSON-RPC 2.0')
  }
  const { method, params } = message
  if (typeof method !== 'string') {
    return rpcError(null, RPC_ERRORS.invalidRequest, 'Missing method')
  }
  if (!('id' in message)) {
    // `notifications/initialized` and friends. Nothing to say back.
    return null
  }
  const id = message['id']
  if (typeof id !== 'string' && typeof id !== 'number') {
    return rpcError(null, RPC_ERRORS.invalidRequest, 'Invalid id')
  }
  const result = (value: unknown): JsonRpcResponse => ({
    jsonrpc: '2.0',
    id,
    result: value,
  })

  switch (method) {
    case 'initialize': {
      const requested = isRecord(params) ? params['protocolVersion'] : null
      return result({
        protocolVersion: negotiateVersion(requested),
        capabilities: { tools: { listChanged: false } },
        serverInfo: server.info,
        instructions: server.instructions,
      })
    }
    case 'ping':
      return result({})
    case 'tools/list':
      return result({ tools: server.tools })
    case 'tools/call': {
      if (!isRecord(params) || typeof params['name'] !== 'string') {
        return rpcError(id, RPC_ERRORS.invalidParams, 'Missing tool name')
      }
      const name = params['name']
      if (!server.tools.some((tool) => tool.name === name)) {
        return rpcError(id, RPC_ERRORS.invalidParams, `Unknown tool: ${name}`)
      }
      const args = params['arguments'] ?? {}
      if (!isRecord(args)) {
        return rpcError(
          id,
          RPC_ERRORS.invalidParams,
          'Tool arguments must be an object',
        )
      }
      return result(await server.callTool(name, args))
    }
    default:
      return rpcError(
        id,
        RPC_ERRORS.methodNotFound,
        `Method not found: ${method}`,
      )
  }
}

/** A successful tool result, as pretty JSON a model can read. */
export function toolJson(value: unknown): ToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(value ?? null, null, 2) }],
  }
}

/**
 * A failed tool call. This goes back as a result rather than a JSON-RPC
 * error so the model sees the message and can correct itself.
 */
export function toolError(message: string): ToolResult {
  return { content: [{ type: 'text', text: message }], isError: true }
}

/**
 * Where the OAuth discovery document for a resource lives, per RFC 9728:
 * the well-known prefix goes between the origin and the path.
 */
export function protectedResourceMetadataUrl(resource: string): string {
  const url = new URL(resource)
  const path = url.pathname === '/' ? '' : url.pathname
  return `${url.origin}/.well-known/oauth-protected-resource${path}`
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
