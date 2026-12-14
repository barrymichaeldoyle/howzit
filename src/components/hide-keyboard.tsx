import { Keyboard, Pressable, StyleSheet } from 'react-native'
import { Icon } from '@/components/icon'
import { useTheme } from '@/hooks/use-theme'

/**
 * A header button that puts the keyboard away. The keyboard covers the tab
 * bar, so without it the only way out of a half-typed message was a
 * gesture nobody is told about.
 */
export function HideKeyboard() {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Hide keyboard"
      hitSlop={8}
      onPress={() => Keyboard.dismiss()}
      style={styles.button}
    >
      <Icon name="keyboardDown" color={theme.accent} size={24} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
