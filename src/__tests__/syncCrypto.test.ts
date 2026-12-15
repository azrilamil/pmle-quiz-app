import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateSyncKey,
  normalizeSyncKey,
  isValidSyncKey,
  hashSyncKey,
  buildMagicSyncUrl,
  consumeMagicSyncHash,
} from '../utils/syncCrypto';

const CROCKFORD_RE = /^[0-9A-HJKMNP-TV-Z]+$/;

describe('syncCrypto', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('generates valid PMLE keys with 20 Crockford Base32 random characters (100 bits)', () => {
    const k1 = generateSyncKey();
    const k2 = generateSyncKey();

    expect(k1).not.toBe(k2);
    expect(k1.startsWith('PMLE-')).toBe(true);
    const body = k1.slice(5).replace(/-/g, '');
    expect(body).toHaveLength(20);
    expect(body).toMatch(CROCKFORD_RE);
    expect(body).not.toMatch(/[ILOU]/);
    expect(isValidSyncKey(k1)).toBe(true);
    expect(isValidSyncKey(k2)).toBe(true);
  });

  it('normalizes lowercase, whitespace, missing prefix, and Crockford lookalike characters', () => {
    const raw = '  pmle o1il abcd efgh jkmn pqrs  ';
    const normalized = normalizeSyncKey(raw);
    expect(normalized).toBe('PMLE-0111-ABCD-EFGH-JKMN-PQRS');
    expect(isValidSyncKey(raw)).toBe(true);

    // Without PMLE prefix and with 5-char grouping
    expect(normalizeSyncKey('01234-56789-abcde-fghjk')).toBe('PMLE-0123-4567-89AB-CDEF-GHJK');
    expect(isValidSyncKey('01234-56789-abcde-fghjk')).toBe(true);
  });

  it('rejects keys with wrong length or invalid Crockford characters like U', () => {
    expect(isValidSyncKey('')).toBe(false);
    expect(isValidSyncKey('PMLE-ABCD-EFGH')).toBe(false);
    expect(isValidSyncKey('PMLE-UUUU-ABCD-EFGH-JKMN-PQRS')).toBe(false);
    expect(isValidSyncKey('PMLE-ABCD-EFGH-JKMN-PQRS-TVW!')).toBe(false);
    expect(normalizeSyncKey('PMLE-UUUU-ABCD-EFGH-JKMN-PQRS')).toBe('');
  });

  it('hashes normalized keys deterministically with SHA-256 to 64 lowercase hex chars', async () => {
    const canonical = 'PMLE-0123-4567-89AB-CDEF-GHJK';
    const messy = 'pmle o123 4567 89ab cdef ghjk';
    const h1 = await hashSyncKey(canonical);
    const h2 = await hashSyncKey(messy);

    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);

    const hOther = await hashSyncKey('PMLE-9999-4567-89AB-CDEF-GHJK');
    expect(hOther).not.toBe(h1);
  });

  it('builds a magic sync URL preserving origin and pathname with #sync= fragment', () => {
    const key = 'pmle-0123-4567-89ab-cdef-ghjk';
    const url = buildMagicSyncUrl(key);
    expect(url).toBe(`${window.location.origin}${window.location.pathname}#sync=PMLE-0123-4567-89AB-CDEF-GHJK`);
  });

  it('consumes and immediately wipes #sync= hash from URL history', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    window.history.replaceState(null, '', '/?tab=1#sync=pmle-0123-4567-89ab-cdef-ghjk');
    replaceSpy.mockClear();

    const consumed = consumeMagicSyncHash();
    expect(consumed).toBe('PMLE-0123-4567-89AB-CDEF-GHJK');
    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/?tab=1');
    expect(window.location.hash).toBe('');
  });

  it('wipes invalid #sync= hashes and returns null, while leaving unrelated hashes untouched', () => {
    window.history.replaceState(null, '', '/#sync=bad-key');
    expect(consumeMagicSyncHash()).toBeNull();
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/#section-2');
    expect(consumeMagicSyncHash()).toBeNull();
    expect(window.location.hash).toBe('#section-2');
  });
});
