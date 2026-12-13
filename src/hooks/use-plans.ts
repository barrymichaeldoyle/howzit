import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** What is planned for `count` days from `from`, one item per day. */
export function usePlans(from: string, count: number) {
  return useQuery(api.plans.range, { from, count })
}

export function useCompletePlan() {
  return useMutation(api.plans.complete)
}

export function useRemovePlan() {
  return useMutation(api.plans.remove)
}
