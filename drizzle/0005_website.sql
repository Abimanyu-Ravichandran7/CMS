CREATE TABLE `client_errors` (
	`id` text PRIMARY KEY NOT NULL,
	`message` text NOT NULL,
	`stack` text,
	`url` text,
	`user_agent` text,
	`extra` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `client_errors_created_idx` ON `client_errors` (`created_at`);--> statement-breakpoint
CREATE TABLE `cms_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`collection` text NOT NULL,
	`slug` text,
	`title` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`display_order` integer DEFAULT 0 NOT NULL,
	`tag` text,
	`year` text,
	`data` text NOT NULL,
	`legacy_id` text,
	`created_by_id` text,
	`updated_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cms_entries_collection_check" CHECK("cms_entries"."collection" in ('learning', 'business', 'careers', 'mou', 'csr')),
	CONSTRAINT "cms_entries_status_check" CHECK("cms_entries"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entries_slug_unique` ON `cms_entries` (`collection`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entries_legacy_unique` ON `cms_entries` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `cms_entries_list_idx` ON `cms_entries` (`collection`,`status`,`display_order`);--> statement-breakpoint
CREATE TABLE `cms_media` (
	`id` text PRIMARY KEY NOT NULL,
	`storage_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`created_by_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cms_media_size_positive" CHECK("cms_media"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cms_media_storage_key_unique` ON `cms_media` (`storage_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_media_sha256_unique` ON `cms_media` (`sha256`);--> statement-breakpoint
CREATE TABLE `cms_pages` (
	`page` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`updated_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cms_pages_page_check" CHECK("cms_pages"."page" in ('home', 'about', 'business', 'learning', 'csr', 'contact', 'mou', 'footer', 'careers'))
);
--> statement-breakpoint
CREATE TABLE `job_applications` (
	`id` text PRIMARY KEY NOT NULL,
	`job_entry_id` text,
	`job_title` text,
	`job_slug` text,
	`name` text NOT NULL,
	`father_name` text,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`parent_mobile` text,
	`address` text,
	`qualification` text,
	`experience` text,
	`cover_note` text,
	`declaration` integer DEFAULT false NOT NULL,
	`resume_key` text,
	`resume_mime` text,
	`resume_name` text,
	`resume_size` integer,
	`status` text DEFAULT 'new' NOT NULL,
	`interview_attended` text DEFAULT '' NOT NULL,
	`notes` text,
	`legacy_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`job_entry_id`) REFERENCES `cms_entries`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "job_applications_status_check" CHECK("job_applications"."status" in ('new', 'reviewed', 'shortlisted', 'scheduled', 'rejected')),
	CONSTRAINT "job_applications_attended_check" CHECK("job_applications"."interview_attended" in ('', 'yes', 'no'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_applications_legacy_unique` ON `job_applications` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `job_applications_status_idx` ON `job_applications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `job_applications_job_idx` ON `job_applications` (`job_entry_id`);--> statement-breakpoint
CREATE TABLE `website_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`interest` text,
	`subject` text,
	`message` text,
	`resource` text,
	`status` text DEFAULT 'new' NOT NULL,
	`remarks` text,
	`lead_id` text,
	`legacy_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "website_messages_source_check" CHECK("website_messages"."source" in ('contact', 'brochure')),
	CONSTRAINT "website_messages_status_check" CHECK("website_messages"."status" in ('new', 'read', 'resolved'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `website_messages_legacy_unique` ON `website_messages` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `website_messages_status_idx` ON `website_messages` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `website_messages_lead_idx` ON `website_messages` (`lead_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`severity` text DEFAULT 'info' NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`entity_type` text,
	`entity_id` text,
	`link` text,
	`dedupe_key` text NOT NULL,
	`read_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "notifications_type_check" CHECK("__new_notifications"."type" in ('instalment_due', 'instalment_overdue', 'follow_up_due', 'follow_up_missed', 'new_admission', 'unassigned_student', 'batch_capacity', 'loan_status_change', 'interview_upcoming', 'placement_offer', 'report_failed', 'email_failed', 'leave_request', 'leave_decision', 'task_assigned', 'task_due', 'exam_published', 'class_scheduled', 'certificate_update', 'drive_open', 'inventory_request', 'inventory_decision', 'website_enquiry', 'job_application')),
	CONSTRAINT "notifications_severity_check" CHECK("__new_notifications"."severity" in ('info', 'success', 'warning', 'error'))
);
--> statement-breakpoint
INSERT INTO `__new_notifications`("id", "user_id", "type", "severity", "title", "body", "entity_type", "entity_id", "link", "dedupe_key", "read_at", "created_at") SELECT "id", "user_id", "type", "severity", "title", "body", "entity_type", "entity_id", "link", "dedupe_key", "read_at", "created_at" FROM `notifications`;--> statement-breakpoint
DROP TABLE `notifications`;--> statement-breakpoint
ALTER TABLE `__new_notifications` RENAME TO `notifications`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_user_dedupe_unique` ON `notifications` (`user_id`,`dedupe_key`);--> statement-breakpoint
CREATE INDEX `notifications_user_unread_idx` ON `notifications` (`user_id`,`read_at`,`created_at`);