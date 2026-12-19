import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/artist-interest";
function response() {
  return { statusCode: 200, headers: {} as Record<string,string>, body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name.toLowerCase()] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(value: unknown) { this.body = value; return this; } };
}
function request(options: {method?:string;origin?:string;contentType?:string;body?:unknown} = {}) {
  return { method: options.method ?? "POST",
    headers: { origin: options.origin ?? "https://artske.vercel.app", "content-type": options.contentType ?? "application/json" },
    body: options.body ?? {name:"Test Artist",email:"artist@example.com",role:"Artist / creator"} };
}
test("rejects methods other than POST", async () => { const res=response(); await handler(request({method:"GET"}),res); assert.equal(res.statusCode,405); assert.equal(res.headers.allow,"POST"); });
test("rejects untrusted origins", async () => { const res=response(); await handler(request({origin:"https://evil.example"}),res); assert.equal(res.statusCode,403); });
test("rejects missing origins", async () => { const res=response(); await handler({method:"POST",headers:{"content-type":"application/json"},body:{}},res); assert.equal(res.statusCode,403); });
test("rejects non-JSON requests", async () => { const res=response(); await handler(request({contentType:"text/plain"}),res); assert.equal(res.statusCode,415); });
test("rejects oversized payloads before contacting Supabase", async () => {
  const oldFetch=globalThis.fetch, oldUrl=process.env.SUPABASE_URL, oldKey=process.env.SUPABASE_ANON_KEY;
  globalThis.fetch=async()=>{throw new Error("fetch must not run");}; process.env.SUPABASE_URL="https://project.supabase.co"; process.env.SUPABASE_ANON_KEY="test-anon";
  try { const res=response(); await handler(request({body:{name:"x".repeat(9000)}}),res); assert.equal(res.statusCode,413); }
  finally { globalThis.fetch=oldFetch; if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl; if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey; }
});
test("forwards valid submissions to the Supabase Edge Function", async () => {
  const oldFetch=globalThis.fetch, oldUrl=process.env.SUPABASE_URL, oldKey=process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL="https://project.supabase.co"; process.env.SUPABASE_ANON_KEY="test-anon";
  let called: {url:string;options?:RequestInit}|undefined;
  globalThis.fetch=async(input:RequestInfo|URL,options?:RequestInit)=>{called={url:String(input),options};return new Response(JSON.stringify({success:true,message:"Received"}),{status:200});};
  try { const payload={name:"Test Artist",email:"artist@example.com",role:"Artist / creator",portfolio_url:null,website:""}; const res=response(); await handler(request({body:payload}),res); assert.equal(res.statusCode,200); assert.equal((res.body as {success:boolean}).success,true); assert.equal(called?.url,"https://project.supabase.co/functions/v1/artist-interest"); assert.equal(called?.options?.method,"POST"); assert.deepEqual(JSON.parse(String(called?.options?.body)),payload); }
  finally { globalThis.fetch=oldFetch; if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl; if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey; }
});
test("propagates backend failures instead of showing false success", async () => {
  const oldFetch=globalThis.fetch, oldUrl=process.env.SUPABASE_URL, oldKey=process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL="https://project.supabase.co"; process.env.SUPABASE_ANON_KEY="test-anon";
  globalThis.fetch=async()=>new Response(JSON.stringify({success:false,error:"Too many submissions"}),{status:429});
  try { const res=response(); await handler(request(),res); assert.equal(res.statusCode,429); assert.equal((res.body as {success:boolean}).success,false); }
  finally { globalThis.fetch=oldFetch; if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl; if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey; }
});
