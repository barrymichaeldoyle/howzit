import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'

export function useRemoveEntry() {
  return useMutation(api.log.removeEntry)
}

export function useEditWorkout() {
  return useMutation(api.log.editWorkout)
}

export function useRemoveWorkout() {
  return useMutation(api.log.removeWorkout)
}

export function useRemoveLift() {
  return useMutation(api.log.removeLift)
}

export function useLogWeight() {
  return useMutation(api.log.logWeight)
}

export function useEditEntry() {
  return useMutation(api.log.editEntry)
}
