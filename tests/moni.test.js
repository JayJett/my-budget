// Include the standalone model cases in the repo's *.test.js suite.
import './moni.test.mjs'
import {fromPlan} from '../moni/model.mjs'
import {RICH_V3} from './fixtures.js'
import test from 'node:test'
import assert from 'node:assert/strict'

test('the private copy uses only the selected person for pay and allocations',()=>{
 const snapshot=structuredClone(RICH_V3)
 const a=fromPlan(structuredClone(snapshot),'j')
 const b=fromPlan(structuredClone(snapshot),'m')
 assert.equal(a.pay.amount,240000)
 assert.equal(b.pay.amount,190000)
 assert.ok(a.alloc.length>0 && a.alloc.every(x=>Number.isInteger(x.amount)))
 assert.ok(a.accounts.every(x=>!x.include))
})