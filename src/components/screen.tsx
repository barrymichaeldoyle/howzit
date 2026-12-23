import { HeaderHeightContext } from 'expo-router/react-navigation'
import { type ComponentRef, type ReactNode, type RefObject, use } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Fade } from '@/components/fade'
import { Spacing } from '@/constants/theme'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import { useTheme } from '@/hooks/use-theme'

type ScreenProps = {
  children: ReactNode
  // Stays put under the scrolling content and rides up with the keyboard.
  footer?: ReactNode
  // For a screen that needs to scroll itself, say back to the top.
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>
  // Set when the tab's own stack draws a header above the screen. The
  // scroll view then makes room for it and scrolls underneath it.
  titled?: boolean
}

export function Screen({
  children,
  footer,
  scrollRef,
  titled = false,
}: ScreenProps) {
  const theme = useTheme()
  const keyboardVisible = useKeyboardVisible()
  const docked = footer !== undefined
  const android = Platform.OS === 'android'
  // Android's header is solid and sits above this view, so the keyboard's
  // overlap is measured from below it. On iOS the page runs under it.
  const headerHeight = use(HeaderHeightContext) ?? 0
  // Android's tab bar takes its own room, so an inset would double it.
  const insetBottom = !(docked && keyboardVisible) && !(android && titled)
  return (
    <SafeAreaView
      // Native tabs draw over the screen. The bottom safe area includes the
      // tab bar, so this keeps content clear of it. The keyboard covers the
      // bar, so a docked footer only needs that room while it is down.
      edges={[
        ...(titled ? [] : (['top'] as const)),
        ...(insetBottom ? (['bottom'] as const) : []),
      ]}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        style={styles.safeArea}
        // Android draws edge to edge, so the window no longer shrinks for
        // the keyboard, and the inset the scroll view asks for is iOS only.
        enabled={docked || android}
        behavior="padding"
        keyboardVerticalOffset={android && titled ? headerHeight : 0}
      >
        <View style={styles.safeArea}>
          <ScrollView
            {...(scrollRef === undefined ? {} : { ref: scrollRef })}
            contentContainerStyle={[styles.content, titled && styles.titled]}
            contentInsetAdjustmentBehavior={titled ? 'automatic' : 'never'}
            // The top of a page under a header is above zero, and a
            // scroll back to it is otherwise held at zero.
            scrollToOverflowEnabled={titled}
            // Keeps a focused field, like the weigh-in box, above the
            // keyboard. A docked footer does that job itself.
            automaticallyAdjustKeyboardInsets={!docked}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            {children}
          </ScrollView>
          {!titled && <Fade color={theme.background} edge="top" />}
        </View>
        {footer}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  // In line with the system's large title, which sits 16 points in.
  titled: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
})
