PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_job_applications` (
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
	`candidate_user_id` text,
	`legacy_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`job_entry_id`) REFERENCES `cms_entries`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`candidate_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "job_applications_status_check" CHECK("__new_job_applications"."status" in ('new', 'reviewed', 'shortlisted', 'scheduled', 'selected', 'rejected')),
	CONSTRAINT "job_applications_attended_check" CHECK("__new_job_applications"."interview_attended" in ('', 'yes', 'no'))
);
--> statement-breakpoint
INSERT INTO `__new_job_applications`("id", "job_entry_id", "job_title", "job_slug", "name", "father_name", "email", "phone", "parent_mobile", "address", "qualification", "experience", "cover_note", "declaration", "resume_key", "resume_mime", "resume_name", "resume_size", "status", "interview_attended", "notes", "candidate_user_id", "legacy_id", "created_at", "updated_at") SELECT "id", "job_entry_id", "job_title", "job_slug", "name", "father_name", "email", "phone", "parent_mobile", "address", "qualification", "experience", "cover_note", "declaration", "resume_key", "resume_mime", "resume_name", "resume_size", "status", "interview_attended", "notes", "candidate_user_id", "legacy_id", "created_at", "updated_at" FROM `job_applications`;--> statement-breakpoint
DROP TABLE `job_applications`;--> statement-breakpoint
ALTER TABLE `__new_job_applications` RENAME TO `job_applications`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `job_applications_legacy_unique` ON `job_applications` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `job_applications_candidate_idx` ON `job_applications` (`candidate_user_id`);--> statement-breakpoint
CREATE INDEX `job_applications_status_idx` ON `job_applications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `job_applications_job_idx` ON `job_applications` (`job_entry_id`);