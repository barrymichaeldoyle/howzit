import type { Usage } from './cost'

// The coach talks to models in these shapes, never in one provider's SDK
// types. `chat` in `convex/providers/` turns them into a provider's request
// and its response back, so a model from another provider can answer
// without a change to the coach or the evals.

export type Provider = 'anthropic'

/** The provider that serves a model, read from its id. */
export function providerOf(model: string): Provider | null {
  return model.startsWith('claude-') ? 'anthropic' : null
}

/** A tool as JSON Schema, the form every provider takes in some shape. */
export type ToolSpec = {
  name: string
  description: string
  // The model's arguments are held to the schema. Every property is then
  // required, so none are optional.
  strict?: boolean
  input_schema: {
    type: 'object'
    properties: Record<string, unknown>
    required: string[]
    additionalProperties: false
  }
}

export type ImageType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'

export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: ImageType; base64: string }
  | { type: 'image'; url: string }
  | { type: 'tool_result'; callId: string; content: string; isError: boolean }

export type ToolCall = { id: string; name: string; input: unknown }

export type Turn =
  | { role: 'user'; parts: Part[] }
  | {
      role: 'assistant'
      text: string
      calls: ToolCall[]
      // The response exactly as its provider sent it, to be sent back
      // unchanged. Claude's thinking blocks are only valid that way. Left
      // out for an earlier reply rebuilt from the database.
      native?: { provider: Provider; content: unknown }
    }

export type ChatRequest = {
  model: string
  // The same for everyone, so a provider can cache it once for all.
  system: string[]
  tools: ToolSpec[]
  turns: Turn[]
  // False when the model may only answer in words.
  toolsAllowed: boolean
  // Lets a declined request be retried on another model, where the
  // provider offers that.
  fallback: boolean
  // The words of the current block so far, as they stream.
  onText?: (snapshot: string) => void
  // A tool name, as soon as the model starts writing the call.
  onToolStart?: (name: string) => void
  // How hard the model works at it, where the provider has the setting.
  effort?: 'low' | 'medium'
  // A readable summary of the model's thinking so far, where the provider
  // offers one.
  onThinking?: (snapshot: string) => void
}

export type ChatReply = {
  // The model that answered, which a fallback can change.
  model: string
  stop: 'done' | 'tools' | 'refused'
  // The provider's own stop reason, for error messages.
  reason: string
  text: string
  calls: ToolCall[]
  // The reply as a turn, to add to the conversation before tool results.
  turn: Turn
  usage: Usage
}
