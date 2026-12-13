import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Everything logged on one `YYYY-MM-DD` day. `undefined` while loading. */
export function useDay(day: string) {
  return useQuery(api.days.get, { day })
}

/** Totals for the `count` days ending on `last`, oldest first. */
export function useTotals(last: string, count: number) {
  return useQuery(api.days.totals, { last, count })
}

/** Recent weigh-ins, oldest first. */
export function useWeights() {
  return useQuery(api.days.weights)
}
