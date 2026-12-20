ALTER TABLE users ADD COLUMN deleted_at TEXT;
CREATE TABLE site_content (id INTEGER PRIMARY KEY CHECK(id=1), brand TEXT NOT NULL, headline TEXT NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL DEFAULT '', privacy_url TEXT NOT NULL DEFAULT '');
INSERT INTO site_content VALUES (1,'Service name — to be confirmed','Tell us what you need','Product or service description to be confirmed.','','');
