import {
  Timestamp,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type UpdateData,
} from "firebase/firestore"

import { toDate } from "./dates"

/**
 * Incremented whenever the stored date format of consultantProfiles changes.
 * The admin directory normalizes legacy records once per schema version.
 */
export const REGISTRATION_DATE_SCHEMA_VERSION = 2

function isFirestoreTimestamp(value: unknown): boolean {
  if (value instanceof Timestamp) return true
  if (typeof value !== "object" || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.toDate === "function" &&
    typeof candidate.seconds === "number" &&
    typeof candidate.nanoseconds === "number"
  )
}

/**
 * Normalizes legacy consultant timestamp fields to Firestore Timestamps so
 * Firestore orderBy("createdAt", "desc") returns a true newest-first ordering
 * even when old records used ISO strings or omitted createdAt entirely.
 *
 * Returns the number of documents scanned and updated.
 */
export async function normalizeConsultantTimestamps(
  db: Firestore,
  options: { pageSize?: number; onProgress?: (scanned: number, updated: number) => void } = {}
): Promise<{ scanned: number; updated: number }> {
  const { pageSize = 400, onProgress } = options

  let scanned = 0
  let updated = 0
  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null

  while (true) {
    const baseQuery = collection(db, "consultantProfiles")
    const q: Query<DocumentData> = lastDoc
      ? query(baseQuery, orderBy("__name__"), startAfter(lastDoc), limit(pageSize))
      : query(baseQuery, orderBy("__name__"), limit(pageSize))

    const snapshot: QuerySnapshot<DocumentData> = await getDocs(q)
    if (snapshot.empty) break

    const batch = writeBatch(db)
    let batchUpdates = 0

    for (const docSnap of snapshot.docs) {
      scanned += 1
      const data = docSnap.data() as Record<string, unknown>
      const updates: UpdateData<DocumentData> = {}

      if (!isFirestoreTimestamp(data.createdAt)) {
        const parsedCreated =
          toDate(data.createdAt) ??
          toDate(data.registrationDate) ??
          toDate(data.lastUpdate) ??
          toDate(data.updatedAt)
        updates.createdAt = parsedCreated
          ? Timestamp.fromDate(parsedCreated)
          : Timestamp.fromMillis(0)
      }

      if (!isFirestoreTimestamp(data.updatedAt)) {
        const parsedUpdated = toDate(data.updatedAt ?? data.lastUpdate ?? data.createdAt)
        if (parsedUpdated) {
          updates.updatedAt = Timestamp.fromDate(parsedUpdated)
        }
      }

      if (data.lastUpdate !== undefined && !isFirestoreTimestamp(data.lastUpdate)) {
        const parsedLastUpdate = toDate(data.lastUpdate)
        if (parsedLastUpdate) {
          updates.lastUpdate = Timestamp.fromDate(parsedLastUpdate)
        }
      }

      if (Object.keys(updates).length > 0) {
        batch.update(docSnap.ref, updates)
        batchUpdates += 1
      }
    }

    if (batchUpdates > 0) {
      await batch.commit()
      updated += batchUpdates
    }

    onProgress?.(scanned, updated)
    lastDoc = snapshot.docs[snapshot.docs.length - 1]
    if (snapshot.docs.length < pageSize) break
  }

  return { scanned, updated }
}
