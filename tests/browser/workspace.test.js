import { test } from "node:test";
import assert from "node:assert/strict";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, open, SHOTS } from "./helpers.js";
setup();
const budget=toStored(migrate(RICH_V3));
const storage={"mb-tours-u-me":JSON.stringify({tabs:{home:"done",budget:"done",spending:"done"}})};
test("private activity, review filter and budget on a phone",{skip},async()=>{
  const {page,ctx,errors}=await open(null,{storage,hash:"home",width:375,init:{budget,bankStatus:{version:2,connected:true},bankRows:[
    {transactionId:"demo",account:"Test",label:"Demo shop",date:new Date().toISOString(),category:"Uncategorised",amount:-450},
    {transactionId:"demo2",account:"Test",label:"Demo pay",date:new Date().toISOString(),category:"Income",amount:2450}
  ]},waitFor:".mn-review"});
  try {
    assert.equal(await page.locator(".mn-entry").count(),2);
    await page.locator(".mn-review").click();
    await page.waitForSelector(".mn-tools input");
    assert.equal(await page.locator(".mn-entry").count(),1);
    await page.locator(".mn-entry").click();
    await page.waitForSelector(".bk-edit select");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await page.click('#tabs [data-tab="plan"]');
    await page.waitForSelector(".mn-switch");
    await page.click('.mn-switch a[href="#expenses"]');
    await page.waitForSelector(".sp-page");
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
});
test("unlinked user can check a private CSV without a bank",{skip},async()=>{
  const {page,ctx,errors}=await open(null,{storage,hash:"transactions",init:{budget,bankStatus:{version:2,connected:false}},waitFor:".mn-file"});
  try {
    const today=new Date(Date.now()-86400000).toISOString().slice(0,10);
    await page.setInputFiles(".mn-file input",{name:"demo.csv",mimeType:"text/csv",buffer:Buffer.from("Date,Description,Amount\n"+today+",Grocer,-9.50")});
    await page.waitForSelector(".mn-entry",{timeout:5000});
    assert.equal(await page.locator(".mn-entry").count(),1);
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
});
test("choose two private accounts and keep that scope across budget and activity",{skip},async()=>{
  const bankAccounts=["Everyday","Bills","Business"].map((name,i)=>({id:"acc"+i,name,bank:"Demo"}));
  const bankRows=bankAccounts.map((a,i)=>({accountId:a.id,account:a.name,transactionId:"t"+i,label:"Shop "+i,category:"Food",amount:-(i+1)*100,date:new Date().toISOString()}));
  const {page,ctx,errors}=await open(null,{storage,hash:"transactions",width:375,init:{budget,bankAccounts,bankRows,bankStatus:{version:2,connected:true}},waitFor:".mn-review"});
  try{
    const filter=page.locator("[data-account]");
    await filter.selectOption("choose");
    assert.equal(await page.locator("[data-do=apply]").isDisabled(),true);
    await page.getByLabel(/Everyday/).check();
    await page.getByLabel(/Bills/).check();
    await page.click("[data-do=apply]");
    assert.equal(await page.locator(".mn-entry").count(),2);
    assert.match(await page.locator(".mn-hero h2").innerText(),/3\.00/);
    await page.click('#tabs [data-tab="plan"]');
    await page.waitForSelector(".mn-compare");
    assert.match(await page.locator(".mn-compare").innerText(),/2 selected accounts/);
    await page.click('#tabs [data-tab="transactions"]');
    await filter.selectOption("choose");
    await page.click("[data-do=picknone]");
    await page.click("[data-do=cancel]");
    assert.equal(await filter.inputValue(),"group");
    await filter.selectOption("");
    assert.equal(await page.locator(".mn-entry").count(),3);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
});
test("ledger adapts navigation and trend across widths and schemes",{skip},async()=>{
  const {page,ctx,errors}=await open(null,{storage,hash:"home",width:390,init:{budget,bankStatus:{version:2,connected:true},bankRows:[
    {transactionId:"demo",account:"Test",label:"Demo shop",date:new Date().toISOString(),category:"Uncategorised",amount:-450}
  ]},waitFor:".mn-review"});
  try {
    for(const width of [320,390,1280]) {
      await page.setViewportSize({width,height:850});
      for(const colorScheme of ["light","dark"]){
        await page.emulateMedia({colorScheme,reducedMotion:"reduce"});
        await page.waitForSelector('#tabs[aria-orientation="'+(width>=1024?"vertical":"horizontal")+'"]');
        const bar=page.locator('[data-bin="6"]');
        await bar.click();
        await page.screenshot({path:SHOTS+"/ledger-"+width+"-"+colorScheme+".png"});
        assert.match(await page.locator(".timeline output").innerText(),/4\.50/);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        assert.ok(await page.evaluate(()=>[...document.querySelectorAll("#tabs button,.mn-trend button")].every(el=>el.offsetWidth>=44 && el.offsetHeight>=44)));
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
});
