import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Packaged foods saved from nutrition labels. `undefined` while loading. */
export function useFoods() {
  return useQuery(api.foods.list)
}

export function useRemoveFood() {
  return useMutation(api.foods.remove)
}
