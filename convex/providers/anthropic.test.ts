import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FULL_MODEL } from '../lib/coach'
import type { ChatRequest } from '../lib/llm'
import { anthropicChat } from './anthropic'

const { finalMessage } = vi.hoisted(() => ({
  finalMessage: vi.fn<() => Promise<unknown>>(),
}))

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    beta = {
      messages: { stream: () => ({ on: () => undefined, finalMessage }) },
    }
  },
  APIError: class extends Error {},
}))

const request: ChatRequest = {
  model: FULL_MODEL,
  system: ['Coach'],
  tools: [],
  turns: [{ role: 'user', parts: [{ type: 'text', text: 'Two eggs' }] }],
  toolsAllowed: true,
  fallback: true,
}

function response(stopReason: string, text: string) {
  return {
    model: FULL_MODEL,
    stop_reason: stopReason,
    content: [{ type: 'text', text }],
    usage: { input_tokens: 10, output_tokens: 5 },
  }
}

describe('anthropicChat', () => {
  beforeEach(() => {
    finalMessage.mockReset()
    vi.stubEnv('ANTHROPIC_API_KEY', 'test')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  it('asks again after a failed tool schema and counts both', async () => {
    finalMessage
      .mockResolvedValueOnce(response('schema_enforcement_failed', 'Logged.'))
      .mockResolvedValueOnce(response('end_turn', 'About 600 kJ.'))
    const reply = await anthropicChat(request)
    expect(reply.text).toBe('About 600 kJ.')
    expect(reply.usage).toMatchObject({ inputTokens: 20, outputTokens: 10 })
  })

  it('fails instead of passing on a reply that saved nothing', async () => {
    finalMessage.mockResolvedValue(
      response('schema_enforcement_failed', 'Logged.'),
    )
    await expect(anthropicChat(request)).rejects.toThrow('twice')
    expect(finalMessage).toHaveBeenCalledTimes(2)
  })
})
