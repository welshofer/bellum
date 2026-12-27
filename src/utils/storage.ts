export const STORAGE_PREFIX = 'bellum.v1.';
const MAX_JSON_BYTES = 512_000;
const MAX_JSON_DEPTH = 24;

function stripDangerousKeys(value: unknown, depth = 0): unknown {
  if (depth > MAX_JSON_DEPTH) return null;
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = Object.create(null);
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      clean[k] = stripDangerousKeys(v, depth + 1);
    }
    return { ...clean };
  }
  return value;
}

export function safeParseJSON<T>(
  raw: string | null | undefined,
  fallback: T,
  validate?: (value: unknown) => value is T
): T {
  if (!raw || typeof raw !== 'string' || raw.length > MAX_JSON_BYTES) return fallback;
  try {
    const parsed = stripDangerousKeys(JSON.parse(raw), 0);
    if (validate) {
      return validate(parsed) ? parsed : fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStorage<T>(
  key: string,
  fallback: T,
  validate?: (value: unknown) => value is T
): T {
  const storage = getStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${key}`);
    return safeParseJSON(raw, fallback, validate);
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string' || serialized.length > MAX_JSON_BYTES) {
      return false;
    }
    storage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Strips BELLUM's storage key prefix and returns the logical key name,
 * or null if the key belongs to an unrelated app/origin entry.
 */
export function parsePrefixedStorageKey(rawKey: string | null): string | null {
  if (!rawKey || !rawKey.startsWith(STORAGE_PREFIX)) return null;
  const unprefixed = rawKey.slice(STORAGE_PREFIX.length);
  return unprefixed.length > 0 ? unprefixed : null;
}

/**
 * Subscribes to cross-tab window `storage` events scoped to BELLUM's prefix.
 * Emits the logical unprefixed key name (e.g. 'palette', 'lesson_bookmarks'),
 * or `null` when another tab invokes `localStorage.clear()`.
 */
export function subscribeStorageChanges(
  onKeyChange: (unprefixedKey: string | null) => void
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handler = (e: StorageEvent) => {
    if (e.key === null) {
      onKeyChange(null);
      return;
    }
    const key = parsePrefixedStorageKey(e.key);
    if (key) {
      onKeyChange(key);
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
