import { useMutation } from 'convex/react'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { useFocusEffect, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { api } from '@/convex/_generated/api'
import { localDay, mondayOf } from '@/convex/lib/day'
import type { Reminders } from '@/convex/lib/person'
import { useWeights } from '@/hooks/use-day'
import { useGame } from '@/hooks/use-game'
import { usePlans } from '@/hooks/use-plans'
import { useProfile } from '@/hooks/use-profile'
import { useToday } from '@/hooks/use-today'
import {
  type NotificationTarget,
  planReminders,
  type ReminderInput,
} from '@/lib/reminders'

const CHANNEL = 'reminders'

export const DEFAULT_REMINDERS: Reminders = {
  log: true,
  logTime: '19:30',
  plan: true,
  weighIn: true,
}
export const NO_REMINDERS: Reminders = {
  log: false,
  logTime: '19:30',
  plan: false,
  weighIn: false,
}

// Whether the coach chat is on screen, kept by `useCoachOnScreen`.
let coachOnScreen = false

// Where a tap on each kind of notification lands. Every notification the
// app sends, local or pushed, carries one of these in `data.open`.
const ROUTES = {
  today: '/',
  coach: '/coach',
  progress: '/progress',
  profile: '/profile',
} as const satisfies Record<NotificationTarget, string>

function isTarget(value: unknown): value is NotificationTarget {
  return typeof value === 'string' && Object.hasOwn(ROUTES, value)
}

// A reminder that fires while the app is open still shows as a banner. A
// pushed coach message does not when the chat is already in front of them.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const { trigger, content } = notification.request
    const pushed =
      trigger !== null && 'type' in trigger && trigger.type === 'push'
    const hide = pushed && content.data?.['open'] === 'coach' && coachOnScreen
    return {
      shouldShowBanner: !hide,
      shouldShowList: !hide,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }
  },
})

/** Marks the coach chat as on screen while the calling screen is focused. */
export function useCoachOnScreen() {
  useFocusEffect(() => {
    coachOnScreen = true
    return () => {
      coachOnScreen = false
    }
  })
}

/** A tap on a notification opens the tab it is about. */
export function useNotificationTaps() {
  const router = useRouter()
  const response = Notifications.useLastNotificationResponse()
  const open = response?.notification.request.content.data?.['open']
  const id = response?.notification.request.identifier
  useEffect(() => {
    if (isTarget(open) && id !== undefined) {
      router.navigate(ROUTES[open])
      void Notifications.clearLastNotificationResponseAsync()
    }
  }, [open, id, router])
}

// Android files a notification under a fallback channel when the one it
// names does not exist yet, so every path that schedules calls this first.
async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    })
  }
}

/** Asks for permission to notify. Resolves to whether it was given. */
export async function allowNotifications(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) {
    return true
  }
  if (!current.canAskAgain) {
    return false
  }
  return (await Notifications.requestPermissionsAsync()).granted
}

/** Sends one notification a few seconds from now, to show they arrive. */
export async function sendTestReminder(): Promise<boolean> {
  if (!(await allowNotifications())) {
    return false
  }
  await ensureChannel()
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Reminders are working',
      body: 'This is how a nudge from Howzit looks.',
      // Back to the settings it was sent from.
      data: { open: 'profile' satisfies NotificationTarget },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: CHANNEL,
    },
  })
  return true
}

export function useSetReminders() {
  return useMutation(api.profiles.setReminders)
}

export function useSetReplyPreview() {
  return useMutation(api.profiles.setReplyPreview)
}

let rebuilding: Promise<void> = Promise.resolve()

// What the queue was last built from, so it can be built again when the
// phone starts allowing exact times.
let latest: Omit<ReminderInput, 'now'> | null = null

function rebuild() {
  // One rebuild at a time. Two overlapping ones would both cancel and
  // then both schedule, leaving every reminder on the phone twice.
  rebuilding = rebuilding
    .then(async () => {
      if (latest !== null) {
        await reschedule(planReminders({ ...latest, now: new Date() }))
      }
      return undefined
    })
    .catch(() => {
      // A phone that refuses to schedule is not worth an error screen.
    })
}

async function reschedule(queue: ReturnType<typeof planReminders>) {
  if (!(await Notifications.getPermissionsAsync()).granted) {
    return
  }
  await ensureChannel()
  await Notifications.cancelAllScheduledNotificationsAsync()
  await Promise.all(
    queue.map((reminder) =>
      Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body: reminder.body,
          data: { open: reminder.open },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.at,
          channelId: CHANNEL,
        },
      }),
    ),
  )
}

/**
 * Keeps the phone's queue of local notifications in step with the log, the
 * plan and the person's settings. The queue is rebuilt whenever any of them
 * changes, so a nudge is never sent for something already done. These are
 * scheduled on the phone. Nothing is pushed from a server.
 */
export function useReminderSchedule() {
  const today = useToday()
  const profile = useProfile()
  const game = useGame(today)
  const plans = usePlans(today, 7)
  const weights = useWeights()

  const settings = profile?.reminders
  const ready =
    settings !== undefined &&
    game !== undefined &&
    game !== null &&
    plans !== undefined &&
    weights !== undefined
  // The inputs as one string, so the effect runs when any of them changes
  // and not on every render.
  const inputs = ready
    ? JSON.stringify({
        today,
        reminders: settings,
        loggedToday: game.today.logged,
        loggedThisWeek: game.week.some(
          (item) => item.day >= mondayOf(today) && item.wins.logged,
        ),
        plans: plans.map(({ day, plans: items }) => ({
          day,
          titles: items.filter((item) => !item.done).map((item) => item.title),
        })),
        lastWeighIn: weights.at(-1)?.day ?? null,
      })
    : null

  useEffect(() => {
    if (inputs === null) {
      return
    }
    latest = JSON.parse(inputs)
    rebuild()
  }, [inputs])
}

/**
 * Whether Android is holding reminders to a rough time, and a way to ask
 * for exact ones. Without the permission a reminder, or the end of a rest
 * in gym mode, can come up to an hour late. It is always false on iOS, and in a build that cannot ask.
 */
export function useLateReminders(): {
  late: boolean
  allowExact: () => Promise<void>
} {
  const [late, setLate] = useState(false)

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return
    }
    const check = () => {
      Notifications.getExactAlarmPermissionsAsync()
        .then(({ granted, canAskAgain }) => setLate(!granted && canAskAgain))
        .catch(() => {
          // A phone that cannot say is left as it is.
        })
    }
    check()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        check()
      }
    })
    return () => subscription.remove()
  }, [])

  const allowExact = async () => {
    const { granted } = await Notifications.requestExactAlarmPermissionsAsync()
    setLate(!granted)
    if (granted) {
      rebuild()
    }
  }

  return { late, allowExact }
}

/** This phone's push token, or null when it cannot have one right now. */
async function pushToken(): Promise<string | null> {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) {
      return null
    }
    const projectId: unknown = Constants.expoConfig?.extra?.['eas']?.projectId
    if (typeof projectId !== 'string') {
      return null
    }
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data
  } catch {
    // A simulator without push, or a build without push credentials. The
    // reminders scheduled on the phone still work.
    return null
  }
}

/**
 * Tells the server this phone can be pushed to, each time the app opens.
 * The server uses it to say the coach has replied, and to nudge someone
 * who has been away for a week, after the reminders scheduled on the phone
 * have run out.
 */
export function usePushRegistration() {
  const profile = useProfile()
  const register = useMutation(api.push.register)
  // Coach replies need the token too, so any signed-in person with
  // notifications allowed is registered. Nudges still check their settings.
  const allowed = profile !== undefined && profile !== null

  useEffect(() => {
    if (!allowed) {
      return
    }
    // Registers now, then again the first time the app comes back on a new
    // day, the way `useToday` moves on. The server reads `seenAt` to tell
    // who has been away, and the offset can change with daylight saving.
    let registeredFor: string | null = null
    const registerToday = () => {
      const day = localDay(new Date())
      if (day === registeredFor) {
        return
      }
      void (async () => {
        const token = await pushToken()
        // With no token yet, the next return to the app tries again, as
        // right after they allow notifications.
        if (token !== null) {
          registeredFor = day
          await register({
            token,
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
            replies: true,
          }).catch(() => {
            // Not worth an error screen. The next open tries again.
          })
        }
      })()
    }
    registerToday()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        registerToday()
      }
    })
    return () => subscription.remove()
  }, [allowed, register])
}

/** Call before signing out, so this phone stops getting their pushes. */
export function useForgetPhone() {
  const unregister = useMutation(api.push.unregister)
  return async () => {
    const token = await pushToken()
    if (token !== null) {
      await unregister({ token }).catch(() => {})
    }
  }
}
