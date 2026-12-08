import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const cameraDashboardState = pgTable("camera_dashboard_state", {
  id: text("id").primaryKey(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
