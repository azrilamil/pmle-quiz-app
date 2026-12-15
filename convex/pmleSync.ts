import { query, mutation } from "./_generated/server";
import { ConvexError, v } from "convex/values";

const KEY_HASH_RE = /^[a-f0-9]{64}$/;
const MAX_PAYLOAD_BYTES = 524_288;
const MAX_PROGRESS_KEYS = 1000;
const MAX_MOCK_HISTORY_ITEMS = 50;
const RATE_WINDOW_MS = 60_000;
const MAX_WRITES_PER_WINDOW = 30;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ALLOWED_TOP_KEYS = new Set([
  "version",
  "progress",
  "mockHistory",
  "examDate",
  "updatedAt",
]);
const ALLOWED_PROGRESS_KEYS = new Set([
  "interval",
  "repetition",
  "easiness",
  "nextReviewDate",
  "bookmarked",
]);
const DATE_YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasForbiddenKeyRecursive(value: unknown, depth = 0): boolean {
  if (depth > 20 || value === null || typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeyRecursive(item, depth + 1));
  }
  const keys = Object.getOwnPropertyNames(value);
  for (const key of keys) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    const child = (value as Record<string, unknown>)[key];
    if (hasForbiddenKeyRecursive(child, depth + 1)) {
      return true;
    }
  }
  return false;
}

function isValidIsoDateOnly(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const match = DATE_YYYY_MM_DD_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function assertValidKeyHash(keyHash: string): void {
  if (!KEY_HASH_RE.test(keyHash)) {
    throw new ConvexError("INVALID_KEY");
  }
}

function assertValidSyncPayload(raw: string): void {
  const byteLength = new TextEncoder().encode(raw).length;
  if (byteLength > MAX_PAYLOAD_BYTES) {
    throw new ConvexError("PAYLOAD_TOO_LARGE");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  if (!isPlainObject(parsed) || hasForbiddenKeyRecursive(parsed)) {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  const topKeys = Object.keys(parsed);
  if (topKeys.length !== ALLOWED_TOP_KEYS.size) {
    throw new ConvexError("INVALID_PAYLOAD");
  }
  for (const key of topKeys) {
    if (!ALLOWED_TOP_KEYS.has(key)) {
      throw new ConvexError("INVALID_PAYLOAD");
    }
  }

  if (parsed.version !== 2) {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  if (
    typeof parsed.updatedAt !== "number" ||
    !Number.isFinite(parsed.updatedAt) ||
    parsed.updatedAt <= 0
  ) {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  if (parsed.examDate !== null && !isValidIsoDateOnly(parsed.examDate)) {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  if (
    !Array.isArray(parsed.mockHistory) ||
    parsed.mockHistory.length > MAX_MOCK_HISTORY_ITEMS
  ) {
    throw new ConvexError("INVALID_PAYLOAD");
  }
  for (const item of parsed.mockHistory) {
    if (!isPlainObject(item) || typeof item.id !== "string" || !item.id) {
      throw new ConvexError("INVALID_PAYLOAD");
    }
  }

  if (!isPlainObject(parsed.progress)) {
    throw new ConvexError("INVALID_PAYLOAD");
  }
  const progressEntries = Object.entries(parsed.progress);
  if (progressEntries.length > MAX_PROGRESS_KEYS) {
    throw new ConvexError("INVALID_PAYLOAD");
  }

  for (const [questionId, entry] of progressEntries) {
    if (!questionId || !isPlainObject(entry)) {
      throw new ConvexError("INVALID_PAYLOAD");
    }
    for (const k of Object.keys(entry)) {
      if (!ALLOWED_PROGRESS_KEYS.has(k)) {
        throw new ConvexError("INVALID_PAYLOAD");
      }
    }
    if (
      typeof entry.interval !== "number" ||
      !Number.isFinite(entry.interval) ||
      typeof entry.repetition !== "number" ||
      !Number.isFinite(entry.repetition) ||
      typeof entry.easiness !== "number" ||
      !Number.isFinite(entry.easiness) ||
      typeof entry.nextReviewDate !== "string" ||
      entry.nextReviewDate.length === 0 ||
      Number.isNaN(Date.parse(entry.nextReviewDate))
    ) {
      throw new ConvexError("INVALID_PAYLOAD");
    }
    if (entry.bookmarked !== undefined && typeof entry.bookmarked !== "boolean") {
      throw new ConvexError("INVALID_PAYLOAD");
    }
  }
}

export const getPublicProgress = query({
  args: { keyHash: v.string() },
  handler: async (ctx, args) => {
    assertValidKeyHash(args.keyHash);
    const record = await ctx.db
      .query("pmlePublicProgress")
      .withIndex("by_keyHash", (q) => q.eq("keyHash", args.keyHash))
      .unique();
    return record ? record.data : null;
  },
});

export const savePublicProgress = mutation({
  args: { keyHash: v.string(), data: v.string() },
  handler: async (ctx, args) => {
    assertValidKeyHash(args.keyHash);
    assertValidSyncPayload(args.data);

    const existing = await ctx.db
      .query("pmlePublicProgress")
      .withIndex("by_keyHash", (q) => q.eq("keyHash", args.keyHash))
      .unique();

    const now = Date.now();

    if (existing) {
      const inWindow = now - existing.windowStart < RATE_WINDOW_MS;
      if (inWindow && existing.writesInWindow >= MAX_WRITES_PER_WINDOW) {
        throw new ConvexError("RATE_LIMITED");
      }
      await ctx.db.patch(existing._id, {
        data: args.data,
        updatedAt: now,
        windowStart: inWindow ? existing.windowStart : now,
        writesInWindow: inWindow ? existing.writesInWindow + 1 : 1,
      });
    } else {
      await ctx.db.insert("pmlePublicProgress", {
        keyHash: args.keyHash,
        data: args.data,
        updatedAt: now,
        windowStart: now,
        writesInWindow: 1,
      });
    }

    return { success: true };
  },
});
