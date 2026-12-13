import { StyleSheet, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { sleepText } from '@/convex/lib/health'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useTheme } from '@/hooks/use-theme'

type Figures = {
  activeKj: number | null
  steps: number | null
  sleepMinutes: number | null
}

/**
 * A day's figures from Apple Health, sleep first: it is the one the person
 * cannot see by looking at their own log. Nothing when there are none.
 */
export function HealthTiles({
  health,
  unit,
  // The night that ended this morning, as against one further back.
  lastNight,
}: {
  health: Figures
  unit: EnergyUnit
  lastNight: boolean
}) {
  const theme = useTheme()
  const tiles: { icon: IconName; value: string; label: string }[] = [
    ...(health.sleepMinutes === null
      ? []
      : [
          {
            icon: 'moon' as const,
            value: sleepText(health.sleepMinutes),
            label: lastNight ? 'Slept last night' : 'Slept the night before',
          },
        ]),
    ...(health.steps === null
      ? []
      : [
          {
            icon: 'walk' as const,
            value: health.steps.toLocaleString('en-GB'),
            label: 'Steps',
          },
        ]),
    ...(health.activeKj === null
      ? []
      : [
          {
            icon: 'flame' as const,
            value: formatEnergy(health.activeKj, unit),
            label: 'Active energy',
          },
        ]),
  ]
  if (tiles.length === 0) {
    return null
  }
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        {tiles.map(({ icon, value, label }) => (
          <Card
            key={label}
            style={styles.tile}
            accessible
            accessibilityLabel={`${label}: ${value}`}
          >
            <Icon name={icon} color={theme.textSecondary} size={18} />
            <ThemedText
              type="label"
              numeric
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.value}
            >
              {value}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {label}
            </ThemedText>
          </Card>
        ))}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        From Apple Health
      </ThemedText>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two },
  tile: { flex: 1, gap: 2 },
  value: { fontSize: 18, lineHeight: 24, marginTop: Spacing.one },
})
