import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/v1/enquiries";
function response(){return{code:200,headers:{} as Record<string,string>,body:undefined as unknown,setHeader(k:string,v:string){this.headers[k.toLowerCase()]=v;},status(n:number){this.code=n;return this;},json(v:unknown){this.body=v;return this;}};}
const id="11111111-1111-4111-8111-111111111111";
function request(body:unknown,token="user-jwt"){return{method:"POST",headers:{origin:"https://artske.vercel.app",authorization:"Bearer "+token},body};}
async function env(fn:()=>Promise<void>){const oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY;process.env.SUPABASE_URL="https://project.supabase.co";process.env.SUPABASE_ANON_KEY="public-test";try{await fn();}finally{if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;}}
test("enquiry requires an authenticated caller",async()=>{const r=response();await handler({method:"POST",headers:{origin:"https://artske.vercel.app"},body:{}},r);assert.equal(r.code,401);});
test("enquiry rejects too-short messages before database access",async()=>{const r=response();await handler(request({artwork_id:id,topic:"Artwork",message:"short"}),r);assert.equal(r.code,400);});
test("enquiry derives sender identity from verified Auth and persists with caller JWT",async()=>env(async()=>{
 const old=globalThis.fetch;const calls:{url:string;init?:RequestInit}[]=[];
 globalThis.fetch=async(input:RequestInfo|URL,init?:RequestInit)=>{const url=String(input);calls.push({url,init});if(url.endsWith("/auth/v1/user"))return new Response(JSON.stringify({id,email:"buyer@example.com",email_confirmed_at:"2026-01-01T00:00:00Z",user_metadata:{display_name:"Verified Buyer"}}),{status:200});if(url.includes("/rest/v1/artworks?"))return new Response(JSON.stringify([{id,status:"APPROVED"}]),{status:200});return new Response(JSON.stringify([{id:"enquiry-1",status:"NEW"}]),{status:201});};
 try{const r=response();await handler(request({artwork_id:id,topic:"Artwork enquiry",message:"Please share more details about this original work."}),r);assert.equal(r.code,201);const payload=JSON.parse(String(calls[2].init?.body));assert.equal(payload.sender_user_id,id);assert.equal(payload.sender_email,"buyer@example.com");assert.equal(payload.sender_name,"Verified Buyer");assert.equal((calls[2].init?.headers as Record<string,string>).Authorization,"Bearer user-jwt");}finally{globalThis.fetch=old;}
}));
