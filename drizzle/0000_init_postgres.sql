CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'staff' NOT NULL,
	"account_type" text DEFAULT 'team' NOT NULL,
	"job_role" text,
	"permissions" jsonb NOT NULL,
	"revoked_permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"disabled_modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"token_version" integer DEFAULT 0 NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	"staff_code" text,
	"designation" text,
	"department" text,
	"employment_type" text,
	"joined_on" text,
	"specialisation" text,
	"bio" text,
	"photo_key" text,
	"photo_mime" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "users_role_check" CHECK ("users"."role" in ('owner', 'staff')),
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower(trim("users"."email"))),
	CONSTRAINT "users_failed_login_nonneg" CHECK ("users"."failed_login_count" >= 0),
	CONSTRAINT "users_token_version_nonneg" CHECK ("users"."token_version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "institute_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"name" text NOT NULL,
	"legal_name" text,
	"tagline" text,
	"logo_url" text,
	"email" text,
	"phone" text,
	"website" text,
	"address" text,
	"tax_id" text,
	"cin" text,
	"receipt_note" text,
	"receipt_terms" text,
	"signatory_name" text,
	"bill_start_number" integer DEFAULT 848 NOT NULL,
	"receipt_logo_key" text,
	"signature_key" text,
	"timezone" text NOT NULL,
	"currency" text NOT NULL,
	"locale" text NOT NULL,
	"fiscal_year_start_month" integer DEFAULT 4 NOT NULL,
	"week_starts_on" integer DEFAULT 1 NOT NULL,
	"student_code_prefix" text DEFAULT 'STU' NOT NULL,
	"admission_number_prefix" text DEFAULT 'ADM' NOT NULL,
	"receipt_number_prefix" text DEFAULT 'RCT' NOT NULL,
	"lead_code_prefix" text DEFAULT 'LEAD' NOT NULL,
	"expense_code_prefix" text DEFAULT 'EXP' NOT NULL,
	"expense_approval_required" boolean DEFAULT false NOT NULL,
	"due_reminder_days" integer DEFAULT 3 NOT NULL,
	"unassigned_alert_days" integer DEFAULT 7 NOT NULL,
	"report_recipients" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "institute_settings_singleton" CHECK ("institute_settings"."id" = 'default'),
	CONSTRAINT "institute_settings_fy_month" CHECK ("institute_settings"."fiscal_year_start_month" between 1 and 12),
	CONSTRAINT "institute_settings_week_start" CHECK ("institute_settings"."week_starts_on" between 0 and 6),
	CONSTRAINT "institute_settings_currency" CHECK (length("institute_settings"."currency") = 3)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"summary" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"request_id" text,
	"ip" text,
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"requested_ip" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "password_tokens_purpose_check" CHECK ("password_tokens"."purpose" in ('reset', 'activate'))
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"family_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"replaced_by_id" text,
	"user_agent" text,
	"ip" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_filters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"name" text NOT NULL,
	"params" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sequences" (
	"name" text NOT NULL,
	"year" integer NOT NULL,
	"value" integer NOT NULL,
	CONSTRAINT "sequences_name_year_pk" PRIMARY KEY("name","year"),
	CONSTRAINT "sequences_value_positive" CHECK ("sequences"."value" > 0)
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"industry" text,
	"notes" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"duration_weeks" integer,
	"standard_fee_minor" bigint NOT NULL,
	"modules" jsonb NOT NULL,
	"placement_track" text,
	"default_admission_fee_minor" bigint,
	"default_instalment_count" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "courses_fee_nonneg" CHECK ("courses"."standard_fee_minor" >= 0),
	CONSTRAINT "courses_admission_fee_range" CHECK ("courses"."default_admission_fee_minor" is null or ("courses"."default_admission_fee_minor" >= 0 and "courses"."default_admission_fee_minor" <= "courses"."standard_fee_minor")),
	CONSTRAINT "courses_instalments_range" CHECK ("courses"."default_instalment_count" is null or "courses"."default_instalment_count" between 0 and 60),
	CONSTRAINT "courses_duration_positive" CHECK ("courses"."duration_weeks" is null or "courses"."duration_weeks" > 0),
	CONSTRAINT "courses_track_check" CHECK ("courses"."placement_track" is null or "courses"."placement_track" in ('technical', 'non_technical', 'both'))
);
--> statement-breakpoint
CREATE TABLE "expense_categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"track" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "job_categories_track_check" CHECK ("job_categories"."track" in ('technical', 'non_technical'))
);
--> statement-breakpoint
CREATE TABLE "lead_sources" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_code" text NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"phone_normalized" text NOT NULL,
	"email" text,
	"address" text,
	"city" text,
	"date_of_birth" text,
	"emergency_contact_name" text,
	"emergency_contact_phone" text,
	"notes" text,
	"gender" text,
	"qualification" text,
	"year_of_passing" integer,
	"state" text,
	"pincode" text,
	"guardian_name" text,
	"guardian_phone" text,
	"status" text DEFAULT 'active' NOT NULL,
	"user_id" uuid,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "students_dob_format" CHECK ("students"."date_of_birth" is null or "students"."date_of_birth" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "trainers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"expertise" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"user_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_activities" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lead_id" uuid NOT NULL,
	"type" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"note" text,
	"metadata" jsonb,
	"actor_id" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lead_activities_type_check" CHECK ("lead_activities"."type" in ('note', 'call', 'email', 'meeting', 'status_change', 'assignment', 'follow_up_set', 'conversion'))
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lead_code" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"phone_normalized" text NOT NULL,
	"email" text,
	"enquiry_date" text NOT NULL,
	"lead_source_id" uuid NOT NULL,
	"campaign_name" text,
	"ad_reference" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"utm_term" text,
	"utm_content" text,
	"interested_course_id" uuid,
	"counsellor_id" uuid,
	"follow_up_date" text,
	"priority" text DEFAULT 'medium' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"lost_reason" text,
	"notes" text,
	"converted_on" text,
	"student_id" uuid,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "leads_status_check" CHECK ("leads"."status" in ('new', 'contacted', 'counselling_scheduled', 'follow_up', 'interested', 'converted', 'not_interested', 'lost', 'unreachable')),
	CONSTRAINT "leads_priority_check" CHECK ("leads"."priority" in ('low', 'medium', 'high')),
	CONSTRAINT "leads_enquiry_date_format" CHECK ("leads"."enquiry_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "leads_follow_up_format" CHECK ("leads"."follow_up_date" is null or "leads"."follow_up_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "leads_conversion_consistent" CHECK (("leads"."status" = 'converted') = ("leads"."converted_on" is not null))
);
--> statement-breakpoint
CREATE TABLE "admissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admission_number" text NOT NULL,
	"student_id" uuid NOT NULL,
	"lead_id" uuid,
	"attributed_source_id" uuid,
	"course_id" uuid NOT NULL,
	"admission_date" text NOT NULL,
	"list_fee_minor" bigint NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"agreed_fee_minor" bigint NOT NULL,
	"admission_fee_required_minor" bigint DEFAULT 0 NOT NULL,
	"counsellor_id" uuid,
	"status" text DEFAULT 'pending_payment' NOT NULL,
	"batch_status" text DEFAULT 'not_assigned' NOT NULL,
	"notes" text,
	"activated_on" text,
	"completed_on" text,
	"withdrawn_on" text,
	"cancelled_on" text,
	"status_reason" text,
	"idempotency_key" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "admissions_status_check" CHECK ("admissions"."status" in ('pending_payment', 'active', 'completed', 'withdrawn', 'cancelled')),
	CONSTRAINT "admissions_batch_status_check" CHECK ("admissions"."batch_status" in ('not_assigned', 'waiting_for_next_batch', 'eligible', 'assigned', 'transferred', 'completed')),
	CONSTRAINT "admissions_date_format" CHECK ("admissions"."admission_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "admissions_list_fee_nonneg" CHECK ("admissions"."list_fee_minor" >= 0),
	CONSTRAINT "admissions_discount_range" CHECK ("admissions"."discount_minor" >= 0 and "admissions"."discount_minor" <= "admissions"."list_fee_minor"),
	CONSTRAINT "admissions_agreed_fee_formula" CHECK ("admissions"."agreed_fee_minor" = "admissions"."list_fee_minor" - "admissions"."discount_minor"),
	CONSTRAINT "admissions_admission_fee_range" CHECK ("admissions"."admission_fee_required_minor" >= 0 and "admissions"."admission_fee_required_minor" <= "admissions"."agreed_fee_minor"),
	CONSTRAINT "admissions_cancelled_dated" CHECK (("admissions"."status" = 'cancelled') = ("admissions"."cancelled_on" is not null)),
	CONSTRAINT "admissions_withdrawn_dated" CHECK (("admissions"."status" = 'withdrawn') = ("admissions"."withdrawn_on" is not null)),
	CONSTRAINT "admissions_completed_dated" CHECK (("admissions"."status" = 'completed') = ("admissions"."completed_on" is not null))
);
--> statement-breakpoint
CREATE TABLE "batch_assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admission_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"assigned_on" text NOT NULL,
	"ended_on" text,
	"transferred_to_id" uuid,
	"reason" text,
	"assigned_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "batch_assignments_status_check" CHECK ("batch_assignments"."status" in ('active', 'transferred_out', 'completed', 'dropped')),
	CONSTRAINT "batch_assignments_assigned_format" CHECK ("batch_assignments"."assigned_on" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "batches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"batch_code" text NOT NULL,
	"name" text NOT NULL,
	"course_id" uuid NOT NULL,
	"trainer_id" uuid,
	"start_date" text NOT NULL,
	"end_date" text,
	"capacity" integer NOT NULL,
	"schedule" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "batches_status_check" CHECK ("batches"."status" in ('planned', 'enrolling', 'running', 'completed', 'cancelled')),
	CONSTRAINT "batches_capacity_positive" CHECK ("batches"."capacity" > 0 and "batches"."capacity" <= 1000),
	CONSTRAINT "batches_dates_ordered" CHECK ("batches"."end_date" is null or "batches"."end_date" >= "batches"."start_date"),
	CONSTRAINT "batches_start_format" CHECK ("batches"."start_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "fee_adjustments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admission_id" uuid NOT NULL,
	"type" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"effective_date" text NOT NULL,
	"reason" text NOT NULL,
	"approved_by_id" uuid,
	"voided_at" timestamp with time zone,
	"void_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "fee_adjustments_type_check" CHECK ("fee_adjustments"."type" in ('discount', 'waiver', 'write_off')),
	CONSTRAINT "fee_adjustments_amount_positive" CHECK ("fee_adjustments"."amount_minor" > 0),
	CONSTRAINT "fee_adjustments_date_format" CHECK ("fee_adjustments"."effective_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "fee_plans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admission_id" uuid NOT NULL,
	"plan_type" text NOT NULL,
	"total_minor" bigint NOT NULL,
	"admission_fee_minor" bigint DEFAULT 0 NOT NULL,
	"instalment_count" integer DEFAULT 0 NOT NULL,
	"start_date" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"superseded_at" timestamp with time zone,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "fee_plans_type_check" CHECK ("fee_plans"."plan_type" in ('full_payment', 'admission_plus_monthly', 'admission_plus_flexible', 'internal_financing', 'external_financing')),
	CONSTRAINT "fee_plans_status_check" CHECK ("fee_plans"."status" in ('active', 'superseded')),
	CONSTRAINT "fee_plans_total_nonneg" CHECK ("fee_plans"."total_minor" >= 0),
	CONSTRAINT "fee_plans_admission_fee_range" CHECK ("fee_plans"."admission_fee_minor" >= 0 and "fee_plans"."admission_fee_minor" <= "fee_plans"."total_minor")
);
--> statement-breakpoint
CREATE TABLE "instalments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"fee_plan_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"kind" text NOT NULL,
	"due_date" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"state_reason" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "instalments_kind_check" CHECK ("instalments"."kind" in ('admission_fee', 'instalment', 'full_payment', 'loan_disbursement')),
	CONSTRAINT "instalments_state_check" CHECK ("instalments"."state" in ('active', 'waived', 'cancelled')),
	CONSTRAINT "instalments_amount_positive" CHECK ("instalments"."amount_minor" > 0),
	CONSTRAINT "instalments_due_format" CHECK ("instalments"."due_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "instalments_sequence_positive" CHECK ("instalments"."sequence" > 0)
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"access_level" text DEFAULT 'general' NOT NULL,
	"uploaded_by_id" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "documents_owner_type_check" CHECK ("documents"."owner_type" in ('student', 'admission', 'loan', 'expense', 'placement_application', 'institute')),
	CONSTRAINT "documents_access_check" CHECK ("documents"."access_level" in ('general', 'restricted')),
	CONSTRAINT "documents_size_positive" CHECK ("documents"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "import_previews" (
	"token" text PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"user_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"rows" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "import_previews_entity_check" CHECK ("import_previews"."entity" in ('leads', 'students'))
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"entity_type" text,
	"entity_id" text,
	"link" text,
	"dedupe_key" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "notifications_type_check" CHECK ("notifications"."type" in ('instalment_due', 'instalment_overdue', 'follow_up_due', 'follow_up_missed', 'new_admission', 'unassigned_student', 'batch_capacity', 'loan_status_change', 'interview_upcoming', 'placement_offer', 'report_failed', 'email_failed', 'leave_request', 'leave_decision', 'task_assigned', 'task_due', 'exam_published', 'class_scheduled', 'certificate_update', 'drive_open', 'inventory_request', 'inventory_decision', 'website_enquiry', 'job_application', 'request_received', 'request_update')),
	CONSTRAINT "notifications_severity_check" CHECK ("notifications"."severity" in ('info', 'success', 'warning', 'error'))
);
--> statement-breakpoint
CREATE TABLE "report_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"report_job_id" uuid NOT NULL,
	"recipients" jsonb NOT NULL,
	"subject" text NOT NULL,
	"message" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"provider_message_id" text,
	"sent_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "report_deliveries_status_check" CHECK ("report_deliveries"."status" in ('pending', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "report_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"report_type" text NOT NULL,
	"format" text NOT NULL,
	"params" jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"file_name" text,
	"size_bytes" integer,
	"error" text,
	"requested_by_id" uuid,
	"schedule_id" uuid,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "report_jobs_status_check" CHECK ("report_jobs"."status" in ('queued', 'running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "report_schedules" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"report_type" text NOT NULL,
	"format" text NOT NULL,
	"cadence" text NOT NULL,
	"time_of_day" text NOT NULL,
	"day_of_week" integer,
	"day_of_month" integer,
	"recipients" jsonb NOT NULL,
	"filters" jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_run_at" timestamp with time zone,
	"next_run_at" timestamp with time zone NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "report_schedules_cadence_check" CHECK ("report_schedules"."cadence" in ('daily', 'weekly', 'monthly')),
	CONSTRAINT "report_schedules_time_format" CHECK ("report_schedules"."time_of_day" ~ '^[0-2][0-9]:[0-5][0-9]$'),
	CONSTRAINT "report_schedules_dow_range" CHECK ("report_schedules"."day_of_week" is null or "report_schedules"."day_of_week" between 0 and 6),
	CONSTRAINT "report_schedules_dom_range" CHECK ("report_schedules"."day_of_month" is null or "report_schedules"."day_of_month" between 1 and 28)
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"id" uuid PRIMARY KEY NOT NULL,
	"bill_number" integer,
	"bill_date" text NOT NULL,
	"payer_name" text NOT NULL,
	"course_name" text,
	"address" text,
	"phone" text,
	"fee_heads" jsonb NOT NULL,
	"total_minor" bigint NOT NULL,
	"method" text NOT NULL,
	"reference_number" text,
	"notes" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"issuer" jsonb,
	"verify_code" text,
	"issued_at" timestamp with time zone,
	"issued_by_id" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_id" uuid,
	"cancel_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bills_status_check" CHECK ("bills"."status" in ('draft', 'issued', 'cancelled')),
	CONSTRAINT "bills_method_check" CHECK ("bills"."method" in ('cash', 'upi', 'bank_transfer', 'debit_card', 'credit_card', 'cheque', 'finance_disbursement', 'other')),
	CONSTRAINT "bills_date_format" CHECK ("bills"."bill_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "bills_total_positive" CHECK ("bills"."total_minor" > 0),
	CONSTRAINT "bills_numbered_when_issued" CHECK (("bills"."status" = 'draft') = ("bills"."bill_number" is null))
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"expense_code" text NOT NULL,
	"expense_date" text NOT NULL,
	"category_id" uuid NOT NULL,
	"description" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"payment_method" text NOT NULL,
	"payee" text,
	"reference_number" text,
	"receipt_document_id" uuid,
	"approval_status" text DEFAULT 'recorded' NOT NULL,
	"approved_by_id" uuid,
	"approved_at" timestamp with time zone,
	"rejection_reason" text,
	"voided_at" timestamp with time zone,
	"voided_by_id" uuid,
	"void_reason" text,
	"recorded_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "expenses_amount_positive" CHECK ("expenses"."amount_minor" > 0),
	CONSTRAINT "expenses_status_check" CHECK ("expenses"."approval_status" in ('recorded', 'pending', 'approved', 'rejected')),
	CONSTRAINT "expenses_method_check" CHECK ("expenses"."payment_method" in ('cash', 'upi', 'bank_transfer', 'debit_card', 'credit_card', 'cheque', 'finance_disbursement', 'other')),
	CONSTRAINT "expenses_date_format" CHECK ("expenses"."expense_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "expenses_void_consistent" CHECK (("expenses"."voided_at" is null) = ("expenses"."void_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "legacy_receipts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"receipt_number" integer NOT NULL,
	"receipt_date" text NOT NULL,
	"student_name" text NOT NULL,
	"course_name" text,
	"address" text,
	"fee_heads" jsonb NOT NULL,
	"total_minor" bigint NOT NULL,
	"amount_in_words" text,
	"payment_method" text,
	"transaction_reference" text,
	"issuer" jsonb,
	"legacy_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "legacy_receipts_date_format" CHECK ("legacy_receipts"."receipt_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "legacy_receipts_total_positive" CHECK ("legacy_receipts"."total_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "loan_disbursements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"loan_id" uuid NOT NULL,
	"disbursed_on" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"reference" text,
	"payment_id" uuid,
	"notes" text,
	"recorded_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "loan_disbursements_amount_positive" CHECK ("loan_disbursements"."amount_minor" > 0),
	CONSTRAINT "loan_disbursements_date_format" CHECK ("loan_disbursements"."disbursed_on" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admission_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"finance_type" text NOT NULL,
	"provider_name" text NOT NULL,
	"application_reference" text,
	"requested_minor" bigint NOT NULL,
	"approved_minor" bigint,
	"status" text DEFAULT 'draft' NOT NULL,
	"applied_on" text,
	"decision_on" text,
	"rejection_reason" text,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "loans_type_check" CHECK ("loans"."finance_type" in ('internal_instalment', 'external_loan')),
	CONSTRAINT "loans_status_check" CHECK ("loans"."status" in ('draft', 'applied', 'under_review', 'approved', 'rejected', 'cancelled')),
	CONSTRAINT "loans_requested_positive" CHECK ("loans"."requested_minor" > 0),
	CONSTRAINT "loans_approved_nonneg" CHECK ("loans"."approved_minor" is null or "loans"."approved_minor" >= 0),
	CONSTRAINT "loans_approval_has_amount" CHECK ("loans"."status" <> 'approved' or "loans"."approved_minor" is not null)
);
--> statement-breakpoint
CREATE TABLE "payment_allocations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"payment_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"instalment_id" uuid,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "payment_allocations_amount_positive" CHECK ("payment_allocations"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"receipt_number" text NOT NULL,
	"idempotency_key" text,
	"request_hash" text,
	"student_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"payment_date" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"direction" text DEFAULT 'in' NOT NULL,
	"payment_type" text NOT NULL,
	"method" text NOT NULL,
	"reference_number" text,
	"notes" text,
	"status" text DEFAULT 'succeeded' NOT NULL,
	"reversed_at" timestamp with time zone,
	"reversed_by_id" uuid,
	"reversal_reason" text,
	"refund_of_id" uuid,
	"recorded_by_id" uuid,
	"fee_heads" jsonb,
	"issuer" jsonb,
	"verify_code" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "payments_amount_positive" CHECK ("payments"."amount_minor" > 0),
	CONSTRAINT "payments_direction_check" CHECK ("payments"."direction" in ('in', 'refund')),
	CONSTRAINT "payments_type_check" CHECK ("payments"."payment_type" in ('admission_fee', 'instalment', 'full_payment', 'part_payment', 'loan_disbursement', 'refund', 'other')),
	CONSTRAINT "payments_method_check" CHECK ("payments"."method" in ('cash', 'upi', 'bank_transfer', 'debit_card', 'credit_card', 'cheque', 'finance_disbursement', 'other')),
	CONSTRAINT "payments_status_check" CHECK ("payments"."status" in ('pending', 'succeeded', 'failed', 'reversed')),
	CONSTRAINT "payments_date_format" CHECK ("payments"."payment_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "payments_reversal_consistent" CHECK (("payments"."status" = 'reversed') = ("payments"."reversed_at" is not null)),
	CONSTRAINT "payments_refund_direction" CHECK ("payments"."refund_of_id" is null or "payments"."direction" = 'refund')
);
--> statement-breakpoint
CREATE TABLE "interviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"round_number" integer NOT NULL,
	"round_name" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"mode" text DEFAULT 'in_person' NOT NULL,
	"result" text DEFAULT 'scheduled' NOT NULL,
	"feedback" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "interviews_mode_check" CHECK ("interviews"."mode" in ('in_person', 'phone', 'video')),
	CONSTRAINT "interviews_result_check" CHECK ("interviews"."result" in ('scheduled', 'passed', 'failed', 'no_show', 'cancelled')),
	CONSTRAINT "interviews_round_positive" CHECK ("interviews"."round_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "placement_applications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"drive_id" uuid,
	"profile_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"job_title" text NOT NULL,
	"job_category_id" uuid,
	"location" text,
	"applied_on" text NOT NULL,
	"source" text,
	"job_description_ref" text,
	"outcome" text DEFAULT 'in_progress' NOT NULL,
	"rejection_reason" text,
	"offer_package_minor" bigint,
	"offer_on" text,
	"joining_on" text,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "placement_applications_outcome_check" CHECK ("placement_applications"."outcome" in ('in_progress', 'selected', 'rejected', 'offer_received', 'offer_declined', 'joined', 'withdrawn')),
	CONSTRAINT "placement_applications_applied_format" CHECK ("placement_applications"."applied_on" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "placement_applications_package_nonneg" CHECK ("placement_applications"."offer_package_minor" is null or "placement_applications"."offer_package_minor" >= 0),
	CONSTRAINT "placement_applications_joined_dated" CHECK ("placement_applications"."outcome" <> 'joined' or "placement_applications"."joining_on" is not null)
);
--> statement-breakpoint
CREATE TABLE "placement_drive_batches" (
	"drive_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	CONSTRAINT "placement_drive_batches_drive_id_batch_id_pk" PRIMARY KEY("drive_id","batch_id")
);
--> statement-breakpoint
CREATE TABLE "placement_drives" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"role_title" text NOT NULL,
	"description" text,
	"track" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"drive_date" text NOT NULL,
	"apply_by" text,
	"package_minor" bigint,
	"openings" integer DEFAULT 1 NOT NULL,
	"location" text,
	"is_remote" boolean DEFAULT false NOT NULL,
	"eligibility_note" text,
	"coordinator_id" uuid,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "placement_drives_status_check" CHECK ("placement_drives"."status" in ('planned', 'open', 'closed')),
	CONSTRAINT "placement_drives_track_check" CHECK ("placement_drives"."track" in ('technical', 'non_technical')),
	CONSTRAINT "placement_drives_openings_positive" CHECK ("placement_drives"."openings" >= 1),
	CONSTRAINT "placement_drives_package_nonneg" CHECK ("placement_drives"."package_minor" is null or "placement_drives"."package_minor" >= 0),
	CONSTRAINT "placement_drives_apply_before_drive" CHECK ("placement_drives"."apply_by" is null or "placement_drives"."apply_by" <= "placement_drives"."drive_date")
);
--> statement-breakpoint
CREATE TABLE "placement_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"track" text NOT NULL,
	"stage" text DEFAULT 'eligible' NOT NULL,
	"eligible_on" text,
	"resume_status" text DEFAULT 'not_started' NOT NULL,
	"skills" jsonb NOT NULL,
	"readiness_score" integer,
	"coordinator_id" uuid,
	"notes" text,
	"stage_changed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "placement_profiles_track_check" CHECK ("placement_profiles"."track" in ('technical', 'non_technical')),
	CONSTRAINT "placement_profiles_stage_check" CHECK ("placement_profiles"."stage" in ('eligible', 'resume_preparation', 'ready', 'applied', 'interview_scheduled', 'interviewing', 'selected', 'rejected', 'offer_received', 'joined', 'on_hold', 'withdrawn', 'not_seeking')),
	CONSTRAINT "placement_profiles_resume_check" CHECK ("placement_profiles"."resume_status" in ('not_started', 'in_progress', 'ready')),
	CONSTRAINT "placement_profiles_score_range" CHECK ("placement_profiles"."readiness_score" is null or "placement_profiles"."readiness_score" between 0 and 100),
	CONSTRAINT "placement_profiles_eligible_format" CHECK ("placement_profiles"."eligible_on" is null or "placement_profiles"."eligible_on" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "attendance_records" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attendance_session_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"status" text NOT NULL,
	"minutes_late" integer DEFAULT 0 NOT NULL,
	"remark" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "attendance_records_status_check" CHECK ("attendance_records"."status" in ('present', 'absent', 'late', 'on_duty', 'holiday')),
	CONSTRAINT "attendance_records_minutes_late_range" CHECK ("attendance_records"."minutes_late" between 0 and 720)
);
--> statement-breakpoint
CREATE TABLE "attendance_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"batch_id" uuid NOT NULL,
	"date" text NOT NULL,
	"class_session_id" uuid,
	"topic" text,
	"taken_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "attendance_sessions_date_format" CHECK ("attendance_sessions"."date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"admission_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"reference_number" text,
	"issued_on" text,
	"request_note" text,
	"review_note" text,
	"file_key" text,
	"requested_by_id" uuid,
	"reviewed_by_id" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "certificates_status_check" CHECK ("certificates"."status" in ('requested', 'under_review', 'approved', 'issued', 'rejected')),
	CONSTRAINT "certificates_issued_complete" CHECK ("certificates"."status" <> 'issued' or ("certificates"."reference_number" is not null and "certificates"."issued_on" is not null))
);
--> statement-breakpoint
CREATE TABLE "class_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"batch_id" uuid NOT NULL,
	"trainer_id" uuid,
	"title" text NOT NULL,
	"kind" text DEFAULT 'lecture' NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer DEFAULT 60 NOT NULL,
	"location" text,
	"meeting_link" text,
	"description" text,
	"exam_id" uuid,
	"cancel_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "class_sessions_kind_check" CHECK ("class_sessions"."kind" in ('lecture', 'practical', 'revision', 'assessment')),
	CONSTRAINT "class_sessions_status_check" CHECK ("class_sessions"."status" in ('scheduled', 'completed', 'cancelled')),
	CONSTRAINT "class_sessions_duration_range" CHECK ("class_sessions"."duration_minutes" between 5 and 720),
	CONSTRAINT "class_sessions_cancel_reason" CHECK ("class_sessions"."status" <> 'cancelled' or "class_sessions"."cancel_reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "exam_answers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"option_id" uuid,
	"is_correct" boolean DEFAULT false NOT NULL,
	"marks_awarded" integer DEFAULT 0 NOT NULL,
	"answered_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exam_answers_marks_nonneg" CHECK ("exam_answers"."marks_awarded" >= 0)
);
--> statement-breakpoint
CREATE TABLE "exam_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"exam_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"question_order" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"auto_submitted" boolean DEFAULT false NOT NULL,
	"score" integer,
	"total_marks" integer,
	"percent_bps" integer,
	"passed" boolean,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exam_attempts_number_positive" CHECK ("exam_attempts"."attempt_number" >= 1),
	CONSTRAINT "exam_attempts_score_range" CHECK ("exam_attempts"."score" is null or ("exam_attempts"."score" >= 0 and "exam_attempts"."score" <= "exam_attempts"."total_marks")),
	CONSTRAINT "exam_attempts_graded_together" CHECK (("exam_attempts"."submitted_at" is null) = ("exam_attempts"."score" is null))
);
--> statement-breakpoint
CREATE TABLE "exam_options" (
	"id" uuid PRIMARY KEY NOT NULL,
	"question_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"text" text NOT NULL,
	"is_correct" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_questions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"exam_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"text" text NOT NULL,
	"marks" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exam_questions_marks_range" CHECK ("exam_questions"."marks" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "exams" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"kind" text DEFAULT 'unit_test' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"batch_id" uuid,
	"course_id" uuid,
	"author_id" uuid,
	"instructions" text,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"pass_percent" integer DEFAULT 40 NOT NULL,
	"max_attempts" integer DEFAULT 1 NOT NULL,
	"available_from" timestamp with time zone,
	"available_until" timestamp with time zone,
	"shuffle_questions" boolean DEFAULT true NOT NULL,
	"total_marks" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exams_kind_check" CHECK ("exams"."kind" in ('unit_test', 'session_test', 'placement_test')),
	CONSTRAINT "exams_status_check" CHECK ("exams"."status" in ('draft', 'published', 'closed', 'archived')),
	CONSTRAINT "exams_target" CHECK (("exams"."batch_id" is null) <> ("exams"."course_id" is null)),
	CONSTRAINT "exams_duration_range" CHECK ("exams"."duration_minutes" between 1 and 600),
	CONSTRAINT "exams_pass_range" CHECK ("exams"."pass_percent" between 0 and 100),
	CONSTRAINT "exams_attempts_range" CHECK ("exams"."max_attempts" between 1 and 20),
	CONSTRAINT "exams_window" CHECK ("exams"."available_from" is null or "exams"."available_until" is null or "exams"."available_until" > "exams"."available_from")
);
--> statement-breakpoint
CREATE TABLE "material_access" (
	"id" uuid PRIMARY KEY NOT NULL,
	"material_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"accessed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "materials" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"kind" text DEFAULT 'notes' NOT NULL,
	"course_id" uuid NOT NULL,
	"batch_id" uuid,
	"file_key" text,
	"file_name" text,
	"file_mime" text,
	"file_size" integer,
	"external_url" text,
	"is_published" boolean DEFAULT true NOT NULL,
	"uploaded_by_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "materials_kind_check" CHECK ("materials"."kind" in ('notes', 'slides', 'source_code', 'video', 'reference')),
	CONSTRAINT "materials_has_content" CHECK ("materials"."file_key" is not null or "materials"."external_url" is not null)
);
--> statement-breakpoint
CREATE TABLE "inventory_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"asset_tag" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"description" text,
	"quantity_total" integer DEFAULT 1 NOT NULL,
	"quantity_available" integer DEFAULT 1 NOT NULL,
	"unit_value_minor" bigint DEFAULT 0 NOT NULL,
	"is_consumable" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'in_service' NOT NULL,
	"condition" text,
	"location" text,
	"purchased_on" text,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inventory_items_category_check" CHECK ("inventory_items"."category" in ('laptop', 'desktop', 'peripheral', 'furniture', 'software', 'consumable', 'network', 'other')),
	CONSTRAINT "inventory_items_status_check" CHECK ("inventory_items"."status" in ('in_service', 'repair', 'retired')),
	CONSTRAINT "inventory_items_quantity_range" CHECK ("inventory_items"."quantity_total" >= 0 and "inventory_items"."quantity_available" >= 0 and "inventory_items"."quantity_available" <= "inventory_items"."quantity_total"),
	CONSTRAINT "inventory_items_value_nonneg" CHECK ("inventory_items"."unit_value_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"item_id" uuid NOT NULL,
	"requested_by_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text,
	"needed_by" text,
	"reviewed_by_id" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"issued_at" timestamp with time zone,
	"returned_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "inventory_requests_status_check" CHECK ("inventory_requests"."status" in ('pending', 'issued', 'returned', 'rejected', 'cancelled')),
	CONSTRAINT "inventory_requests_quantity_positive" CHECK ("inventory_requests"."quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"day_count" integer NOT NULL,
	"reason" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by_id" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "leave_requests_type_check" CHECK ("leave_requests"."type" in ('casual', 'sick', 'earned', 'unpaid', 'maternity', 'paternity')),
	CONSTRAINT "leave_requests_status_check" CHECK ("leave_requests"."status" in ('pending', 'approved', 'rejected', 'cancelled')),
	CONSTRAINT "leave_requests_dates_ordered" CHECK ("leave_requests"."end_date" >= "leave_requests"."start_date"),
	CONSTRAINT "leave_requests_start_format" CHECK ("leave_requests"."start_date" ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'),
	CONSTRAINT "leave_requests_days_positive" CHECK ("leave_requests"."day_count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"details" text,
	"batch_id" uuid,
	"assigned_to_id" uuid,
	"created_by_id" uuid,
	"priority" text DEFAULT 'medium' NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"due_date" text,
	"completed_at" timestamp with time zone,
	"attachment_key" text,
	"attachment_name" text,
	"attachment_mime" text,
	"attachment_size" integer,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "tasks_priority_check" CHECK ("tasks"."priority" in ('low', 'medium', 'high', 'urgent')),
	CONSTRAINT "tasks_status_check" CHECK ("tasks"."status" in ('todo', 'in_progress', 'blocked', 'done', 'cancelled')),
	CONSTRAINT "tasks_done_dated" CHECK (("tasks"."status" = 'done') = ("tasks"."completed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "client_errors" (
	"id" uuid PRIMARY KEY NOT NULL,
	"message" text NOT NULL,
	"stack" text,
	"url" text,
	"user_agent" text,
	"extra" jsonb,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"collection" text NOT NULL,
	"slug" text,
	"title" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"tag" text,
	"year" text,
	"data" jsonb NOT NULL,
	"legacy_id" text,
	"created_by_id" uuid,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cms_entries_collection_check" CHECK ("cms_entries"."collection" in ('learning', 'business', 'careers', 'mou', 'csr')),
	CONSTRAINT "cms_entries_status_check" CHECK ("cms_entries"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE TABLE "cms_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cms_media_size_positive" CHECK ("cms_media"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "cms_pages" (
	"page" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cms_pages_page_check" CHECK ("cms_pages"."page" in ('home', 'about', 'business', 'learning', 'csr', 'contact', 'mou', 'footer', 'careers'))
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"job_entry_id" uuid,
	"job_title" text,
	"job_slug" text,
	"name" text NOT NULL,
	"father_name" text,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"parent_mobile" text,
	"address" text,
	"qualification" text,
	"experience" text,
	"cover_note" text,
	"declaration" boolean DEFAULT false NOT NULL,
	"resume_key" text,
	"resume_mime" text,
	"resume_name" text,
	"resume_size" integer,
	"status" text DEFAULT 'new' NOT NULL,
	"interview_attended" text DEFAULT '' NOT NULL,
	"notes" text,
	"candidate_user_id" uuid,
	"legacy_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "job_applications_status_check" CHECK ("job_applications"."status" in ('new', 'reviewed', 'shortlisted', 'scheduled', 'selected', 'rejected')),
	CONSTRAINT "job_applications_attended_check" CHECK ("job_applications"."interview_attended" in ('', 'yes', 'no'))
);
--> statement-breakpoint
CREATE TABLE "website_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"interest" text,
	"subject" text,
	"message" text,
	"resource" text,
	"status" text DEFAULT 'new' NOT NULL,
	"remarks" text,
	"lead_id" uuid,
	"legacy_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "website_messages_source_check" CHECK ("website_messages"."source" in ('contact', 'brochure')),
	CONSTRAINT "website_messages_status_check" CHECK ("website_messages"."status" in ('new', 'read', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"topic" text,
	"instructions" text,
	"duration_minutes" integer DEFAULT 20 NOT NULL,
	"pass_percent" integer DEFAULT 50 NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"questions" jsonb NOT NULL,
	"total_marks" integer DEFAULT 0 NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assessments_status_check" CHECK ("assessments"."status" in ('draft', 'published', 'archived')),
	CONSTRAINT "assessments_duration_range" CHECK ("assessments"."duration_minutes" between 1 and 240),
	CONSTRAINT "assessments_pass_range" CHECK ("assessments"."pass_percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "candidate_assessments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'invited' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"question_order" jsonb,
	"answers" jsonb,
	"started_at" timestamp with time zone,
	"deadline_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"auto_submitted" boolean DEFAULT false NOT NULL,
	"score" integer,
	"total_marks" integer,
	"percent_bps" integer,
	"passed" boolean,
	"invited_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "candidate_assessments_status_check" CHECK ("candidate_assessments"."status" in ('invited', 'in_progress', 'submitted', 'expired')),
	CONSTRAINT "candidate_assessments_graded_together" CHECK (("candidate_assessments"."submitted_at" is null) = ("candidate_assessments"."score" is null))
);
--> statement-breakpoint
CREATE TABLE "hiring_interviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"round_number" integer NOT NULL,
	"round_name" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"mode" text DEFAULT 'in_person' NOT NULL,
	"location" text,
	"interviewer_id" uuid,
	"result" text DEFAULT 'scheduled' NOT NULL,
	"rating" integer,
	"feedback" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "hiring_interviews_mode_check" CHECK ("hiring_interviews"."mode" in ('in_person', 'phone', 'video')),
	CONSTRAINT "hiring_interviews_result_check" CHECK ("hiring_interviews"."result" in ('scheduled', 'passed', 'failed', 'no_show', 'cancelled')),
	CONSTRAINT "hiring_interviews_round_positive" CHECK ("hiring_interviews"."round_number" > 0),
	CONSTRAINT "hiring_interviews_rating_range" CHECK ("hiring_interviews"."rating" is null or "hiring_interviews"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"description" text,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"assigned_by_id" uuid,
	"assigned_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"email" text,
	"outcome" text NOT NULL,
	"reason" text,
	"portal" text,
	"ip" text,
	"user_agent" text,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "login_events_outcome_check" CHECK ("login_events"."outcome" in ('success', 'failure', 'logout'))
);
--> statement-breakpoint
CREATE TABLE "request_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"request_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid,
	"body" text NOT NULL,
	"kind" text DEFAULT 'message' NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_reads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"request_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"last_read_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"module" text NOT NULL,
	"subject" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"requester_id" uuid NOT NULL,
	"assignee_id" uuid,
	"requested_permission" text,
	"requested_module" text,
	"decision" text,
	"decision_note" text,
	"decided_by_id" uuid,
	"decided_at" timestamp with time zone,
	"last_message_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "requests_type_check" CHECK ("requests"."type" in ('message', 'permission', 'support', 'administrative')),
	CONSTRAINT "requests_status_check" CHECK ("requests"."status" in ('open', 'in_progress', 'approved', 'rejected', 'resolved', 'closed')),
	CONSTRAINT "requests_module_check" CHECK ("requests"."module" in ('crm', 'website', 'billing', 'interview', 'admin')),
	CONSTRAINT "requests_decision_check" CHECK ("requests"."decision" in ('approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institute_settings" ADD CONSTRAINT "institute_settings_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_tokens" ADD CONSTRAINT "password_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_filters" ADD CONSTRAINT "saved_filters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainers" ADD CONSTRAINT "trainers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_lead_source_id_lead_sources_id_fk" FOREIGN KEY ("lead_source_id") REFERENCES "public"."lead_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_interested_course_id_courses_id_fk" FOREIGN KEY ("interested_course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_counsellor_id_users_id_fk" FOREIGN KEY ("counsellor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_attributed_source_id_lead_sources_id_fk" FOREIGN KEY ("attributed_source_id") REFERENCES "public"."lead_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_counsellor_id_users_id_fk" FOREIGN KEY ("counsellor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_assignments" ADD CONSTRAINT "batch_assignments_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_assignments" ADD CONSTRAINT "batch_assignments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_assignments" ADD CONSTRAINT "batch_assignments_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_assignments" ADD CONSTRAINT "batch_assignments_transferred_to_id_batch_assignments_id_fk" FOREIGN KEY ("transferred_to_id") REFERENCES "public"."batch_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_assignments" ADD CONSTRAINT "batch_assignments_assigned_by_id_users_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_adjustments" ADD CONSTRAINT "fee_adjustments_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_adjustments" ADD CONSTRAINT "fee_adjustments_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_adjustments" ADD CONSTRAINT "fee_adjustments_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalments" ADD CONSTRAINT "instalments_fee_plan_id_fee_plans_id_fk" FOREIGN KEY ("fee_plan_id") REFERENCES "public"."fee_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalments" ADD CONSTRAINT "instalments_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_deleted_by_id_users_id_fk" FOREIGN KEY ("deleted_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_previews" ADD CONSTRAINT "import_previews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_deliveries" ADD CONSTRAINT "report_deliveries_report_job_id_report_jobs_id_fk" FOREIGN KEY ("report_job_id") REFERENCES "public"."report_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_deliveries" ADD CONSTRAINT "report_deliveries_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_jobs" ADD CONSTRAINT "report_jobs_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_jobs" ADD CONSTRAINT "report_jobs_schedule_id_report_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."report_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_issued_by_id_users_id_fk" FOREIGN KEY ("issued_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_cancelled_by_id_users_id_fk" FOREIGN KEY ("cancelled_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_receipt_document_id_documents_id_fk" FOREIGN KEY ("receipt_document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_voided_by_id_users_id_fk" FOREIGN KEY ("voided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recorded_by_id_users_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_disbursements" ADD CONSTRAINT "loan_disbursements_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_disbursements" ADD CONSTRAINT "loan_disbursements_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_disbursements" ADD CONSTRAINT "loan_disbursements_recorded_by_id_users_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_instalment_id_instalments_id_fk" FOREIGN KEY ("instalment_id") REFERENCES "public"."instalments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reversed_by_id_users_id_fk" FOREIGN KEY ("reversed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_id_payments_id_fk" FOREIGN KEY ("refund_of_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_id_users_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_application_id_placement_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."placement_applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_profile_id_placement_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."placement_profiles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_job_category_id_job_categories_id_fk" FOREIGN KEY ("job_category_id") REFERENCES "public"."job_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_applications" ADD CONSTRAINT "placement_applications_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_drive_batches" ADD CONSTRAINT "placement_drive_batches_drive_id_placement_drives_id_fk" FOREIGN KEY ("drive_id") REFERENCES "public"."placement_drives"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_drive_batches" ADD CONSTRAINT "placement_drive_batches_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_drives" ADD CONSTRAINT "placement_drives_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_drives" ADD CONSTRAINT "placement_drives_coordinator_id_users_id_fk" FOREIGN KEY ("coordinator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_drives" ADD CONSTRAINT "placement_drives_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_profiles" ADD CONSTRAINT "placement_profiles_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_profiles" ADD CONSTRAINT "placement_profiles_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_profiles" ADD CONSTRAINT "placement_profiles_coordinator_id_users_id_fk" FOREIGN KEY ("coordinator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_attendance_session_id_attendance_sessions_id_fk" FOREIGN KEY ("attendance_session_id") REFERENCES "public"."attendance_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_class_session_id_class_sessions_id_fk" FOREIGN KEY ("class_session_id") REFERENCES "public"."class_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_taken_by_id_users_id_fk" FOREIGN KEY ("taken_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_admission_id_admissions_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_trainer_id_trainers_id_fk" FOREIGN KEY ("trainer_id") REFERENCES "public"."trainers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_answers" ADD CONSTRAINT "exam_answers_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_answers" ADD CONSTRAINT "exam_answers_question_id_exam_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."exam_questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_answers" ADD CONSTRAINT "exam_answers_option_id_exam_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."exam_options"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_options" ADD CONSTRAINT "exam_options_question_id_exam_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."exam_questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_access" ADD CONSTRAINT "material_access_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_access" ADD CONSTRAINT "material_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "materials" ADD CONSTRAINT "materials_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_requests" ADD CONSTRAINT "inventory_requests_item_id_inventory_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."inventory_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_requests" ADD CONSTRAINT "inventory_requests_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_requests" ADD CONSTRAINT "inventory_requests_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_to_id_users_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_entries" ADD CONSTRAINT "cms_entries_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_entries" ADD CONSTRAINT "cms_entries_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_media" ADD CONSTRAINT "cms_media_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_updated_by_id_users_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_job_entry_id_cms_entries_id_fk" FOREIGN KEY ("job_entry_id") REFERENCES "public"."cms_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_candidate_user_id_users_id_fk" FOREIGN KEY ("candidate_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_messages" ADD CONSTRAINT "website_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_application_id_job_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."job_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_assessments" ADD CONSTRAINT "candidate_assessments_invited_by_id_users_id_fk" FOREIGN KEY ("invited_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_interviews" ADD CONSTRAINT "hiring_interviews_application_id_job_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."job_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_interviews" ADD CONSTRAINT "hiring_interviews_interviewer_id_users_id_fk" FOREIGN KEY ("interviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_interviews" ADD CONSTRAINT "hiring_interviews_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_id_users_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_events" ADD CONSTRAINT "login_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_messages" ADD CONSTRAINT "request_messages_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_messages" ADD CONSTRAINT "request_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_messages" ADD CONSTRAINT "request_messages_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_reads" ADD CONSTRAINT "request_reads_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_reads" ADD CONSTRAINT "request_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_staff_code_unique" ON "users" USING btree ("staff_code");--> statement-breakpoint
CREATE INDEX "users_account_type_idx" ON "users" USING btree ("account_type","is_active");--> statement-breakpoint
CREATE INDEX "users_role_active_idx" ON "users" USING btree ("role","is_active");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_occurred_idx" ON "audit_logs" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "password_tokens_hash_unique" ON "password_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "password_tokens_user_idx" ON "password_tokens" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_tokens_hash_unique" ON "refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_idx" ON "refresh_tokens" USING btree ("family_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_filters_user_scope_name_unique" ON "saved_filters" USING btree ("user_id","scope","name");--> statement-breakpoint
CREATE UNIQUE INDEX "companies_name_unique" ON "companies" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "courses_code_unique" ON "courses" USING btree (upper("code"));--> statement-breakpoint
CREATE INDEX "courses_active_idx" ON "courses" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "expense_categories_name_unique" ON "expense_categories" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "job_categories_track_name_unique" ON "job_categories" USING btree ("track",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "lead_sources_name_unique" ON "lead_sources" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "students_code_unique" ON "students" USING btree ("student_code");--> statement-breakpoint
CREATE UNIQUE INDEX "students_user_unique" ON "students" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "students_status_idx" ON "students" USING btree ("status");--> statement-breakpoint
CREATE INDEX "students_phone_idx" ON "students" USING btree ("phone_normalized");--> statement-breakpoint
CREATE INDEX "students_email_idx" ON "students" USING btree ("email");--> statement-breakpoint
CREATE INDEX "students_name_idx" ON "students" USING btree ("full_name");--> statement-breakpoint
CREATE INDEX "trainers_active_idx" ON "trainers" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "trainers_user_unique" ON "trainers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lead_activities_lead_idx" ON "lead_activities" USING btree ("lead_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_code_unique" ON "leads" USING btree ("lead_code");--> statement-breakpoint
CREATE INDEX "leads_status_idx" ON "leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leads_source_idx" ON "leads" USING btree ("lead_source_id");--> statement-breakpoint
CREATE INDEX "leads_counsellor_idx" ON "leads" USING btree ("counsellor_id");--> statement-breakpoint
CREATE INDEX "leads_follow_up_idx" ON "leads" USING btree ("follow_up_date");--> statement-breakpoint
CREATE INDEX "leads_phone_idx" ON "leads" USING btree ("phone_normalized");--> statement-breakpoint
CREATE INDEX "leads_email_idx" ON "leads" USING btree ("email");--> statement-breakpoint
CREATE INDEX "leads_enquiry_date_idx" ON "leads" USING btree ("enquiry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_number_unique" ON "admissions" USING btree ("admission_number");--> statement-breakpoint
CREATE UNIQUE INDEX "admissions_idempotency_unique" ON "admissions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "admissions_student_idx" ON "admissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "admissions_course_idx" ON "admissions" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "admissions_date_idx" ON "admissions" USING btree ("admission_date");--> statement-breakpoint
CREATE INDEX "admissions_status_idx" ON "admissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "admissions_counsellor_idx" ON "admissions" USING btree ("counsellor_id");--> statement-breakpoint
CREATE INDEX "admissions_source_idx" ON "admissions" USING btree ("attributed_source_id");--> statement-breakpoint
CREATE INDEX "admissions_lead_idx" ON "admissions" USING btree ("lead_id");--> statement-breakpoint
CREATE UNIQUE INDEX "batch_assignments_one_active" ON "batch_assignments" USING btree ("admission_id") WHERE status = 'active';--> statement-breakpoint
CREATE INDEX "batch_assignments_batch_idx" ON "batch_assignments" USING btree ("batch_id","status");--> statement-breakpoint
CREATE INDEX "batch_assignments_admission_idx" ON "batch_assignments" USING btree ("admission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "batches_code_unique" ON "batches" USING btree (upper("batch_code"));--> statement-breakpoint
CREATE INDEX "batches_course_idx" ON "batches" USING btree ("course_id","status");--> statement-breakpoint
CREATE INDEX "batches_trainer_idx" ON "batches" USING btree ("trainer_id");--> statement-breakpoint
CREATE INDEX "fee_adjustments_admission_idx" ON "fee_adjustments" USING btree ("admission_id","effective_date");--> statement-breakpoint
CREATE INDEX "fee_plans_admission_idx" ON "fee_plans" USING btree ("admission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fee_plans_one_active" ON "fee_plans" USING btree ("admission_id") WHERE status = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "instalments_plan_sequence_unique" ON "instalments" USING btree ("fee_plan_id","sequence");--> statement-breakpoint
CREATE INDEX "instalments_admission_due_idx" ON "instalments" USING btree ("admission_id","due_date");--> statement-breakpoint
CREATE INDEX "instalments_due_idx" ON "instalments" USING btree ("due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_storage_key_unique" ON "documents" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "documents_owner_idx" ON "documents" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "import_previews_expires_idx" ON "import_previews" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_dedupe_unique" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" USING btree ("user_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "report_deliveries_status_idx" ON "report_deliveries" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "report_jobs_created_idx" ON "report_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "report_schedules_due_idx" ON "report_schedules" USING btree ("is_active","next_run_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bills_number_unique" ON "bills" USING btree ("bill_number");--> statement-breakpoint
CREATE INDEX "bills_status_idx" ON "bills" USING btree ("status","bill_date");--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_code_unique" ON "expenses" USING btree ("expense_code");--> statement-breakpoint
CREATE INDEX "expenses_date_idx" ON "expenses" USING btree ("expense_date");--> statement-breakpoint
CREATE INDEX "expenses_category_idx" ON "expenses" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "expenses_status_idx" ON "expenses" USING btree ("approval_status");--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_receipts_legacy_unique" ON "legacy_receipts" USING btree ("legacy_id");--> statement-breakpoint
CREATE INDEX "legacy_receipts_number_idx" ON "legacy_receipts" USING btree ("receipt_number");--> statement-breakpoint
CREATE INDEX "loan_disbursements_loan_idx" ON "loan_disbursements" USING btree ("loan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "loan_disbursements_payment_unique" ON "loan_disbursements" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "loans_admission_idx" ON "loans" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "loans_status_idx" ON "loans" USING btree ("status");--> statement-breakpoint
CREATE INDEX "loans_provider_idx" ON "loans" USING btree ("provider_name");--> statement-breakpoint
CREATE INDEX "payment_allocations_payment_idx" ON "payment_allocations" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "payment_allocations_instalment_idx" ON "payment_allocations" USING btree ("instalment_id");--> statement-breakpoint
CREATE INDEX "payment_allocations_admission_idx" ON "payment_allocations" USING btree ("admission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_receipt_unique" ON "payments" USING btree ("receipt_number");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_idempotency_unique" ON "payments" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "payments_date_idx" ON "payments" USING btree ("status","payment_date");--> statement-breakpoint
CREATE INDEX "payments_admission_idx" ON "payments" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "payments_student_idx" ON "payments" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "payments_recorded_by_idx" ON "payments" USING btree ("recorded_by_id");--> statement-breakpoint
CREATE INDEX "interviews_application_idx" ON "interviews" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "interviews_scheduled_idx" ON "interviews" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "placement_applications_profile_idx" ON "placement_applications" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "placement_applications_student_idx" ON "placement_applications" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "placement_applications_company_idx" ON "placement_applications" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "placement_applications_outcome_idx" ON "placement_applications" USING btree ("outcome");--> statement-breakpoint
CREATE UNIQUE INDEX "placement_applications_drive_unique" ON "placement_applications" USING btree ("drive_id","profile_id") WHERE drive_id is not null;--> statement-breakpoint
CREATE INDEX "placement_drives_status_idx" ON "placement_drives" USING btree ("status","drive_date");--> statement-breakpoint
CREATE UNIQUE INDEX "placement_profiles_admission_unique" ON "placement_profiles" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "placement_profiles_student_idx" ON "placement_profiles" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "placement_profiles_stage_idx" ON "placement_profiles" USING btree ("track","stage");--> statement-breakpoint
CREATE INDEX "placement_profiles_eligible_idx" ON "placement_profiles" USING btree ("eligible_on");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_records_session_admission_unique" ON "attendance_records" USING btree ("attendance_session_id","admission_id");--> statement-breakpoint
CREATE INDEX "attendance_records_admission_idx" ON "attendance_records" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "attendance_records_student_idx" ON "attendance_records" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_sessions_batch_date_unique" ON "attendance_sessions" USING btree ("batch_id","date");--> statement-breakpoint
CREATE INDEX "attendance_sessions_date_idx" ON "attendance_sessions" USING btree ("date");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_reference_unique" ON "certificates" USING btree ("reference_number");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_one_live" ON "certificates" USING btree ("admission_id") WHERE status <> 'rejected';--> statement-breakpoint
CREATE INDEX "certificates_student_idx" ON "certificates" USING btree ("student_id","status");--> statement-breakpoint
CREATE INDEX "class_sessions_batch_idx" ON "class_sessions" USING btree ("batch_id","starts_at");--> statement-breakpoint
CREATE INDEX "class_sessions_starts_idx" ON "class_sessions" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_answers_attempt_question_unique" ON "exam_answers" USING btree ("attempt_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_attempts_number_unique" ON "exam_attempts" USING btree ("exam_id","student_id","attempt_number");--> statement-breakpoint
CREATE INDEX "exam_attempts_student_idx" ON "exam_attempts" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "exam_options_question_idx" ON "exam_options" USING btree ("question_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_options_one_correct" ON "exam_options" USING btree ("question_id") WHERE is_correct = true;--> statement-breakpoint
CREATE INDEX "exam_questions_exam_idx" ON "exam_questions" USING btree ("exam_id","position");--> statement-breakpoint
CREATE INDEX "exams_batch_idx" ON "exams" USING btree ("batch_id","status");--> statement-breakpoint
CREATE INDEX "exams_course_idx" ON "exams" USING btree ("course_id","status");--> statement-breakpoint
CREATE INDEX "material_access_material_idx" ON "material_access" USING btree ("material_id","accessed_at");--> statement-breakpoint
CREATE INDEX "material_access_user_idx" ON "material_access" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "materials_course_idx" ON "materials" USING btree ("course_id","is_published");--> statement-breakpoint
CREATE INDEX "materials_batch_idx" ON "materials" USING btree ("batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_items_tag_unique" ON "inventory_items" USING btree (upper("asset_tag"));--> statement-breakpoint
CREATE INDEX "inventory_items_category_idx" ON "inventory_items" USING btree ("category","status");--> statement-breakpoint
CREATE INDEX "inventory_requests_item_idx" ON "inventory_requests" USING btree ("item_id","status");--> statement-breakpoint
CREATE INDEX "inventory_requests_requester_idx" ON "inventory_requests" USING btree ("requested_by_id","status");--> statement-breakpoint
CREATE INDEX "leave_requests_user_idx" ON "leave_requests" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "leave_requests_dates_idx" ON "leave_requests" USING btree ("start_date","end_date");--> statement-breakpoint
CREATE INDEX "tasks_assignee_idx" ON "tasks" USING btree ("assigned_to_id","status");--> statement-breakpoint
CREATE INDEX "tasks_due_idx" ON "tasks" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX "client_errors_created_idx" ON "client_errors" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_entries_slug_unique" ON "cms_entries" USING btree ("collection","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_entries_legacy_unique" ON "cms_entries" USING btree ("legacy_id");--> statement-breakpoint
CREATE INDEX "cms_entries_list_idx" ON "cms_entries" USING btree ("collection","status","display_order");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_media_storage_key_unique" ON "cms_media" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_media_sha256_unique" ON "cms_media" USING btree ("sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "job_applications_legacy_unique" ON "job_applications" USING btree ("legacy_id");--> statement-breakpoint
CREATE INDEX "job_applications_candidate_idx" ON "job_applications" USING btree ("candidate_user_id");--> statement-breakpoint
CREATE INDEX "job_applications_status_idx" ON "job_applications" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "job_applications_job_idx" ON "job_applications" USING btree ("job_entry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "website_messages_legacy_unique" ON "website_messages" USING btree ("legacy_id");--> statement-breakpoint
CREATE INDEX "website_messages_status_idx" ON "website_messages" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "website_messages_lead_idx" ON "website_messages" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "assessments_status_idx" ON "assessments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "candidate_assessments_token_unique" ON "candidate_assessments" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "candidate_assessments_application_idx" ON "candidate_assessments" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "hiring_interviews_application_idx" ON "hiring_interviews" USING btree ("application_id","round_number");--> statement-breakpoint
CREATE INDEX "hiring_interviews_scheduled_idx" ON "hiring_interviews" USING btree ("scheduled_at");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_key_unique" ON "roles" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_name_unique" ON "roles" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_unique" ON "user_roles" USING btree ("user_id","role_id");--> statement-breakpoint
CREATE INDEX "user_roles_role_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "login_events_user_idx" ON "login_events" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "login_events_time_idx" ON "login_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "request_messages_request_idx" ON "request_messages" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "request_reads_unique" ON "request_reads" USING btree ("request_id","user_id");--> statement-breakpoint
CREATE INDEX "requests_requester_idx" ON "requests" USING btree ("requester_id","last_message_at");--> statement-breakpoint
CREATE INDEX "requests_status_idx" ON "requests" USING btree ("status","last_message_at");