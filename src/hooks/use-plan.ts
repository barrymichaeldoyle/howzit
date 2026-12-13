import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** The signed-in person's plan. `undefined` while loading. */
export function usePlan() {
  return useQuery(api.access.status)
}
