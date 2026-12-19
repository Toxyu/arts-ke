import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/v1/artwork-submission";
function response(){return{code:200,headers:{} as Record<string,string>,body:undefined as unknown,setHeader(k:string,v:string){this.headers[k.toLowerCase()]=v;},status(n:number){this.code=n;return this;},json(v:unknown){this.body=v;return this;}};}
function request(method="POST",body:unknown={title:"Work"},origin="https://artske.vercel.app",token="valid-user-jwt"){return{method,headers:{origin,authorization:"Bearer "+token,"content-type":"application/json"},body};}
async function env(fn:()=>Promise<void>){const oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY;process.env.SUPABASE_URL="https://project.supabase.co";process.env.SUPABASE_ANON_KEY="public-test";try{await fn();}finally{if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;}}
test("artwork submission requires a bearer token",async()=>{const r=response();await handler({method:"POST",headers:{origin:"https://artske.vercel.app"},body:{}},r);assert.equal(r.code,401);});
test("artwork submission rejects an untrusted origin",async()=>{const r=response();await handler(request("POST",{},"https://evil.example"),r);assert.equal(r.code,403);});
test("artwork submission forwards caller JWT to the protected Supabase Edge Function",async()=>env(async()=>{
 const old=globalThis.fetch;let called:{url:string;init?:RequestInit}|undefined;
 globalThis.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{called={url:String(input),init};return new Response(JSON.stringify({success:true,data:{id:"art-1",status:"SUBMITTED"}}),{status:201});};
 try{const payload={title:"Original work",image_paths:["11111111-1111-4111-8111-111111111111/image.jpg"]};const r=response();await handler(request("POST",payload),r);assert.equal(r.code,201);assert.equal(called?.url,"https://project.supabase.co/functions/v1/artwork-submission");assert.equal((called?.init?.headers as Record<string,string>).Authorization,"Bearer valid-user-jwt");assert.deepEqual(JSON.parse(String(called?.init?.body)),payload);}finally{globalThis.fetch=old;}
}));
test("artwork submission propagates Edge Function errors without false success",async()=>env(async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({error:"Artist profile required"}),{status:403});
 try{const r=response();await handler(request(),r);assert.equal(r.code,403);assert.equal((r.body as any).success,undefined);}finally{globalThis.fetch=old;}
}));
