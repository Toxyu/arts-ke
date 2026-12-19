import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/v1/artist-profile";
function response() {
  return { code: 200, headers: {} as Record<string,string>, body: undefined as unknown,
    setHeader(k:string,v:string){this.headers[k.toLowerCase()]=v;},
    status(n:number){this.code=n;return this;},
    json(v:unknown){this.body=v;return this;} };
}
function request(method="GET",body?:unknown,origin="https://artske.vercel.app",token="user-jwt") {
  return {method,headers:{origin,authorization:"Bearer "+token},body};
}
async function env(values:Record<string,string|undefined>,fn:()=>Promise<void>) {
  const old:Record<string,string|undefined>={};
  for(const[k,v]of Object.entries(values)){old[k]=process.env[k];if(v===undefined)delete process.env[k];else process.env[k]=v;}
  try{await fn();}finally{for(const[k,v]of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
}
test("artist profile rejects unsupported methods",async()=>{const r=response();await handler(request("POST"),r);assert.equal(r.code,405);});
test("artist profile requires a bearer token",async()=>{const r=response();await handler({method:"GET",headers:{origin:"https://artske.vercel.app"}},r);assert.equal(r.code,401);});
test("artist profile rejects an untrusted origin",async()=>{const r=response();await handler(request("GET",undefined,"https://evil.example"),r);assert.equal(r.code,403);});
test("artist profile GET verifies user and uses caller JWT for owner-scoped read",async()=>env({SUPABASE_URL:"https://project.supabase.co",SUPABASE_ANON_KEY:"public-test"},async()=>{
  const old=globalThis.fetch;const calls:string[]=[];
  globalThis.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input);calls.push(url);
    if(url.endsWith("/auth/v1/user"))return new Response(JSON.stringify({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-01-01T00:00:00Z"}),{status:200});
    return new Response(JSON.stringify([{user_id:"11111111-1111-4111-8111-111111111111",artist_name:"Studio",verification_status:"PENDING"}]),{status:200});
  };
  try{const r=response();await handler(request(),r);assert.equal(r.code,200);assert.equal((r.body as any).data.artist_name,"Studio");assert.ok(calls[1].includes("user_id=eq.11111111-1111-4111-8111-111111111111"));}finally{globalThis.fetch=old;}
}));
test("artist profile rejects role and verification escalation fields",async()=>env({SUPABASE_URL:"https://project.supabase.co",SUPABASE_ANON_KEY:"public-test"},async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-01-01T00:00:00Z"}),{status:200});
  try{const r=response();await handler(request("PUT",{artist_name:"Artist",disciplines:["Painting"],verification_status:"VERIFIED"}),r);assert.equal(r.code,400);}finally{globalThis.fetch=old;}
}));
