import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** What the coach remembers about the user. `undefined` while loading. */
export function useMemories() {
  return useQuery(api.memories.list)
}

export function useRemoveMemory() {
  return useMutation(api.memories.remove)
}
