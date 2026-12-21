import { useCalendars } from 'expo-localization'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { localDay } from '@/convex/lib/day'
import type { Clock } from '@/lib/chat-time'

/**
 * Today as `YYYY-MM-DD` in the device's timezone. Re-reads the clock when the
 * app returns to the foreground, so a session left open overnight moves on to
 * the new day. It does not tick over at midnight while the app stays open.
 */
export function useToday(): string {
  const [day, setDay] = useState(() => localDay(new Date()))

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setDay(localDay(new Date()))
      }
    })
    return () => subscription.remove()
  }, [])

  return day
}

/**
 * The hour on the device's clock, 0 to 23. Re-read when the app returns to
 * the foreground, like `useToday`, and once a minute while it stays open.
 */
export function useHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours())

  useEffect(() => {
    const read = () => setHour(new Date().getHours())
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        read()
      }
    })
    const timer = setInterval(read, 60_000)
    return () => {
      subscription.remove()
      clearInterval(timer)
    }
  }, [])

  return hour
}

/**
 * Today, whether the phone shows a 24-hour clock, and its time zone. A
 * change to either setting in the phone's Settings gives a new clock.
 * Unlike `useToday`, today moves on at midnight with the app open, so a
 * message sent just after it is headed Today.
 */
export function useClock(): Clock {
  const [today, setToday] = useState(() => localDay(new Date()))
  const [calendar] = useCalendars()

  useEffect(() => {
    const read = () => setToday(localDay(new Date()))
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        read()
      }
    })
    const timer = setInterval(read, 60_000)
    return () => {
      subscription.remove()
      clearInterval(timer)
    }
  }, [])

  return {
    today,
    // Unknown only on the web, which the app does not build for.
    hour24: calendar.uses24hourClock ?? true,
    zone: calendar.timeZone,
  }
}
