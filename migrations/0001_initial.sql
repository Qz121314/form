PRAGMA foreign_keys = ON;
CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','buyer')), active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE TABLE allocation (id INTEGER PRIMARY KEY CHECK(id=1), last_buyer INTEGER NOT NULL DEFAULT 0);
INSERT INTO allocation VALUES (1,0);
CREATE TABLE leads (id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL, zip TEXT NOT NULL, submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','assigned','allocating')), buyer_id INTEGER REFERENCES users(id), assigned_at TEXT, disclosure TEXT NOT NULL, disclosure_version TEXT NOT NULL, consent_at TEXT NOT NULL);
-- Each trigger runs inside the write statement; D1 serializes writes.
CREATE TRIGGER allocate_new AFTER INSERT ON leads BEGIN
 UPDATE leads SET buyer_id = (SELECT id FROM users WHERE role='buyer' AND active=1 ORDER BY CASE WHEN id > (SELECT last_buyer FROM allocation WHERE id=1) THEN 0 ELSE 1 END, id LIMIT 1) WHERE id=NEW.id;
 UPDATE leads SET status='assigned', assigned_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id AND buyer_id IS NOT NULL;
 UPDATE allocation SET last_buyer=(SELECT buyer_id FROM leads WHERE id=NEW.id) WHERE id=1 AND (SELECT buyer_id FROM leads WHERE id=NEW.id) IS NOT NULL;
END;
CREATE TRIGGER allocate_pending AFTER UPDATE OF status ON leads WHEN NEW.status='allocating' AND OLD.status='pending' BEGIN
 UPDATE leads SET buyer_id = (SELECT id FROM users WHERE role='buyer' AND active=1 ORDER BY CASE WHEN id > (SELECT last_buyer FROM allocation WHERE id=1) THEN 0 ELSE 1 END, id LIMIT 1) WHERE id=NEW.id;
 UPDATE leads SET status=CASE WHEN buyer_id IS NULL THEN 'pending' ELSE 'assigned' END, assigned_at=CASE WHEN buyer_id IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ','now') END WHERE id=NEW.id;
 UPDATE allocation SET last_buyer=(SELECT buyer_id FROM leads WHERE id=NEW.id) WHERE id=1 AND (SELECT buyer_id FROM leads WHERE id=NEW.id) IS NOT NULL;
END;
CREATE INDEX leads_buyer ON leads(buyer_id, id DESC);
CREATE INDEX leads_status ON leads(status, id);
