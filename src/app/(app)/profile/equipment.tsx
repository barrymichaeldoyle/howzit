import { Stack } from 'expo-router'
import { useState } from 'react'
import { Alert, StyleSheet, Switch, View } from 'react-native'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Screen } from '@/components/screen'
import { Segmented } from '@/components/segmented'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { MAX_GYM_NAME, typedWeights } from '@/convex/lib/equipment'
import { typedNumber } from '@/convex/lib/gym'
import { liftWeight, toKg, type WeightUnit } from '@/convex/lib/weight'
import {
  useGyms,
  useRemoveGym,
  useSaveGym,
  useSetCurrentGym,
} from '@/hooks/use-gyms'
import { useWeightUnit } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { problemText } from '@/lib/problem'

type Gym = NonNullable<ReturnType<typeof useGyms>>['gyms'][number]

// The form as typed, in the gym's own unit.
type Draft = {
  gymId: Id<'gyms'> | null
  name: string
  unit: WeightUnit
  dumbbells: string
  bar: string
  plates: string
  machineStep: string
  kettlebells: string
  notes: string
  current: boolean
}

const UNITS: { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
]

function listText(kgs: number[] | undefined, unit: WeightUnit): string {
  return (kgs ?? []).map((kg) => liftWeight(kg, unit)).join(', ')
}

function oneText(kg: number | undefined, unit: WeightUnit): string {
  return kg === undefined ? '' : String(liftWeight(kg, unit))
}

function draftOf(gym: Gym, current: boolean): Draft {
  return {
    gymId: gym._id,
    name: gym.name,
    unit: gym.unit,
    dumbbells: listText(gym.dumbbellsKg, gym.unit),
    bar: oneText(gym.barKg, gym.unit),
    plates: listText(gym.platesKg, gym.unit),
    machineStep: oneText(gym.machineStepKg, gym.unit),
    kettlebells: listText(gym.kettlebellsKg, gym.unit),
    notes: gym.notes ?? '',
    current,
  }
}

function blank(unit: WeightUnit, first: boolean): Draft {
  return {
    gymId: null,
    name: first ? 'Home' : '',
    unit,
    dumbbells: '',
    bar: '',
    plates: '',
    machineStep: '',
    kettlebells: '',
    notes: '',
    current: true,
  }
}

/**
 * The form's equipment in kilograms, or what does not read. Empty fields
 * are left out, which means not known.
 */
function equipmentOf(draft: Draft):
  | {
      dumbbellsKg?: number[]
      barKg?: number
      platesKg?: number[]
      machineStepKg?: number
      kettlebellsKg?: number[]
    }
  | { problem: string } {
  const kg = (value: number) => toKg(value, draft.unit)
  const lists = {
    dumbbellsKg: ['Dumbbells', draft.dumbbells],
    platesKg: ['Plates', draft.plates],
    kettlebellsKg: ['Kettlebells', draft.kettlebells],
  } as const
  const ones = {
    barKg: ['Bar', draft.bar],
    machineStepKg: ['Machine step', draft.machineStep],
  } as const
  const out: Record<string, number | number[]> = {}
  for (const [key, [label, text]] of Object.entries(lists)) {
    const values = typedWeights(text)
    if (values === null) {
      return {
        problem: `${label}: write weights like “5, 7.5, 10” or “2.5 to 30 every 2.5”.`,
      }
    }
    if (values.length > 0) {
      out[key] = values.map(kg)
    }
  }
  for (const [key, [label, text]] of Object.entries(ones)) {
    if (text.trim() === '') {
      continue
    }
    const value = typedNumber(text)
    if (value === null || value === 0) {
      return { problem: `${label}: write one weight, such as 20.` }
    }
    out[key] = kg(value)
  }
  return out
}

/**
 * The gyms a person trains at and the weights each has, so the coach and
 * gym mode only offer weights they can pick up. The coach can fill this
 * in from chat too.
 */
export default function EquipmentScreen() {
  const theme = useTheme()
  const list = useGyms()
  const personUnit = useWeightUnit()
  const save = useSaveGym()
  const setCurrent = useSetCurrentGym()
  const removeGym = useRemoveGym()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const gyms = list?.gyms ?? []
  const change = (patch: Partial<Draft>) =>
    setDraft((current) => (current === null ? null : { ...current, ...patch }))

  const submit = async () => {
    if (draft === null) {
      return
    }
    const equipment = equipmentOf(draft)
    if ('problem' in equipment) {
      setProblem(equipment.problem)
      return
    }
    setProblem(null)
    setBusy(true)
    try {
      await save({
        ...(draft.gymId === null ? {} : { gymId: draft.gymId }),
        name: draft.name,
        unit: draft.unit,
        ...equipment,
        ...(draft.notes.trim() === '' ? {} : { notes: draft.notes }),
        makeCurrent: draft.current,
      })
      // Saving cannot take "the gym I train at now" away from a gym, so
      // switching it off clears it here.
      if (
        !draft.current &&
        draft.gymId !== null &&
        list?.currentId === draft.gymId
      ) {
        await setCurrent({ gymId: null })
      }
      setDraft(null)
    } catch (caught) {
      setProblem(problemText(caught, 'That did not save. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const confirmRemove = (gymId: Id<'gyms'>, name: string) => {
    Alert.alert(
      `Remove ${name}?`,
      'The coach stops planning with its weights.',
      [
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void removeGym({ gymId }).then(() => setDraft(null))
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    )
  }

  if (draft !== null) {
    return (
      <Screen
        titled
        footer={
          <View style={styles.footer}>
            <Button
              label={busy ? 'Saving…' : 'Save'}
              disabled={busy || draft.name.trim() === ''}
              onPress={() => void submit()}
            />
            <Button
              kind="quiet"
              label="Cancel"
              onPress={() => setDraft(null)}
            />
          </View>
        }
      >
        <Stack.Screen
          options={{ title: draft.gymId === null ? 'New gym' : draft.name }}
        />
        <View style={styles.page}>
          <Field
            label="Name"
            value={draft.name}
            onChangeText={(name) => change({ name })}
            maxLength={MAX_GYM_NAME}
            placeholder="Home, work, hotel"
          />
          <View style={styles.part}>
            <ThemedText type="small" themeColor="textSecondary">
              The weights there are labelled in
            </ThemedText>
            <Segmented
              options={UNITS}
              value={draft.unit}
              onChange={(unit) => change({ unit })}
            />
          </View>
          <Field
            label="Dumbbells, one of each pair"
            unit={draft.unit}
            value={draft.dumbbells}
            onChangeText={(dumbbells) => change({ dumbbells })}
            placeholder="2.5 to 30 every 2.5"
            keyboardType="numbers-and-punctuation"
          />
          <View style={styles.row}>
            <Field
              label="Bar"
              unit={draft.unit}
              value={draft.bar}
              onChangeText={(bar) => change({ bar })}
              placeholder="20"
              keyboardType="decimal-pad"
              maxLength={5}
            />
            <Field
              label="Machine steps"
              unit={draft.unit}
              value={draft.machineStep}
              onChangeText={(machineStep) => change({ machineStep })}
              placeholder="5"
              keyboardType="decimal-pad"
              maxLength={5}
            />
          </View>
          <Field
            label="Plates, taken to come in pairs"
            unit={draft.unit}
            value={draft.plates}
            onChangeText={(plates) => change({ plates })}
            placeholder="1.25, 2.5, 5, 10, 20"
            keyboardType="numbers-and-punctuation"
          />
          <Field
            label="Kettlebells"
            unit={draft.unit}
            value={draft.kettlebells}
            onChangeText={(kettlebells) => change({ kettlebells })}
            placeholder="8, 12, 16"
            keyboardType="numbers-and-punctuation"
          />
          <Field
            label="Anything else"
            value={draft.notes}
            onChangeText={(notes) => change({ notes })}
            placeholder="No squat rack, cables to 40 kg"
            maxLength={200}
          />
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <ThemedText type="label">I train here now</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                The coach and gym mode use this gym’s weights.
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel="I train here now"
              value={draft.current}
              onValueChange={(current) => change({ current })}
              trackColor={{ true: theme.accent }}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Leave anything you’re not sure of empty. The coach leaves those
            weights as they are.
          </ThemedText>
          {problem !== null && (
            <ThemedText
              type="small"
              themeColor="danger"
              accessibilityRole="alert"
            >
              {problem}
            </ThemedText>
          )}
          {draft.gymId !== null && (
            <Button
              kind="quiet"
              label="Remove this gym"
              onPress={() => {
                if (draft.gymId !== null) {
                  confirmRemove(draft.gymId, draft.name)
                }
              }}
            />
          )}
        </View>
      </Screen>
    )
  }

  return (
    <Screen titled>
      <Stack.Screen options={{ title: 'Gym equipment' }} />
      <View style={styles.page}>
        <ThemedText themeColor="textSecondary">
          Save the weights each gym has, and the coach only suggests weights you
          can pick up. You can also tell the coach, such as “my gym has
          dumbbells 2.5 to 30 kg”.
        </ThemedText>
      </View>
      {gyms.length > 0 && (
        <SettingsGroup title="Your gyms">
          {gyms.map((gym) => {
            const current = gym._id === list?.currentId
            return (
              <SettingsRow
                key={gym._id}
                icon="dumbbell"
                hue="training"
                label={gym.name}
                detail={
                  gym.summary === '' ? 'No weights saved yet' : gym.summary
                }
                value={current ? 'Training here' : undefined}
                onPress={() => {
                  setProblem(null)
                  setDraft(draftOf(gym, current))
                }}
              />
            )
          })}
        </SettingsGroup>
      )}
      <View style={styles.page}>
        <Button
          label="Add a gym"
          onPress={() => {
            setProblem(null)
            setDraft(blank(personUnit, gyms.length === 0))
          }}
        />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { gap: Spacing.three },
  part: { gap: Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  switchText: { flex: 1, gap: 2 },
})
