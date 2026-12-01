ALTER TABLE "cms_entries" DROP CONSTRAINT IF EXISTS "cms_entries_collection_check";--> statement-breakpoint
ALTER TABLE "cms_entries" ADD CONSTRAINT "cms_entries_collection_check" CHECK ("cms_entries"."collection" in ('learning', 'business', 'careers', 'mou', 'csr', 'placement', 'review'));
