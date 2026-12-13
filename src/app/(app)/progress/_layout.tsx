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
          sheetAllowedDetents: [0.55],
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
        }}
      />
    </TabStack>
  )
}
