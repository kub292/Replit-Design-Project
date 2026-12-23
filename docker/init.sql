CREATE TABLE IF NOT EXISTS "camera_dashboard_state" (
  "id" text PRIMARY KEY NOT NULL,
  "payload" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
