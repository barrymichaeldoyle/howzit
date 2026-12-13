import { StyleSheet, View } from 'react-native'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { useTheme } from '@/hooks/use-theme'

/** How many days the person has logged. A count, so it never breaks. */
export function DaysLogged({
  total,
  thisWeek,
}: {
  total: number
  thisWeek: number
}) {
  const theme = useTheme()
  return (
    <View
      style={[styles.chip, { backgroundColor: theme.goldSoft }]}
      accessible
      accessibilityLabel={`${total} days logged, ${thisWeek} this week`}
    >
      <Icon name="check" color={theme.gold} size={20} />
      <ThemedText type="label" themeColor="gold" numeric>
        {total} day{total === 1 ? '' : 's'} logged
      </ThemedText>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 36,
    borderRadius: 18,
    alignSelf: 'flex-start',
  },
})
