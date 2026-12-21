import { useRouter } from 'expo-router'
import { Keyboard, Pressable, StyleSheet } from 'react-native'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { useTheme } from '@/hooks/use-theme'

/**
 * A header button from the chat to Today, shown while the keyboard is up.
 * The keyboard covers the tab bar, so without it the way out of the chat
 * was to put the keyboard away first and then tap the tab.
 */
export function BackToToday() {
  const theme = useTheme()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go to Today"
      hitSlop={8}
      onPress={() => {
        // Put away first, or the keyboard can stay up over Today with
        // nothing on it to type into.
        Keyboard.dismiss()
        router.navigate('/')
      }}
      style={styles.button}
    >
      <Icon name="back" color={theme.accent} size={20} />
      {/* The header bar has a fixed height, so the label grows only a
          little with Dynamic Type. */}
      <ThemedText type="label" themeColor="accent" maxFontSizeMultiplier={1.3}>
        Today
      </ThemedText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingRight: 4,
  },
})
