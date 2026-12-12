import {classify,plansFor} from '../js/model/bank.js'
import {day} from '../js/model/activity.js'
import {migrate} from '../js/model/migrate.js'
import {compute} from '../js/model/calc.js'
import {perYear} from '../js/model/periods.js'

export const today=()=>day(new Date()), sum=xs=>xs.reduce((a,b)=>a+b,0)
const ms=86400000
export const datePlus=(d,n)=>new Date(Date.parse(d)+ms*n).toISOString().slice(0,10)
export const diff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/ms)
export const round=x=>Math.round(x*100)
export function occurrence(item,n){
  const {date,freq}=item
  if(!n)return date
  if(freq==='weekly'||freq==='fortnightly')return datePlus(date,n*(freq==='weekly'?7:14))
  if(!['monthly','yearly'].includes(freq))return null
  const d=new Date(date),num=d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth()+n*(freq==='monthly'?1:12))
  const last=new Date(d)
  last.setUTCMonth(last.getUTCMonth()+1,0)
  d.setUTCDate(Math.min(num,last.getUTCDate()))
  return d.toISOString().slice(0,10)
}
export function dates(item,start,end){
  if(!item.date)return []
  const result=[]
  let i=Math.max(0,Math.floor(diff(start,item.date)/({weekly:7,fortnightly:14,monthly:31,yearly:366}[item.freq]||Infinity))-1)
  for(;i<20000;i++){
    const d=occurrence(item,i)
    if(!d||d>end)break
    if(d>=start)result.push(d)
  }
  return result
}
export function blank(){
 return {pay:{name:'Salary',amount:0,date:'',freq:'fortnightly',to:'',buffer:0},accounts:[],entries:[],bills:[],alloc:[],targets:[],rules:[],edits:{},prefs:{},goals:[]}
}
export function fromPlan(raw,person){
 const data=blank(),s=migrate(raw)
 if(!s)return data
 const C=compute(s,new Date()),p=C.people.find(x=>x.id===person)||(C.people.length===1?C.people[0]:null)
 if(p){
  Object.assign(data.pay,{amount:round(+p.pay||0),date:p.payday||'',freq:p.freq})
  data.alloc=C.rows.map(r=>({id:r.id,name:r.name,amount:round(r.by[p.id]/perYear(p.freq)),to:''}))
 }
 data.targets=C.sp.filter(x=>x.name&&x.annual>0).map(x=>({id:x.id,name:x.name,amount:round(x.annual/12)}))
 data.accounts=s.nw.accounts.filter(a=>a.balance!=null).map(a=>({id:'old-'+a.id,name:a.name||a.type,balance:round(a.type==='Debt'?-Math.abs(a.balance):a.balance),group:a.type,kind:a.type,include:false,worth:true,property:a.property?'old-'+a.property:'',asOf:a.valued||s.nw.reviewed||''}))
 data.goals=[s.goals.ef,...s.goals.joint,...Object.values(s.goals.personal).flat()].filter(g=>g?.target>0).map(g=>({id:g.id,name:g.name,target:round(g.target),saved:round(g.saved||0)}))
 return data
}
export function accounts(d,feed){
 return [...feed.map(a=>({...a,live:true,group:a.bank||'Bank',worth:false,include:false,...d.prefs[a.id]})),...d.accounts.map(a=>({...a,balance:a.balance+sum(d.entries.filter(t=>t.accountId===a.id).map(t=>t.amount))}))].map(a=>({...a,usable:a.balance==null?null:Math.min(a.balance,a.available??a.balance)}))
}
export function transactions(d,feed,legacy){
 const plans=plansFor(d.targets.map(t=>({...t,annual:t.amount*12/100})))
 return [...feed,...d.entries].map(t=>{
 const edit=d.edits[t.single],rule=d.rules.find(r=>r.match===t.repeat&&(!r.account||r.account===t.accountId))
 const base=classify(t,plans,legacy)
 const key=edit?.category?'c:'+edit.category:rule&&t.category!=='Transfer'&&!legacy.has(t.single)?'c:'+rule.category:base.key
 const category=plans.find(p=>p.key===key)?.name||key.slice(2)
 const excluded=['Transfer','Excluded','Principal','Investment purchase'].includes(category)
 return {...t,category,excluded,parts:edit?.parts||[{name:category,amount:t.amount}],label:edit?.name||t.label,original:t.label,day:day(t.date)}
 }).sort((a,b)=>b.date.localeCompare(a.date))
}
export function forecast(d,id,start,end,extra=[]){
 const rows=[]
 for(const b of [...d.bills,...extra]){
  if(b.from!==id&&b.to!==id)continue
  for(const date of dates(b,start,end))rows.push({date,name:b.name,to:b.to,amount:b.from===id?-b.amount:b.amount})
 }
 for(const date of dates(d.pay,start,end)){
  if(d.pay.to===id)rows.push({date,name:d.pay.name,amount:d.pay.amount})
  for(const a of d.alloc)if(a.to&&d.pay.to&&a.to!==d.pay.to&&(a.to===id||d.pay.to===id))
    rows.push({date,name:a.name,amount:a.to===id?a.amount:-a.amount})
 }
 return rows.sort((a,b)=>a.date.localeCompare(b.date))
}
export function daily(balance,events,start,n){
 const m=new Map()
 for(const e of events)m.set(e.date,(m.get(e.date)||0)+e.amount)
 return Array.from({length:n+1},(_,i)=>{const date=datePlus(start,i);balance+=m.get(date)||0;return {date,balance}})
}
export function demo(){
 const d=blank(),now=today()
 d.pay={name:'Salary',amount:238000,date:datePlus(now,6),freq:'fortnightly',to:'daily',buffer:0}
 d.accounts=[['daily','Everyday',109300,'Daily'],['bills','Bills',42000,'Daily'],['house','Rental property',67400000,'Property'],['mort','Mortgage',-53920000,'Debt'],['rent','Rental',742000,'Property'],['fund','KiwiSaver',6606700,'Investment'],['loan','Student loan',-4000000,'Debt']].map(([id,name,balance,group])=>({id,name,balance,group,kind:id==='house'?'Property':group==='Property'?'Rental':group,include:id==='daily',worth:true,asOf:now,property:['rent','mort'].includes(id)?'house':''}))
 d.alloc=['Bills','Everyday','Savings','Investing','Rental'].map((name,i)=>({id:String(i),name,amount:[85000,45000,30000,25000,18000][i],to:['bills','daily','','','rent'][i]}))
 d.bills=['Rent','Power','Insurance'].map((name,i)=>({id:String(i),name,date:datePlus(now,[2,4,5][i]),from:i===2?'bills':'daily',amount:[35000,10000,50000][i],freq:'monthly'}))
 d.targets=[{id:'g',name:'Groceries',amount:38000}]
 const rows=['New World','Metlink','To Savings','Coffee Supreme','Rent','Market','Salary'].map((label,i)=>({accountId:'daily',account:'Everyday',single:'t'+i,repeat:'m'+i,label,amount:[-8600,-600,-30000,-500,-105000,-14000,238000][i],date:new Date(Date.now()-i*86400000).toISOString(),category:['Groceries','Transport','Transfer','Eating out','Rent','Uncategorised','Income'][i]}))
 return {d,rows}
}
