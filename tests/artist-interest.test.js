const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/artist-interest.js");

function responseHarness() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
function request({method="POST", origin="https://artske.vercel.app", contentType="application/json", body={name:"Test Artist",email:"artist@example.com",role:"Artist / creator"}}={}) {
  return {method,headers:{origin,"content-type":contentType},body,socket:{remoteAddress:"127.0.0.1"}};
}
test("rejects methods other than POST", async () => {
  const res=responseHarness();
  await handler(request({method:"GET"}),res);
  assert.equal(res.statusCode,405);
  assert.equal(res.headers.allow,"POST");
});
test("rejects untrusted origins", async () => {
  const res=responseHarness();
  await handler(request({origin:"https://evil.example"}),res);
  assert.equal(res.statusCode,403);
});
test("rejects non-JSON requests", async () => {
  const res=responseHarness();
  await handler(request({contentType:"text/plain"}),res);
  assert.equal(res.statusCode,415);
});
test("rejects oversized payloads before contacting Supabase", async () => {
  const oldFetch=global.fetch;
  global.fetch=async()=>{throw new Error("fetch must not run");};
  process.env.SUPABASE_URL="https://project.supabase.co";
  process.env.SUPABASE_ANON_KEY="test-anon";
  const res=responseHarness();
  await handler(request({body:{name:"x".repeat(9000)}}),res);
  global.fetch=oldFetch;
  assert.equal(res.statusCode,413);
});
test("persists a valid request through the Supabase Edge Function", async () => {
  const oldFetch=global.fetch;
  const oldUrl=process.env.SUPABASE_URL;
  const oldKey=process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL="https://project.supabase.co";
  process.env.SUPABASE_ANON_KEY="test-anon";
  let called;
  global.fetch=async(url,options)=>{
    called={url:String(url),options};
    return {status:200,json:async()=>({success:true,message:"Thanks, your enquiry has been received."})};
  };
  const res=responseHarness();
  const payload={name:"Test Artist",email:"artist@example.com",role:"Artist / creator",portfolio_url:null,website:""};
  await handler(request({body:payload}),res);
  global.fetch=oldFetch;
  if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
  if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;
  assert.equal(res.statusCode,200);
  assert.equal(res.body.success,true);
  assert.equal(called.url,"https://project.supabase.co/functions/v1/artist-interest");
  assert.equal(called.options.method,"POST");
  assert.equal(called.options.headers.Origin,"https://artske.vercel.app");
  assert.deepEqual(JSON.parse(called.options.body),payload);
});
test("propagates backend failures instead of showing false success", async () => {
  const oldFetch=global.fetch, oldUrl=process.env.SUPABASE_URL, oldKey=process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL="https://project.supabase.co";
  process.env.SUPABASE_ANON_KEY="test-anon";
  global.fetch=async()=>({status:429,json:async()=>({success:false,error:"Too many submissions."})});
  const res=responseHarness();
  await handler(request(),res);
  global.fetch=oldFetch;
  if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;
  if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;
  assert.equal(res.statusCode,429);
  assert.equal(res.body.success,false);
});
