import type { StringKey } from '../i18n/strings'

export interface AgoLabel {
  key: StringKey
  params: { n: number }
}

/**
 * How long ago a stock row was written, as an i18n key + count.
 * Returns null when there is no usable timestamp — and CLAUDE.md §2 says no stock claim
 * renders without one, so the caller must fall back to "Stock not known".
 */
export function agoLabel(lastUpdatedAt: string | null, now: Date): AgoLabel | null {
  if (!lastUpdatedAt) return null
  const then = new Date(lastUpdatedAt).getTime()
  if (Number.isNaN(then)) return null

  const minutes = Math.floor((now.getTime() - then) / 60_000)
  if (minutes < 1) return { key: 'time.justNow', params: { n: 0 } }
  if (minutes < 60) return { key: 'time.minutesAgo', params: { n: minutes } }

  const hours = Math.floor(minutes / 60)
  if (hours < 48) return { key: 'time.hoursAgo', params: { n: hours } }
  return { key: 'time.daysAgo', params: { n: Math.floor(hours / 24) } }
}
