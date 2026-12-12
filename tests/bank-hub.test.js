import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const source=readFileSync(new URL("../supabase/functions/bank-hub/index.js",import.meta.url),"utf8");
test("personal credentials stay with the owner, OAuth state is bound to each login and consumed once",async()=>{
 const env={SUPABASE_URL:"https://example.test",AKAHU_OWNER_ID:"owner",AKAHU_APP_ID:"personal",AKAHU_USER_TOKEN:"owner-token"};
 let actor="other",handler,providerCalls=0;
 const storage=new Map(),challenges=new Map();
 const fetch=async(url,opts)=>{
   if(url.endsWith("/auth/v1/user")) return Response.json({id:actor});
   if(url.endsWith("/moni_bank_link")){
     const {member_id,task,payload}=JSON.parse(opts.body);
     assert.equal(member_id,actor);
     if(task==="start")challenges.set(actor,payload);
     if(task==="consume"){
       if(challenges.get(actor)!==payload)return Response.json(null);
       challenges.delete(actor);
     }
     if(task==="save")storage.set(actor,payload);
     if(task==="clear")storage.delete(actor);
     return Response.json(task==="read"?storage.get(actor)||null:"ok");
   }
   providerCalls++;
   if(url.endsWith("/token")) return Response.json({success:true,access_token:"other-token"});
   assert.equal(opts.headers.Authorization,actor==="owner"?"Bearer owner-token":"Bearer other-token");
   if(url.endsWith("/me"))return Response.json({item:{_id:"user_abc"}});
   if(actor==="owner" && url.endsWith("/accounts")) return Response.json({success:true,items:[
     {_id:"acc_1",name:"Daily",connection:{name:"ASB"},status:"ACTIVE",currency:"NZD"},
     {_id:"acc_2",name:"Other",connection:{name:"Other"},status:"ACTIVE",currency:"NZD"}
   ]});
   if(url.includes("/accounts/acc_1/transactions"))return Response.json({success:true,items:[{_id:"tx_1",_account:"acc_1",date:"2026-11-01",amount:-5.20}]});
   return Response.json({success:true,items:[]});
 };
 runInNewContext(source,{fetch,Response,AbortSignal,URLSearchParams,crypto, Deno:{serve:fn=>{handler=fn;},env:{get:k=>env[k]}}});
 const run=(action,extra={})=>handler(new Request("https://example.test",{method:"POST",headers:{authorization:"Bearer stub"},body:JSON.stringify({action,id:"owner",...extra})}));
 assert.equal((await (await run("feed")).json()).connected,false);
 assert.equal(providerCalls,0);
 actor="owner";const feed=await (await run("feed")).json();assert.equal(providerCalls,2);
 assert.equal(feed.accounts.length,1);
 assert.equal(feed.accounts[0].id,feed.rows[0].accountId);
 assert.equal(feed.rows[0].amount,-520);
 env.MONI_AKAHU_CLIENT_ID="full";env.MONI_AKAHU_CLIENT_SECRET="test";
 actor="other";const {state}=await (await run("start")).json();
 const callback={state,code:"test"};
 actor="third";assert.equal((await run("finish",callback)).status,400);
 actor="other";assert.equal((await run("finish",callback)).status,200);
 assert.equal((await run("finish",callback)).status,400);
 assert.deepEqual((await (await run("feed")).json()).rows,[]);
 actor="third";assert.equal((await (await run("feed")).json()).connected,false);
 actor="other";await run("disconnect");assert.equal(storage.size,0);
});