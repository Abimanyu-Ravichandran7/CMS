ALTER TABLE "certificates" ADD COLUMN IF NOT EXISTS "grade" text;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN IF NOT EXISTS "center_name" text;--> statement-breakpoint
ALTER TABLE "activity_certificates" ADD COLUMN IF NOT EXISTS "department" text;--> statement-breakpoint
ALTER TABLE "activity_certificates" ADD COLUMN IF NOT EXISTS "grade" text;
