CREATE TABLE `login_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`email` text,
	`outcome` text NOT NULL,
	`reason` text,
	`portal` text,
	`ip` text,
	`user_agent` text,
	`occurred_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "login_events_outcome_check" CHECK("login_events"."outcome" in ('success', 'failure', 'logout'))
);
--> statement-breakpoint
CREATE INDEX `login_events_user_idx` ON `login_events` (`user_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `login_events_time_idx` ON `login_events` (`occurred_at`);