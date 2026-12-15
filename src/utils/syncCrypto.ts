const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const KEY_BODY_LENGTH = 20;
const CROCKFORD_BODY_RE = /^[0-9A-HJKMNP-TV-Z]{20}$/;

function formatKeyBody(body: string): string {
  return `PMLE-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}-${body.slice(16, 20)}`;
}

/** Generate a 100-bit (20-char Crockford Base32) sync key formatted with the PMLE prefix. */
export function generateSyncKey(): string {
  const bytes = new Uint8Array(KEY_BODY_LENGTH);
  crypto.getRandomValues(bytes);
  let body = '';
  for (let i = 0; i < KEY_BODY_LENGTH; i += 1) {
    // 256 is an exact multiple of 32, so modulo 32 is uniform.
    body += CROCKFORD_ALPHABET[bytes[i] & 31];
  }
  return formatKeyBody(body);
}

/**
 * Normalize a user-supplied or URL-supplied sync key to canonical PMLE-XXXX-XXXX-XXXX-XXXX-XXXX form.
 * Returns empty string if the input is not a valid 20-char Crockford Base32 key.
 */
export function normalizeSyncKey(raw: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().toUpperCase();
  const compact = trimmed.replace(/[\s-]+/g, '');
  let body = compact;
  if (trimmed.startsWith('PMLE-') || trimmed.startsWith('PMLE_') || trimmed.startsWith('PMLE ')) {
    body = compact.slice(4);
  } else if (compact.startsWith('PMLE') && compact.length === 4 + KEY_BODY_LENGTH) {
    body = compact.slice(4);
  }

  const canonical = body.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (canonical.length !== KEY_BODY_LENGTH || !CROCKFORD_BODY_RE.test(canonical)) {
    return '';
  }
  return formatKeyBody(canonical);
}

/** True when raw normalizes to a valid 100-bit PMLE sync key. */
export function isValidSyncKey(raw: string): boolean {
  return normalizeSyncKey(raw) !== '';
}

/** Compute the SHA-256 hex digest of the normalized sync key. */
export async function hashSyncKey(key: string): Promise<string> {
  const normalized = normalizeSyncKey(key);
  if (!normalized) {
    throw new Error('Invalid sync key');
  }
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/** Build a shareable magic link carrying the normalized key in the URL fragment. */
export function buildMagicSyncUrl(key: string): string {
  const normalized = normalizeSyncKey(key);
  if (!normalized) {
    throw new Error('Invalid sync key');
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  return `${origin}${pathname}#sync=${normalized}`;
}

/**
 * Read `#sync=...` from window.location.hash, wipe the fragment from browser history immediately,
 * and return the validated normalized key or null.
 */
export function consumeMagicSyncHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) {
    return null;
  }

  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const rawFragment = hash.slice('#sync='.length);
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawFragment);
  } catch {
    return null;
  }

  const normalized = normalizeSyncKey(decoded);
  return normalized || null;
}
