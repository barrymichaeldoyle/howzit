import { useAuth } from '@clerk/expo'
import { useConvexAuth } from 'convex/react'
import { Redirect, useRouter } from 'expo-router'
import { useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { needsAiAnswer, type AiAnswer } from '@/convex/lib/consent'
import { useAnswerAiConsent, useProfile } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { PRIVACY_URL } from '@/lib/links'
import { problemText } from '@/lib/problem'

const SENT: { icon: IconName; label: string; detail: string }[] = [
  {
    icon: 'chat',
    label: 'What you tell the coach',
    detail: 'Your messages, the photos you attach and your recent chat',
  },
  {
    icon: 'person',
    label: 'Your details',
    detail:
      'Name if you gave one, age, sex, height, weight, goals, country, and anything you add about your health or habits',
  },
  {
    icon: 'meal',
    label: 'Your log and plans',
    detail: 'Food, workouts, weigh-ins, events and the coach’s notes about you',
  },
  {
    icon: 'heart',
    label: 'Health data, only if you connect it',
    detail:
      'Sleep, steps, active energy, resting heart rate, HRV, workouts and weigh-ins from Apple Health or Garmin',
  },
]

/**
 * Asks before anything personal reaches the coach's model: what is sent,
 * to whom, and a yes or a no. Shown once, before onboarding or to an
 * account from before it was asked, and again from Profile to change it.
 */
export default function ConsentScreen() {
  const theme = useTheme()
  const router = useRouter()
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false })
  const { isAuthenticated } = useConvexAuth()
  const profile = useProfile()
  const answerConsent = useAnswerAiConsent()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isLoaded && !isSignedIn) {
    return <Redirect href="/sign-in" />
  }
  if (!isAuthenticated || profile === undefined || profile === null) {
    return null
  }
  const first = needsAiAnswer(profile)
  const agreed = profile.aiConsent?.answer === 'agreed'

  const answer = async (choice: AiAnswer) => {
    setSaving(true)
    setError(null)
    try {
      await answerConsent({ answer: choice })
    } catch (caught) {
      setError(problemText(caught, 'That did not save. Check your connection.'))
      setSaving(false)
      return
    }
    if (router.canGoBack()) {
      router.back()
    } else {
      router.replace('/')
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {error !== null && (
            <ThemedText
              type="label"
              themeColor="accent"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
          {agreed ? (
            <>
              <Button label="Done" onPress={() => router.back()} />
              <Button
                kind="quiet"
                label="Stop sharing with Anthropic"
                disabled={saving}
                onPress={() => void answer('declined')}
              />
            </>
          ) : (
            <>
              <Button
                label="I agree"
                disabled={saving}
                onPress={() => void answer('agreed')}
              />
              <Button
                kind="quiet"
                label={first ? 'I do not agree' : 'Keep it off'}
                disabled={saving}
                onPress={() => void answer('declined')}
              />
            </>
          )}
        </View>
      }
    >
      <ThemedText
        type="title"
        accessibilityRole="header"
        // Already 34 pt, so past 1.5x it pushes the list off screen.
        maxFontSizeMultiplier={1.5}
      >
        AI and your data
      </ThemedText>
      <ThemedText>
        Your coach is Claude, an AI model made by a company called Anthropic. To
        write its replies and estimate your food, Howzit sends Anthropic:
      </ThemedText>
      <Card style={styles.list}>
        {SENT.map(({ icon, label, detail }) => (
          <View key={label} style={styles.item}>
            <Icon name={icon} color={theme.accent} />
            <View style={styles.words}>
              <ThemedText type="label">{label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {detail}
              </ThemedText>
            </View>
          </View>
        ))}
      </Card>
      <ThemedText themeColor="textSecondary">
        Anthropic uses it to write the reply. It is not used to train AI, for
        advertising, or sold.{' '}
        <ThemedText
          themeColor="accent"
          accessibilityRole="link"
          onPress={() => void Linking.openURL(PRIVACY_URL)}
        >
          Privacy policy
        </ThemedText>
      </ThemedText>
      <ThemedText themeColor="textSecondary">
        {agreed
          ? 'You agreed to this. If you stop, the coach cannot reply. Your log, targets and progress stay.'
          : 'Without this the coach cannot reply, so food is not logged from messages. Your targets, gym log and progress still work. You can change your answer in Profile.'}
      </ThemedText>
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { gap: Spacing.three },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  words: { flex: 1, gap: 2 },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
})
