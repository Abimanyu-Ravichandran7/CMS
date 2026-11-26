CREATE TABLE `legacy_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`receipt_number` integer NOT NULL,
	`receipt_date` text NOT NULL,
	`student_name` text NOT NULL,
	`course_name` text,
	`address` text,
	`fee_heads` text NOT NULL,
	`total_minor` integer NOT NULL,
	`amount_in_words` text,
	`payment_method` text,
	`transaction_reference` text,
	`issuer` text,
	`legacy_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "legacy_receipts_date_format" CHECK("legacy_receipts"."receipt_date" glob '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "legacy_receipts_total_positive" CHECK("legacy_receipts"."total_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `legacy_receipts_legacy_unique` ON `legacy_receipts` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `legacy_receipts_number_idx` ON `legacy_receipts` (`receipt_number`);--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `cin` text;--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `receipt_note` text;--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `receipt_terms` text;--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `signatory_name` text;--> statement-breakpoint
ALTER TABLE `payments` ADD `fee_heads` text;--> statement-breakpoint
ALTER TABLE `payments` ADD `issuer` text;--> statement-breakpoint
ALTER TABLE `payments` ADD `verify_code` text;--> statement-breakpoint
-- Receipts recorded before this migration get their check code too.
UPDATE `payments` SET `verify_code` = lower(hex(randomblob(5))) WHERE `verify_code` IS NULL;