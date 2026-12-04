import type { MockDatabaseState } from "@/lib/domain/types";
import { createInitialMockDatabase } from "@/lib/seed/tembalang";

export const DEFAULT_MOCK_STORAGE_KEY = "tanggaltua_mock_db_v1";

const memoryFallbackStore = new Map<string, MockDatabaseState>();

function cloneDatabaseState(state: MockDatabaseState): MockDatabaseState {
  if (typeof structuredClone === "function") {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as MockDatabaseState;
}

function isValidMockDatabaseState(value: unknown): value is MockDatabaseState {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<MockDatabaseState>;
  const validCurrentUser =
    candidate.currentUserId === null || typeof candidate.currentUserId === "string";

  return (
    validCurrentUser &&
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.places) &&
    Array.isArray(candidate.menuItems) &&
    Array.isArray(candidate.priceEntries) &&
    Array.isArray(candidate.reviews) &&
    Array.isArray(candidate.crowdReports) &&
    Array.isArray(candidate.moderationReports)
  );
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function tryReadStorage(storage: Storage, key: string): { available: boolean; raw: string | null } {
  try {
    return { available: true, raw: storage.getItem(key) };
  } catch {
    return { available: false, raw: null };
  }
}

function tryWriteStorage(storage: Storage, key: string, payload: string): boolean {
  try {
    storage.setItem(key, payload);
    return true;
  } catch {
    return false;
  }
}

export interface MockDatabaseStore {
  load(): MockDatabaseState;
  save(state: MockDatabaseState): void;
  reset(): MockDatabaseState;
}

/**
 * Creates an SSR-safe persistent mock database store backed by `localStorage`
 * with automatic fallback to an in-memory map during SSR or restricted storage.
 */
export function createMockDatabaseStore(
  storageKey: string = DEFAULT_MOCK_STORAGE_KEY
): MockDatabaseStore {
  let useMemoryFallback = false;

  function saveSnapshot(
    state: MockDatabaseState,
    forceStorageAttempt: boolean
  ): MockDatabaseState {
    const snapshot = cloneDatabaseState(state);
    memoryFallbackStore.set(storageKey, snapshot);

    if (forceStorageAttempt || !useMemoryFallback) {
      const storage = getBrowserStorage();
      if (storage !== null) {
        const persisted = tryWriteStorage(storage, storageKey, JSON.stringify(snapshot));
        if (forceStorageAttempt) {
          useMemoryFallback = !persisted;
        } else if (!persisted) {
          useMemoryFallback = true;
        }
      }
    }

    return snapshot;
  }

  function save(state: MockDatabaseState): void {
    saveSnapshot(state, false);
  }

  function reset(): MockDatabaseState {
    const snapshot = saveSnapshot(createInitialMockDatabase(), true);
    return cloneDatabaseState(snapshot);
  }

  function load(): MockDatabaseState {
    if (!useMemoryFallback) {
      const storage = getBrowserStorage();
      if (storage !== null) {
        const readResult = tryReadStorage(storage, storageKey);
        if (readResult.available) {
          if (readResult.raw !== null) {
            try {
              const parsed: unknown = JSON.parse(readResult.raw);
              if (isValidMockDatabaseState(parsed)) {
                const snapshot = cloneDatabaseState(parsed);
                memoryFallbackStore.set(storageKey, snapshot);
                return cloneDatabaseState(snapshot);
              }
            } catch {
              // Fall through to clean re-seed when localStorage JSON is corrupted.
            }
          }
          return reset();
        }
      }
    }

    const inMemory = memoryFallbackStore.get(storageKey);
    if (inMemory) {
      return cloneDatabaseState(inMemory);
    }

    const fresh = createInitialMockDatabase();
    memoryFallbackStore.set(storageKey, cloneDatabaseState(fresh));
    return fresh;
  }

  return { load, save, reset };
}
