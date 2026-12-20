ALTER TABLE leads ADD COLUMN is_test INTEGER NOT NULL DEFAULT 0 CHECK(is_test IN (0,1));
ALTER TABLE site_content ADD COLUMN production_enabled INTEGER NOT NULL DEFAULT 0 CHECK(production_enabled IN (0,1));
