import { useMutation, useQuery } from 'convex/react'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { api } from '@/convex/_generated/api'
import { localDay, shiftDay } from '@/convex/lib/day'
import { BACKFILL_DAYS, watchSource } from '@/convex/lib/healthImport'
import { useGarminStatus } from '@/hooks/use-garmin'
import { useProfile } from '@/hooks/use-profile'
import {
  askForHealth,
  healthAvailable,
  readHealthDay,
  readHealthWeights,
  readHealthWorkouts,
} from '@/lib/health'

// The server refuses a larger batch. The newest sessions matter most.
const MAX_WORKOUTS = 150

type HealthDay = Awaited<ReturnType<typeof readHealthDay>>

/** Everything Apple Health holds for the last `count` days, today included. */
async function readBatch(today: string, count: number) {
  const from = shiftDay(today, 1 - count)
  // One day at a time, oldest first. A backfill is four weeks of days, each
  // several HealthKit queries, and reading them all at once would put every
  // query in flight together. A failed day also stops the rest unread.
  const days = await Array.from({ length: count }, (_, index) =>
    shiftDay(from, index),
  ).reduce<Promise<HealthDay[]>>(
    async (read, day) => [...(await read), await readHealthDay(day)],
    Promise.resolve([]),
  )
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

/**
 * Whether the person's watch records their workouts, through Apple Health
 * or Garmin. Gym mode then keeps only the sets, and the watch's own
 * workout brings the time and energy. False while loading.
 */
export function useWatchRecords(): boolean {
  const profile = useProfile()
  const garmin = useGarminStatus()
  return (
    watchSource({
      appleHealth: profile?.appleHealth,
      garminActivities: garmin?.connected === true && garmin.sharesActivities,
    }) !== null
  )
}
