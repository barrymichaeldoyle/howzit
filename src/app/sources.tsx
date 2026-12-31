import { useRouter } from 'expo-router'
import { Linking, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Screen } from '@/components/screen'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { SOURCE_GROUPS } from '@/lib/sources'

/** What the targets and the general advice are based on, with links. */
export default function SourcesScreen() {
  const router = useRouter()
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      }
    >
      <View style={styles.intro}>
        <ThemedText
          type="title"
          accessibilityRole="header"
          // Already 34 pt, so past 1.5x it fills the screen on its own.
          maxFontSizeMultiplier={1.5}
        >
          Sources
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          Where the targets and guides in Howzit come from. They are starting
          points worked out from averages, not medical advice.
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          The coach is an AI model. Its replies and food estimates are general
          guidance and can be wrong. Check anything medical with a doctor or
          dietitian.
        </ThemedText>
      </View>
      {SOURCE_GROUPS.map(({ title, use, sources }) => (
        <SettingsGroup key={title} title={title} footer={use}>
          {sources.map((source) => (
            <SettingsRow
              key={source.url}
              label={source.title}
              detail={source.publisher}
              accessibilityHint="Opens the page in your browser"
              onPress={() => void Linking.openURL(source.url)}
            />
          ))}
        </SettingsGroup>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  intro: { gap: Spacing.two },
  footer: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two },
})
