import { ClerkProvider, useAuth } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { ConvexReactClient } from 'convex/react'
import { ConvexProviderWithClerk } from 'convex/react-clerk'
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  type NativeStackNavigationOptions,
} from 'expo-router'
import { Platform, StatusBar, useColorScheme } from 'react-native'
import { UpdateGate } from '@/components/update-gate'
import { startCrashReports, withCrashReports } from '@/lib/sentry'

startCrashReports()

function requireEnv(name: string, value: string | undefined): string {
  if (value === undefined || value === '') {
    throw new Error(`${name} is not set. Copy .env.example to .env.local.`)
  }
  return value
}

// Metro inlines EXPO_PUBLIC_ values only when they are read by their full
// name, so these cannot be looked up dynamically.
const clerkKey = requireEnv(
  'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
)
const convex = new ConvexReactClient(
  requireEnv('EXPO_PUBLIC_CONVEX_URL', process.env.EXPO_PUBLIC_CONVEX_URL),
  { unsavedChangesWarning: false },
)

// `tokenCache` is undefined on web. Under `exactOptionalPropertyTypes` the
// prop has to be absent in that case, not explicitly undefined.
const cache = tokenCache === undefined ? {} : { tokenCache }

// A planned session and an exercise open over whatever is underneath,
// so closing one goes straight back to where the person was.
const SHEET: NativeStackNavigationOptions = {
  presentation: 'formSheet',
  sheetAllowedDetents: [1],
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
}

function RootLayout() {
  const scheme = useColorScheme()
  // iOS follows the theme by itself. Android draws white icons unless told,
  // which vanish on the light background.
  const statusIcons = scheme === 'dark' ? 'light-content' : 'dark-content'
  return (
    <ClerkProvider publishableKey={clerkKey} {...cache}>
      {/* The provider takes the hook itself and calls it internally. */}
      {/* oxlint-disable-next-line react-hooks/hooks */}
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
          {Platform.OS === 'android' && <StatusBar barStyle={statusIcons} />}
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="plus" options={{ presentation: 'modal' }} />
            <Stack.Screen name="sources" options={{ presentation: 'modal' }} />
            <Stack.Screen name="session" options={SHEET} />
            <Stack.Screen name="exercise" options={SHEET} />
            <Stack.Screen name="entry" options={SHEET} />
            <Stack.Screen name="workout" options={SHEET} />
            <Stack.Screen
              name="gym"
              // A swipe down mid-set would lose the session, so only the
              // close button leaves.
              options={{
                presentation: 'fullScreenModal',
                gestureEnabled: false,
              }}
            />
          </Stack>
          <UpdateGate />
        </ThemeProvider>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  )
}

// Reports a render error that reaches the root, then lets it carry on to
// the error screen.
export default withCrashReports(RootLayout)
