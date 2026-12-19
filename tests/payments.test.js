const test=require("node:test");
const assert=require("node:assert/strict");
const checkout=require("../api/checkout");
const payments=require("../api/payments");
function response(){return {headers:{},statusCode:200,body:null,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}};}
test("checkout fails closed and never reports payment success",async()=>{const res=response();await checkout({method:"POST",body:{artwork_id:"anything",provider:"MPESA"}},res);assert.equal(res.statusCode,503);assert.equal(res.body.code,"CHECKOUT_NOT_ACTIVATED");assert.equal(res.body.payment_status,"NOT_STARTED");});
test("checkout rejects non-POST",async()=>{const res=response();await checkout({method:"GET"},res);assert.equal(res.statusCode,405);});
test("payment readiness reports providers unavailable without exposing secrets",async()=>{const res=response();await payments({method:"GET"},res);assert.equal(res.statusCode,200);assert.equal(res.body.checkout_enabled,false);for(const p of Object.values(res.body.providers)){assert.equal(p.available,false);assert.equal(p.status,"ONBOARDING_REQUIRED");assert.equal("missing_configuration" in p,false);}});
test("payment readiness rejects non-GET",async()=>{const res=response();await payments({method:"POST"},res);assert.equal(res.statusCode,405);});
