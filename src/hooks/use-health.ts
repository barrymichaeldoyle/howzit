import { useMutation, useQuery } from 'convex/react'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { api } from '@/convex/_generated/api'
import { localDay, shiftDay } from '@/convex/lib/day'
import { BACKFILL_DAYS } from '@/convex/lib/healthImport'
import {
  askForHealth,
  healthAvailable,
  readHealthDay,
  readHealthWeights,
  readHealthWorkouts,
} from '@/lib/health'

// The server refuses a larger batch. The newest sessions matter most.
const MAX_WORKOUTS = 150

/** Everything Apple Health holds for the last `count` days, today included. */
async function readBatch(today: string, count: number) {
  const from = shiftDay(today, 1 - count)
  const days = []
  for (let back = count - 1; back >= 0; back -= 1) {
    days.push(await readHealthDay(shiftDay(today, -back)))
  }
  return {
    days,
    workouts: (await readHealthWorkouts(from)).slice(-MAX_WORKOUTS),
    weights: await readHealthWeights(from),
  }
}

/** Asks Apple for access, then marks Apple Health as shared with the coach. */
export function useConnectHealth() {
  const connect = useMutation(api.health.connect)
  return async () => {
    await askForHealth()
    await connect()
  }
}

/** Whether Today should offer to connect. `undefined` while loading. */
export function useHealthPrompt(today: string) {
  return useQuery(api.health.prompt, { today })
}

export function useDismissHealthPrompt() {
  return useMutation(api.health.dismissPrompt)
}

/** Stops sharing and deletes what was stored. */
export function useDisconnectHealth() {
  return useMutation(api.health.disconnect)
}

/**
 * While Apple Health is connected, sends today's and yesterday's figures,
 * workouts and weigh-ins when the app opens and each time it comes back to
 * the foreground. The first run after connecting sends four weeks instead.
 */
export function useHealthSync(connected: boolean, backfilled: boolean) {
  const sync = useMutation(api.health.sync)
  const backfill = useMutation(api.health.backfill)
  useEffect(() => {
    if (!connected || !healthAvailable()) {
      return
    }
    const run = async () => {
      try {
        // A no-op once asked. Needed again on a new phone, where a query
        // without it would crash.
        await askForHealth()
        const today = localDay(new Date())
        if (backfilled) {
          await sync(await readBatch(today, 2))
        } else {
          await backfill(await readBatch(today, BACKFILL_DAYS))
        }
      } catch {
        // The coach works without these figures. The next foreground
        // tries again.
      }
    }
    void run()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void run()
      }
    })
    return () => subscription.remove()
  }, [connected, backfilled, sync, backfill])
}
