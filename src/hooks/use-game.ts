import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Days logged, level, wins and badges. `undefined` while loading. */
export function useGame(today: string) {
  return useQuery(api.game.summary, { today })
}
