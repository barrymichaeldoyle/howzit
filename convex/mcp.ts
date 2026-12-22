import { ConvexError } from 'convex/values'
import { httpAction, type ActionCtx } from './_generated/server'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { contextText, runTool } from './coach'
import { TOOLS as COACH_TOOLS } from './lib/coach'
import { ASSISTANT_TOOLS, assistantNote, forAssistant } from './lib/assistant'
import type { Assistant } from './lib/cards'
import {
  handleMessage,
  isRecord,
  isSupportedVersionHeader,
  type JsonSchema,
  type McpServer,
  protectedResourceMetadataUrl,
  RPC_ERRORS,
  rpcError,
  type ToolDefinition,
  type ToolResult,
  toolError,
} from './lib/mcp'
import {
  bearerToken,
  hashAccessToken,
  isAccessToken,
  UNNAMED,
} from './lib/tokens'
import { verifyClerkOAuthToken } from './lib/oauth'

/*
 * The MCP endpoint, which lets an AI assistant such as Claude or Grok read
 * and change one person's log and plan. See "AI assistants" in the README.
 *
 * The write tools are the coach's own, run through the same code with the
 * same checks, so an assistant can do what the coach can and nothing more.
 * Account details, subscriptions and deletion are not reachable from here.
 */

type Run = (
  ctx: ActionCtx,
  profileId: Id<'profiles'>,
  args: unknown,
  assistant: Assistant,
) => Promise<string>
type Tool = ToolDefinition & { run: Run }

/** How long tell_coach waits for the coach before leaving it to the app. */
const REPLY_WAIT_MS = 90_000
const REPLY_POLL_MS = 1_000

const READ = { readOnlyHint: true, openWorldHint: false } as const

async function clockOf(ctx: ActionCtx, profileId: Id<'profiles'>) {
  return await ctx.runQuery(internal.assistant.clock, {
    profileId,
    now: Date.now(),
  })
}

const getContext: Tool = {
  name: 'get_context',
  title: 'Get today',
  description:
    "Everything Howzit's coach knows right now: today's local date and time, the person's details and targets, what they have eaten and done today and yesterday, the week so far, their plan for the days ahead, routines, events, recent lifts, the equipment at their gyms and saved memories. Every id the other tools ask for comes from here. Energy is in kJ. Call this first, and again after a change if you need fresh totals.",
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: READ,
  run: async (ctx, profileId) => {
    const { day, localTime } = await clockOf(ctx, profileId)
    const state = await ctx.runQuery(internal.coachData.context, {
      profileId,
      day,
      now: Date.now(),
    })
    if (state === null) {
      throw new ConvexError('This account no longer exists.')
    }
    return contextText(state, day, localTime)
  },
}

const tellCoach: Tool = {
  name: 'tell_coach',
  title: 'Tell the coach',
  description:
    "Send a message to Howzit's own coach, as if the person typed it in the app, and return its reply. The coach logs and plans with its own estimates and knows the person's history, so this suits \"log my usual breakfast\" or a question about their progress. It shows in the app's chat and counts towards the person's daily message limit. For exact figures you already have, call the logging tools directly instead.",
  inputSchema: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        description: 'What to say, in the first person, as the person would.',
      },
    },
    required: ['message'],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false,
  },
  run: async (ctx, profileId, args) => {
    const message = isRecord(args) ? args['message'] : undefined
    if (typeof message !== 'string' || message.trim() === '') {
      throw new ConvexError('message must be some text')
    }
    const { day, localTime } = await clockOf(ctx, profileId)
    const replyId = await ctx.runMutation(internal.assistant.send, {
      profileId,
      text: message,
      day,
      localTime,
    })
    if (replyId === null) {
      return 'Sent. The coach is still answering an earlier message, so its reply to this one will appear in the Howzit app.'
    }
    const deadline = Date.now() + REPLY_WAIT_MS
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, REPLY_POLL_MS))
      const reply = await ctx.runQuery(internal.assistant.replyText, {
        replyId,
      })
      if (reply !== null) {
        if (reply.status !== 'done') {
          throw new ConvexError(reply.text)
        }
        return reply.text
      }
    }
    return 'Sent. The coach is taking a while, so its reply will appear in the Howzit app.'
  },
}

const ANNOTATIONS = {
  write: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  delete: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  outside: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
} as const

const coachTools: Tool[] = COACH_TOOLS.flatMap((tool) => {
  if (!(tool.name in ASSISTANT_TOOLS)) {
    return []
  }
  const label = ASSISTANT_TOOLS[tool.name as keyof typeof ASSISTANT_TOOLS]
  const inputSchema = JSON.parse(
    forAssistant(JSON.stringify(tool.input_schema)),
  ) as JsonSchema & { type: 'object' }
  return [
    {
      name: tool.name,
      title: label.title,
      description: forAssistant(tool.description ?? label.title),
      inputSchema,
      annotations: ANNOTATIONS[label.kind],
      run: async (ctx, profileId, args, assistant) => {
        const { day } = await clockOf(ctx, profileId)
        const scope = { profileId, day, assistant }
        const result = await runTool(ctx, scope, tool.name, args)
        const note = assistantNote(tool.name, result)
        if (note !== null) {
          // The change is already saved. An error here would tell the
          // assistant it was not, and it would do it again.
          await ctx
            .runMutation(internal.assistant.note, {
              profileId,
              assistant,
              note,
            })
            .catch((error: unknown) => {
              console.error(error)
            })
        }
        return result
      },
    },
  ]
})

const TOOLS: Tool[] = [getContext, tellCoach, ...coachTools]

const INSTRUCTIONS = `Howzit is a health coach app: a food and training log with energy and protein targets, a plan of meals and workouts for the days ahead, and a coach the person chats with.

Start with get_context. It gives today's local date and every id the other tools need. Never make up an id. Dates are YYYY-MM-DD in the person's own calendar. Food and workouts can be logged up to today. Plans are for today or later.

Estimate energy and protein for food yourself and say they are estimates, or use tell_coach to let Howzit's coach work them out. Everything you save shows in the app straight away. Confirm before deleting anything.`

const SERVER_INFO = { name: 'howzit', title: 'Howzit', version: '1.0.0' }

function text(value: string): ToolResult {
  return { content: [{ type: 'text', text: value }] }
}

function serverFor(
  ctx: ActionCtx,
  { profileId, assistant }: Caller,
): McpServer {
  return {
    info: SERVER_INFO,
    instructions: INSTRUCTIONS,
    tools: TOOLS.map(({ run: _run, ...definition }) => definition),
    callTool: async (name, args) => {
      const tool = TOOLS.find((candidate) => candidate.name === name)
      if (!tool) {
        return toolError(`Unknown tool: ${name}`)
      }
      try {
        return text(await tool.run(ctx, profileId, args, assistant))
      } catch (error) {
        return toolError(errorMessage(error))
      }
    },
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    return typeof error.data === 'string'
      ? error.data
      : JSON.stringify(error.data)
  }
  return error instanceof Error ? error.message : String(error)
}

/** Who a request acts for, and which assistant sent it. */
type Caller = { profileId: Id<'profiles'>; assistant: Assistant }

/**
 * The person and assistant behind a request, or null. A Howzit personal access token
 * is looked up by its hash. Anything else is offered to Clerk as an OAuth
 * access token.
 */
async function authenticate(
  ctx: ActionCtx,
  request: Request,
): Promise<Caller | null> {
  const token = bearerToken(request.headers.get('Authorization'))
  if (!token) {
    return null
  }
  if (isAccessToken(token)) {
    const found = await ctx.runMutation(internal.accessTokens.authenticate, {
      hash: await hashAccessToken(token),
    })
    return found === null
      ? null
      : {
          profileId: found.profileId,
          assistant: found.name === UNNAMED ? {} : { name: found.name },
        }
  }
  const secretKey = process.env.CLERK_SECRET_KEY
  if (!secretKey) {
    return null
  }
  const userId = await verifyClerkOAuthToken(token, secretKey)
  if (userId === null) {
    return null
  }
  const profileId = await ctx.runQuery(internal.assistant.profileOfUser, {
    userId,
  })
  return profileId === null ? null : { profileId, assistant: {} }
}

/*
 * Browser-based clients, such as the MCP Inspector, need CORS. Credentials
 * travel in the Authorization header rather than in cookies, so allowing
 * any origin gives a page nothing it did not already hold.
 */
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Authorization, Content-Type, MCP-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
}

export function json(body: unknown, status = 200, headers = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS, ...headers },
  })
}

function resourceUrl(request: Request): string {
  return `${new URL(request.url).origin}/mcp`
}

export const handlePost = httpAction(async (ctx, request) => {
  const caller = await authenticate(ctx, request)
  if (caller === null) {
    // The pointer to the discovery document is what starts an OAuth
    // client's sign-in. A client holding a token just sees the 401.
    const metadata = protectedResourceMetadataUrl(resourceUrl(request))
    return json(
      rpcError(null, RPC_ERRORS.invalidRequest, 'Missing or invalid token'),
      401,
      { 'WWW-Authenticate': `Bearer resource_metadata="${metadata}"` },
    )
  }

  if (!isSupportedVersionHeader(request.headers.get('MCP-Protocol-Version'))) {
    return json(
      rpcError(null, RPC_ERRORS.invalidRequest, 'Unsupported protocol version'),
      400,
    )
  }

  let message: unknown
  try {
    message = await request.json()
  } catch {
    return json(rpcError(null, RPC_ERRORS.parse, 'Invalid JSON'), 400)
  }
  if (Array.isArray(message)) {
    return json(
      rpcError(null, RPC_ERRORS.invalidRequest, 'Batches are not supported'),
      400,
    )
  }

  const response = await handleMessage(message, serverFor(ctx, caller))
  if (response === null) {
    return new Response(null, { status: 202, headers: CORS })
  }
  return json(response)
})

/** No server-sent event stream: every answer comes back on its POST. */
export const handleGet = httpAction(async () => {
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { Allow: 'POST', ...CORS },
  })
})

export const handleOptions = httpAction(async () => {
  return new Response(null, { status: 204, headers: CORS })
})

/**
 * RFC 9728 protected resource metadata. It tells an OAuth client that Clerk
 * is the authorisation server for `/mcp`.
 */
export const protectedResource = httpAction(async (_ctx, request) => {
  return resourceMetadata(resourceUrl(request), 'Howzit')
})

/** The RFC 9728 document for an MCP endpoint that signs in with Clerk. */
export function resourceMetadata(resource: string, name: string): Response {
  const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN
  return json({
    resource,
    resource_name: name,
    authorization_servers: issuer ? [issuer] : [],
    bearer_methods_supported: ['header'],
    // offline_access asks Clerk for a refresh token. Without it the
    // assistant drops the connection when the access token expires and
    // the person has to connect again.
    scopes_supported: ['profile', 'email', 'offline_access'],
  })
}

/**
 * Clients written against the March 2025 spec look for the authorisation
 * server's metadata on the resource's own origin. Passing Clerk's through
 * keeps them working.
 */
export const authorizationServer = httpAction(async () => {
  const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN
  if (!issuer) {
    return json({ error: 'OAuth is not configured' }, 404)
  }
  const response = await fetch(
    `${issuer}/.well-known/oauth-authorization-server`,
  )
  if (!response.ok) {
    return json({ error: 'Authorisation server unavailable' }, 502)
  }
  const body: unknown = await response.json()
  return json(isRecord(body) ? body : {})
})
