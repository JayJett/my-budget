import { test } from "node:test";
import assert from "node:assert/strict";
import { RICH_V3 } from "../fixtures.js";
import { migrate } from "../../js/model/migrate.js";
import { toStored } from "../../js/model/schema.js";
import { setup, skip, open } from "./helpers.js";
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
    await page.click('#tabs [data-tab="budget"]');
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