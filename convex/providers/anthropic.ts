import Anthropic, { APIError } from '@anthropic-ai/sdk'
import { addUsage, anthropicUsage } from '../lib/cost'
import type { ChatReply, ChatRequest, Part, ToolCall, Turn } from '../lib/llm'

type MessageParam = Anthropic.Beta.BetaMessageParam
type BlockParam = Anthropic.Beta.BetaContentBlockParam

// The breakpoint on the last system block caches the tools and the prompt
// together. They are the same for every person, so one person's message
// warms the cache for the next person's. It is kept for an hour, not five
// minutes: with messages minutes apart, a five-minute cache had nearly
// always expired, and rewriting the prompt was most of what a full-coach
// reply cost.
const SHARED_CACHE = { type: 'ephemeral', ttl: '1h' } as const

function client(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (apiKey === undefined) {
    throw new Error('ANTHROPIC_API_KEY is not set on this deployment')
  }
  return new Anthropic({ apiKey })
}

/** Throws now, before any work, when no request could be sent. */
export function checkAnthropic(): void {
  client()
}

function block(part: Part): BlockParam {
  switch (part.type) {
    case 'text':
      return part
    case 'image':
      return 'url' in part
        ? { type: 'image', source: { type: 'url', url: part.url } }
        : {
            type: 'image',
            source: {
              type: 'base64',
              media_type: part.mediaType,
              data: part.base64,
            },
          }
    case 'tool_result':
      return {
        type: 'tool_result',
        tool_use_id: part.callId,
        content: part.content,
        ...(part.isError ? { is_error: true } : {}),
      }
  }
}

function message(turn: Turn): MessageParam {
  if (turn.role === 'user') {
    return { role: 'user', content: turn.parts.map(block) }
  }
  if (turn.native?.provider === 'anthropic') {
    // Set below from this provider's own response, so the shape holds.
    return {
      role: 'assistant',
      content: turn.native.content as Anthropic.Beta.BetaContentBlock[],
    }
  }
  if (turn.calls.length === 0) {
    return { role: 'assistant', content: turn.text }
  }
  return {
    role: 'assistant',
    content: [
      ...(turn.text === '' ? [] : [{ type: 'text' as const, text: turn.text }]),
      ...turn.calls.map((call) => ({
        type: 'tool_use' as const,
        id: call.id,
        name: call.name,
        input: call.input,
      })),
    ],
  }
}

// From Sonnet 5.6, a strict tool call that cannot be made to fit its schema
// ends the response here, with the call missing or cut short.
const SCHEMA_FAILED = 'schema_enforcement_failed'

/**
 * Sends one request. A response that failed its schema is thrown away and
 * asked for once more. Its words may say something was saved when the call
 * that would have saved it never arrived, so a second failure is an error.
 */
export async function anthropicChat(request: ChatRequest): Promise<ChatReply> {
  const first = await send(request)
  if (first.reason !== SCHEMA_FAILED) {
    return first
  }
  console.warn(`${first.model} failed a tool schema, asking again`)
  const second = await send(request)
  if (second.reason === SCHEMA_FAILED) {
    throw new Error(`${second.model} failed a tool schema twice`)
  }
  // Both responses are billed.
  addUsage(second.usage, first.usage)
  return second
}

async function send(request: ChatRequest): Promise<ChatReply> {
  const last = request.system.length - 1
  const stream = client().beta.messages.stream({
    model: request.model,
    max_tokens: 16000,
    // If a safety classifier declines the request, the API retries it on
    // another model inside the same call.
    ...(request.fallback
      ? {
          betas: ['server-side-fallback-2026-07-01' as const],
          fallbacks: 'default' as const,
        }
      : {}),
    output_config: { effort: request.effort ?? 'low' },
    // Thinking is billed the same whether shown or not. The summary lets
    // the wait show what the coach is working out.
    thinking: { type: 'adaptive', display: 'summarized' },
    cache_control: { type: 'ephemeral' },
    system: request.system.map((text, index) =>
      index === last
        ? { type: 'text' as const, text, cache_control: SHARED_CACHE }
        : { type: 'text' as const, text },
    ),
    tools: request.tools,
    ...(request.toolsAllowed ? {} : { tool_choice: { type: 'none' as const } }),
    messages: request.turns.map(message),
  })
  const { onText, onToolStart, onThinking } = request
  if (onThinking !== undefined) {
    stream.on('thinking', (_delta, snapshot) => {
      onThinking(snapshot)
    })
  }
  if (onToolStart !== undefined) {
    stream.on('streamEvent', (event) => {
      if (
        event.type === 'content_block_start' &&
        event.content_block.type === 'tool_use'
      ) {
        onToolStart(event.content_block.name)
      }
    })
  }
  if (onText !== undefined) {
    stream.on('text', (_delta, snapshot) => {
      onText(snapshot)
    })
  }
  const response = await stream.finalMessage()
  const text = response.content
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('\n')
    .trim()
  const calls: ToolCall[] = response.content.flatMap((part) =>
    part.type === 'tool_use'
      ? [{ id: part.id, name: part.name, input: part.input }]
      : [],
  )
  return {
    model: response.model,
    stop:
      response.stop_reason === 'refusal'
        ? 'refused'
        : response.stop_reason === 'tool_use'
          ? 'tools'
          : 'done',
    reason: response.stop_reason ?? 'none',
    text,
    calls,
    turn: {
      role: 'assistant',
      text,
      calls,
      native: { provider: 'anthropic', content: response.content },
    },
    usage: anthropicUsage(response.usage),
  }
}

export function anthropicError(error: unknown): string | null {
  return error instanceof APIError
    ? `Claude API error ${error.status}: ${error.message}`
    : null
}
