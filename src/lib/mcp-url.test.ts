import { describe, expect, it } from 'vitest'
import { mcpUrl } from './mcp-url'

describe('mcpUrl', () => {
  it('swaps the cloud host for the site host', () => {
    expect(mcpUrl('https://happy-otter-123.convex.cloud')).toBe(
      'https://happy-otter-123.convex.site/mcp',
    )
  })

  it('keeps a regional host', () => {
    expect(mcpUrl('https://happy-otter-123.eu-west-1.convex.cloud/')).toBe(
      'https://happy-otter-123.eu-west-1.convex.site/mcp',
    )
  })
})
