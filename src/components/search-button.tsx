import { useRouter } from 'expo-router'
import { Pressable, StyleSheet } from 'react-native'
import { Icon } from '@/components/icon'
import { useTheme } from '@/hooks/use-theme'

/** A header button on the chat that opens search. */
export function SearchButton() {
  const theme = useTheme()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Search the chat"
      hitSlop={8}
      onPress={() => router.push('/coach/search')}
      style={styles.button}
    >
      <Icon name="search" color={theme.accent} size={22} />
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
