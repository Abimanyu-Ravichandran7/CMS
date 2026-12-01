ALTER TABLE "import_previews" DROP CONSTRAINT IF EXISTS "import_previews_entity_check";
ALTER TABLE "import_previews" ADD CONSTRAINT "import_previews_entity_check" CHECK ("entity" in ('leads', 'students', 'courses', 'admissions', 'expenses'));
