// Offline-first workout storage (ADR-0008). The workout being logged lives in IndexedDB; every
// change bumps `rev`. A finished workout is pending while rev > syncedRev; flush() PUTs the whole
// document. Workouts in progress stay on the device until they're finished.
import type { WorkoutDocument } from '@hybridx/shared';
import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import { ApiError, api } from './api.ts';

interface LocalRecord {
  id: string;
  doc: WorkoutDocument;
  rev: number;
  syncedRev: number;
  /** Set when the server kept a newer copy and we replaced ours. */
  conflict?: boolean;
}

interface Schema extends DBSchema {
  workouts: { key: string; value: LocalRecord };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
const db = () =>
  (dbp ??= openDB<Schema>('hybridx', 1, {
    upgrade: (d) => void d.createObjectStore('workouts', { keyPath: 'id' }),
  }));

const listeners = new Set<() => void>();
export function onOutboxChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((fn) => fn());

export async function getLocal(id: string): Promise<LocalRecord | undefined> {
  return (await db()).get('workouts', id);
}

/** Save a change locally and queue it for the server. */
export async function saveLocal(doc: WorkoutDocument): Promise<void> {
  const d = await db();
  const tx = d.transaction('workouts', 'readwrite');
  const cur = await tx.store.get(doc.id);
  await tx.store.put({ id: doc.id, doc, rev: (cur?.rev ?? 0) + 1, syncedRev: cur?.syncedRev ?? 0 });
  await tx.done;
  emit();
  void flush();
}

export async function pendingCount(): Promise<number> {
  return (await (await db()).getAll('workouts')).filter(isPending).length;
}

export async function removeLocal(id: string): Promise<void> {
  await (await db()).delete('workouts', id);
  emit();
}

export interface SaveResponse {
  workout: WorkoutDocument;
  records: Array<{ exerciseId: string; kind: string; value: number }>;
}

const isPending = (r: LocalRecord) => r.doc.endedAt != null && r.rev > r.syncedRev;

let flushing: Promise<void> | null = null;
let again = false;

/** Push every pending workout. Safe to call often; concurrent calls share one run. */
export function flush(): Promise<void> {
  // A change saved while a run is in flight gets its own pass afterwards.
  if (flushing) {
    again = true;
    return flushing;
  }
  return (flushing = (async () => {
    try {
      // navigator.onLine lags and lies; a failed request is the real signal.
      const d = await db();
      for (const rec of await d.getAll('workouts')) {
        if (!isPending(rec)) continue;
        const sentRev = rec.rev;
        try {
          const res = await api<SaveResponse>(`/api/workouts/${rec.id}`, {
            method: 'PUT',
            body: rec.doc,
          });
          const cur = await d.get('workouts', rec.id);
          if (!cur) continue;
          // Keep local edits made while the request was in flight; adopt the server version.
          await d.put('workouts', {
            ...cur,
            doc: { ...cur.doc, version: res.workout.version },
            syncedRev: Math.max(cur.syncedRev, sentRev),
          });
          lastRecords.set(rec.id, res.records);
        } catch (e) {
          if (e instanceof ApiError && e.status === 409) {
            const server = await api<WorkoutDocument>(`/api/workouts/${rec.id}`);
            await d.put('workouts', {
              id: rec.id,
              doc: server,
              rev: 0,
              syncedRev: 0,
              conflict: true,
            });
          } else if (e instanceof ApiError && e.status === 400) {
            // Invalid documents will never succeed; keep them locally but stop retrying.
            await d.put('workouts', { ...rec, syncedRev: rec.rev });
            console.error('workout rejected by server', e.detail);
          } else {
            break; // offline or server down: try again later
          }
        }
      }
    } finally {
      flushing = null;
      emit();
      if (again) {
        again = false;
        void flush();
      }
    }
  })());
}

/** PRs reported by the last successful save of a workout. */
export const lastRecords = new Map<string, SaveResponse['records']>();

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flush());
  setInterval(() => void flush(), 30_000);
}
