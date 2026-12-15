/**
 * The address an AI assistant connects to. Convex serves HTTP routes from
 * the deployment's `.convex.site` host, the twin of the `.convex.cloud`
 * one the app talks to.
 */
export function mcpUrl(convexUrl: string): string {
  const url = new URL(convexUrl)
  url.hostname = url.hostname.replace(/\.convex\.cloud$/, '.convex.site')
  url.pathname = '/mcp'
  return url.toString()
}
