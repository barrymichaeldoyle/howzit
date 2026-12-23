import * as Updates from 'expo-updates'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/button'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useRelease } from '@/hooks/use-release'
import { useTheme } from '@/hooks/use-theme'
import { STORE_NAME } from '@/lib/store'

/** Downloads the newest JavaScript. False when there is none to get. */
async function fetchLatest(): Promise<boolean> {
  // After an update that failed to start, the app is back on the code it
  // shipped with. Fetching again would restart into the same failure, over
  // and over, so that phone is sent to the store.
  if (!Updates.isEnabled || Updates.isEmergencyLaunch) {
    return false
  }
  const check = await Updates.checkForUpdateAsync()
  if (!check.isAvailable) {
    return false
  }
  // Already downloaded in the background counts too: it is on the phone
  // and a restart runs it.
  await Updates.fetchUpdateAsync()
  return true
}

/**
 * Covers the app when it is too old for the backend. Old JavaScript is
 * replaced on the spot. An old store build is sent to the store, and so
 * is JavaScript with no update to fetch, since that build cannot run the
 * newer code.
 */
export function UpdateGate() {
  const theme = useTheme()
  const { needed, storeUrl } = useRelease()
  const [state, setState] = useState<'fetching' | 'failed' | 'none'>('fetching')

  // Runs whenever the gate is fetching: on first show, and again when
  // "Try again" puts it back to fetching after a failure.
  useEffect(() => {
    if (needed !== 'bundle' || state !== 'fetching') {
      return
    }
    let stale = false
    const fetchAndRestart = async () => {
      try {
        const found = await fetchLatest()
        if (stale) {
          return
        }
        if (found) {
          await Updates.reloadAsync()
        } else {
          setState('none')
        }
      } catch {
        if (!stale) {
          setState('failed')
        }
      }
    }
    void fetchAndRestart()
    return () => {
      stale = true
    }
  }, [needed, state])

  if (needed === 'none') {
    return null
  }
  const store = needed === 'store' || state === 'none'
  return (
    <View
      accessibilityViewIsModal
      style={[styles.cover, { backgroundColor: theme.background }]}
    >
      <SafeAreaView style={styles.content}>
        {store ? (
          <>
            <ThemedText type="title">Time to update</ThemedText>
            <ThemedText themeColor="textSecondary">
              {storeUrl === null
                ? `This version of Howzit no longer works. Update it from ${STORE_NAME}${Platform.OS === 'ios' ? ' or TestFlight' : ''}.`
                : 'This version of Howzit no longer works. Update to carry on.'}
            </ThemedText>
            {storeUrl !== null && (
              <Button
                label="Update Howzit"
                onPress={() => void Linking.openURL(storeUrl)}
              />
            )}
          </>
        ) : state === 'failed' ? (
          <>
            <ThemedText type="title">Update needed</ThemedText>
            <ThemedText themeColor="textSecondary">
              Howzit could not download the latest version. Check your
              connection and try again.
            </ThemedText>
            <Button label="Try again" onPress={() => setState('fetching')} />
          </>
        ) : (
          <>
            <ActivityIndicator color={theme.accent} />
            <ThemedText themeColor="textSecondary" style={styles.centred}>
              Getting the latest version
            </ThemedText>
          </>
        )}
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centred: { textAlign: 'center' },
})
