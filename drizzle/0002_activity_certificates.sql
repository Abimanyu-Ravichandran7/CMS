-- Activity certificates (internships, workshops, webinars, seminars) and the
-- batches they are issued in: the certificate generator (certgen) merged into
-- the CRM. Schema: src/server/db/schema/activityCertificates.ts.
CREATE TABLE IF NOT EXISTS "certificate_batches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"field" text,
	"source_file_name" text,
	"row_count" integer DEFAULT 0 NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "certificate_batches_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "certificate_batches_kind_check" CHECK ("certificate_batches"."kind" in ('internship', 'workshop', 'webinar', 'seminar'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "certificate_batches_created_idx" ON "certificate_batches" USING btree ("created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "activity_certificates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"batch_id" uuid,
	"reference_number" text NOT NULL,
	"verify_code" text NOT NULL,
	"kind" text NOT NULL,
	"recipient_name" text NOT NULL,
	"institution" text,
	"field" text,
	"start_date" text NOT NULL,
	"end_date" text,
	"issued_on" text NOT NULL,
	"email" text,
	"phone" text,
	"external_id" text,
	"student_id" uuid,
	"status" text DEFAULT 'issued' NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by_id" uuid,
	"revoke_reason" text,
	"email_status" text,
	"emailed_at" timestamp with time zone,
	"email_error" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "activity_certificates_batch_id_certificate_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."certificate_batches"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "activity_certificates_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "activity_certificates_revoked_by_id_users_id_fk" FOREIGN KEY ("revoked_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "activity_certificates_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action,
	CONSTRAINT "activity_certificates_kind_check" CHECK ("activity_certificates"."kind" in ('internship', 'workshop', 'webinar', 'seminar')),
	CONSTRAINT "activity_certificates_status_check" CHECK ("activity_certificates"."status" in ('issued', 'revoked')),
	CONSTRAINT "activity_certificates_email_status_check" CHECK ("activity_certificates"."email_status" is null or "activity_certificates"."email_status" in ('not_sent', 'sent', 'failed')),
	CONSTRAINT "activity_certificates_start_date" CHECK ("activity_certificates"."start_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "activity_certificates_issued_on" CHECK ("activity_certificates"."issued_on" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "activity_certificates_end_date" CHECK ("activity_certificates"."end_date" is null or ("activity_certificates"."end_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$' and "activity_certificates"."end_date" >= "activity_certificates"."start_date")),
	CONSTRAINT "activity_certificates_revoked" CHECK ("activity_certificates"."status" <> 'revoked' or ("activity_certificates"."revoked_at" is not null and "activity_certificates"."revoke_reason" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "activity_certificates_reference_unique" ON "activity_certificates" USING btree ("reference_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activity_certificates_batch_idx" ON "activity_certificates" USING btree ("batch_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activity_certificates_student_idx" ON "activity_certificates" USING btree ("student_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "activity_certificates_issued_idx" ON "activity_certificates" USING btree ("issued_on");
