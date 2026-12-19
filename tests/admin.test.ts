import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/v1/admin";
function response(){return{code:200,headers:{} as Record<string,string>,body:undefined as unknown,setHeader(k:string,v:string){this.headers[k]=v;},status(n:number){this.code=n;return this;},json(v:unknown){this.body=v;return this;}};}
test("admin moderation requires authentication",async()=>{const r=response();await handler({method:"GET",headers:{origin:"https://artske.vercel.app"}},r);assert.equal(r.code,401);});
test("admin moderation rejects a non-admin role before accessing queues",async()=>{
 const oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY,old=globalThis.fetch;
 process.env.SUPABASE_URL="https://project.supabase.co";process.env.SUPABASE_ANON_KEY="anon-test";
 globalThis.fetch=async(input:RequestInfo|URL)=>{
  const url=String(input);
  if(url.endsWith("/auth/v1/user"))return new Response(JSON.stringify({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-19T00:00:00Z"}),{status:200});
  return new Response(JSON.stringify([]),{status:200});
 };
 try{
  const r=response();
  await handler({method:"GET",headers:{origin:"https://artske.vercel.app",authorization:"Bearer user-token"}},r);
  assert.equal(r.code,403);
  assert.equal((r.body as {error:string}).error,"Administrator permission is required.");
 }finally{
  globalThis.fetch=old;
  if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
  if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;
 }
});

test("artist verification uses the restricted database RPC",async()=>{
 const oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY,old=globalThis.fetch;
 process.env.SUPABASE_URL="https://project.supabase.co";process.env.SUPABASE_ANON_KEY="anon-test";
 const calls:{url:string;init?:RequestInit}[]=[];
 globalThis.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input);calls.push({url,init});
  if(url.endsWith("/auth/v1/user"))return new Response(JSON.stringify({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-19T00:00:00Z"}),{status:200});
  if(url.includes("/rest/v1/user_roles?"))return new Response(JSON.stringify([{role:"ADMIN"}]),{status:200});
  if(url.endsWith("/rest/v1/rpc/moderate_artist_profile"))return new Response(JSON.stringify([{user_id:"22222222-2222-4222-8222-222222222222",verification_status:"VERIFIED"}]),{status:200});
  throw new Error("Unexpected moderation request");
 };
 try{
  const r=response();
  await handler({method:"POST",headers:{origin:"https://artske.vercel.app",authorization:"Bearer admin-token"},body:{action:"verify_artist",id:"22222222-2222-4222-8222-222222222222"}},r);
  assert.equal(r.code,200);
  assert.ok(calls.some(x=>x.url.endsWith("/rest/v1/rpc/moderate_artist_profile")));
  assert.ok(!calls.some(x=>x.url.includes("/rest/v1/artist_profiles?")));
 }finally{
  globalThis.fetch=old;
  if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
  if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;
 }
});
