export type DateLike =
  | Date
  | string
  | number
  | { toDate?: () => Date }
  | { seconds?: number; _seconds?: number; nanoseconds?: number; _nanoseconds?: number }
  | null
  | undefined

/**
 * Normalizes any timestamp shape found in Firestore (ISO string, Date, numeric
 * epoch, Firestore Timestamp instance, or a serialized { seconds } object)
 * into a valid Date, or null when the value cannot be parsed.
 */
export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null
    const parsed = new Date(trimmed)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null
    // Accept both Unix seconds and millisecond epochs.
    const ms = value > 0 && value < 1e12 ? value * 1000 : value
    const parsed = new Date(ms)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    if (typeof record.toDate === "function") {
      try {
        const converted = (record.toDate as () => Date).call(value)
        if (converted instanceof Date && !Number.isNaN(converted.getTime())) {
          return converted
        }
      } catch {
        // Fall through to the plain { seconds } representation.
      }
    }

    const rawSeconds = record.seconds ?? record._seconds
    if (typeof rawSeconds === "number" && Number.isFinite(rawSeconds)) {
      const nanos = Number(record.nanoseconds ?? record._nanoseconds ?? 0)
      const converted = new Date(rawSeconds * 1000 + (Number.isFinite(nanos) ? Math.floor(nanos / 1_000_000) : 0))
      return Number.isNaN(converted.getTime()) ? null : converted
    }
  }

  return null
}

export interface DatedRecord {
  createdAt?: unknown
  updatedAt?: unknown
  lastUpdate?: unknown
  registrationDate?: unknown
}

function validDate(value: unknown): Date | null {
  const date = toDate(value)
  if (!date) return null
  // Timestamp.fromMillis(0) is the sentinel used for legacy records that had
  // no usable date; treat it as "unknown" rather than Jan 1 1970.
  return date.getTime() > 0 ? date : null
}

/**
 * Registration date with graceful fallbacks for legacy records that used
 * `registrationDate` or `lastUpdate` instead of `createdAt`.
 */
export function getRegisteredDate(record?: DatedRecord | null): Date | null {
  if (!record) return null
  return (
    validDate(record.createdAt) ??
    validDate(record.registrationDate) ??
    validDate(record.lastUpdate) ??
    validDate(record.updatedAt)
  )
}

/**
 * Last activity date with fallbacks for records that only stored `lastUpdate`
 * or never wrote `updatedAt`.
 */
export function getUpdatedDate(record?: DatedRecord | null): Date | null {
  if (!record) return null
  return (
    validDate(record.updatedAt) ??
    validDate(record.lastUpdate) ??
    validDate(record.createdAt) ??
    validDate(record.registrationDate)
  )
}

/**
 * Sorts newest registrations first. Records without a parseable date are
 * pushed to the bottom instead of jumping to the top or throwing.
 */
export function compareNewestFirst<T extends DatedRecord>(
  a: T,
  b: T,
  tieBreaker?: (a: T, b: T) => number
): number {
  const aTime = getRegisteredDate(a)?.getTime() ?? Number.NEGATIVE_INFINITY
  const bTime = getRegisteredDate(b)?.getTime() ?? Number.NEGATIVE_INFINITY
  if (aTime !== bTime) return bTime - aTime
  return tieBreaker ? tieBreaker(a, b) : 0
}

export function compareOldestFirst<T extends DatedRecord>(
  a: T,
  b: T,
  tieBreaker?: (a: T, b: T) => number
): number {
  const aTime = getRegisteredDate(a)?.getTime() ?? Number.POSITIVE_INFINITY
  const bTime = getRegisteredDate(b)?.getTime() ?? Number.POSITIVE_INFINITY
  if (aTime !== bTime) return aTime - bTime
  return tieBreaker ? tieBreaker(a, b) : 0
}

export function formatDate(
  value: unknown,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
  fallback = "—"
): string {
  const date = toDate(value)
  if (!date) return fallback
  return date.toLocaleDateString(undefined, options)
}

export function formatDateTime(value: unknown, fallback = "—"): string {
  const date = toDate(value)
  if (!date) return fallback
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

export function isRecentDate(value: unknown, withinMs = 7 * 24 * 60 * 60 * 1000): boolean {
  const date = toDate(value)
  if (!date) return false
  const diff = Date.now() - date.getTime()
  return diff >= 0 && diff <= withinMs
}
