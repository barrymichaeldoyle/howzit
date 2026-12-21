import { useSyncExternalStore } from 'react'

/**
 * Photo messages on their way up. Convex's optimistic update can only run
 * once the photo has uploaded and the message is sent, so until then the
 * chat shows the photo from the phone, from here. Once sent, the message
 * keeps the phone's copy, so the photo does not blank while the uploaded
 * one downloads.
 */
export type Outgoing = {
  id: number
  text: string
  uri: string
  day: string
  // When it was sent, in milliseconds, for the time on the bubble.
  at: number
}

type State = {
  outgoing: readonly Outgoing[]
  // The phone's copy of each photo sent since the app opened, by message.
  local: ReadonlyMap<string, string>
}

let state: State = { outgoing: [], local: new Map() }
let nextId = 0
const listeners = new Set<() => void>()

function changed(next: State) {
  state = next
  for (const listener of listeners) {
    listener()
  }
}

/** Adds a photo message and gives back the id that settles it. */
export function addOutgoing(message: Omit<Outgoing, 'id'>): number {
  nextId += 1
  changed({
    ...state,
    outgoing: [...state.outgoing, { ...message, id: nextId }],
  })
  return nextId
}

/**
 * Takes a photo message off the list, and when it was sent, keeps its
 * photo for the message the server saved. One change, so the two never
 * show at once.
 */
export function settleOutgoing(id: number, messageId: string | null): void {
  const sent = state.outgoing.find((message) => message.id === id)
  const local = new Map(state.local)
  if (sent !== undefined && messageId !== null) {
    local.set(messageId, sent.uri)
  }
  changed({
    outgoing: state.outgoing.filter((message) => message.id !== id),
    local,
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOutgoing(): State {
  return useSyncExternalStore(subscribe, () => state)
}
