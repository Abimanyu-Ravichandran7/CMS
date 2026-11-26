ALTER TABLE `job_applications` ADD `candidate_user_id` text REFERENCES users(id);--> statement-breakpoint
CREATE INDEX `job_applications_candidate_idx` ON `job_applications` (`candidate_user_id`);