import * as Sentry from '@sentry/react-native'
import type { ComponentType } from 'react'

// Metro inlines EXPO_PUBLIC_ values only when read by their full name.
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN
// Off in development, where the red box already shows the error.
const on = dsn !== undefined && dsn !== '' && !__DEV__

/**
 * Crash reports only. Howzit holds health data, so a report carries the
 * error and where it happened, and nothing a person typed, logged or
 * photographed. Each option below closes one way that could leak in.
 */
export function startCrashReports(): void {
  if (!on) {
    return
  }
  Sentry.init({
    dsn,
    // No IP address, no cookies, no request headers.
    sendDefaultPii: false,
    // Both capture what is on screen, which is the log and the chat.
    attachScreenshot: false,
    attachViewHierarchy: false,
    // A failed request report would include the request itself.
    enableCaptureFailedRequests: false,
    // iOS keeps its own trail of requests with full URLs. A hang or a
    // native crash is reported from there and never passes through
    // `beforeBreadcrumb` below, so that trail has to be off at the source.
    enableNetworkBreadcrumbs: false,
    // No performance tracing. This is not analytics.
    tracesSampleRate: 0,
    beforeBreadcrumb: (crumb) => {
      // Console lines can quote a message or a log entry.
      if (crumb.category === 'console') {
        return null
      }
      // Keep that a request happened and how it ended, not what it held.
      if (crumb.category === 'fetch' || crumb.category === 'xhr') {
        const { method, status_code: status } = crumb.data ?? {}
        return { ...crumb, data: { method, status_code: status } }
      }
      return crumb
    },
    beforeSend: (event) => {
      // Reports are not tied to an account.
      delete event.user
      delete event.request
      return event
    },
  })
}

/** Wraps the root component. Does nothing while reports are off. */
export function withCrashReports<Props extends Record<string, unknown>>(
  Root: ComponentType<Props>,
): ComponentType<Props> {
  return on ? Sentry.wrap(Root) : Root
}
