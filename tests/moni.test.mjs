import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,blank,dates,accounts,forecast,daily,transactions} from '../moni/model.mjs'

test('short months preserve the original payday anchor',()=>{
 assert.deepEqual(dates({date:'2028-01-31',freq:'monthly'},'2028-01-01','2028-03-31'),['2028-01-31','2028-02-29','2028-03-31'])
})
test('scheduled internal moves conserve the combined balance',()=>{
 const d=blank(),day='2026-12-13'
 d.bills.push({date:day,from:'a',to:'b',amount:10000,freq:'once'})
 const end=id=>daily(8000,forecast(d,id,day,day),day,0)[0].balance
 assert.equal(end('a'),-2000)
 assert.equal(end('a')+end('b'),16000)
})
test('manual balances reflect entries, live balances require opt-in',()=>{
 const d=blank()
 d.accounts.push({id:'other',balance:2000})
 d.entries.push({accountId:'other',amount:-500})
 const [live,manual]=accounts(d,[{id:'one',balance:3500,available:2000}])
 assert.equal(live.worth,false)
 assert.equal(live.include,false)
 assert.equal(live.usable,2000)
 assert.equal(manual.balance,1500)
})
test('transfers stay visible but excluded from spending',()=>{
 const {d,rows}=demo()
 assert.equal(transactions(d,rows,new Map()).find(t=>t.single==='t2').excluded,true)
})
