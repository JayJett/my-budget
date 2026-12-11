import { test } from "node:test";
import assert from "node:assert/strict";
import { prepare, classify, summary, plansFor } from "../js/model/bank.js";

const plans = plansFor([{id:"a", name:"Groceries", annual:3650},{id:"b",name:"Rent",annual:7300}]);
const debit = {transactionId:"one",label:"New World",amount:-500,category:"Uncategorised"};
test("30 day plan and actual use integer cents and exclude transfers and credits", () => {
  const s = summary([{amount:-500,key:"p:a"},{amount:200,key:"c:Income"},{amount:-99,key:"c:Transfer"},{amount:-125,key:"c:Food"}],plans);
  assert.deepEqual([s.target,s.out,s.unmatched,s.lines[0].actual],[90000,625,125,500]);
});
test("rules follow matching debits but never cross login, plan or direction", async () => {
  const a = await prepare(debit,"user","plan");
  const b = await prepare({...debit,transactionId:"two",label:" NEW   WORLD "},"user","plan");
  assert.equal(a.repeat,b.repeat);
  assert.notEqual(a.single,b.single);
  assert.notEqual(a.repeat,(await prepare(debit,"other","plan")).repeat);
  assert.notEqual(a.repeat,(await prepare(debit,"user","other")).repeat);
  assert.notEqual(a.repeat,(await prepare({...debit,amount:500},"user","plan")).repeat);
  const rules = new Map([[a.repeat,"c:Other"],[a.single,"p:b"]]);
  assert.equal(classify(a,plans,rules).key,"p:b");
  assert.equal(classify(b,plans,rules).key,"c:Other");
  assert.equal(classify({...b,category:"Transfer"},plans,rules).key,"c:Transfer");
  rules.clear();
  assert.equal(classify(a,plans,rules).key,"p:a");
  assert.equal(classify(a,[...plans,plans[0]],rules).key,"c:Groceries");
  assert.equal(classify({...a,label:"Unknown"},plans,rules).key,"c:Uncategorised");
});