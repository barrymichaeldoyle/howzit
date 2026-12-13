import { UserProfileView } from '@clerk/expo/native-components'
import { Stack, useRouter } from 'expo-router'
import { StyleSheet } from 'react-native'

/**
 * Sign-in and security, drawn by Clerk's own native screen: email, password,
 * connected accounts, two-step verification and signed-in devices. It brings
 * its own header and back button, so the route's are hidden.
 */
export default function AccountScreen() {
  const router = useRouter()
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <UserProfileView
        style={styles.fill}
        isDismissible={false}
        onHostBack={() => router.back()}
      />
    </>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
