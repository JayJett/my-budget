import test from "node:test";
import assert from "node:assert/strict";
import {statement,report} from "../js/model/activity.js";
const now=Date.parse("2026-03-05T01:00:00Z");
test("parse NZ CSV safely, preserve duplicates and reject invalid entries",()=>{
 const rows=statement('Date,Description,Debit,Credit\r\n02/03/2026,"Store, A","1,000.10",\n02/03/2026,"Store, A","1,000.10",\n2026-03-01,Pay,,2500',now);
 assert.equal(rows.length,3);assert.equal(rows[0].amount,-100010);assert.notEqual(rows[0].transactionId,rows[1].transactionId);
 assert.throws(()=>statement("Date,Description,Amount\n31/02/2026,Test,22",now));
 assert.throws(()=>statement("Date,Description,Amount\n25/02/2026,Test,none",now));
});
test("account selection, rolling dates, review, transfer exclusion and plan",()=>{
 const rows=statement("Date,Description,Amount\n2026-03-01,Pay,500\n2026-03-02,Test,-25\n2026-03-03,Transfer,-100\n2026-01-01,Old,-400",now).map(t=>({...t,key:t.label==="Transfer"?"c:Transfer":"c:Uncategorised"}));
 const r=report(rows,[{key:"p:1",annual:365}],14,"csv",now);
 assert.deepEqual([r.income,r.out,r.review,r.target,r.unmatched],[50000,2500,1,1400,2500]);
 assert.equal(report(rows,[],7,"another",now).rows.length,0);
});
test("a private group filters activity, not the household plan",()=>{
 const rows=["a","b","c"].map((accountId,i)=>({date:new Date(now).toISOString(),accountId,key:"p:1",amount:-100*(i+1)}));
 const result=report(rows,[{key:"p:1",annual:365}],30,["a","c","a"],now);
 assert.deepEqual([result.out,result.target,result.lines[0].actual,result.rows.length],[400,3000,400,2]);
 assert.equal(report(rows,[],30,[],now).rows.length,0);
});