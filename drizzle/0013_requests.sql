CREATE TABLE `request_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`sender_id` text NOT NULL,
	`recipient_id` text,
	`body` text NOT NULL,
	`kind` text DEFAULT 'message' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recipient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `request_messages_request_idx` ON `request_messages` (`request_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `request_reads` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	`last_read_at` integer NOT NULL,
	FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `request_reads_unique` ON `request_reads` (`request_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`module` text NOT NULL,
	`subject` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`requester_id` text NOT NULL,
	`assignee_id` text,
	`requested_permission` text,
	`requested_module` text,
	`decision` text,
	`decision_note` text,
	`decided_by_id` text,
	`decided_at` integer,
	`last_message_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`requester_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "requests_type_check" CHECK("requests"."type" in ('message', 'permission', 'support', 'administrative')),
	CONSTRAINT "requests_status_check" CHECK("requests"."status" in ('open', 'in_progress', 'approved', 'rejected', 'resolved', 'closed')),
	CONSTRAINT "requests_module_check" CHECK("requests"."module" in ('crm', 'website', 'billing', 'interview', 'admin')),
	CONSTRAINT "requests_decision_check" CHECK("requests"."decision" in ('approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX `requests_requester_idx` ON `requests` (`requester_id`,`last_message_at`);--> statement-breakpoint
CREATE INDEX `requests_status_idx` ON `requests` (`status`,`last_message_at`);--> statement-breakpoint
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
	CONSTRAINT "notifications_type_check" CHECK("__new_notifications"."type" in ('instalment_due', 'instalment_overdue', 'follow_up_due', 'follow_up_missed', 'new_admission', 'unassigned_student', 'batch_capacity', 'loan_status_change', 'interview_upcoming', 'placement_offer', 'report_failed', 'email_failed', 'leave_request', 'leave_decision', 'task_assigned', 'task_due', 'exam_published', 'class_scheduled', 'certificate_update', 'drive_open', 'inventory_request', 'inventory_decision', 'website_enquiry', 'job_application', 'request_received', 'request_update')),
	CONSTRAINT "notifications_severity_check" CHECK("__new_notifications"."severity" in ('info', 'success', 'warning', 'error'))
);
--> statement-breakpoint
INSERT INTO `__new_notifications`("id", "user_id", "type", "severity", "title", "body", "entity_type", "entity_id", "link", "dedupe_key", "read_at", "created_at") SELECT "id", "user_id", "type", "severity", "title", "body", "entity_type", "entity_id", "link", "dedupe_key", "read_at", "created_at" FROM `notifications`;--> statement-breakpoint
DROP TABLE `notifications`;--> statement-breakpoint
ALTER TABLE `__new_notifications` RENAME TO `notifications`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_user_dedupe_unique` ON `notifications` (`user_id`,`dedupe_key`);--> statement-breakpoint
CREATE INDEX `notifications_user_unread_idx` ON `notifications` (`user_id`,`read_at`,`created_at`);