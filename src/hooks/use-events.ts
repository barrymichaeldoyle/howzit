import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Events from `today` on, soonest first. `undefined` while loading. */
export function useEvents(today: string) {
  return useQuery(api.events.upcoming, { today })
}

export function useRemoveEvent() {
  return useMutation(api.events.remove)
}
