import { useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

const BARS = 28
const QUIET = Array.from({ length: BARS }, () => 0)
// The recogniser reports -2 to 10. Below 0 is silence.
const LOUDEST = 8

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * What shows while the phone listens: a waveform that moves with the
 * voice, newest on the right, and how long it has been. Without it the
 * only sign of being heard was words turning up late. It listens to the
 * level itself, so only this strip redraws as the level changes.
 */
export function VoiceMeter({ hint }: { hint: string | null }) {
  const theme = useTheme()
  const [levels, setLevels] = useState(QUIET)
  const [seconds, setSeconds] = useState(0)

  useSpeechRecognitionEvent('volumechange', (event) => {
    const level = Math.min(Math.max(event.value, 0) / LOUDEST, 1)
    setLevels((was) => [...was.slice(1), level])
  })

  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      500,
    )
    return () => clearInterval(timer)
  }, [])

  return (
    <View
      style={[styles.strip, { backgroundColor: theme.backgroundElement }]}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Listening, ${clock(seconds)}`}
    >
      <View style={[styles.dot, { backgroundColor: theme.danger }]} />
      <ThemedText type="small" numeric themeColor="textSecondary">
        {clock(seconds)}
      </ThemedText>
      <View style={styles.wave}>
        {levels.map((level, index) => (
          <View
            // A fixed row of bars that only change height.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            style={[
              styles.bar,
              {
                height: 3 + level * 22,
                backgroundColor: level > 0.05 ? theme.accent : theme.separator,
              },
            ]}
          />
        ))}
      </View>
      {hint !== null && (
        <ThemedText
          type="small"
          themeColor="textSecondary"
          numberOfLines={2}
          style={styles.hint}
        >
          {hint}
        </ThemedText>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 18,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  wave: {
    flex: 1,
    height: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 120,
  },
  bar: { width: 3, borderRadius: 1.5 },
  hint: { flexBasis: '100%' },
})
