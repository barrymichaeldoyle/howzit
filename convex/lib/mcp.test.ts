import { describe, expect, test } from 'vitest'
import {
  handleMessage,
  isSupportedVersionHeader,
  type McpServer,
  negotiateVersion,
  PROTOCOL_VERSIONS,
  protectedResourceMetadataUrl,
  toolJson,
} from './mcp'

const calls: { name: string; args: Record<string, unknown> }[] = []

const SERVER: McpServer = {
  info: { name: 'howzit', title: 'Howzit', version: '1.0.0' },
  instructions: 'Plan dinner.',
  tools: [
    {
      name: 'list_recipes',
      title: 'List recipes',
      description: 'Every recipe.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
  ],
  callTool: async (name, args) => {
    calls.push({ name, args })
    return toolJson({ ok: true })
  },
}

function request(method: string, params?: unknown, id: unknown = 1) {
  return { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }
}

describe('handleMessage', () => {
  test('initialize echoes a version it speaks', async () => {
    const response = await handleMessage(
      request('initialize', { protocolVersion: '2025-06-18' }),
      SERVER,
    )
    expect(response).toMatchObject({
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'howzit' },
        instructions: 'Plan dinner.',
      },
    })
  })

  test('initialize offers its newest version for one it does not speak', async () => {
    const response = await handleMessage(
      request('initialize', { protocolVersion: '2099-01-01' }),
      SERVER,
    )
    expect(response).toMatchObject({
      result: { protocolVersion: PROTOCOL_VERSIONS[0] },
    })
  })

  test('a notification gets no response', async () => {
    const response = await handleMessage(
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      SERVER,
    )
    expect(response).toBeNull()
  })

  test('ping answers with an empty result', async () => {
    expect(
      await handleMessage(request('ping', undefined, 'a'), SERVER),
    ).toEqual({ jsonrpc: '2.0', id: 'a', result: {} })
  })

  test('tools/list returns the definitions', async () => {
    const response = await handleMessage(request('tools/list'), SERVER)
    expect(response).toMatchObject({
      result: { tools: [{ name: 'list_recipes' }] },
    })
  })

  test('tools/call passes the arguments through, defaulting to none', async () => {
    calls.length = 0
    await handleMessage(
      request('tools/call', { name: 'list_recipes', arguments: { a: 1 } }),
      SERVER,
    )
    await handleMessage(request('tools/call', { name: 'list_recipes' }), SERVER)
    expect(calls).toEqual([
      { name: 'list_recipes', args: { a: 1 } },
      { name: 'list_recipes', args: {} },
    ])
  })

  test('an unknown tool is an invalid params error, and is not called', async () => {
    calls.length = 0
    const response = await handleMessage(
      request('tools/call', { name: 'drop_tables' }),
      SERVER,
    )
    expect(response).toMatchObject({ error: { code: -32_602 } })
    expect(calls).toEqual([])
  })

  test('arguments that are not an object are refused', async () => {
    const response = await handleMessage(
      request('tools/call', { name: 'list_recipes', arguments: [1, 2] }),
      SERVER,
    )
    expect(response).toMatchObject({ error: { code: -32_602 } })
  })

  test('an unknown method is method not found', async () => {
    const response = await handleMessage(request('resources/list'), SERVER)
    expect(response).toMatchObject({ id: 1, error: { code: -32_601 } })
  })

  test('something that is not JSON-RPC is an invalid request', async () => {
    for (const message of [null, 'hi', { id: 1, method: 'ping' }, []]) {
      expect(await handleMessage(message, SERVER)).toMatchObject({
        id: null,
        error: { code: -32_600 },
      })
    }
  })

  test('an id that is neither a string nor a number is refused', async () => {
    const response = await handleMessage(
      request('ping', undefined, { nested: true }),
      SERVER,
    )
    expect(response).toMatchObject({ error: { code: -32_600 } })
  })
})

describe('versions', () => {
  test('negotiateVersion keeps a supported version', () => {
    for (const version of PROTOCOL_VERSIONS) {
      expect(negotiateVersion(version)).toBe(version)
    }
  })

  test('the version header is optional but must be known when present', () => {
    expect(isSupportedVersionHeader(null)).toBe(true)
    expect(isSupportedVersionHeader('2025-06-18')).toBe(true)
    expect(isSupportedVersionHeader('1999-01-01')).toBe(false)
  })
})

describe('protectedResourceMetadataUrl', () => {
  test('inserts the well-known prefix before the path', () => {
    expect(protectedResourceMetadataUrl('https://x.convex.site/mcp')).toBe(
      'https://x.convex.site/.well-known/oauth-protected-resource/mcp',
    )
  })

  test('a resource at the root has no path to add', () => {
    expect(protectedResourceMetadataUrl('https://x.convex.site/')).toBe(
      'https://x.convex.site/.well-known/oauth-protected-resource',
    )
  })
})
