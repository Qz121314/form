ALTER TABLE site_content ADD COLUMN disclosure TEXT NOT NULL DEFAULT '';
ALTER TABLE site_content ADD COLUMN form_enabled INTEGER NOT NULL DEFAULT 0 CHECK(form_enabled IN (0,1));
