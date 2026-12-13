import { Stack } from 'expo-router'
import { TabStack } from '@/components/tab-stack'

export default function ProgressLayout() {
  return (
    <TabStack title="Progress">
      <Stack.Screen
        name="badge"
        options={{
          presentation: 'formSheet',
          headerShown: false,
          // The second stop is for large text sizes, where the words
          // run past the short sheet. Scrolling pulls it up.
          sheetAllowedDetents: [0.55, 1],
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
        }}
      />
    </TabStack>
  )
}
