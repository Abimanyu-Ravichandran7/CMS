CREATE TABLE `bills` (
	`id` text PRIMARY KEY NOT NULL,
	`bill_number` integer,
	`bill_date` text NOT NULL,
	`payer_name` text NOT NULL,
	`course_name` text,
	`address` text,
	`phone` text,
	`fee_heads` text NOT NULL,
	`total_minor` integer NOT NULL,
	`method` text NOT NULL,
	`reference_number` text,
	`notes` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`issuer` text,
	`verify_code` text,
	`issued_at` integer,
	`issued_by_id` text,
	`cancelled_at` integer,
	`cancelled_by_id` text,
	`cancel_reason` text,
	`created_by_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`issued_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cancelled_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "bills_status_check" CHECK("bills"."status" in ('draft', 'issued', 'cancelled')),
	CONSTRAINT "bills_method_check" CHECK("bills"."method" in ('cash', 'upi', 'bank_transfer', 'debit_card', 'credit_card', 'cheque', 'finance_disbursement', 'other')),
	CONSTRAINT "bills_date_format" CHECK("bills"."bill_date" glob '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "bills_total_positive" CHECK("bills"."total_minor" > 0),
	CONSTRAINT "bills_numbered_when_issued" CHECK(("bills"."status" = 'draft') = ("bills"."bill_number" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bills_number_unique` ON `bills` (`bill_number`);--> statement-breakpoint
CREATE INDEX `bills_status_idx` ON `bills` (`status`,`bill_date`);--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `bill_start_number` integer DEFAULT 848 NOT NULL;--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `receipt_logo_key` text;--> statement-breakpoint
ALTER TABLE `institute_settings` ADD `signature_key` text;