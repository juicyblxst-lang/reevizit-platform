const STORAGE_PREFIX = "reevizit:consultation-checkout:idempotency:v2:";
const REFERENCE_PREFIX = "reevizit:consultation-checkout:idempotency-reference:v2:";

function createKey() {
  return typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : "rvz-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function fingerprintIdentity(identity) {
  const serialized = JSON.stringify(identity);
  if (globalThis.crypto?.subtle && typeof TextEncoder !== "undefined") {
    try {
      const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
      return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    } catch {
      // Fall through to a deterministic non-cryptographic storage fingerprint.
    }
  }
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(serialized)) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return hash.toString(16);
}

function getSessionStorage() {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * @param {Record<string, unknown>} identity
 * @param {string} [retryReference]
 * @param {{ fingerprint: string; key: string } | null} [fallbackState]
 */
export async function getOrCreateCheckoutIdempotencyKey(identity, retryReference = "", fallbackState = null) {
  const fingerprint = await fingerprintIdentity({ ...identity, retryReference: retryReference || null });
  const storageKey = STORAGE_PREFIX + fingerprint;
  const storage = getSessionStorage();
  if (storage && retryReference) {
    try {
      const previousReferenceKey = REFERENCE_PREFIX + retryReference;
      const previousStorageKey = storage.getItem(previousReferenceKey);
      if (previousStorageKey) storage.removeItem(previousStorageKey);
      storage.removeItem(previousReferenceKey);
    } catch {
      // Retrying remains safe even when cleanup is blocked by browser storage.
    }
  }
  if (storage) {
    try {
      const existing = storage.getItem(storageKey);
      if (existing && /^[A-Za-z0-9._:-]{16,128}$/.test(existing)) {
        return { key: existing, fingerprint, storageKey, persisted: true };
      }
      const key = createKey();
      storage.setItem(storageKey, key);
      return { key, fingerprint, storageKey, persisted: true };
    } catch {
      // Storage can be disabled by the browser; retain an in-memory retry key.
    }
  }
  if (fallbackState?.fingerprint === fingerprint && fallbackState.key) {
    return { key: fallbackState.key, fingerprint, storageKey, persisted: false };
  }
  return { key: createKey(), fingerprint, storageKey, persisted: false };
}

export function rememberCheckoutIdempotencyReference(reference, storageKey) {
  if (!reference || !storageKey) return;
  const storage = getSessionStorage();
  try {
    storage?.setItem(REFERENCE_PREFIX + reference, storageKey);
  } catch {
    // The idempotency key itself remains available for the current checkout.
  }
}

export function clearCheckoutIdempotencyForReference(reference) {
  if (!reference) return;
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    const referenceKey = REFERENCE_PREFIX + reference;
    const storageKey = storage.getItem(referenceKey);
    if (storageKey) storage.removeItem(storageKey);
    storage.removeItem(referenceKey);
  } catch {
    // Confirmation must not fail because browser storage is unavailable.
  }
}

export function clearCheckoutIdempotencyKey(storageKey) {
  if (!storageKey) return;
  const storage = getSessionStorage();
  try {
    storage?.removeItem(storageKey);
  } catch {
    // A future explicit retry can still proceed with a new in-memory key.
  }
}
