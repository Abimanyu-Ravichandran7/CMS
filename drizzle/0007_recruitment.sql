CREATE TABLE `assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`topic` text,
	`instructions` text,
	`duration_minutes` integer DEFAULT 20 NOT NULL,
	`pass_percent` integer DEFAULT 50 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`questions` text NOT NULL,
	`total_marks` integer DEFAULT 0 NOT NULL,
	`created_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "assessments_status_check" CHECK("assessments"."status" in ('draft', 'published', 'archived')),
	CONSTRAINT "assessments_duration_range" CHECK("assessments"."duration_minutes" between 1 and 240),
	CONSTRAINT "assessments_pass_range" CHECK("assessments"."pass_percent" between 0 and 100)
);
--> statement-breakpoint
CREATE INDEX `assessments_status_idx` ON `assessments` (`status`);--> statement-breakpoint
CREATE TABLE `candidate_assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`assessment_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`status` text DEFAULT 'invited' NOT NULL,
	`expires_at` integer NOT NULL,
	`question_order` text,
	`answers` text,
	`started_at` integer,
	`deadline_at` integer,
	`submitted_at` integer,
	`auto_submitted` integer DEFAULT false NOT NULL,
	`score` integer,
	`total_marks` integer,
	`percent_bps` integer,
	`passed` integer,
	`invited_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `job_applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assessment_id`) REFERENCES `assessments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invited_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "candidate_assessments_status_check" CHECK("candidate_assessments"."status" in ('invited', 'in_progress', 'submitted', 'expired')),
	CONSTRAINT "candidate_assessments_graded_together" CHECK(("candidate_assessments"."submitted_at" is null) = ("candidate_assessments"."score" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `candidate_assessments_token_unique` ON `candidate_assessments` (`token_hash`);--> statement-breakpoint
CREATE INDEX `candidate_assessments_application_idx` ON `candidate_assessments` (`application_id`);--> statement-breakpoint
CREATE TABLE `hiring_interviews` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`round_number` integer NOT NULL,
	`round_name` text NOT NULL,
	`scheduled_at` integer NOT NULL,
	`mode` text DEFAULT 'in_person' NOT NULL,
	`location` text,
	`interviewer_id` text,
	`result` text DEFAULT 'scheduled' NOT NULL,
	`rating` integer,
	`feedback` text,
	`created_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `job_applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`interviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "hiring_interviews_mode_check" CHECK("hiring_interviews"."mode" in ('in_person', 'phone', 'video')),
	CONSTRAINT "hiring_interviews_result_check" CHECK("hiring_interviews"."result" in ('scheduled', 'passed', 'failed', 'no_show', 'cancelled')),
	CONSTRAINT "hiring_interviews_round_positive" CHECK("hiring_interviews"."round_number" > 0),
	CONSTRAINT "hiring_interviews_rating_range" CHECK("hiring_interviews"."rating" is null or "hiring_interviews"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE INDEX `hiring_interviews_application_idx` ON `hiring_interviews` (`application_id`,`round_number`);--> statement-breakpoint
CREATE INDEX `hiring_interviews_scheduled_idx` ON `hiring_interviews` (`scheduled_at`);