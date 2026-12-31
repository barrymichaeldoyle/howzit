import { useAuth } from '@clerk/expo'
import { useConvexAuth } from 'convex/react'
import { Redirect } from 'expo-router'
import { NativeTabs } from 'expo-router/native-tabs'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { Celebration } from '@/components/celebration'
import { GlanceLink } from '@/components/glance-link'
import { needsAiAnswer } from '@/convex/lib/consent'
import { useHealthSync } from '@/hooks/use-health'
import { useEnsureProfile, useProfile } from '@/hooks/use-profile'
import { usePurchaseIdentity } from '@/hooks/use-purchases'
import {
  useNotificationTaps,
  usePushRegistration,
  useReminderSchedule,
} from '@/hooks/use-reminders'
import { useTheme } from '@/hooks/use-theme'
import { deviceRegion } from '@/lib/device-region'

export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false })
  // Convex validates the Clerk token a moment after Clerk reports signed in.
  // Queries sent before then would run unauthenticated.
  const { isAuthenticated } = useConvexAuth()
  const ensureProfile = useEnsureProfile()
  const profile = useProfile()
  const theme = useTheme()
  usePurchaseIdentity(profile?._id)
  useReminderSchedule()
  usePushRegistration()
  useNotificationTaps()
  useHealthSync(
    profile?.appleHealth === true,
    profile?.healthBackfilledAt !== undefined,
  )

  useEffect(() => {
    if (isAuthenticated) {
      // Minutes east of UTC, so an assistant's requests land on the
      // person's own day. The region lets the coach estimate local food.
      const region = deviceRegion()
      void ensureProfile({
        utcOffsetMinutes: -new Date().getTimezoneOffset(),
        ...(region === null ? {} : { region }),
        asksAiConsent: true,
      })
    }
  }, [isAuthenticated, ensureProfile])

  if (!isLoaded) {
    return null
  }
  if (!isSignedIn) {
    return <Redirect href="/sign-in" />
  }
  // `profile` is null for a moment on first sign-in, until `ensure` lands.
  if (!isAuthenticated || profile === undefined || profile === null) {
    return null
  }
  // Before onboarding, and once for accounts from before it was asked.
  if (needsAiAnswer(profile)) {
    return <Redirect href="/consent" />
  }
  if (profile.onboardedAt === undefined) {
    return <Redirect href="/onboarding" />
  }

  return (
    <View style={styles.fill}>
      <NativeTabs
        backgroundColor={theme.background}
        tintColor={theme.accent}
        labelStyle={{ selected: { color: theme.accent } }}
      >
        <NativeTabs.Trigger name="(today)">
          <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="sun.max.fill" md="today" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="coach">
          <NativeTabs.Trigger.Label>Coach</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="bubble.left.fill" md="chat" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="progress">
          <NativeTabs.Trigger.Label>Progress</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="chart.bar.fill" md="bar_chart" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.fill" md="person" />
        </NativeTabs.Trigger>
      </NativeTabs>
      <Celebration />
      <GlanceLink />
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
