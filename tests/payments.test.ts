import test from "node:test";
import assert from "node:assert/strict";
import checkout from "../api/checkout";
import payments from "../api/payments";
function response(){return{headers:{} as Record<string,string>,statusCode:200,body:undefined as unknown,setHeader(k:string,v:string){this.headers[k]=v;},status(n:number){this.statusCode=n;return this;},json(v:unknown){this.body=v;return this;}};}
test("checkout fails closed and never reports payment success",async()=>{const res=response();await checkout({method:"POST",headers:{},body:{artwork_id:"anything",provider:"MPESA"}},res);const body=res.body as any;assert.equal(res.statusCode,503);assert.equal(body.code,"CHECKOUT_NOT_ACTIVATED");assert.equal(body.payment_status,"NOT_STARTED");});
test("checkout rejects non-POST",async()=>{const res=response();await checkout({method:"GET",headers:{}},res);assert.equal(res.statusCode,405);});
test("payment readiness reports all providers unavailable without exposing secrets",()=>{const res=response();payments({method:"GET",headers:{}},res);const body=res.body as any;assert.equal(res.statusCode,200);assert.equal(body.checkout_enabled,false);for(const p of Object.values(body.providers) as any[]){assert.equal(p.available,false);assert.equal(p.status,"ONBOARDING_REQUIRED");assert.equal("missing_configuration" in p,false);}});
test("payment readiness rejects non-GET",()=>{const res=response();payments({method:"POST",headers:{}},res);assert.equal(res.statusCode,405);});
