import { useSyncExternalStore } from 'react'

/**
 * Photo messages on their way up. Convex's optimistic update can only run
 * once the photo has uploaded and the message is sent, so until then the
 * chat shows the photo from the phone, from here.
 */
export type Outgoing = { id: number; text: string; uri: string; day: string }

let outgoing: readonly Outgoing[] = []
let nextId = 0
const listeners = new Set<() => void>()

function changed(next: readonly Outgoing[]) {
  outgoing = next
  for (const listener of listeners) {
    listener()
  }
}

/** Adds a photo message and gives back the id that removes it. */
export function addOutgoing(message: Omit<Outgoing, 'id'>): number {
  nextId += 1
  changed([...outgoing, { ...message, id: nextId }])
  return nextId
}

export function removeOutgoing(id: number): void {
  changed(outgoing.filter((message) => message.id !== id))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOutgoing(): readonly Outgoing[] {
  return useSyncExternalStore(subscribe, () => outgoing)
}
