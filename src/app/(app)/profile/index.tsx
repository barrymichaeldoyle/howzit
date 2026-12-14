import { rangeText } from '@/convex/lib/dayTarget'
import { proteinRange } from '@/convex/lib/targets'
import { useClerk, useUser } from '@clerk/expo'
import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { HealthCard } from '@/components/health-card'
import { Field } from '@/components/field'
import { PlanCard } from '@/components/plan-card'
import { RemindersCard } from '@/components/reminders-card'
import { useForgetPhone } from '@/hooks/use-reminders'
import { Screen } from '@/components/screen'
import { Segmented } from '@/components/segmented'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import {
  formatEnergy,
  kcalToKj,
  kjToKcal,
  type EnergyUnit,
} from '@/convex/lib/energy'
import { ACTIVITY_LABELS, aimLabel, aimOf } from '@/convex/lib/person'
import { useMemories, useRemoveMemory } from '@/hooks/use-memories'
import {
  useDeleteEverything,
  useEnergyRange,
  useProfile,
  useResetTargets,
  useSetEnergyUnit,
  useSetTargets,
} from '@/hooks/use-profile'
import { oneDecimal } from '@/lib/format'
import { PRIVACY_URL, TERMS_URL } from '@/lib/links'
import { problemText } from '@/lib/problem'

const UNITS: { unit: EnergyUnit; label: string }[] = [
  { unit: 'kJ', label: 'Kilojoules' },
  { unit: 'kcal', label: 'Calories' },
]

type Profile = NonNullable<ReturnType<typeof useProfile>>

function TargetsCard({ profile }: { profile: Profile }) {
  const setTargets = useSetTargets()
  const resetTargets = useResetTargets()
  const range = useEnergyRange()
  const unit = profile.energyUnit
  const [editing, setEditing] = useState(false)
  const [energy, setEnergy] = useState('')
  const [protein, setProtein] = useState('')
  const [error, setError] = useState<string | null>(null)

  const { targetEnergyKj, targetProteinG } = profile
  if (targetEnergyKj === undefined || targetProteinG === undefined) {
    return null
  }

  const open = () => {
    setEnergy(
      String(
        Math.round(unit === 'kJ' ? targetEnergyKj : kjToKcal(targetEnergyKj)),
      ),
    )
    setProtein(String(targetProteinG))
    setError(null)
    setEditing(true)
  }
  const run = async (change: () => Promise<null>) => {
    setError(null)
    try {
      await change()
      setEditing(false)
    } catch (caught) {
      setError(problemText(caught, 'That did not save. Try again.'))
    }
  }
  const save = () =>
    run(() =>
      setTargets({
        energyKj: unit === 'kJ' ? Number(energy) : kcalToKj(Number(energy)),
        proteinG: Number(protein),
      }),
    )

  const band = proteinRange(targetProteinG)
  const energyText =
    range === undefined || range === null
      ? formatEnergy(targetEnergyKj, unit)
      : rangeText(range, unit)
  return (
    <Card style={styles.card}>
      <ThemedText type="heading">Daily targets</ThemedText>
      {editing ? (
        <>
          <View style={styles.row}>
            <Field
              onCard
              label="Average energy"
              unit={unit}
              value={energy}
              onChangeText={setEnergy}
              keyboardType="number-pad"
              maxLength={5}
            />
            <Field
              onCard
              label="Protein"
              unit="g"
              value={protein}
              onChangeText={setProtein}
              keyboardType="number-pad"
              maxLength={3}
            />
          </View>
          {error !== null && (
            <ThemedText
              type="label"
              themeColor="accent"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
          <View style={styles.row}>
            <Button
              kind="quiet"
              label="Cancel"
              onPress={() => setEditing(false)}
            />
            <Button label="Save" onPress={() => void save()} />
          </View>
        </>
      ) : (
        <>
          <ThemedText>
            {energyText} and {band.min} to {band.max} g protein
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Energy is an average across the week. A day you train gets most of
            what the session burned added to it, and rest days sit lower to make
            up for it.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {profile.targetsCustom === true
              ? 'Set by you or the coach.'
              : 'Worked out from your details. A starting point, not medical advice.'}
          </ThemedText>
          <View style={styles.row}>
            <Button kind="quiet" label="Change" onPress={open} />
            {profile.targetsCustom === true && (
              <Button
                kind="quiet"
                label="Use suggested"
                onPress={() => void run(() => resetTargets())}
              />
            )}
          </View>
        </>
      )}
    </Card>
  )
}

function MemoriesCard() {
  const memories = useMemories()
  const removeMemory = useRemoveMemory()
  return (
    <Card style={styles.card}>
      <ThemedText type="heading">What the coach remembers</ThemedText>
      {memories?.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          Nothing yet. Tell the coach about allergies, goals or foods you avoid
          and it keeps them here.
        </ThemedText>
      )}
      {memories?.map((memory) => (
        <View key={memory._id} style={styles.memory}>
          <ThemedText style={styles.memoryText}>{memory.text}</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Forget: ${memory.text}`}
            hitSlop={8}
            onPress={() =>
              Alert.alert('Forget this?', memory.text, [
                {
                  text: 'Forget',
                  style: 'destructive',
                  onPress: () => void removeMemory({ memoryId: memory._id }),
                },
                { text: 'Cancel', style: 'cancel' },
              ])
            }
          >
            <ThemedText type="label" themeColor="accent">
              Forget
            </ThemedText>
          </Pressable>
        </View>
      ))}
    </Card>
  )
}

export default function ProfileScreen() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const forgetPhone = useForgetPhone()
  const leave = async () => {
    await forgetPhone()
    await signOut()
  }
  const router = useRouter()
  const profile = useProfile()
  const setEnergyUnit = useSetEnergyUnit()
  const deleteEverything = useDeleteEverything()
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const deleteAccount = async () => {
    setDeleteError(null)
    try {
      await deleteEverything()
    } catch {
      setDeleteError('Nothing was deleted. Check your connection and retry.')
      return
    }
    // From here the profile is gone and this screen is about to unmount,
    // so a failure is reported in an alert, which outlives the screen.
    try {
      await user?.delete()
    } catch {
      Alert.alert(
        'Your data is deleted',
        'Your sign-in could not be removed just now. Sign in again and delete the account once more to remove it.',
      )
    }
    await signOut()
  }
  const confirmDelete = () => {
    Alert.alert(
      'Delete your account?',
      'This removes your profile, your log, your photos and everything the coach remembers. It cannot be undone.',
      [
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () => void deleteAccount(),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    )
  }

  if (profile === undefined || profile === null) {
    return <Screen titled>{null}</Screen>
  }
  const facts = [
    profile.goal === undefined
      ? null
      : aimLabel(aimOf({ goal: profile.goal, focus: profile.focus })),
    profile.heightCm === undefined
      ? null
      : `${Math.round(profile.heightCm)} cm`,
    profile.weightKg === undefined
      ? null
      : `${oneDecimal(profile.weightKg)} kg`,
    profile.activity === undefined ? null : ACTIVITY_LABELS[profile.activity],
  ].filter((fact) => fact !== null)

  return (
    <Screen titled>
      <Stack.Screen options={{ title: profile.name ?? 'Profile' }} />

      <Card style={styles.card}>
        <ThemedText type="heading">About you</ThemedText>
        <ThemedText>{facts.join(', ')}</ThemedText>
        <View style={styles.row}>
          <Button
            kind="quiet"
            label="Edit"
            onPress={() => router.push('/onboarding?edit=1')}
          />
        </View>
      </Card>

      <PlanCard />

      <TargetsCard profile={profile} />

      <Card style={styles.card}>
        <ThemedText type="heading">Show energy in</ThemedText>
        <Segmented
          onCard
          options={UNITS.map(({ unit, label }) => ({ value: unit, label }))}
          value={profile.energyUnit}
          onChange={(energyUnit) => void setEnergyUnit({ energyUnit })}
        />
      </Card>

      <RemindersCard
        {...(profile.reminders === undefined
          ? {}
          : { reminders: profile.reminders })}
      />

      <HealthCard connected={profile.appleHealth === true} />

      <MemoriesCard />

      <Card style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          Signed in as
        </ThemedText>
        <ThemedText>
          {user?.primaryEmailAddress?.emailAddress ?? user?.fullName ?? ''}
        </ThemedText>
        <Button
          kind="quiet"
          label="Sign-in and security"
          onPress={() => router.push('/profile/account')}
        />
        <View style={styles.row}>
          <Button kind="quiet" label="Sign out" onPress={() => void leave()} />
          <Button kind="quiet" label="Delete account" onPress={confirmDelete} />
        </View>
        {deleteError !== null && (
          <ThemedText
            type="label"
            themeColor="accent"
            accessibilityRole="alert"
          >
            {deleteError}
          </ThemedText>
        )}
      </Card>

      <ThemedText type="small" themeColor="textSecondary">
        Howzit gives general guidance on food and training. It is not a doctor.
        Talk to one about medical conditions, pregnancy or medication.
      </ThemedText>
      <View style={styles.row}>
        <Button
          kind="quiet"
          label="Terms"
          onPress={() => void Linking.openURL(TERMS_URL)}
        />
        <Button
          kind="quiet"
          label="Privacy"
          onPress={() => void Linking.openURL(PRIVACY_URL)}
        />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
  },
  memory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  memoryText: { flex: 1 },
})
