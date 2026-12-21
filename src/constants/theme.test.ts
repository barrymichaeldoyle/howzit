import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Colors } from './theme'

// The sign-in screens are Clerk's native views, themed from this file at
// build time. It cannot import theme.ts, so this keeps the two in step.
const clerk = JSON.parse(readFileSync('clerk-theme.json', 'utf8')) as {
  colors: Record<string, string>
  darkColors: Record<string, string>
}

function expected(scheme: 'light' | 'dark'): Record<string, string> {
  const c = Colors[scheme]
  return {
    primary: c.accent,
    primaryForeground: c.onAccent,
    ring: c.accent,
    background: c.background,
    foreground: c.text,
    mutedForeground: c.textSecondary,
    input: c.backgroundElement,
    inputForeground: c.text,
    secondaryButtonBackground: c.backgroundElement,
    secondaryButtonForeground: c.text,
    border: c.separator,
    muted: c.raised,
    danger: c.danger,
    success: scheme === 'light' ? c.proteinInk : c.heatLow,
    warning: c.gold,
  }
}

describe('clerk-theme.json', () => {
  it('uses the light palette', () => {
    expect(clerk.colors).toEqual(expected('light'))
  })

  it('uses the dark palette', () => {
    expect(clerk.darkColors).toEqual(expected('dark'))
  })
})
