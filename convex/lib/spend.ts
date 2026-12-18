// What the coach cost in a day, and who stands out. Every figure includes
// the tax paid on buying API credits.

export const CREDIT_TAX = 0.15
// Above this a person costs more in a day than a month of Plus brings in
// on a quiet month, so it is worth a look.
export const PERSON_ALERT_USD = 1
export const DAY_ALERT_USD = 20
// About the least a Plus subscriber brings in a month after Apple's 30%:
// yearly in South Africa, R899.99, is close to $2.90 a month. Above this
// over 30 days, a person costs more than they could be paying.
export const MONTH_ALERT_USD = 3

type Reply = { profileId: string; costUsd?: number | undefined }

export type SpendReport = {
  totalUsd: number
  replies: number
  people: number
  // Everyone above the per-person line, most expensive first.
  standouts: { profileId: string; usd: number; replies: number }[]
}

export function spendReport(
  replies: Reply[],
  personLine = PERSON_ALERT_USD,
): SpendReport {
  const byPerson = new Map<string, { usd: number; replies: number }>()
  let total = 0
  let costed = 0
  for (const reply of replies) {
    if (reply.costUsd === undefined) {
      continue
    }
    const usd = reply.costUsd * (1 + CREDIT_TAX)
    total += usd
    costed += 1
    const person = byPerson.get(reply.profileId) ?? { usd: 0, replies: 0 }
    person.usd += usd
    person.replies += 1
    byPerson.set(reply.profileId, person)
  }
  return {
    totalUsd: total,
    replies: costed,
    people: byPerson.size,
    standouts: [...byPerson]
      .filter(([, person]) => person.usd > personLine)
      .map(([profileId, person]) => ({ profileId, ...person }))
      .toSorted((a, b) => b.usd - a.usd),
  }
}

/** Whether the day is worth an email. */
export function worthAlerting(report: SpendReport): boolean {
  return report.totalUsd > DAY_ALERT_USD || report.standouts.length > 0
}

const usd = (value: number) => `$${value.toFixed(2)}`

export function spendText(report: SpendReport): string {
  const lines = [
    `The coach cost ${usd(report.totalUsd)} in the last 24 hours, including ${CREDIT_TAX * 100}% tax on credits: ${report.replies} replies to ${report.people} people.`,
  ]
  if (report.totalUsd > DAY_ALERT_USD) {
    lines.push(
      `That is above the ${usd(DAY_ALERT_USD)} a day this email watches for.`,
    )
  }
  if (report.standouts.length > 0) {
    lines.push('', `People above ${usd(PERSON_ALERT_USD)}:`)
    for (const person of report.standouts) {
      lines.push(
        `- ${person.profileId}: ${usd(person.usd)} over ${person.replies} replies`,
      )
    }
  }
  return lines.join('\n')
}

/**
 * The weekly look at the last 30 days: who cost more than a subscription
 * brings in. `plans` says which plan each of them is on now.
 */
export function monthText(
  report: SpendReport,
  plans: Map<string, string>,
): string {
  const lines = [
    `The coach cost ${usd(report.totalUsd)} in the last 30 days, including ${CREDIT_TAX * 100}% tax on credits: ${report.replies} replies to ${report.people} people.`,
  ]
  if (report.standouts.length === 0) {
    return lines[0] ?? ''
  }
  lines.push(
    '',
    `People above ${usd(MONTH_ALERT_USD)}, about the least a month of Plus brings in after Apple's cut:`,
  )
  for (const person of report.standouts) {
    const plan = plans.get(person.profileId) ?? 'unknown plan'
    lines.push(
      `- ${person.profileId} (${plan}): ${usd(person.usd)} over ${person.replies} replies`,
    )
  }
  return lines.join('\n')
}
