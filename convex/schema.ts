import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  progress: defineTable({
    userId: v.string(),
    data: v.string(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  pmlePublicProgress: defineTable({
    keyHash: v.string(),
    data: v.string(),
    updatedAt: v.number(),
    windowStart: v.number(),
    writesInWindow: v.number(),
  }).index("by_keyHash", ["keyHash"]),
});
