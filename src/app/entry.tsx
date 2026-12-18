import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useDay } from '@/hooks/use-day'
import { useEditEntry, useRemoveEntry } from '@/hooks/use-log'
import { useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { trackingOf } from '@/convex/lib/tracking'
import { draftOf, editOf, scaleDraft, type EntryDraft } from '@/lib/entry-edit'
import { problemText } from '@/lib/problem'

// "I only had half", "it was a bigger bowl".
const AMOUNTS = [
  { label: 'Half', factor: 0.5 },
  { label: '1.5 ×', factor: 1.5 },
  { label: 'Double', factor: 2 },
] as const

/**
 * Corrects one food entry by hand: the words, the figures, the time, or
 * how much of it there was. No coach reply is spent on it.
 */
// About how long the sheet takes to slide away.
const SHEET_CLOSE_MS = 350

export default function EntryScreen() {
  const router = useRouter()
  const theme = useTheme()
  const { id = '', day = '' } = useLocalSearchParams<{
    id: string
    day: string
  }>()
  const logged = useDay(day)
  const profile = useProfile()
  const editEntry = useEditEntry()
  const removeEntry = useRemoveEntry()
  const [draft, setDraft] = useState<EntryDraft | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const entry = logged?.entries.find((one) => one._id === id)
  if (entry === undefined || profile === undefined || profile === null) {
    return (
      <View style={[styles.page, { backgroundColor: theme.backgroundElement }]}>
        {logged !== undefined && (
          <ThemedText themeColor="textSecondary">
            This food is no longer in your log.
          </ThemedText>
        )}
      </View>
    )
  }

  const unit = profile.energyUnit
  const tracking = trackingOf(profile)
  const shown = draft ?? draftOf(entry, unit)
  const set = (change: Partial<EntryDraft>) => {
    setProblem(null)
    setDraft({ ...shown, ...change })
  }

  const save = async () => {
    const result = editOf(shown, unit)
    if ('problem' in result) {
      setProblem(result.problem)
      return
    }
    setBusy(true)
    try {
      await editEntry({ entryId: entry._id, ...result.edit })
      router.back()
    } catch (caught) {
      setProblem(problemText(caught, 'That did not save. Try again.'))
      setBusy(false)
    }
  }

  const remove = () =>
    Alert.alert(`Remove ${entry.description}?`, undefined, [
      {
        text: 'Remove',
        style: 'destructive',
        // The sheet goes first, so the person watches the food fold out
        // of the list instead of it vanishing behind the sheet.
        onPress: () => {
          router.back()
          setTimeout(() => {
            removeEntry({ entryId: entry._id }).catch((caught: unknown) => {
              Alert.alert(
                'That did not remove',
                problemText(caught, 'Try it again.'),
              )
            })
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
        <ThemedText type="label" themeColor="energy">
          {entry.source === 'label'
            ? 'Food, from the label'
            : 'Food, estimated'}
        </ThemedText>
        <ThemedText type="title" accessibilityRole="header">
          Change this food
        </ThemedText>
      </View>

      <Field
        label="What it was"
        value={shown.description}
        onChangeText={(description) => set({ description })}
        maxLength={200}
        onCard
      />

      <View style={styles.amounts}>
        <ThemedText type="small" themeColor="textSecondary">
          Had a different amount?
        </ThemedText>
        <View style={styles.row}>
          {AMOUNTS.map(({ label, factor }) => (
            <View key={label} style={styles.amount}>
              <Button
                kind="quiet"
                label={label}
                accessibilityHint={`Multiplies every figure by ${factor}`}
                onPress={() => {
                  setProblem(null)
                  setDraft(scaleDraft(shown, factor))
                }}
              />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.row}>
        <Field
          label="Energy"
          unit={unit}
          value={shown.energy}
          onChangeText={(energy) => set({ energy })}
          keyboardType="number-pad"
          onCard
        />
        <Field
          label="Protein"
          unit="g"
          value={shown.protein}
          onChangeText={(protein) => set({ protein })}
          keyboardType="decimal-pad"
          onCard
        />
      </View>

      {(tracking.satFat ||
        tracking.fibre ||
        entry.satFatG !== undefined ||
        entry.fibreG !== undefined) && (
        <View style={styles.row}>
          {(tracking.satFat || entry.satFatG !== undefined) && (
            <Field
              label="Saturated fat"
              unit="g"
              value={shown.satFat}
              onChangeText={(satFat) => set({ satFat })}
              keyboardType="decimal-pad"
              onCard
            />
          )}
          {(tracking.fibre || entry.fibreG !== undefined) && (
            <Field
              label="Fibre"
              unit="g"
              value={shown.fibre}
              onChangeText={(fibre) => set({ fibre })}
              keyboardType="decimal-pad"
              onCard
            />
          )}
        </View>
      )}

      <Field
        label="Time eaten"
        placeholder="13:30"
        value={shown.time}
        onChangeText={(time) => set({ time })}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        onCard
      />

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
  amounts: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three },
  amount: { flex: 1 },
  actions: { gap: Spacing.two },
})
