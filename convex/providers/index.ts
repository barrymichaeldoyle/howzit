import { providerOf, type ChatReply, type ChatRequest } from '../lib/llm'
import { anthropicChat, anthropicError, checkAnthropic } from './anthropic'

// One adapter per provider. A new one turns a `ChatRequest` into that
// provider's request, streams it, and gives back a `ChatReply`, with the
// tokens in `Usage` and a price in `lib/cost.ts`. Then add its prefix to
// `providerOf` and a case to each switch here.

function provider(model: string) {
  const found = providerOf(model)
  if (found === null) {
    throw new Error(`No provider serves the model ${model}`)
  }
  return found
}

/** Sends one request to whichever provider serves the model. */
export async function chat(request: ChatRequest): Promise<ChatReply> {
  switch (provider(request.model)) {
    case 'anthropic':
      return await anthropicChat(request)
  }
}

/** Throws when a model is unknown or its provider has no key set. */
export function checkModel(model: string): void {
  switch (provider(model)) {
    case 'anthropic':
      checkAnthropic()
      return
  }
}

/** A provider's API error as one line for the log, or null for any other. */
export function apiErrorText(error: unknown): string | null {
  return anthropicError(error)
}
