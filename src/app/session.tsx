import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { BodyMap } from '@/components/body-map'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import {
  MUSCLE_NAMES,
  muscleLoad,
  sessionLines,
  type SessionLine,
} from '@/convex/lib/exercises'
import { useGarminStatus, useSendToGarmin } from '@/hooks/use-garmin'
import { usePlan, useRemovePlan } from '@/hooks/use-plans'
import { useToday } from '@/hooks/use-today'
import { useTheme } from '@/hooks/use-theme'
import { dayLabel } from '@/lib/format'
import { problemText } from '@/lib/problem'
import { loadOf, plannedSets } from '@/convex/lib/strength'

/**
 * A planned workout, exercise by exercise. The body map shows what the
 * whole session works, or one exercise once it is picked, so the person
 * can see what each part is for before they go.
 */
export default function SessionScreen() {
  const theme = useTheme()
  const { planId } = useLocalSearchParams<{ planId: Id<'plans'> }>()
  const plan = usePlan(planId)
  const remove = useRemovePlan()
  const [picked, setPicked] = useState<number | null>(null)
  const today = useToday()
  const garmin = useGarminStatus()
  const sendToGarmin = useSendToGarmin()
  const [sending, setSending] = useState(false)

  if (plan === undefined) {
    return null
  }
  if (plan === null) {
    return (
      <View style={[styles.gone, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText themeColor="textSecondary">
          This is no longer in your plan.
        </ThemedText>
      </View>
    )
  }

  const lines = sessionLines(plan.details)
  const known = lines.flatMap((line) =>
    line.exercise === null
      ? []
      : [{ exercise: line.exercise, sets: plannedSets(line.rest) }],
  )
  const chosen: SessionLine | undefined =
    picked === null ? undefined : lines[picked]
  const load =
    chosen?.exercise != null ? loadOf(chosen.exercise) : muscleLoad(known)
  const when = [
    plan.minutes > 0 ? `${Math.round(plan.minutes)} min` : null,
    dayLabel(plan.day),
    plan.repeats ? 'every week' : null,
  ]
    .filter((part) => part !== null)
    .join(' · ')

  // Any workout written as lines can be logged set by set, known
  // exercises or not, and so can one already under way.
  const canStart =
    !plan.done &&
    plan.day <= today &&
    (lines.length > 0 || plan.startedAt !== undefined)

  const canSend =
    garmin?.connected === true &&
    garmin.takesWorkouts &&
    plan.kind === 'workout' &&
    !plan.done &&
    plan.day >= today

  const send = async () => {
    setSending(true)
    try {
      await sendToGarmin({ planId: plan._id, today })
    } catch (caught) {
      Alert.alert(
        'Could not send it to Garmin',
        problemText(caught, 'Check your connection and try again.'),
      )
    } finally {
      setSending(false)
    }
  }

  const confirmRemove = () => {
    Alert.alert(
      `Remove ${plan.title} from the plan?`,
      plan.repeats
        ? 'Only this one goes. To stop it repeating, ask the coach.'
        : undefined,
      [
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void remove({ planId: plan._id })
            router.back()
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    )
  }

  const chip = (label: string, index: number | null) => {
    const on = picked === index
    return (
      <Pressable
        key={label + String(index)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => setPicked(index)}
        style={[
          styles.chip,
          on
            ? { backgroundColor: theme.training }
            : { backgroundColor: theme.raised },
        ]}
      >
        <ThemedText
          type="label"
          style={on ? { color: theme.background } : undefined}
        >
          {label}
        </ThemedText>
      </Pressable>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      style={{ backgroundColor: theme.backgroundElement }}
    >
      <View style={styles.words}>
        <ThemedText type="label" themeColor="training">
          Planned training
        </ThemedText>
        <ThemedText type="title" accessibilityRole="header">
          {plan.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{when}</ThemedText>
      </View>

      {canStart && (
        <Button
          label={
            plan.startedAt === undefined
              ? 'Log sets as you go'
              : 'Back to your sets'
          }
          accessibilityHint="Each set you tick is saved straight away, so you can leave and come back"
          onPress={() =>
            router.push({ pathname: '/gym', params: { planId: plan._id } })
          }
        />
      )}

      {canSend && (
        <View style={styles.garmin}>
          {plan.onGarmin && (
            <ThemedText type="label" themeColor="textSecondary">
              On your Garmin for {dayLabel(plan.day)}
            </ThemedText>
          )}
          <Button
            kind={canStart ? 'quiet' : 'primary'}
            label={
              sending
                ? 'Sending to Garmin…'
                : plan.onGarmin
                  ? 'Send to Garmin again'
                  : 'Send to Garmin'
            }
            accessibilityHint="Puts this workout on your Garmin watch, on its day"
            disabled={sending}
            onPress={() => void send()}
          />
        </View>
      )}

      {known.length > 0 && (
        <>
          <BodyMap load={load} height={260} />
          <View style={styles.chips}>
            {chip('Whole session', null)}
            {lines.map((line, index) =>
              line.exercise === null ? null : chip(line.name, index),
            )}
          </View>
        </>
      )}

      {chosen?.exercise != null ? (
        <View style={styles.words}>
          <ThemedText type="heading">{chosen.name}</ThemedText>
          {chosen.rest !== '' && (
            <ThemedText type="label" themeColor="training">
              {chosen.rest}
            </ThemedText>
          )}
          <ThemedText>
            <ThemedText type="label">Works: </ThemedText>
            {chosen.exercise.primary
              .map((muscle) => MUSCLE_NAMES[muscle])
              .join(', ')}
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            {chosen.exercise.cues[0]}
          </ThemedText>
          <Button
            kind="quiet"
            label="How to do it, and your sets"
            onPress={() =>
              router.push({
                pathname: '/exercise',
                params: { name: chosen.name },
              })
            }
          />
        </View>
      ) : (
        <View style={styles.list}>
          {lines.length === 0
            ? plan.details !== '' && <ThemedText>{plan.details}</ThemedText>
            : lines.map((line, index) => (
                <Pressable
                  key={`${line.name}${String(index)}`}
                  accessibilityRole={line.exercise === null ? 'text' : 'button'}
                  disabled={line.exercise === null}
                  onPress={() => setPicked(index)}
                  style={[styles.line, { borderTopColor: theme.separator }]}
                >
                  <View style={styles.lineText}>
                    <ThemedText type="label">{line.name}</ThemedText>
                    {line.rest !== '' && (
                      <ThemedText themeColor="textSecondary">
                        {line.rest}
                      </ThemedText>
                    )}
                  </View>
                  {line.exercise !== null && (
                    <Icon
                      name="forward"
                      color={theme.textSecondary}
                      size={16}
                    />
                  )}
                </Pressable>
              ))}
        </View>
      )}

      <Button
        kind="quiet"
        label="Remove from the plan"
        onPress={confirmRemove}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: {
    padding: Spacing.four,
    paddingTop: Spacing.five,
    gap: Spacing.four,
  },
  gone: { flex: 1, padding: Spacing.five },
  garmin: { gap: Spacing.two },
  words: { gap: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 18,
    borderCurve: 'continuous',
  },
  list: { gap: 0 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lineText: { flex: 1, gap: 2 },
})
