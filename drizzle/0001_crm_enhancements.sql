ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "year_of_passing" integer;
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "batch_timing" text;
CREATE INDEX IF NOT EXISTS "leads_year_of_passing_idx" ON "leads" USING btree ("year_of_passing");
CREATE INDEX IF NOT EXISTS "leads_batch_timing_idx" ON "leads" USING btree ("batch_timing");
DO $$ BEGIN
  ALTER TABLE "leads" ADD CONSTRAINT "leads_year_of_passing_check" CHECK ("year_of_passing" is null or "year_of_passing" between 1950 and 2100);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "leads" ADD CONSTRAINT "leads_batch_timing_check" CHECK ("batch_timing" is null or "batch_timing" in ('9 AM – 10 AM', '10 AM – 11 AM', '11 AM – 12 PM', '12 PM – 1 PM', '1 PM – 2 PM', '2 PM – 3 PM', '3 PM – 4 PM', '4 PM – 5 PM', '5 PM – 6 PM', '6 PM – 7 PM', '7 PM – 8 PM'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "batches" ADD COLUMN IF NOT EXISTS "batch_timing" text;
CREATE INDEX IF NOT EXISTS "batches_timing_idx" ON "batches" USING btree ("batch_timing");
DO $$ BEGIN
  ALTER TABLE "batches" ADD CONSTRAINT "batches_timing_check" CHECK ("batch_timing" is null or "batch_timing" in ('9 AM – 10 AM', '10 AM – 11 AM', '11 AM – 12 PM', '12 PM – 1 PM', '1 PM – 2 PM', '2 PM – 3 PM', '3 PM – 4 PM', '4 PM – 5 PM', '5 PM – 6 PM', '6 PM – 7 PM', '7 PM – 8 PM'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "hiring_interviews" ADD COLUMN IF NOT EXISTS "attendance_status" text DEFAULT 'interview_scheduled' NOT NULL;
UPDATE "hiring_interviews"
SET "attendance_status" = CASE
  WHEN "result" = 'cancelled' THEN 'interview_cancelled'
  WHEN "result" = 'no_show' THEN 'interview_not_attended'
  WHEN "result" IN ('passed', 'failed') THEN 'interview_attended'
  ELSE 'interview_scheduled'
END
WHERE "attendance_status" = 'interview_scheduled' AND "result" <> 'scheduled';
CREATE INDEX IF NOT EXISTS "hiring_interviews_attendance_idx" ON "hiring_interviews" USING btree ("attendance_status");
DO $$ BEGIN
  ALTER TABLE "hiring_interviews" ADD CONSTRAINT "hiring_interviews_attendance_check" CHECK ("attendance_status" in ('interview_scheduled', 'interview_attended', 'interview_not_attended', 'interview_rescheduled', 'interview_cancelled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
