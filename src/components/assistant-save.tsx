import { StyleSheet, View } from 'react-native'
import { Icon } from '@/components/icon'
import { LoggedCard } from '@/components/logged-card'
import { PlanCard, WeightCard, WorkoutCard } from '@/components/saved-cards'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { AssistantSave } from '@/hooks/use-coach'
import { useTheme } from '@/hooks/use-theme'

/** The cards for what was saved, by a coach reply or an assistant. */
export function SavedCards({
  saved,
  latest,
  onChange,
}: {
  saved: Pick<AssistantSave, 'logged' | 'workouts' | 'weights' | 'plans'>
  // The newest food card also says where the day stands.
  latest: boolean
  onChange: (description: string) => void
}) {
  return (
    <>
      {saved.logged !== null && (
        <LoggedCard
          entries={saved.logged.entries}
          removed={saved.logged.removed}
          latest={latest}
          onChange={onChange}
        />
      )}
      {saved.workouts.length > 0 && <WorkoutCard workouts={saved.workouts} />}
      {saved.weights.length > 0 && <WeightCard weights={saved.weights} />}
      {saved.plans.length > 0 && <PlanCard plans={saved.plans} />}
    </>
  )
}

/**
 * What an AI assistant saved, in the chat at the time it did. A quiet
 * line and not a bubble, since nobody said it here.
 */
export function AssistantSaved({
  save,
  time,
  latest,
  onChange,
}: {
  save: AssistantSave
  time: string | null
  latest: boolean
  onChange: (description: string) => void
}) {
  const theme = useTheme()
  const from = `From ${save.assistant ?? 'your AI assistant'}`
  const carded =
    save.logged !== null ||
    save.workouts.length + save.weights.length + save.plans.length > 0
  // Everything on it was removed since, and the log says so already.
  if (!carded && save.notes.length === 0) {
    return null
  }
  return (
    <View style={styles.save}>
      <View style={styles.line}>
        <Icon name="sparkles" color={theme.textSecondary} size={14} />
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={styles.words}
        >
          {time === null ? from : `${from}, ${time}`}
        </ThemedText>
      </View>
      <SavedCards saved={save} latest={latest} onChange={onChange} />
      {save.notes.map((note) => (
        <ThemedText key={note} type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  save: { gap: Spacing.two },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  words: { flexShrink: 1 },
})
