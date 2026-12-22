import { Link, Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useSearchMessages } from '@/hooks/use-coach'
import { useClock } from '@/hooks/use-today'
import { dayHeading, messageTime } from '@/lib/chat-time'

// Long enough that a word is finished before it is looked up, so the
// results do not churn with every letter.
const PAUSE_MS = 300

/** Search the whole chat. Part of Plus. */
export default function SearchScreen() {
  const clock = useClock()
  const [typed, setTyped] = useState('')
  const [words, setWords] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setWords(typed), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [typed])
  const found = useSearchMessages(words)

  return (
    <Screen titled>
      <Stack.Screen options={{ title: 'Search' }} />
      {found?.allowed === false ? (
        <ThemedText themeColor="textSecondary">
          Search is part of Plus.{' '}
          <Link href="/plus">
            <ThemedText themeColor="accent">See what Plus includes</ThemedText>
          </Link>
        </ThemedText>
      ) : (
        <>
          <Field
            label="Find in the chat"
            value={typed}
            onChangeText={setTyped}
            placeholder="Oats, deadlift, iron"
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {found !== undefined &&
            words.trim() !== '' &&
            found.results.length === 0 && (
              <ThemedText themeColor="textSecondary">
                Nothing in the chat matches that.
              </ThemedText>
            )}
          {found?.results.map((result) => {
            const time = messageTime(result.at, clock.hour24)
            const day = dayHeading(result.at, clock.today)
            return (
              <Card key={result._id} style={styles.result}>
                <ThemedText type="small" themeColor="textSecondary">
                  {`${result.role === 'user' ? 'You' : 'Coach'}, ${day}${time === null ? '' : ` at ${time}`}`}
                </ThemedText>
                <ThemedText numberOfLines={6}>{result.text}</ThemedText>
              </Card>
            )
          })}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  result: { gap: Spacing.one },
})
