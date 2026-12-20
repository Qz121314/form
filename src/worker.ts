interface Env { DB: D1Database; ASSETS: Fetcher; FORM_ENABLED: string; DISCLOSURE: string; DISCLOSURE_VERSION: string; ADMIN_USERNAME?: string; ADMIN_PASSWORD?: string }
type User = { id: number; username: string; role: string; active: number };
const json = (data: unknown, status = 200, headers: Record<string,string> = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const enc = new TextEncoder();
const hex = (a: ArrayBuffer) => Array.from(new Uint8Array(a), x => x.toString(16).padStart(2,'0')).join('');
async function digest(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function passwordHash(password: string, salt: string = crypto.randomUUID()) { const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']); const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, key, 256); return `${salt}:${hex(bits)}`; }
async function limited(db: D1Database, key: string, max: number) { const window = Math.floor(Date.now()/600000); const r = await db.prepare('INSERT INTO limits (key,window,count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END, window=excluded.window RETURNING count').bind(key,window).first<{count:number}>(); return (r?.count || 0) > max; }
async function current(req: Request, db: D1Database): Promise<User | null> { const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)session=([a-f0-9]+)/)?.[1]; if (!token) return null; return db.prepare('SELECT u.id,u.username,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').bind(await digest(token),Date.now()).first<User>(); }
const cookie = (token: string, age: number) => `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
export default { async fetch(req: Request, env: Env): Promise<Response> {
 const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
 try {
  if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) return json({error:'Invalid request origin.'},403);
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  if (url.pathname === '/api/config' && req.method === 'GET') { const row=await env.DB.prepare('SELECT brand,headline,description,image,privacy_url AS privacyUrl,disclosure,form_enabled AS formEnabled,production_enabled AS productionEnabled FROM site_content WHERE id=1').first<{brand:string,headline:string,description:string,image:string,privacyUrl:string,disclosure:string,formEnabled:number,productionEnabled:number}>(); if(!row) throw new Error('Missing site configuration'); const {disclosure,formEnabled,productionEnabled,...content}=row; const testMode=!productionEnabled; return json({enabled:!!formEnabled,testMode,disclosure,version:testMode?'test-only':await digest(disclosure),content:{...content,disclosure,formEnabled:!!formEnabled,productionEnabled:!!productionEnabled}}); }
  if (req.method === 'POST' && (url.pathname === '/api/leads' || url.pathname === '/api/login')) {
   if (await limited(env.DB, `${url.pathname}:${await digest(ip)}`, url.pathname === '/api/leads' ? 20 : 10)) return json({error:'Too many attempts. Please try again later.'},429);
   if ((req.headers.get('content-length') && Number(req.headers.get('content-length')) > 8192)) return json({error:'Request too large.'},413);
   const body = await req.json() as Record<string,unknown>;
   if (url.pathname === '/api/leads') {
    const settings=await env.DB.prepare('SELECT disclosure,privacy_url,form_enabled,production_enabled FROM site_content WHERE id=1').first<{disclosure:string,privacy_url:string,form_enabled:number,production_enabled:number}>(); if (!settings?.form_enabled) return json({error:'The form is not available yet.'},503); const testMode=!settings.production_enabled; const disclosureVersion=testMode?'test-only':await digest(settings.disclosure);
    const name = typeof body.name === 'string' ? body.name.trim() : ''; const phone = typeof body.phone === 'string' ? body.phone.trim() : ''; const zip = typeof body.zip === 'string' ? body.zip.trim() : ''; const id = typeof body.requestId === 'string' ? body.requestId : '';
    const digits = phone.replace(/\D/g,'');
    if (!name || name.length > 100 || !/^[+\d().\s-]+$/.test(phone) || !/^(?:1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits) || !/^\d{5}(?:-\d{4})?$/.test(zip) || !/^[0-9a-f-]{36}$/i.test(id) || (!testMode && body.consent !== true) || body.version !== disclosureVersion) return json({error:'Please check your name, US phone number, ZIP code, and consent.'},400);
    const normalizedPhone=digits.length===10?'1'+digits:digits;
    const inserted=await env.DB.prepare("INSERT INTO leads (request_id,name,phone,zip,disclosure,disclosure_version,consent_at,is_test) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING").bind(id,name,normalizedPhone,zip,testMode?'':settings.disclosure,disclosureVersion,testMode?'':new Date().toISOString(),testMode?1:0).run();
    if(!inserted.meta.changes) { const prior=await env.DB.prepare('SELECT name,phone,zip,disclosure_version,is_test FROM leads WHERE request_id=?').bind(id).first<{name:string,phone:string,zip:string,disclosure_version:string,is_test:number}>(); if(!prior||prior.name!==name||prior.phone!==normalizedPhone||prior.zip!==zip||prior.disclosure_version!==disclosureVersion||prior.is_test!==(testMode?1:0)) return json({error:'A previous request may have been received. Your changed details were not submitted. Start a new request to submit them.'},409); }
    return json({ok:true});
   }
   const username = typeof body.username === 'string' ? body.username.trim() : ''; const password = typeof body.password === 'string' ? body.password : '';
   let u: User | null = null;
   if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD && username === env.ADMIN_USERNAME) {
    if (env.ADMIN_PASSWORD.length < 6 || env.ADMIN_PASSWORD.length > 128 || password.length > 128 || await digest(password) !== await digest(env.ADMIN_PASSWORD)) return json({error:'Invalid credentials.'},401);
    await env.DB.prepare("INSERT INTO users(username,password,role) VALUES ('__system_administrator__','','admin') ON CONFLICT(username) DO NOTHING").run();
    u = await env.DB.prepare("SELECT id,username,role,active FROM users WHERE username='__system_administrator__' AND role='admin'").first<User>();
   } else {
    const buyer = await env.DB.prepare("SELECT * FROM users WHERE username=? AND role='buyer'").bind(username).first<User & {password:string}>();
    if (buyer && buyer.active && password.length <= 128 && await passwordHash(password,buyer.password.split(':')[0]) === buyer.password) u = buyer;
   }
   if (!u || !u.active) return json({error:'Invalid credentials.'},401);
   const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer); const age = 8*60*60; await env.DB.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await digest(token),u.id,Date.now()+age*1000).run();
   return json({role:u.role},200,{'Set-Cookie':cookie(token,age)}); 
  }
  const user = await current(req,env.DB); if (!user) return json({error:'Please sign in.'},401);
  if (url.pathname === '/api/me' && req.method === 'GET') return json({role:user.role,username:user.username});
  if (url.pathname === '/api/logout' && req.method === 'POST') { const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)session=([a-f0-9]+)/)?.[1]; if(token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run(); return json({ok:true},200,{'Set-Cookie':cookie('',0)}); }
  if (url.pathname === '/api/my-leads' && req.method === 'GET' && user.role === 'buyer') return json({leads:(await env.DB.prepare('SELECT id,name,phone,zip,submitted_at,is_test FROM leads WHERE buyer_id=? ORDER BY id DESC').bind(user.id).all()).results});
  if (user.role !== 'admin') return json({error:'Forbidden.'},403);
  if (url.pathname === '/api/admin' && req.method === 'GET') { const [buyers,leads,cursor] = await Promise.all([env.DB.prepare("SELECT id,username,active FROM users WHERE role='buyer' AND deleted_at IS NULL ORDER BY id").all(), env.DB.prepare('SELECT l.id,l.name,l.phone,l.zip,l.submitted_at,l.status,l.assigned_at,l.is_test,u.username AS buyer FROM leads l LEFT JOIN users u ON u.id=l.buyer_id ORDER BY l.id DESC').all(), env.DB.prepare('SELECT last_buyer FROM allocation WHERE id=1').first<{last_buyer:number}>()]); return json({buyers:buyers.results,leads:leads.results,lastBuyerId:cursor?.last_buyer || 0}); }
  if (url.pathname === '/api/admin/buyers' && req.method === 'POST') { const b = await req.json() as {username?:string,password?:string}; const username=(b.username||'').trim(); if (username.toLowerCase() === '__system_administrator__' || username.toLowerCase() === (env.ADMIN_USERNAME || '').toLowerCase() || !/^[\w.-]{3,64}$/.test(username) || typeof b.password !== 'string' || b.password.length < 6 || b.password.length > 128) return json({error:'Use a username of 3–64 characters and a password of 6–128 characters.'},400); const result = await env.DB.prepare("INSERT INTO users(username,password,role) VALUES (?,?,'buyer') ON CONFLICT(username) DO NOTHING").bind(username,await passwordHash(b.password)).run(); if (!result.meta.changes) return json({error:'Username already exists.'},409); return json({ok:true}); }
  if (url.pathname === '/api/admin/content' && req.method === 'POST') {
   const b=await req.json() as Record<string,unknown>; const fields=['brand','headline','description','image','privacyUrl','disclosure'];
   if(fields.some(k=>typeof b[k]!=='string') || (typeof b.formEnabled!=='boolean'||typeof b.productionEnabled!=='boolean')) return json({error:'Invalid content.'},400);
   const brand=(b.brand as string).trim(), headline=(b.headline as string).trim(), description=(b.description as string).trim(), image=(b.image as string).trim(), privacy=(b.privacyUrl as string).trim(), disclosure=(b.disclosure as string).trim(), formEnabled=b.formEnabled as boolean, productionEnabled=b.productionEnabled as boolean;
   const validUrl=(value:string)=>{if(!value)return true;try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
   if(brand.length>100||headline.length>200||description.length>2000||image.length>2048||privacy.length>2048||disclosure.length>4000||!validUrl(image)||!validUrl(privacy)||(productionEnabled&&(!disclosure||!privacy))) return json({error:'Invalid content.'},400);
   await env.DB.prepare('UPDATE site_content SET brand=?,headline=?,description=?,image=?,privacy_url=?,disclosure=?,form_enabled=?,production_enabled=? WHERE id=1').bind(brand,headline,description,image,privacy,disclosure,formEnabled?1:0,productionEnabled?1:0).run(); return json({ok:true});
  }
  if (url.pathname === '/api/admin/buyer-update' && req.method === 'POST') {
   const b=await req.json() as {id?:number,username?:string,password?:string}; const username=typeof b.username==='string'?b.username.trim():'';
   if(!Number.isSafeInteger(b.id)||!/^[-\w.]{3,64}$/.test(username)||username.toLowerCase()==='__system_administrator__'||username.toLowerCase()===(env.ADMIN_USERNAME||'').toLowerCase()|| (b.password!==undefined&&(typeof b.password!=='string'||b.password.length<6||b.password.length>128))) return json({error:'Invalid buyer details.'},400);
   const found=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='buyer' AND deleted_at IS NULL").bind(b.id).first(); if(!found)return json({error:'Buyer not found.'},404);
   const duplicate=await env.DB.prepare('SELECT id FROM users WHERE username=? AND id<>?').bind(username,b.id).first(); if(duplicate)return json({error:'Username already exists.'},409);
   if(b.password!==undefined) {const hash=await passwordHash(b.password); await env.DB.batch([env.DB.prepare('UPDATE users SET username=?,password=? WHERE id=?').bind(username,hash,b.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(b.id)]);} else await env.DB.prepare('UPDATE users SET username=? WHERE id=?').bind(username,b.id).run();
   return json({ok:true});
  }
  if (url.pathname === '/api/admin/buyer-delete' && req.method === 'POST') {
   const b=await req.json() as {id?:number}; if(!Number.isSafeInteger(b.id))return json({error:'Invalid request.'},400);
   const r=await env.DB.prepare("UPDATE users SET active=0,deleted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND role='buyer' AND deleted_at IS NULL").bind(b.id).run();
   if(!r.meta.changes)return json({error:'Buyer not found.'},404); await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(b.id).run(); return json({ok:true});
  }
  if (url.pathname === '/api/admin/buyer-status' && req.method === 'POST') { const b = await req.json() as {id?:number,active?:boolean}; if (!Number.isSafeInteger(b.id) || typeof b.active !== 'boolean') return json({error:'Invalid request.'},400); await env.DB.prepare("UPDATE users SET active=? WHERE id=? AND role='buyer' AND deleted_at IS NULL").bind(b.active?1:0,b.id).run(); return json({ok:true}); }
  if (url.pathname === '/api/admin/allocate' && req.method === 'POST') { let count=0; for(let i=0;i<100;i++) { const r=await env.DB.prepare("UPDATE leads SET status='allocating' WHERE id=(SELECT id FROM leads WHERE status='pending' ORDER BY id LIMIT 1) AND EXISTS(SELECT 1 FROM users WHERE role='buyer' AND active=1)").run(); if(!r.meta.changes) break; count++; } return json({count}); }
  return json({error:'Not found.'},404);
 } catch { return json({error:'Request could not be completed. Please try again.'},500); }
} };


