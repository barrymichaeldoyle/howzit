import { Stack } from 'expo-router'
import type { ReactNode } from 'react'
import { Platform } from 'react-native'
import { useTheme } from '@/hooks/use-theme'

/**
 * The navigation stack inside one tab. It gives the tab the system's own
 * header: a large title that shrinks into the bar as the page scrolls,
 * with the page blurring away underneath it.
 */
export function TabStack({ title, large = true, children }: TabStackProps) {
  const theme = useTheme()
  // Android has no blur and does not inset the page under a clear bar, so
  // the page would show through the title.
  const clear = large && Platform.OS === 'ios'
  return (
    <Stack
      screenOptions={{
        title,
        headerLargeTitle: large,
        // A plain bar for a pinned screen. Its list is upside down, so
        // the system cannot tell which edge to blur.
        headerTransparent: clear,
        headerStyle: clear ? {} : { backgroundColor: theme.background },
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerTintColor: theme.accent,
        headerTitleStyle: { color: theme.text },
        headerLargeTitleStyle: { color: theme.text },
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      {children}
    </Stack>
  )
}

type TabStackProps = {
  title: string
  // A screen that pins its content to the bottom, like a chat, has no
  // room for a title that grows.
  large?: boolean
  // `Stack.Screen` entries for screens that are not plain pages.
  children?: ReactNode
}
