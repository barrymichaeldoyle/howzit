import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useDay } from '@/hooks/use-day'
import { useEditWorkout, useRemoveWorkout } from '@/hooks/use-log'
import { useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { problemText } from '@/lib/problem'
import {
  hasDistance,
  withMinutes,
  workoutDraftOf,
  workoutEditOf,
  type WorkoutDraft,
} from '@/lib/workout-edit'

// About how long the sheet takes to slide away.
const SHEET_CLOSE_MS = 350

/**
 * Corrects a workout by hand: the words, the length and the energy. No
 * coach reply is spent on it.
 */
export default function WorkoutScreen() {
  const router = useRouter()
  const theme = useTheme()
  const { id = '', day = '' } = useLocalSearchParams<{
    id: string
    day: string
  }>()
  const logged = useDay(day)
  const profile = useProfile()
  const editWorkout = useEditWorkout()
  const removeWorkout = useRemoveWorkout()
  const [draft, setDraft] = useState<WorkoutDraft | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const workout = logged?.workouts.find((one) => one._id === id)
  if (workout === undefined || profile === undefined || profile === null) {
    return (
      <View style={[styles.page, { backgroundColor: theme.backgroundElement }]}>
        {logged !== undefined && (
          <ThemedText themeColor="textSecondary">
            This workout is no longer in your log.
          </ThemedText>
        )}
      </View>
    )
  }

  const unit = profile.energyUnit
  const shown = draft ?? workoutDraftOf(workout, unit)
  const change = (next: WorkoutDraft) => {
    setProblem(null)
    setDraft(next)
  }

  const save = async () => {
    const result = workoutEditOf(shown, unit)
    if ('problem' in result) {
      setProblem(result.problem)
      return
    }
    setBusy(true)
    try {
      await editWorkout({ workoutId: workout._id, ...result.edit })
      router.back()
    } catch (caught) {
      setProblem(problemText(caught, 'That did not save. Try again.'))
      setBusy(false)
    }
  }

  const remove = () =>
    Alert.alert(`Remove ${workout.description}?`, undefined, [
      {
        text: 'Remove',
        style: 'destructive',
        // The sheet goes first, so the row is seen folding out of the list.
        onPress: () => {
          router.back()
          setTimeout(() => {
            removeWorkout({ workoutId: workout._id }).catch(
              (caught: unknown) => {
                Alert.alert(
                  'That did not remove',
                  problemText(caught, 'Try it again.'),
                )
              },
            )
          }, SHEET_CLOSE_MS)
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ])

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      style={{ backgroundColor: theme.backgroundElement }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.words}>
        <ThemedText type="label" themeColor="training">
          Training, estimated
        </ThemedText>
        <ThemedText type="title" accessibilityRole="header">
          Change this workout
        </ThemedText>
      </View>

      <Field
        label="What it was"
        value={shown.description}
        onChangeText={(description) => change({ ...shown, description })}
        maxLength={200}
        onCard
      />

      <View style={styles.row}>
        <Field
          label="Length"
          unit="min"
          value={shown.minutes}
          onChangeText={(minutes) =>
            change(withMinutes(shown, minutes, workout, unit))
          }
          keyboardType="number-pad"
          maxLength={4}
          onCard
        />
        <Field
          label="Energy burned"
          unit={unit}
          value={shown.energy}
          onChangeText={(energy) =>
            change({ ...shown, energy, ownEnergy: true })
          }
          keyboardType="number-pad"
          onCard
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {hasDistance(shown.description)
          ? 'The same distance burns about the same energy at any pace, so changing the length leaves the energy as it is. You can change it too.'
          : 'The energy is an estimate and follows the length, unless you type your own.'}
      </ThemedText>

      <View style={styles.actions}>
        {problem !== null && (
          <ThemedText
            type="label"
            themeColor="accent"
            accessibilityRole="alert"
          >
            {problem}
          </ThemedText>
        )}
        <Button
          label="Save"
          disabled={busy || draft === null}
          onPress={() => void save()}
        />
        <Button kind="quiet" label="Remove from log" onPress={remove} />
      </View>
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
  row: { flexDirection: 'row', gap: Spacing.three },
  actions: { gap: Spacing.two },
})
