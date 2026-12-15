import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getProgress = query({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("progress")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    return record ? record.data : null;
  },
});

export const saveProgress = mutation({
  args: { userId: v.string(), data: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("progress")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        data: args.data,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("progress", {
        userId: args.userId,
        data: args.data,
        updatedAt: Date.now(),
      });
    }
    return { success: true };
  },
});
