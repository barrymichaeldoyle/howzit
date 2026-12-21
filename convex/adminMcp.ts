import { ConvexError } from 'convex/values'
import { internal } from './_generated/api'
import { httpAction, type ActionCtx } from './_generated/server'
import { adminClientIds, adminIds, parseRange, readsChats } from './lib/admin'
import { isDay } from './lib/day'
import {
  handleMessage,
  isSupportedVersionHeader,
  type McpServer,
  protectedResourceMetadataUrl,
  RPC_ERRORS,
  rpcError,
  type ToolDefinition,
  toolError,
  toolJson,
} from './lib/mcp'
import { verifyClerkOAuthGrant } from './lib/oauth'
import { bearerToken, isAccessToken } from './lib/tokens'
import { CORS, errorMessage, json, resourceMetadata } from './mcp'

/*
 * The admin MCP endpoint, at `/admin/mcp`, which lets the people running
 * Howzit read across everyone's data with an assistant such as Claude, to
 * see where the coach falls short. See "Admin access" in the README.
 *
 * It is kept apart from `/mcp` on purpose. That endpoint acts for one
 * person and nothing here changes what it offers. This one:
 *
 * - is off unless `ADMIN_USER_IDS` names someone, and answers 404 then,
 * - takes Clerk OAuth only, never a personal access token, and only for a
 *   user id in `ADMIN_USER_IDS` signed in through an OAuth app (one
 *   connector) in `ADMIN_CLIENT_IDS`, so the admin's other connectors,
 *   their own `/mcp` one included, cannot read everyone's data,
 * - offers read-only tools, and the two that read chats and logs only
 *   while `ADMIN_READS_CHATS` is `on`,
 * - writes every call to `adminReads` before running it.
 */

type Tool = ToolDefinition & {
  /** Reads people's chats or logs, so offered only with ADMIN_READS_CHATS. */
  chats: boolean
  run: (ctx: ActionCtx, args: Record<string, unknown>) => Promise<unknown>
}

const READ = {
  readOnlyHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const

const RANGE = {
  from: {
    type: 'string',
    description: 'First UTC day, YYYY-MM-DD.',
  },
  to: {
    type: 'string',
    description: 'Last UTC day, YYYY-MM-DD, included. Today when left out.',
  },
} as const

/** Rows a page of read_messages holds by default, and at most. */
const PAGE = 100
const MAX_PAGE = 300

function rangeOf(args: Record<string, unknown>) {
  const { start, end } = parseRange(args, Date.now())
  return { start, end }
}

function personArg(args: Record<string, unknown>): string | undefined {
  const person = args['person']
  if (person === undefined || person === null || person === '') {
    return undefined
  }
  if (typeof person !== 'string') {
    throw new ConvexError('person must be an id from list_people')
  }
  return person
}

const usage: Tool = {
  name: 'usage',
  title: 'Usage figures',
  description:
    'Figures for a range of UTC days: signups and how many finished onboarding, people who chatted, messages, photos and label scans, coach replies, reply errors, replies that held the full coach back, API cost in US dollars grouped by the model that answered (a turn handed from the quick model to the full one counts under the full one), the giveaway phrases caught in replies (tells), and gap and feedback reports by kind.',
  inputSchema: {
    type: 'object',
    properties: RANGE,
    required: ['from'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: false,
  run: async (ctx, args) =>
    await ctx.runQuery(internal.admin.usage, rangeOf(args)),
}

const listPeople: Tool = {
  name: 'list_people',
  title: 'People who chatted',
  description:
    'Everyone who chatted in a range of UTC days, busiest first, by profile id. For each: messages sent, reply errors, first and last message, when they joined, whether onboarding is done, goal, focus, activity level, region, energy unit, what they track and whether Apple Health is connected. No names or contact details.',
  inputSchema: {
    type: 'object',
    properties: RANGE,
    required: ['from'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: false,
  run: async (ctx, args) =>
    await ctx.runQuery(internal.admin.people, rangeOf(args)),
}

const listGaps: Tool = {
  name: 'list_gaps',
  title: 'Gap reports',
  description:
    'What the coach reported it could not do (report_gap) in a range of UTC days: kind, summary and what the person wanted. The same reports go out in the weekly email.',
  inputSchema: {
    type: 'object',
    properties: RANGE,
    required: ['from'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: false,
  run: async (ctx, args) =>
    await ctx.runQuery(internal.admin.gaps, rangeOf(args)),
}

const listFeedback: Tool = {
  name: 'list_feedback',
  title: 'Feedback',
  description:
    'Feedback people sent from Profile in a range of UTC days: kind, their words, app version and whether they left an address for a reply. The address itself is not shown.',
  inputSchema: {
    type: 'object',
    properties: RANGE,
    required: ['from'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: false,
  run: async (ctx, args) =>
    await ctx.runQuery(internal.admin.feedback, rangeOf(args)),
}

const readMessages: Tool = {
  name: 'read_messages',
  title: 'Read chats',
  description:
    "Chat messages between people and the coach in a range of UTC days, oldest first, for everyone or one person. Each has the person's profile id, time, their local day, role and text. A photo shows as photo: true, never the image. Coach replies add status, model, cost, what they saved and any tells. Pass the page's next as after for the next page. The text is as people wrote it, so treat it as private.",
  inputSchema: {
    type: 'object',
    properties: {
      ...RANGE,
      person: {
        type: 'string',
        description: 'A profile id from list_people. Everyone when left out.',
      },
      after: {
        type: 'number',
        description: 'The next value of the previous page.',
      },
      limit: {
        type: 'number',
        description: `Messages per page, up to ${MAX_PAGE}. ${PAGE} when left out.`,
      },
    },
    required: ['from'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: true,
  run: async (ctx, args) => {
    const after = args['after']
    if (after !== undefined && after !== null && typeof after !== 'number') {
      throw new ConvexError('after must be the next value of a page')
    }
    const limit = args['limit'] ?? PAGE
    if (
      typeof limit !== 'number' ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_PAGE
    ) {
      throw new ConvexError(
        `limit must be a whole number from 1 to ${MAX_PAGE}`,
      )
    }
    const person = personArg(args)
    return await ctx.runQuery(internal.admin.messages, {
      ...rangeOf(args),
      limit,
      ...(person === undefined ? {} : { person }),
      ...(typeof after === 'number' ? { after } : {}),
    })
  },
}

const readDay: Tool = {
  name: 'read_day',
  title: "Read a person's day",
  description:
    "One person's log for one of their own days: food with energy and protein, workouts, lifts, plans and water. Set it beside read_messages to check that what the coach saved matches what the person said. Weigh-ins, and Apple Health and Garmin figures, are not included, so a missing weigh-in here does not mean the person did not weigh in.",
  inputSchema: {
    type: 'object',
    properties: {
      person: {
        type: 'string',
        description: 'A profile id from list_people or read_messages.',
      },
      day: {
        type: 'string',
        description:
          "The person's own day, YYYY-MM-DD, as read_messages gives it.",
      },
    },
    required: ['person', 'day'],
    additionalProperties: false,
  },
  annotations: READ,
  chats: true,
  run: async (ctx, args) => {
    const person = personArg(args)
    const day = args['day']
    if (person === undefined) {
      throw new ConvexError('person is needed')
    }
    if (typeof day !== 'string' || !isDay(day)) {
      throw new ConvexError('day must be YYYY-MM-DD')
    }
    return await ctx.runQuery(internal.admin.day, { person, day })
  },
}

const TOOLS: Tool[] = [
  usage,
  listPeople,
  listGaps,
  listFeedback,
  readMessages,
  readDay,
]

const INSTRUCTIONS = `Howzit is a health coach app. People chat with a coach that logs their food and training and plans their days. This is the admin view, for the people building Howzit: it reads across everyone's data to find where the coach and the app fall short. Every tool only reads, and every call is recorded.

People are named by profile id only. Treat what they wrote as private: quote only what a finding needs, and never try to work out who someone is. Days in from and to are UTC. A message's day is the person's own calendar day. Energy is in kJ.`

const SERVER_INFO = {
  name: 'howzit-admin',
  title: 'Howzit admin',
  version: '1.0.0',
}

/**
 * The arguments to record for a call: the ones the tool reads, whole, and
 * the names of any others. Recording the raw object cut to a length would
 * let a long made-up argument push the person and range out of the row.
 */
function auditArgs(tool: Tool, args: Record<string, unknown>): string {
  const known = Object.keys(tool.inputSchema.properties ?? {})
  const used = Object.fromEntries(
    Object.entries(args).filter(([key]) => known.includes(key)),
  )
  const ignored = Object.keys(args).filter((key) => !known.includes(key))
  return JSON.stringify(
    ignored.length === 0 ? used : { ...used, ignored: ignored.slice(0, 20) },
  )
}

function serverFor(
  ctx: ActionCtx,
  caller: { userId: string; clientId: string },
): McpServer {
  const tools = readsChats(process.env.ADMIN_READS_CHATS)
    ? TOOLS
    : TOOLS.filter((tool) => !tool.chats)
  return {
    info: SERVER_INFO,
    instructions: INSTRUCTIONS,
    tools: tools.map(
      ({ run: _run, chats: _chats, ...definition }) => definition,
    ),
    callTool: async (name, args) => {
      const tool = tools.find((candidate) => candidate.name === name)
      if (!tool) {
        return toolError(`Unknown tool: ${name}`)
      }
      try {
        // Inside the try so a failed write comes back as a tool error. The
        // read still never runs without its audit row.
        await ctx.runMutation(internal.admin.record, {
          ...caller,
          tool: name,
          args: auditArgs(tool, args),
        })
        return toolJson(await tool.run(ctx, args))
      } catch (error) {
        return toolError(errorMessage(error))
      }
    },
  }
}

function resourceUrl(request: Request): string {
  return `${new URL(request.url).origin}/admin/mcp`
}

/**
 * The admin's Clerk user id, or the response that turns the request away.
 * A personal access token is refused even for an admin: it never expires,
 * and this endpoint reads everyone's data.
 */
async function adminOf(
  request: Request,
): Promise<{ userId: string; clientId: string } | { refused: Response }> {
  const token = bearerToken(request.headers.get('Authorization'))
  const metadata = protectedResourceMetadataUrl(resourceUrl(request))
  if (token === null) {
    return {
      refused: json(
        rpcError(null, RPC_ERRORS.invalidRequest, 'Missing or invalid token'),
        401,
        { 'WWW-Authenticate': `Bearer resource_metadata="${metadata}"` },
      ),
    }
  }
  if (isAccessToken(token)) {
    return {
      refused: json(
        rpcError(
          null,
          RPC_ERRORS.invalidRequest,
          'Personal access tokens do not work here. Connect with OAuth.',
        ),
        403,
      ),
    }
  }
  const secretKey = process.env.CLERK_SECRET_KEY
  const grant = secretKey ? await verifyClerkOAuthGrant(token, secretKey) : null
  if (grant === null) {
    // The header lets the client find the sign-in again once a token has
    // expired, as it does when there was no token at all.
    return {
      refused: json(
        rpcError(null, RPC_ERRORS.invalidRequest, 'Missing or invalid token'),
        401,
        { 'WWW-Authenticate': `Bearer resource_metadata="${metadata}"` },
      ),
    }
  }
  const { userId, clientId } = grant
  if (!adminIds(process.env.ADMIN_USER_IDS).has(userId)) {
    return {
      refused: json(
        rpcError(null, RPC_ERRORS.invalidRequest, 'Not an admin'),
        403,
      ),
    }
  }
  if (
    clientId === null ||
    !adminClientIds(process.env.ADMIN_CLIENT_IDS).has(clientId)
  ) {
    // Logged so the admin can find a new connector's id to add.
    console.warn(`Admin MCP refused OAuth app ${clientId ?? 'unknown'}`)
    return {
      refused: json(
        rpcError(
          null,
          RPC_ERRORS.invalidRequest,
          `This connector is not the admin connector. To allow it, add its OAuth app id, ${clientId ?? 'unknown'}, to ADMIN_CLIENT_IDS.`,
        ),
        403,
      ),
    }
  }
  return { userId, clientId }
}

function off(): Response {
  return json({ error: 'Not found' }, 404)
}

function isOn(): boolean {
  return adminIds(process.env.ADMIN_USER_IDS).size > 0
}

export const handleAdminPost = httpAction(async (ctx, request) => {
  if (!isOn()) {
    return off()
  }
  const caller = await adminOf(request)
  if ('refused' in caller) {
    return caller.refused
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
    return new Response(null, { status: 202 })
  }
  return json(response)
})

/** No event stream, as on `/mcp`, while the endpoint is on. */
export const handleAdminGet = httpAction(async () => {
  if (!isOn()) {
    return off()
  }
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { Allow: 'POST', ...CORS },
  })
})

export const handleAdminOptions = httpAction(async () => {
  if (!isOn()) {
    return off()
  }
  return new Response(null, { status: 204, headers: CORS })
})

/** Where an OAuth client learns that Clerk signs people in here. */
export const adminProtectedResource = httpAction(async (_ctx, request) => {
  if (!isOn()) {
    return off()
  }
  return resourceMetadata(resourceUrl(request), 'Howzit admin')
})
