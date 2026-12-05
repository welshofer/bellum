const STORAGE_PREFIX = 'bellum.v1.';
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

export function readStorage<T>(
  key: string,
  fallback: T,
  validate?: (value: unknown) => value is T
): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return safeParseJSON(raw, fallback, validate);
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // Ignore restricted storage environments
  }
}
