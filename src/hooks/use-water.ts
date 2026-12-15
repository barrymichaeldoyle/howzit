import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'

export function useAddWater() {
  return useMutation(api.water.add)
}

export function useRemoveLastWater() {
  return useMutation(api.water.removeLast)
}
