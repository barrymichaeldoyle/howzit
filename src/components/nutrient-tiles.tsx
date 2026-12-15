import { StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'
import { fibreMeter, satFatMeter, type Meter } from '@/lib/nutrients'

/**
 * A day's saturated fat and fibre, each against its guide. Saturated fat
 * fills towards a limit and fibre towards an aim, so the bar and the note
 * say which way each should go.
 */
export function NutrientTiles({
  satFatG,
  fibreG,
}: {
  satFatG: number
  fibreG: number
}) {
  return (
    <View style={styles.row}>
      <Tile label="Saturated fat" hue="gold" meter={satFatMeter(satFatG)} />
      <Tile label="Fibre" hue="weighed" meter={fibreMeter(fibreG)} />
    </View>
  )
}

function Tile({
  label,
  hue,
  meter,
}: {
  label: string
  hue: ThemeColor
  meter: Meter
}) {
  const theme = useTheme()
  return (
    <View
      style={[styles.tile, { backgroundColor: `${theme[hue]}24` }]}
      accessible
      accessibilityLabel={`${label}: ${meter.grams} grams. ${meter.note}.`}
    >
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText
        type="label"
        numeric
        style={[styles.value, { color: theme[hue] }]}
      >
        {`${meter.grams} g`}
      </ThemedText>
      <View style={[styles.track, { backgroundColor: `${theme[hue]}33` }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: theme[hue], width: `${meter.fill * 100}%` },
          ]}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {meter.note}
      </ThemedText>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  // The same wash as the health tiles: saturated fat gold, fibre teal.
  tile: {
    flex: 1,
    gap: Spacing.one,
    padding: Spacing.three - 2,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  value: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 700,
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginVertical: 2,
  },
  fill: { height: 6, borderRadius: 3 },
})
