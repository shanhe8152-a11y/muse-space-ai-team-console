// Drizzle schema for CEO 的 AI 团队工作台.
//
// teammates: the AI teammates shown sitting at their desks. Appearance
// (hair style / hair color / shirt color) is stored so each cartoon figure
// keeps its look; online + status_text are maintained by hand in the UI.
// api_status records how the teammate is reached (already connected /
// connected via API / operated on the user's desktop / not connected yet).
// API keys themselves are never stored here — they live in the secure vault.
// tasks: the task board. A task may be unassigned (teammate_id null) when
// its teammate was removed. "手头 N 个活" is derived from open tasks.
// meta: one-row flags (e.g. whether the initial team has been seeded).

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const teammates = sqliteTable("teammates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role").notNull().default(""),
  statusText: text("status_text").notNull().default("空闲中"),
  online: integer("online").notNull().default(1),
  apiStatus: text("api_status", {
    enum: ["not_connected", "connected_api", "desktop", "connected"],
  })
    .notNull()
    .default("not_connected"),
  hairStyle: text("hair_style", { enum: ["short", "long", "bun", "bow"] })
    .notNull()
    .default("short"),
  hairColor: text("hair_color").notNull().default("#2b2b30"),
  shirtColor: text("shirt_color").notNull().default("#1f6f5b"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  note: text("note").notNull().default(""),
  teammateId: integer("teammate_id"),
  status: text("status", { enum: ["open", "done"] }).notNull().default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

// 办公室群聊: CEO is CEO, ikun the secretary, everyone else staff.
// kind: casual = idle chatter (local simulated replies), task = a CEO
// assignment awaiting a real AI reply (status pending until the reply is
// posted and the task message flipped to done), reply = the real AI reply,
// system = notices (e.g. the welcome message).
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sender: text("sender", {
    enum: ["CEO", "ikun", "WorkBuddy", "ChatGPT", "DeepSeek", "Gemini", "Claude", "Seedance"],
  }).notNull(),
  role: text("role", { enum: ["CEO", "秘书", "员工"] }).notNull(),
  text: text("text").notNull(),
  kind: text("kind", { enum: ["casual", "task", "reply", "system"] })
    .notNull()
    .default("casual"),
  status: text("status", { enum: ["done", "pending"] }).notNull().default("done"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
