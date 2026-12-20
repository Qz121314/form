interface Env { DB: D1Database; ASSETS: Fetcher; FORM_ENABLED: string; DISCLOSURE: string; DISCLOSURE_VERSION: string; ADMIN_USERNAME?: string; ADMIN_PASSWORD?: string }
type User = { id: number; username: string; role: string; active: number };
const json = (data: unknown, status = 200, headers: Record<string,string> = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const enc = new TextEncoder();
const hex = (a: ArrayBuffer) => Array.from(new Uint8Array(a), x => x.toString(16).padStart(2,'0')).join('');
async function digest(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function passwordHash(password: string, salt: string = crypto.randomUUID()) { const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']); const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, key, 256); return `${salt}:${hex(bits)}`; }
async function limited(db: D1Database, key: string, max: number) { const window = Math.floor(Date.now()/600000); const r = await db.prepare('INSERT INTO limits (key,window,count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END, window=excluded.window RETURNING count').bind(key,window).first<{count:number}>(); return (r?.count || 0) > max; }
async function current(req: Request, db: D1Database): Promise<User | null> { const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)session=([a-f0-9]+)/)?.[1]; if (!token) return null; return db.prepare('SELECT u.id,u.username,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').bind(await digest(token),Date.now()).first<User>(); }
type FormField = { id:string; label:string; type:'text'|'tel'|'zip'|'email'|'textarea'|'date'|'time'; required:boolean };
function readFields(raw:string): FormField[] { return JSON.parse(raw) as FormField[]; }
function validFields(value:unknown): value is FormField[] { return Array.isArray(value) && value.length>0 && value.length<=30 && value.every(f=>f && typeof f==='object' && typeof f.id==='string' && /^[a-zA-Z0-9_-]{1,50}$/.test(f.id) && typeof f.label==='string' && f.label.trim().length>0 && f.label.length<=100 && ['text','tel','zip','email','textarea','date','time'].includes(f.type) && typeof f.required==='boolean') && new Set(value.map(f=>f.id)).size===value.length; }
async function formVersion(fields:FormField[], disclosure:string, consentRequired:boolean) { return digest(JSON.stringify({fields,disclosure,consentRequired})); }
const cookie = (token: string, age: number) => `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
export default { async fetch(req: Request, env: Env): Promise<Response> {
 const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
 try {
  if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) return json({error:'Invalid request origin.'},403);
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  if (url.pathname === '/api/config' && req.method === 'GET') { const row=await env.DB.prepare('SELECT brand,headline,description,image,privacy_url AS privacyUrl,cta_label AS ctaLabel,form_title AS formTitle,form_description AS formDescription,submit_label AS submitLabel,success_title AS successTitle,success_message AS successMessage,disclosure,form_enabled AS formEnabled,form_fields,consent_required FROM site_content WHERE id=1').first<{brand:string,headline:string,description:string,image:string,privacyUrl:string,ctaLabel:string,formTitle:string,formDescription:string,submitLabel:string,successTitle:string,successMessage:string,disclosure:string,formEnabled:number,form_fields:string,consent_required:number}>(); if(!row) throw new Error('Missing site configuration'); const {disclosure,formEnabled,form_fields,consent_required,...content}=row; const fields=readFields(form_fields),consentRequired=!!consent_required; return json({enabled:!!formEnabled,disclosure,consentRequired,fields,version:await formVersion(fields,disclosure,consentRequired),content:{...content,disclosure,formEnabled:!!formEnabled}}); }
  if (req.method === 'POST' && (url.pathname === '/api/leads' || url.pathname === '/api/login')) {
   if (await limited(env.DB, `${url.pathname}:${await digest(ip)}`, url.pathname === '/api/leads' ? 20 : 10)) return json({error:'Too many attempts. Please try again later.'},429);
   if ((req.headers.get('content-length') && Number(req.headers.get('content-length')) > 8192)) return json({error:'Request too large.'},413);
   const body = await req.json() as Record<string,unknown>;
   if (url.pathname === '/api/leads') {
    const settings=await env.DB.prepare('SELECT disclosure,form_enabled,form_fields,consent_required FROM site_content WHERE id=1').first<{disclosure:string,form_enabled:number,form_fields:string,consent_required:number}>(); if(!settings?.form_enabled)return json({error:'The form is not available yet.'},503);
    const fields=readFields(settings.form_fields), consentRequired=!!settings.consent_required, version=await formVersion(fields,settings.disclosure,consentRequired);
    if(body.version!==version)return json({error:'The form has changed. Please refresh the page before submitting.'},409);
    const id=typeof body.requestId==='string'?body.requestId:''; const input=body.answers;
    if(!/^[0-9a-f-]{36}$/i.test(id)||!input||typeof input!=='object'||Array.isArray(input)||(consentRequired&&body.consent!==true))return json({error:'Please check your answers and consent.'},400);
    const answers:Record<string,string>=Object.create(null); const source=input as Record<string,unknown>;
    for(const f of fields) { const raw=source[f.id]; if(raw!==undefined&&typeof raw!=='string')return json({error:'Please check your answers.'},400); const value=typeof raw==='string'?raw.trim():''; if((f.required&&!value)||value.length>2000)return json({error:'Please complete all required fields.'},400); if(value&&f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return json({error:'Please enter a valid email address.'},400); if(value&&f.type==='zip'&&!/^\d{5}(?:-\d{4})?$/.test(value))return json({error:'Please enter a valid ZIP code.'},400); if(value&&f.type==='tel'&&(!/^[+\d().\s-]+$/.test(value)||value.replace(/\D/g,'').length<6||value.replace(/\D/g,'').length>15))return json({error:'Please enter a valid phone number.'},400); if(value&&f.type==='date'){const parsed=new Date(value+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(parsed.valueOf())||parsed.toISOString().slice(0,10)!==value)return json({error:'Please enter a valid date.'},400);} if(value&&f.type==='time'&&(!/^\d{2}:\d{2}$/.test(value)||Number(value.slice(0,2))>23||Number(value.slice(3))>59))return json({error:'Please enter a valid time.'},400); answers[f.id]=value; }
    const first=(type:string)=>{const field=fields.find(f=>f.type===type&&answers[f.id]);return field?answers[field.id]:''}; const phone=first('tel').replace(/\D/g,''); const normalizedPhone=phone.length===10?'1'+phone:phone;
    const data=JSON.stringify(answers), snapshot=JSON.stringify(fields), consentAt=consentRequired&&body.consent===true?new Date().toISOString():'';
    const inserted=await env.DB.prepare("INSERT INTO leads (request_id,name,phone,zip,disclosure,disclosure_version,consent_at,is_test,data_json,fields_json) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING").bind(id,answers.name||'',normalizedPhone,first('zip'),settings.disclosure,version,consentAt,0,data,snapshot).run();
    if(!inserted.meta.changes) { const prior=await env.DB.prepare('SELECT data_json,disclosure_version FROM leads WHERE request_id=?').bind(id).first<{data_json:string,disclosure_version:string}>(); if(!prior||prior.data_json!==data||prior.disclosure_version!==version) return json({error:'A previous request may have been received. Your changed details were not submitted. Start a new request to submit them.'},409); }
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
  if (url.pathname === '/api/my-leads' && req.method === 'GET' && user.role === 'buyer') return json({leads:(await env.DB.prepare('SELECT id,name,phone,zip,submitted_at,is_test,data_json,fields_json FROM leads WHERE buyer_id=? ORDER BY id DESC').bind(user.id).all()).results});
  if (user.role !== 'admin') return json({error:'Forbidden.'},403);
  if (url.pathname === '/api/admin' && req.method === 'GET') { const [buyers,leads,cursor] = await Promise.all([env.DB.prepare("SELECT id,username,active FROM users WHERE role='buyer' AND deleted_at IS NULL ORDER BY id").all(), env.DB.prepare('SELECT l.id,l.name,l.phone,l.zip,l.submitted_at,l.status,l.assigned_at,l.is_test,l.data_json,l.fields_json,u.username AS buyer FROM leads l LEFT JOIN users u ON u.id=l.buyer_id ORDER BY l.id DESC').all(), env.DB.prepare('SELECT last_buyer FROM allocation WHERE id=1').first<{last_buyer:number}>()]); return json({buyers:buyers.results,leads:leads.results,lastBuyerId:cursor?.last_buyer || 0}); }
  if (url.pathname === '/api/admin/buyers' && req.method === 'POST') { const b = await req.json() as {username?:string,password?:string}; const username=(b.username||'').trim(); if (username.toLowerCase() === '__system_administrator__' || username.toLowerCase() === (env.ADMIN_USERNAME || '').toLowerCase() || !/^[\w.-]{3,64}$/.test(username) || typeof b.password !== 'string' || b.password.length < 6 || b.password.length > 128) return json({error:'Use a username of 3–64 characters and a password of 6–128 characters.'},400); const result = await env.DB.prepare("INSERT INTO users(username,password,role) VALUES (?,?,'buyer') ON CONFLICT(username) DO NOTHING").bind(username,await passwordHash(b.password)).run(); if (!result.meta.changes) return json({error:'Username already exists.'},409); return json({ok:true}); }
  if (url.pathname === '/api/admin/content' && req.method === 'POST') {
   const b=await req.json() as Record<string,unknown>; const fields=['brand','headline','description','image','privacyUrl','disclosure','ctaLabel','formTitle','formDescription','submitLabel','successTitle','successMessage'];
   if(fields.some(k=>typeof b[k]!=='string')) return json({error:'Invalid content.'},400);
   const brand=(b.brand as string).trim(), headline=(b.headline as string).trim(), description=(b.description as string).trim(), image=(b.image as string).trim(), privacy=(b.privacyUrl as string).trim(), disclosure=(b.disclosure as string).trim(), ctaLabel=(b.ctaLabel as string).trim(), formTitle=(b.formTitle as string).trim(), formDescription=(b.formDescription as string).trim(), submitLabel=(b.submitLabel as string).trim(), successTitle=(b.successTitle as string).trim(), successMessage=(b.successMessage as string).trim();
   const validUrl=(value:string)=>{if(!value)return true;try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
   if(brand.length>100||headline.length>200||description.length>2000||image.length>2048||privacy.length>2048||disclosure.length>4000||[ctaLabel,formTitle,formDescription,submitLabel,successTitle,successMessage].some(v=>v.length>500)||!validUrl(image)||!validUrl(privacy)) return json({error:'Invalid content.'},400);
   const currentForm=await env.DB.prepare('SELECT consent_required FROM site_content WHERE id=1').first<{consent_required:number}>(); if(currentForm?.consent_required&&!disclosure)return json({error:'Consent text is required.'},400);
   await env.DB.prepare('UPDATE site_content SET brand=?,headline=?,description=?,image=?,privacy_url=?,disclosure=?,cta_label=?,form_title=?,form_description=?,submit_label=?,success_title=?,success_message=? WHERE id=1').bind(brand,headline,description,image,privacy,disclosure,ctaLabel,formTitle,formDescription,submitLabel,successTitle,successMessage).run(); return json({ok:true});
  }
  if (url.pathname === '/api/admin/form' && req.method === 'POST') { const b=await req.json() as {fields?:unknown,consentRequired?:unknown,formEnabled?:unknown}; if(!validFields(b.fields)||typeof b.consentRequired!=='boolean'||typeof b.formEnabled!=='boolean')return json({error:'Invalid form configuration.'},400); const disclosure=await env.DB.prepare('SELECT disclosure FROM site_content WHERE id=1').first<{disclosure:string}>(); if(b.consentRequired&&!disclosure?.disclosure) return json({error:'Consent text is required.'},400); const fields=b.fields.map(f=>({id:f.id,label:f.label.trim(),type:f.type,required:f.required})); await env.DB.prepare('UPDATE site_content SET form_fields=?,consent_required=?,form_enabled=? WHERE id=1').bind(JSON.stringify(fields),b.consentRequired?1:0,b.formEnabled?1:0).run();return json({ok:true}); }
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


