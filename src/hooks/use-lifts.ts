import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Every exercise logged, newest first. Undefined while loading. */
export function useLiftHistory() {
  return useQuery(api.lifts.history, {})
}
