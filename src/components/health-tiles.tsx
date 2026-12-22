import { StyleSheet, View } from 'react-native'
import { Icon, type IconName } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { recoveryText, sleepText } from '@/convex/lib/health'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useTheme } from '@/hooks/use-theme'

type Figures = {
  activeKj: number | null
  steps: number | null
  sleepMinutes: number | null
  night: { bedTime: string; wakeTime: string } | null
  restingHr: number | null
  hrvMs: number | null
  usual: { restingHr?: number; hrvMs?: number } | null
  sources: string[]
}

/**
 * A day's figures from Apple Health or Garmin, sleep first: it is the one the person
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
  const tiles: {
    icon: IconName
    hue: ThemeColor
    value: string
    label: string
    // Under the label, such as when the night started and ended.
    detail?: string
  }[] = [
    ...(health.sleepMinutes === null
      ? []
      : [
          {
            icon: 'moon' as const,
            hue: 'planned' as const,
            value: sleepText(health.sleepMinutes),
            label: lastNight ? 'Slept last night' : 'Slept the night before',
            ...(health.night === null
              ? {}
              : {
                  detail: `${health.night.bedTime} to ${health.night.wakeTime}`,
                }),
          },
        ]),
    ...(health.steps === null
      ? []
      : [
          {
            icon: 'walk' as const,
            hue: 'weighed' as const,
            value: health.steps.toLocaleString('en-GB'),
            label: 'Steps',
          },
        ]),
    ...(health.activeKj === null
      ? []
      : [
          {
            icon: 'flame' as const,
            hue: 'energy' as const,
            value: formatEnergy(health.activeKj, unit),
            label: 'Active energy',
          },
        ]),
  ]
  const recovery = recoveryText(health)
  if (tiles.length === 0 && recovery === null) {
    return null
  }
  return (
    <View style={styles.section}>
      {/* Above the figures, where Garmin's terms ask for its name. */}
      <ThemedText type="small" themeColor="textSecondary">
        {health.sources.join(' and ')}
      </ThemedText>
      {tiles.length > 0 && (
        <View style={styles.row}>
          {tiles.map(({ icon, hue, value, label, detail }) => (
            <View
              key={label}
              style={[styles.tile, { backgroundColor: `${theme[hue]}24` }]}
              accessible
              accessibilityLabel={`${label}: ${value}${detail === undefined ? '' : `, ${detail}`}`}
            >
              <View
                style={[styles.icon, { backgroundColor: `${theme[hue]}33` }]}
              >
                <Icon name={icon} color={theme[hue]} size={17} />
              </View>
              <ThemedText
                type="label"
                numeric
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.value, { color: theme[hue] }]}
              >
                {value}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {label}
              </ThemedText>
              {detail !== undefined && (
                <ThemedText type="small" numeric themeColor="textSecondary">
                  {detail}
                </ThemedText>
              )}
            </View>
          ))}
        </View>
      )}
      {recovery !== null && (
        <ThemedText
          type="small"
          themeColor="textSecondary"
          accessibilityLabel={recovery.replaceAll(
            'HRV',
            'Heart rate variability',
          )}
        >
          {recovery}
        </ThemedText>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two },
  // A wash of each figure's own colour, so the three read apart at a
  // glance: sleep violet, steps teal, active energy orange.
  tile: {
    flex: 1,
    gap: 2,
    padding: Spacing.three - 2,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 700,
    marginTop: Spacing.two,
  },
})
