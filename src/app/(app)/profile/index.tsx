import { rangeText } from '@/convex/lib/dayTarget'
import { proteinRange } from '@/convex/lib/targets'
import { useClerk, useUser } from '@clerk/expo'
import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from 'react-native'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { GarminGroup } from '@/components/garmin-card'
import { HealthGroup } from '@/components/health-card'
import { PlanGroup } from '@/components/plan-card'
import { RemindersGroup } from '@/components/reminders-card'
import {
  SettingsBlock,
  SettingsGroup,
  SettingsRow,
} from '@/components/settings'
import { useForgetGlance } from '@/hooks/use-glance'
import { useForgetPhone } from '@/hooks/use-reminders'
import { Screen } from '@/components/screen'
import { Segmented } from '@/components/segmented'
import { ThemedText } from '@/components/themed-text'
import { Spacing, type ThemeColor } from '@/constants/theme'
import {
  formatEnergy,
  kcalToKj,
  kjToKcal,
  type EnergyUnit,
} from '@/convex/lib/energy'
import { foodGrams } from '@/convex/lib/grams'
import { ACTIVITY_LABELS, aimLabel, aimOf } from '@/convex/lib/person'
import {
  bodyWeightText,
  heightText,
  unitOf,
  type WeightUnit,
} from '@/convex/lib/weight'
import { useFoods, useRemoveFood } from '@/hooks/use-foods'
import { useCurrentGym } from '@/hooks/use-gyms'
import { useMemories, useRemoveMemory } from '@/hooks/use-memories'
import {
  useDeleteEverything,
  useEnergyRange,
  useProfile,
  useResetTargets,
  useSetEnergyUnit,
  useSetWeightUnit,
  useSetTargets,
  useSetTracking,
  useTracking,
} from '@/hooks/use-profile'
import type { Tracking } from '@/convex/lib/tracking'
import type { IconName } from '@/components/icon'
import { PRIVACY_URL, TERMS_URL } from '@/lib/links'
import { problemText } from '@/lib/problem'
import { useTheme } from '@/hooks/use-theme'
import { forgetWorkouts } from '@/lib/workout-draft'

const UNITS: { unit: EnergyUnit; label: string }[] = [
  { unit: 'kJ', label: 'Kilojoules' },
  { unit: 'kcal', label: 'Calories' },
]

const WEIGHT_UNITS: { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
]

type Profile = NonNullable<ReturnType<typeof useProfile>>

function TargetsGroup({ profile }: { profile: Profile }) {
  const setTargets = useSetTargets()
  const resetTargets = useResetTargets()
  const setEnergyUnit = useSetEnergyUnit()
  const setWeightUnit = useSetWeightUnit()
  const range = useEnergyRange()
  const router = useRouter()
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
    <SettingsGroup
      title="Daily targets"
      footer={`Energy is an average across the week. Training days get most of what the session burned added, and rest days sit lower. ${
        profile.targetsCustom === true
          ? 'Set by you or the coach.'
          : 'Worked out from your details. A starting point, not medical advice.'
      }`}
    >
      {editing ? (
        <SettingsBlock>
          <View style={styles.fields}>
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
              themeColor="danger"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
          <View style={styles.fields}>
            <Button
              kind="quiet"
              label="Cancel"
              onPress={() => setEditing(false)}
            />
            <Button label="Save" onPress={() => void save()} />
          </View>
        </SettingsBlock>
      ) : (
        <>
          <SettingsRow
            icon="flame"
            hue="energy"
            label="Energy"
            value={energyText}
            onPress={open}
            accessibilityHint="Change your targets"
          />
          <SettingsRow
            icon="protein"
            hue="protein"
            label="Protein"
            value={`${band.min} to ${band.max} g`}
            onPress={open}
            accessibilityHint="Change your targets"
          />
        </>
      )}
      <SettingsRow
        label="How these are worked out"
        detail="The formulas and their sources"
        onPress={() => router.push('/sources')}
      />
      <SettingsRow
        label="Show energy in"
        accessory={
          <View style={styles.units}>
            <Segmented
              onCard
              options={UNITS.map(({ unit: value, label }) => ({
                value,
                label,
              }))}
              value={unit}
              onChange={(energyUnit) => void setEnergyUnit({ energyUnit })}
            />
          </View>
        }
      />
      <SettingsRow
        label="Show weight in"
        accessory={
          <View style={styles.units}>
            <Segmented
              onCard
              options={WEIGHT_UNITS}
              value={unitOf(profile)}
              onChange={(weightUnit) => void setWeightUnit({ weightUnit })}
            />
          </View>
        }
      />
      {profile.targetsCustom === true && !editing && (
        <SettingsRow
          label="Use suggested targets"
          tone="accent"
          onPress={() => void run(() => resetTargets())}
        />
      )}
    </SettingsGroup>
  )
}

const TRACKED: {
  key: keyof Tracking
  icon: IconName
  hue: ThemeColor
  label: string
  detail: string
}[] = [
  {
    key: 'fibre',
    icon: 'leaf',
    hue: 'weighed',
    label: 'Fibre',
    detail: 'An aim of 25 g a day',
  },
  {
    key: 'satFat',
    icon: 'heart',
    hue: 'gold',
    label: 'Saturated fat',
    detail: 'Under 20 g a day, kind to cholesterol',
  },
  {
    key: 'water',
    icon: 'drop',
    hue: 'training',
    label: 'Water',
    detail: 'Eight glasses a day, one tap each',
  },
]

/** The finer figures shown on Today, each one a choice. */
function TrackingGroup() {
  const theme = useTheme()
  const tracking = useTracking()
  const setTracking = useSetTracking()
  if (tracking === undefined) {
    return null
  }
  return (
    <SettingsGroup
      title="What to track"
      footer="Energy and protein are always there. Add more if you find it helps, and turn it off again any time."
    >
      {TRACKED.map(({ key, icon, hue, label, detail }) => (
        <SettingsRow
          key={key}
          icon={icon}
          hue={hue}
          label={label}
          detail={detail}
          accessory={
            <Switch
              accessibilityLabel={`Track ${label.toLowerCase()}`}
              value={tracking[key]}
              onValueChange={(value) =>
                void setTracking({ tracking: { ...tracking, [key]: value } })
              }
              trackColor={{ true: theme.accent }}
            />
          }
        />
      ))}
    </SettingsGroup>
  )
}

/**
 * Packaged foods read off a label. Hidden until there is one, since the
 * way in is "Scan a label" in the chat.
 */
function FoodsGroup({ unit }: { unit: EnergyUnit }) {
  const foods = useFoods()
  const removeFood = useRemoveFood()
  if (foods === undefined || foods.length === 0) {
    return null
  }
  return (
    <SettingsGroup
      title="Saved foods"
      footer="Read off their labels. The coach logs these figures whenever you mention one."
    >
      {foods.map((food) => (
        <SettingsRow
          key={food._id}
          label={food.name}
          detail={`${food.serving}, ${formatEnergy(food.energyKj, unit)}, ${foodGrams(food.proteinG, 'label')} protein`}
          accessory={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${food.name}`}
              hitSlop={8}
              onPress={() =>
                Alert.alert('Remove this food?', food.name, [
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => void removeFood({ foodId: food._id }),
                  },
                  { text: 'Cancel', style: 'cancel' },
                ])
              }
            >
              <ThemedText type="label" themeColor="accent">
                Remove
              </ThemedText>
            </Pressable>
          }
        />
      ))}
    </SettingsGroup>
  )
}

function MemoriesGroup() {
  const router = useRouter()
  const memories = useMemories()
  const removeMemory = useRemoveMemory()
  if (memories === undefined) {
    return null
  }
  return (
    <SettingsGroup
      title="What the coach remembers"
      {...(memories.length === 0
        ? {
            footer:
              'Tell the coach about allergies, goals or foods you avoid and it keeps them here.',
          }
        : {})}
    >
      {memories.length === 0 ? (
        <SettingsRow icon="sparkles" hue="planned" label="No notes yet" />
      ) : (
        memories.map((memory) => (
          <SettingsRow
            key={memory._id}
            label={memory.text}
            accessory={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Forget: ${memory.text}`}
                hitSlop={8}
                onPress={() =>
                  Alert.alert('Forget this?', memory.text, [
                    {
                      text: 'Forget',
                      style: 'destructive',
                      onPress: () =>
                        void removeMemory({ memoryId: memory._id }),
                    },
                    { text: 'Cancel', style: 'cancel' },
                  ])
                }
              >
                <ThemedText type="label" themeColor="accent">
                  Forget
                </ThemedText>
              </Pressable>
            }
          />
        ))
      )}
      {memories.length >= 2 && (
        <SettingsRow
          icon="sparkles"
          hue="planned"
          label="Tidy these notes"
          tone="accent"
          accessibilityHint="Asks the coach to merge notes on the same topic"
          onPress={() =>
            router.navigate({
              pathname: '/coach',
              params: { ask: 'Tidy up what you remember about me' },
            })
          }
        />
      )}
    </SettingsGroup>
  )
}

export default function ProfileScreen() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const forgetPhone = useForgetPhone()
  const forgetGlance = useForgetGlance()
  const leave = async () => {
    await forgetPhone()
    await forgetGlance()
    forgetWorkouts()
    await signOut()
  }
  const router = useRouter()
  const profile = useProfile()
  const gym = useCurrentGym()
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
    // The keys went with the profile. This clears the copies on the phone.
    await forgetGlance()
    forgetWorkouts()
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
  const unit = unitOf(profile)
  const facts = [
    profile.goal === undefined
      ? null
      : aimLabel(aimOf({ goal: profile.goal, focus: profile.focus })),
    profile.heightCm === undefined ? null : heightText(profile.heightCm, unit),
    profile.weightKg === undefined
      ? null
      : bodyWeightText(profile.weightKg, unit),
    profile.activity === undefined ? null : ACTIVITY_LABELS[profile.activity],
  ].filter((fact) => fact !== null)

  return (
    <Screen titled>
      <Stack.Screen options={{ title: profile.name ?? 'Profile' }} />

      <SettingsGroup>
        <SettingsRow
          icon="person"
          label="About you"
          detail={facts.join(' · ')}
          onPress={() => router.push('/onboarding?edit=1')}
        />
      </SettingsGroup>

      <PlanGroup />

      <TargetsGroup profile={profile} />

      <TrackingGroup />

      <RemindersGroup
        replyPreview={profile.replyPreview === true}
        {...(profile.reminders === undefined
          ? {}
          : { reminders: profile.reminders })}
      />

      <HealthGroup connected={profile.appleHealth === true} />

      <GarminGroup />

      <SettingsGroup>
        <SettingsRow
          icon="dumbbell"
          hue="training"
          label="Gym equipment"
          detail={
            gym === null
              ? 'The weights your gym has, so plans use them'
              : `Training at ${gym.name}`
          }
          onPress={() => router.push('/profile/equipment')}
        />
      </SettingsGroup>

      <MemoriesGroup />

      <FoodsGroup unit={profile.energyUnit} />

      <SettingsGroup>
        <SettingsRow
          icon="envelope"
          hue="planned"
          label="Send feedback"
          detail="Ideas, problems, anything"
          onPress={() => router.push('/profile/feedback')}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          icon="sparkles"
          hue="training"
          label="AI assistants"
          detail="Use Howzit from Claude or Grok"
          onPress={() => router.push('/profile/assistants')}
        />
        <SettingsRow
          icon="lock"
          hue="planned"
          label="AI and your data"
          detail="What the coach’s AI is sent, and your permission"
          value={profile.aiConsent?.answer === 'agreed' ? 'On' : 'Off'}
          onPress={() => router.push('/consent')}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Account"
        {...(deleteError === null
          ? {}
          : {
              footer: (
                <ThemedText
                  type="small"
                  themeColor="danger"
                  accessibilityRole="alert"
                >
                  {deleteError}
                </ThemedText>
              ),
            })}
      >
        <SettingsRow
          icon="key"
          hue="training"
          label="Sign-in and security"
          detail={
            user?.primaryEmailAddress?.emailAddress ??
            user?.fullName ??
            undefined
          }
          onPress={() => router.push('/profile/account')}
        />
        <SettingsRow
          icon="exit"
          hue="textSecondary"
          label="Sign out"
          onPress={() => void leave()}
          chevron={false}
        />
        <SettingsRow
          icon="trash"
          label="Delete account"
          tone="danger"
          onPress={confirmDelete}
        />
      </SettingsGroup>

      <View style={styles.footer}>
        <ThemedText type="small" themeColor="textSecondary">
          Howzit gives general guidance on food and training. It is not a
          doctor. Talk to one about medical conditions, pregnancy or medication.
        </ThemedText>
        <View style={styles.links}>
          <Button
            kind="quiet"
            label="Sources"
            onPress={() => router.push('/sources')}
          />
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
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  fields: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
  },
  // Wide enough for "Kilojoules" and "Calories" side by side.
  units: { width: 200 },
  footer: { paddingHorizontal: Spacing.three, gap: Spacing.one },
  links: { flexDirection: 'row', gap: Spacing.two },
})
