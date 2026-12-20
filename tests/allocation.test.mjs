import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
function setup(){const db=new DatabaseSync(':memory:');db.exec(readFileSync('migrations/0001_initial.sql','utf8'));return db}
function buyer(db,name,active=1){return Number(db.prepare("INSERT INTO users(username,password,role,active) VALUES (?,'x','buyer',?)").run(name,active).lastInsertRowid)}
function lead(db,key){db.prepare("INSERT INTO leads(request_id,name,phone,zip,disclosure,disclosure_version,consent_at) VALUES (?,'Test','12125551234','10001','disclosure','v1','now') ON CONFLICT(request_id) DO NOTHING").run(key)}
function assign(db){db.prepare("UPDATE leads SET status='allocating' WHERE id=(SELECT id FROM leads WHERE status='pending' ORDER BY id LIMIT 1) AND EXISTS(SELECT 1 FROM users WHERE role='buyer' AND active=1)").run()}
test('round robin, pause, pending, resume and retries',()=>{const db=setup();const a=buyer(db,'a'),b=buyer(db,'b'),c=buyer(db,'c');for(const x of ['1','2','3','4','4'])lead(db,x);assert.deepEqual(db.prepare('SELECT buyer_id FROM leads ORDER BY id').all().map(x=>x.buyer_id),[a,b,c,a]);db.prepare('UPDATE users SET active=0 WHERE id=?').run(b);lead(db,'5');assert.equal(db.prepare("SELECT buyer_id FROM leads WHERE request_id='5'").get().buyer_id,c);db.exec('UPDATE users SET active=0');lead(db,'6');lead(db,'7');assert.equal(db.prepare("SELECT count(*) n FROM leads WHERE status='pending'").get().n,2);db.prepare('UPDATE users SET active=1 WHERE id IN (?,?)').run(a,b);assign(db);assign(db);assert.deepEqual(db.prepare("SELECT buyer_id FROM leads WHERE request_id IN ('6','7') ORDER BY id").all().map(x=>x.buyer_id),[a,b]);});
test('request ID uniqueness preserves independent submissions',()=>{const db=setup();lead(db,'one');lead(db,'one');lead(db,'two');assert.equal(db.prepare('SELECT count(*) n FROM leads').get().n,2)});
