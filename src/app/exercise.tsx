import { useLocalSearchParams } from 'expo-router'
import { Linking, ScrollView, StyleSheet, View } from 'react-native'
import { BodyMap } from '@/components/body-map'
import { ExerciseArt } from '@/components/exercise-art'
import { Button } from '@/components/button'
import { editExerciseNote } from '@/components/exercise-note'
import { LineChart } from '@/components/line-chart'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { exerciseFor, MUSCLE_NAMES } from '@/convex/lib/exercises'
import { liftWeight } from '@/convex/lib/weight'
import { useWeightUnit } from '@/hooks/use-profile'
import {
  useExerciseNotes,
  useLiftHistory,
  useSetExerciseNote,
} from '@/hooks/use-lifts'
import { useTheme } from '@/hooks/use-theme'
import { itemKey } from '@/convex/lib/gym'
import { dayLabel } from '@/lib/format'
import {
  exerciseHistories,
  exerciseKey,
  loadOf,
  sessionTop,
  setsText,
} from '@/convex/lib/strength'

// Enough sessions to see a trend without the points running together.
const CHART_SESSIONS = 12

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function watchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to do a ${name} with good form`)}`
}

/**
 * One exercise: the muscles it works, how to do it, and every time the
 * person has logged it, with the heaviest set of each session charted.
 */
export default function ExerciseScreen() {
  const theme = useTheme()
  const { name = '' } = useLocalSearchParams<{ name: string }>()
  const lifts = useLiftHistory()
  const note = useExerciseNotes().get(exerciseKey(name)) ?? null
  const setNote = useSetExerciseNote()
  const unit = useWeightUnit()
  const exercise = exerciseFor(name)
  const history = exerciseHistories(lifts ?? []).find(
    (candidate) => candidate.key === exerciseKey(name),
  )
  // The name as written, since "Cable curl" is not quite a bicep curl, with
  // the library's name above it when they differ.
  const written = name.trim()
  const title =
    written === '' ? (exercise?.name ?? history?.name ?? '') : capital(written)
  const like =
    exercise !== null && itemKey(exercise.name) !== itemKey(title)
      ? exercise.name
      : null
  const cardio = exercise?.kind === 'cardio'
  const sessions = history?.sessions ?? []
  const timed = sessions[0]?.timed === true || exercise?.kind === 'hold'
  const weighted = sessions.some((session) => session.weightKg > 0)
  const top = (value: number) =>
    weighted
      ? `${Math.round(value * 10) / 10} ${unit}`
      : `${value}${timed ? ' s' : ''}`
  const charted = sessions.slice(0, CHART_SESSIONS).toReversed()

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      style={{ backgroundColor: theme.backgroundElement }}
    >
      <View style={styles.words}>
        <ThemedText type="label" themeColor="training">
          {like === null ? 'Exercise' : `A kind of ${like.toLowerCase()}`}
        </ThemedText>
        <ThemedText type="title" accessibilityRole="header">
          {title}
        </ThemedText>
        {note !== null && (
          <ThemedText themeColor="textSecondary">Your note: {note}</ThemedText>
        )}
        <Button
          kind="quiet"
          label={
            note === null ? 'Add a note for next time' : 'Change your note'
          }
          accessibilityHint="A seat setting, a grip, anything to remember"
          onPress={() => editExerciseNote(title, note, setNote)}
        />
      </View>

      {exercise !== null && (
        <>
          <BodyMap load={loadOf(exercise)} height={220} />
          <View style={styles.words}>
            <ThemedText>
              <ThemedText type="label">Works: </ThemedText>
              {exercise.primary
                .map((muscle) => MUSCLE_NAMES[muscle])
                .join(', ')}
            </ThemedText>
            {exercise.secondary.length > 0 && (
              <ThemedText themeColor="textSecondary">
                <ThemedText type="label" themeColor="textSecondary">
                  Helps:{' '}
                </ThemedText>
                {exercise.secondary
                  .map((muscle) => MUSCLE_NAMES[muscle])
                  .join(', ')}
              </ThemedText>
            )}
          </View>

          <View style={styles.section}>
            <ThemedText type="heading" accessibilityRole="header">
              How to do it
            </ThemedText>
            <ExerciseArt id={exercise.id} name={title} />
            {exercise.cues.map((cue, index) => (
              <View key={cue} style={styles.cue}>
                <View
                  style={[
                    styles.number,
                    { backgroundColor: `${theme.training}2E` },
                  ]}
                >
                  <ThemedText
                    type="small"
                    style={[styles.numberText, { color: theme.training }]}
                  >
                    {index + 1}
                  </ThemedText>
                </View>
                <ThemedText style={styles.cueText}>{cue}</ThemedText>
              </View>
            ))}
            <Button
              kind="quiet"
              label="Watch how it's done"
              accessibilityHint="Opens videos of this exercise on YouTube"
              onPress={() => void Linking.openURL(watchUrl(title))}
            />
          </View>
        </>
      )}

      {!cardio && (
        <View style={styles.section}>
          <ThemedText type="heading" accessibilityRole="header">
            Your sets
          </ThemedText>
          {lifts !== undefined && sessions.length === 0 && (
            <ThemedText themeColor="textSecondary">
              {timed
                ? `Log your holds in the gym screen, or tell the coach, such as “${title.toLowerCase()}, 45, 45 and 40 seconds”, and they show here.`
                : `Log your sets in the gym screen, or tell the coach what you lifted, such as “${title.toLowerCase()} ${unit === 'kg' ? '40 kg' : '90 lb'}, 10, 10, 8”, and they show here.`}
            </ThemedText>
          )}
          {history !== undefined && (
            <>
              <ThemedText>
                <ThemedText type="figure" style={{ color: theme.training }}>
                  {weighted
                    ? `${liftWeight(history.bestKg, unit)} ${unit}`
                    : `${Math.max(...sessions.map(sessionTop))} ${timed ? 's' : 'reps'}`}
                </ThemedText>
                <ThemedText type="label" themeColor="textSecondary">
                  {weighted
                    ? '  best weight'
                    : timed
                      ? '  longest hold'
                      : '  best set'}
                </ThemedText>
              </ThemedText>
              {charted.length >= 2 && (
                <LineChart
                  points={charted.map((session) => ({
                    key: session.day,
                    value: weighted
                      ? liftWeight(sessionTop(session), unit)
                      : sessionTop(session),
                  }))}
                  color={theme.training}
                  format={top}
                  summary={`${weighted ? 'Heaviest weight' : timed ? 'Longest hold' : 'Most reps'} in each of the last ${charted.length} sessions`}
                />
              )}
              {sessions.map((session) => (
                <View
                  key={session.day}
                  style={[styles.session, { borderTopColor: theme.separator }]}
                >
                  <ThemedText themeColor="textSecondary">
                    {dayLabel(session.day)}
                  </ThemedText>
                  <ThemedText type="label" numeric>
                    {setsText(session, unit)}
                  </ThemedText>
                </View>
              ))}
            </>
          )}
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: {
    padding: Spacing.four,
    paddingTop: Spacing.five,
    gap: Spacing.four,
  },
  words: { gap: Spacing.one },
  section: { gap: Spacing.three },
  cue: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  number: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { fontWeight: 700 },
  cueText: { flex: 1 },
  session: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
