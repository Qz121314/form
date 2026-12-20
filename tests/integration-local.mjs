import assert from 'node:assert/strict';
const origin='http://127.0.0.1:8787';
async function request(path,body,cookie){const r=await fetch(origin+'/api'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
let r=await request('/setup',{username:'admin',password:'test-password-123',secret:'local-test-secret'});assert.equal(r.status,200);
r=await request('/login',{username:'admin',password:'test-password-123'});assert.equal(r.status,200);const admin=r.cookie;
for(const username of ['buyer1','buyer2','buyer3']) assert.equal((await request('/admin/buyers',{username,password:'test-password-123'},admin)).status,200);
const keys=Array.from({length:12},()=>crypto.randomUUID());const lead=(requestId)=>({requestId,name:'Test',phone:'212-555-1234',zip:'10001',consent:true,version:'v1'});
const submissions=await Promise.all(keys.map(k=>request('/leads',lead(k))));assert.ok(submissions.every(x=>x.status===200));assert.equal((await request('/leads',lead(keys[0]))).status,200);
r=await request('/admin',undefined,admin);assert.equal(r.data.leads.length,12);const ids=r.data.buyers.map(x=>x.username);assert.deepEqual(r.data.leads.slice().reverse().map(x=>x.buyer),Array.from({length:12},(_,i)=>ids[i%3]));
r=await request('/login',{username:'buyer1',password:'test-password-123'});const buyer=r.cookie;assert.equal(r.status,200);r=await request('/my-leads',undefined,buyer);assert.equal(r.data.leads.length,4);assert.equal((await request('/admin',undefined,buyer)).status,403);
console.log('Local Worker: concurrent submissions, retry, round robin, login and buyer isolation passed.');
