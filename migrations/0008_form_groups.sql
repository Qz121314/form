CREATE TABLE form_groups (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE form_group_members (
 group_id TEXT NOT NULL REFERENCES form_groups(id),
 buyer_id INTEGER NOT NULL REFERENCES users(id),
 position INTEGER NOT NULL,
 PRIMARY KEY(group_id,buyer_id),
 UNIQUE(group_id,position)
);
CREATE TABLE form_group_cursors (
 group_id TEXT PRIMARY KEY REFERENCES form_groups(id) ON DELETE CASCADE,
 last_buyer_id INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE leads ADD COLUMN form_group_id TEXT NOT NULL DEFAULT '';

INSERT INTO form_groups(id,name) VALUES ('default','默认客服表单组');
INSERT INTO form_group_cursors(group_id,last_buyer_id) SELECT 'default',last_buyer FROM allocation WHERE id=1;
INSERT INTO form_group_members(group_id,buyer_id,position)
 SELECT 'default',id,ROW_NUMBER() OVER (ORDER BY id)
 FROM users WHERE role='buyer' AND deleted_at IS NULL;
UPDATE leads SET form_group_id='default' WHERE status='pending' AND form_group_id='';

DROP TRIGGER allocate_new;
DROP TRIGGER allocate_pending;

CREATE TRIGGER allocate_new AFTER INSERT ON leads WHEN NEW.form_group_id<>'' BEGIN
 UPDATE leads SET buyer_id=(
  SELECT m.buyer_id FROM form_group_members m JOIN users u ON u.id=m.buyer_id
  WHERE m.group_id=NEW.form_group_id AND u.role='buyer' AND u.active=1 AND u.deleted_at IS NULL AND EXISTS(SELECT 1 FROM form_groups g WHERE g.id=NEW.form_group_id AND g.active=1)
  ORDER BY CASE WHEN m.position>COALESCE((SELECT previous.position FROM form_group_members previous WHERE previous.group_id=NEW.form_group_id AND previous.buyer_id=(SELECT last_buyer_id FROM form_group_cursors WHERE group_id=NEW.form_group_id)),0) THEN 0 ELSE 1 END,m.position
  LIMIT 1
 ) WHERE id=NEW.id;
 UPDATE leads SET status='assigned',assigned_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id AND buyer_id IS NOT NULL;
 UPDATE form_group_cursors SET last_buyer_id=(SELECT buyer_id FROM leads WHERE id=NEW.id) WHERE group_id=NEW.form_group_id AND (SELECT buyer_id FROM leads WHERE id=NEW.id) IS NOT NULL;
END;

CREATE TRIGGER allocate_pending AFTER UPDATE OF status ON leads WHEN NEW.status='allocating' AND OLD.status='pending' AND NEW.form_group_id<>'' BEGIN
 UPDATE leads SET buyer_id=(
  SELECT m.buyer_id FROM form_group_members m JOIN users u ON u.id=m.buyer_id
  WHERE m.group_id=NEW.form_group_id AND u.role='buyer' AND u.active=1 AND u.deleted_at IS NULL AND EXISTS(SELECT 1 FROM form_groups g WHERE g.id=NEW.form_group_id AND g.active=1)
  ORDER BY CASE WHEN m.position>COALESCE((SELECT previous.position FROM form_group_members previous WHERE previous.group_id=NEW.form_group_id AND previous.buyer_id=(SELECT last_buyer_id FROM form_group_cursors WHERE group_id=NEW.form_group_id)),0) THEN 0 ELSE 1 END,m.position
  LIMIT 1
 ) WHERE id=NEW.id;
 UPDATE leads SET status=CASE WHEN buyer_id IS NULL THEN 'pending' ELSE 'assigned' END,assigned_at=CASE WHEN buyer_id IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ','now') END WHERE id=NEW.id;
 UPDATE form_group_cursors SET last_buyer_id=(SELECT buyer_id FROM leads WHERE id=NEW.id) WHERE group_id=NEW.form_group_id AND (SELECT buyer_id FROM leads WHERE id=NEW.id) IS NOT NULL;
END;

CREATE INDEX form_group_members_order ON form_group_members(group_id,position);
CREATE INDEX leads_form_group_status ON leads(form_group_id,status,id);
