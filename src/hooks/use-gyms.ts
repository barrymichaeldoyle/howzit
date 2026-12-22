import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** The person's gyms and which one they train at now. Undefined while loading. */
export function useGyms() {
  return useQuery(api.gyms.list, {})
}

/** The gym they train at now, or null when none is chosen. */
export function useCurrentGym() {
  const list = useGyms()
  return list?.gyms.find((gym) => gym._id === list.currentId) ?? null
}

export function useSaveGym() {
  return useMutation(api.gyms.save)
}

export function useSetCurrentGym() {
  return useMutation(api.gyms.setCurrent)
}

export function useRemoveGym() {
  return useMutation(api.gyms.remove)
}
