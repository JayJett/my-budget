import {SUPABASE_URL,SUPABASE_ANON_KEY} from '../js/config.js'
import {prepare,common} from '../js/model/bank.js'
import {statement} from '../js/model/activity.js'
import {today,sum,datePlus,diff,round,dates,occurrence,blank,fromPlan,accounts,transactions,forecast,daily,demo} from './model.mjs'
const $=s=>document.querySelector(s),root=$('main'),sheet=$('dialog'),nav=$('nav')
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const money=x=>x==null?'Unknown':hidden?'••••':(x<0?'−':'')+'$'+(Math.abs(x)/100).toLocaleString('en-NZ',{minimumFractionDigits:x%100?2:0,maximumFractionDigits:2})
const stamp=d=>d?new Date(d).toLocaleDateString('en-NZ',{timeZone:'Pacific/Auckland',day:'numeric',month:'short'}):'No date'
const id=()=>crypto.randomUUID(), now=today
const icons={Home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',Activity:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',Budget:'M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z',Accounts:'M3 6h18v14H3Zm0 4h18M7 16h3',Wealth:'m2 18 7-8 5 4 8-10m-6 0h6v6',alert:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4Zm6 3q2 2 4 0',plus:'M4 12h16M12 4v16',back:'M19 12H4l7-7M4 12l7 7',close:'M5 5l14 14M5 19 19 5',next:'m9 5 7 7-7 7'}
const ic=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`
const btn=(a,l,c='',v='')=>`<button type="button" data-a="${a}" data-v="${h(v)}" class="${c}">${l}</button>`
const icon=(a,k,label)=>btn(a,ic(k)+`<span class="sr">${label}</span>`,'icon')
const line=(label,value='',a='',v='',sub='',mark='')=>{
 const body=`${mark?`<i>${h(mark)}</i>`:''}<span>${h(label)}${sub?`<small>${h(sub)}</small>`:''}</span><b>${h(value)}</b>${a?ic('next'):''}`
 return a?btn(a,body,'row',v):`<div class="row">${body}</div>`
}
const heading=(l,b='')=>`<div class="heading"><h2>${h(l)}</h2>${b}</div>`
const info=s=>`<p>${h(s)}</p>`
const pill=(a,l,v='')=>btn(a,l,'primary',v)
const choices=(a,items,selected)=>`<div class="choices">${items.map(([v,l])=>btn(a,h(l),String(selected)===String(v)?'chosen':'',v)).join('')}</div>`
const field=(k,l,v='',type='text',attrs='required')=>`<label>${h(l)}<input name="${k}" type="${type}" value="${h(v)}" ${attrs} maxlength="90"></label>`
const cash=(k,l,v,attrs='min="0"')=>field(k,l,v==null?'':v/100,'number','step="0.01" max="9999999999" required '+attrs)
const sel=(k,l,items,value,required=false)=>`<label>${l}<select name="${k}" ${required?'required':''}>${items.map(([v,n])=>`<option value="${h(v)}" ${v===value?'selected':''}>${h(n)}</option>`).join('')}</select></label>`
const check=(k,l,v)=>`<label class="check"><input name="${k}" type="checkbox" ${v?'checked':''}>${h(l)}</label>`
const freq=(v,once=false)=>sel('freq','Repeat',(once?['once','weekly','fortnightly','monthly','yearly']:['weekly','fortnightly','monthly']).map(x=>[x,x[0].toUpperCase()+x.slice(1)]),v)
const pages=Object.keys(icons).slice(0,5)
let d,feed=[],bank=[],legacy=new Map(),me,scope='personal',groups=[],rev=0,generation=0,loading=false,connected=false,problem='',savedAt='',saving=false,hidden=false,google=false,apple=false
let tab='Home',section='Payday',range=30,horizon=30,account='',filter='',query='',limit=50,scenario=[],csv=false,undo,refreshTimer
const preview=new URLSearchParams(location.search).has('demo')
const sb=preview?null:window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY)
let toastTimer
function notify(message){clearTimeout(toastTimer);$('#note').textContent=message;toastTimer=setTimeout(()=>$('#note').textContent='',4200)}
function reset(){
 generation++;sheet.close();sheet.innerHTML='';sheet.onsubmit=null;root.replaceChildren();nav.replaceChildren();$('#top').replaceChildren()
 d=null;bank=[];feed=[];legacy=new Map();rev=0;scenario=[];account=filter=query=problem=savedAt='';connected=csv=loading=saving=false;undo=null;tab='Home';section='Payday';limit=50;notify('')
}
function modal(title,body,submit,label='Save'){
 sheet.innerHTML=`<form><div class="heading"><h2>${h(title)}</h2>${icon('close','close','Close')}</div>${body}<p role="alert"></p>${submit?`<button class="primary">${label}</button>`:''}</form>`
 sheet.onsubmit=async e=>{
  e.preventDefault();if(!submit||saving)return
  const form=e.target,b=form.querySelector('button.primary:not([type=button])'),g=generation
  if(b){b.disabled=true;b.textContent='Working…'}
  try{await submit(Object.fromEntries(new FormData(form)),form)}
  catch(err){if(g===generation)form.querySelector('[role=alert]').textContent=err.message||'Please try again.'}
  finally{if(b){b.disabled=false;b.textContent=label}}
 }
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
sheet.onclose=()=>{if(!sheet.open){sheet.innerHTML='';sheet.onsubmit=null}}
function welcome(){
 root.innerHTML=`<section class="welcome"><div class="brand"><img src="mark.svg" alt="">Moni</div><div class="art"><img src="paper.svg" alt=""></div>${pill('signup','Continue with email')}${google?btn('google','Continue with Google','alt'):''}${apple?btn('apple','Continue with Apple','apple'):''}<div>Already a member? ${btn('login','Log in')}</div><a href="?demo">Explore with sample data</a></section>`
}
function auth(create){
 modal(create?'Create account':'Log in',field('email','Email','','email','required autocomplete="email"')+field('password','Password','','password','required minlength="6" autocomplete="'+(create?'new-password':'current-password')+'"')+(!create?'<a href="../">Account recovery</a>':''),async f=>{
  const result=await (create?sb.auth.signUp({email:f.email,password:f.password,options:{emailRedirectTo:location.origin+location.pathname}}):sb.auth.signInWithPassword(f))
  if(result.error)throw result.error
  if(!result.data.session)modal('Check your email',info('Follow the link to finish signing up.'))
 },create?'Create account':'Log in')
}
const skel=()=>`<div role="status" aria-label="Loading">${'<div class="ghost"><i></i><span></span><b></b></div>'.repeat(5)}</div>`
async function enter(user){
 reset();me=user;groups=[];scope='personal'
 if(!me){welcome();return}
 root.innerHTML=skel()
 const g=generation
 try{
 const r=await sb.from('household_members').select('household_id,person_id,households(name)').eq('user_id',me.id)
 if(g!==generation)return
 if(r.error)throw r.error
 groups=r.data;scope=groups[0]?.household_id||'personal'
 await openScope(scope)
 }catch{if(g===generation)failure()}
}
function failure(){root.innerHTML='<h1>Can’t load Moni</h1>'+pill('reload','Try again')+btn('logout','Log out')}
async function openScope(next){
 reset();scope=next;root.innerHTML=skel()
 const g=generation
 try{
 const r=await sb.from('moni_private').select('doc,revision').match({user_id:me.id,scope}).maybeSingle()
 if(g!==generation)return
 if(r.error)throw r.error
 d=r.data?.doc||blank();rev=r.data?.revision||0
 if(!rev&&scope!=='personal'){
 const old=await sb.from('budgets').select('state').eq('household_id',scope).maybeSingle()
 if(g!==generation)return
 if(old.error)throw old.error
 d=fromPlan(old.data?.state,groups.find(x=>x.household_id===scope)?.person_id)
 }
 draw();sync()
 if(!rev)setup()
 }catch{if(g===generation){d=null;failure()}}
}
async function sync(){
 if(preview||loading||!d)return
 const g=generation;loading=true;problem='';draw()
 try{
 const {data,error}=await sb.functions.invoke('moni-feed',{body:{action:'feed'}})
 if(g!==generation)return
 if(error||!data)throw Error()
 if(data.connected===false){feed=[];bank=[];connected=false;return}
 if(!Array.isArray(data.rows))throw Error()
 const owner=me.id,plan=scope
 const [rows,old]=await Promise.all([Promise.all(data.rows.map(t=>prepare(t,owner,plan))),plan==='personal'?{data:[]}:sb.from('bank_category_rules').select('match_key,category').match({user_id:owner,plan_id:plan})])
 if(g!==generation)return
 if(old.error)throw Error()
 legacy=new Map(old.data.map(x=>[x.match_key,x.category]))
 feed=rows;bank=data.accounts;connected=true;csv=false;savedAt=new Date().toLocaleTimeString('en-NZ',{hour:'numeric',minute:'2-digit'})
 }catch{if(g===generation)problem='Couldn’t refresh. Check your connection.'}
 finally{if(g===generation){loading=false;draw()}}
}
async function save(change,message='Saved',remember=true){
 if(saving)throw Error('A save is in progress.')
 const g=generation,next=structuredClone(d)
 change(next)
 saving=true
 try{
 if(!preview){
 const owner={user_id:me.id,scope},table=sb.from('moni_private')
 const req=rev?table.update({doc:next,revision:rev+1}).match({...owner,revision:rev}):table.insert({...owner,doc:next})
 const result=await req.select('revision').single()
 if(g!==generation)return
 if(result.error)throw Error('Not saved. Check your connection or reload if another device edited this plan.')
 }
 if(g!==generation)return
 undo=remember?d:null;d=next;rev++;sheet.close();draw();notify(preview?'Demo only · resets on reload':message)
 }finally{if(g===generation)saving=false}
}
function setup(){
 modal('Start with your accounts',`<img src="paper.svg" alt="" class="spot">${line('Choose spending accounts','','goto','Accounts','Only selected balances count towards spending')+line('Add manually','','account')+line('Confirm payday',money(d.pay.amount),'pay')+info(scope==='personal'?'Your workspace is private.':'A private copy of your budget. Changes here won’t edit the household plan.')}`,()=>save(()=>{},'Ready'),'Continue')
}
const all=()=>accounts(d,bank), tx=()=>transactions(d,feed,legacy)
const options=(items=all())=>items.map(x=>[x.id,x.name])
const name=k=>all().find(a=>a.id===k)?.name||'Unassigned'
const nextPay=()=>dates(d.pay,now(),datePlus(now(),370))[0]
const spendingEvents=(items,end)=>items.flatMap(a=>forecast(d,a.id,now(),end).filter(e=>!e.to||!items.some(i=>i.id===e.to))).sort((a,b)=>a.date.localeCompare(b.date))
const itemsByRange=()=>tx().filter(t=>t.day>=datePlus(now(),1-range)&&t.day<=now())
function figures(){
 const pay=nextPay(),eligible=all().filter(a=>a.include&&a.usable!=null),balance=sum(eligible.map(a=>a.usable))
 const rows=pay?spendingEvents(eligible,datePlus(pay,-1)).filter(e=>e.amount<0):[]
 const left=balance+sum(rows.map(e=>e.amount))-d.pay.buffer
 const past=itemsByRange().filter(t=>!t.excluded)
 return {pay,eligible,rows,balance,left,spent:-sum(past.filter(t=>t.amount<0).map(t=>t.amount)),income:sum(past.filter(t=>t.amount>0).map(t=>t.amount))}
}
function activityRows(xs){
 let date=''
 return xs.map(t=>{
 const head=date!==t.day&&tab==='Activity'?heading(t.day===now()?'Today':stamp(t.date)):''
 date=t.day
 return head+line(t.label,(t.amount>0&&!t.excluded?'+':'')+money(t.amount),'entry',t.single,(t.excluded?t.category+' · excluded':t.parts.length>1?'Split purchase':t.category)+' · '+t.account,t.excluded?'↔':t.label.slice(0,1))
 }).join('')
}
function home(){
 const {pay,eligible,rows,left,spent,income}=figures()
 const gap=pay?diff(pay,now()):null
 const ready=pay&&eligible.length
 const count=itemsByRange().filter(t=>t.category==='Uncategorised').length
 return btn('pay',`<strong>${pay?gap?'Payday in '+gap+(gap===1?' day':' days'):'Payday today':'Set your payday'}</strong><span>${stamp(pay)}</span>`,'payline')+
 (ready?btn('explain',`<b class="big">${money(left)}</b><span>Estimated until payday</span>`,'hero'):loading?skel():pill('goto',pay?'Choose spending accounts':'Set up accounts','Accounts'))+
 `<div class="pair"><div>Spent · ${range} days<b>${money(spent)}</b></div><div>Income<b>${money(income)}</b></div></div>`+
 (all().length?btn('forecast','View forecast '+ic('next'),'soft'):'')+
 (count?line('Needs review',String(count),'review'):'')+
 heading('Coming up',btn('bill','Add'))+(rows.slice(0,4).map(e=>line(e.name,money(-e.amount),'forecast',e.from,stamp(e.date))).join('')||info('No scheduled debits before payday.'))+
 heading('Recent',btn('goto','See all','','Activity'))+(activityRows(tx().slice(0,4))||(loading?skel():line('Add transactions','','sources')))
}
function activity(){
 return '<h1>Activity</h1><div class="search"><input type="search" aria-label="Search" placeholder="Search" value="'+h(query)+'">'+btn('filters',filter?'Filtered':'Filter','chip')+'</div>'+
 choices('range',[[7,'7 days'],[30,'30 days'],[90,'90 days']],range)+
 `<div class="heading">${btn('review','Review '+itemsByRange().filter(t=>t.category==='Uncategorised').length)}${btn('rules','Rules')+btn('manual','Add')}</div><section id="list"></section>`
}
function list(){
 const xs=itemsByRange().filter(t=>(!filter||t.category===filter||t.accountId===filter||t.parts.some(p=>p.name===filter))&&[t.label,t.account,t.category].join(' ').toLowerCase().includes(query.toLowerCase()))
 $('#list').innerHTML=(activityRows(xs.slice(0,limit))||(loading?skel():info('No matching transactions.')))+(xs.length>limit?btn('more','Show more'):'')+btn('sources','Manage feed & import CSV')
}
function budget(){
 const pay=nextPay(),gap=d.pay.amount-sum(d.alloc.map(a=>a.amount))
 let body=''
 if(section==='Payday')body=line('Next payday',stamp(pay),'pay')+`<div class="big">${money(d.pay.amount)}</div><div class="bar">${d.alloc.map(a=>`<i style="flex:${a.amount}"></i>`).join('')}<span style="flex:${Math.max(0,gap)}"></span></div>`+
 d.alloc.map(a=>line(a.name,money(a.amount),'alloc',a.id,a.to?name(a.to):'')).join('')+line(gap<0?'Overallocated':'Unallocated',money(Math.abs(gap)))+pill('alloc','Add allocation')
 if(section==='Plan')body=heading('Scheduled',btn('bill','Add'))+d.bills.map(b=>line(b.name,money(b.amount),'bill',b.id,stamp(b.date)+' · '+b.freq)).join('')+heading('Monthly limits',btn('target','Add'))+d.targets.map(t=>line(t.name,money(t.amount),'target',t.id)).join('')
 if(section==='Tracking'){
 const xs=itemsByRange().filter(t=>!t.excluded).flatMap(t=>t.parts)
 const totals=new Map()
 for(const p of xs)if(p.amount<0)totals.set(p.name,(totals.get(p.name)||0)-p.amount)
 body=choices('range',[[7,'7 days'],[30,'30 days'],[90,'90 days']],range)+info('Monthly limits scaled to this period. Debits only.')+
 d.targets.map(t=>{const n=totals.get(t.name)||0,plan=Math.round(t.amount*12*range/365)
 totals.delete(t.name);return line(t.name,money(n),'category',t.name,money(Math.abs(plan-n))+(n>plan?' over':' remaining'))}).join('')+
 heading('Without a limit')+[...totals].map(([k,n])=>line(k,money(n),'category',k)).join('')+btn('target','Add monthly limit')
 }
 return '<h1>Budget</h1>'+choices('section',['Payday','Plan','Tracking'].map(x=>[x,x]),section)+body
}
function accountList(){
 const xs=all()
 return heading('Accounts',icon('account','plus','Add account'))+btn('sources',csv?'Statement loaded':connected?'Bank feed · checked '+savedAt:'Bank feed & statements','chip')+
 [...new Set(xs.map(x=>x.group))].map(group=>heading(group)+xs.filter(x=>x.group===group).map(x=>line(x.name,money(x.balance),'account',x.id,(x.live?'Linked':'Manual')+' · '+stamp(x.asOf)+(x.include?' · Spending':''),x.bank?.slice(0,3)||x.name[0])).join('')).join('')+
 (loading?skel():'')+pill('account','Add account')+btn('manual','Record a transaction')
}
function wealth(){
 const xs=all(),chosen=xs.filter(a=>a.worth&&a.balance!=null)
 const assets=sum(chosen.map(a=>Math.max(a.balance,0))),debts=sum(chosen.map(a=>Math.max(-a.balance,0)))
 return heading('Wealth',btn('hide',hidden?'Show':'Hide'))+info('Net worth')+`<div class="big">${money(assets-debts)}</div>`+line('Assets',money(assets),'worth','assets')+line('Debts',money(debts),'worth','debts')+
 (chosen.length!==xs.length?line('Excluded accounts',String(xs.length-chosen.length),'worth','excluded','Check for duplicates before including linked balances'):'')+
 xs.filter(a=>a.kind==='Property').map(a=>{
 const loans=xs.filter(x=>x.property===a.id&&x.balance<0&&x.kind==='Debt'),owed=-sum(loans.map(x=>x.balance))
 const related=itemsByRange().filter(t=>xs.some(x=>x.property===a.id&&x.id===t.accountId)&&!t.excluded)
 return heading(a.name,btn('account','Edit','',a.id))+'<img class="villa" src="house.svg" alt="">'+line('Value',money(a.balance))+line('Linked debt',money(owed))+line('Equity',money(a.balance-owed))+(a.growth!=null?line('In one year',money(Math.round(a.balance*(1+a.growth/100))),'','',a.growth+'% assumed growth'):'')+line('Money in',money(sum(related.filter(t=>t.amount>0).map(t=>t.amount))))+line('Money out',money(-sum(related.filter(t=>t.amount<0).map(t=>t.amount))))+line('Linked cash flow · '+range+' days',money(sum(related.map(t=>t.amount))))+xs.filter(x=>x.property===a.id).map(x=>line(x.name,money(x.balance),'account',x.id)).join('')
 }).join('')+btn('account','Add asset or debt')+heading('Goals',btn('goal','Add'))+d.goals.map(g=>line(g.name,money(g.saved),'goal',g.id,'Goal '+money(g.target))).join('')
}
function project(){
 const xs=all().filter(x=>x.balance!=null),a=xs.find(x=>x.id===account)||xs[0]
 if(!a)return info('Add an account with a balance to forecast.')+pill('account','Add account')
 account=a.id
 const start=now(),end=datePlus(start,horizon),events=forecast(d,a.id,datePlus(start,1),end,scenario)
 const points=daily(a.balance,events,start,horizon),low=points.reduce((a,b)=>b.balance<a.balance?b:a)
 const min=Math.min(0,low.balance),max=Math.max(0,...points.map(x=>x.balance)),y=n=>124-112*(n-min)/(max-min||1)
 return heading('Forecast',btn('goto','Back','','Accounts'))+sel('projection','Account',options(xs),account)+
 `<div class="big" id="value">${money(a.balance)}</div><small id="when">Today · closing balance forecast starts tomorrow</small>`+
 choices('horizon',[[7,'7 days'],[30,'30 days'],[180,'6 months'],[365,'1 year']],horizon)+
 `<svg class="graph" viewBox="0 0 340 140" role="img" aria-label="Projected balance"><path d="M0 ${y(0)}H340" stroke-dasharray="4 4" opacity=".4"/><path d="M0 ${y(a.balance)}${points.slice(1).map((p,i)=>'H'+340*(i+1)/horizon+'V'+y(p.balance)).join('')}" stroke-width="3"/></svg><input type="range" min="0" max="${horizon}" value="0" aria-label="Forecast date">`+
 heading(low.balance<0?'Short by '+money(-low.balance)+' on '+stamp(low.date):'Lowest balance '+money(low.balance))+
 info('Scheduled events only. Unscheduled spending isn’t included.')+
 btn('scenario',scenario.length?'Edit scenario':'Try a scenario','soft')+(scenario.length?btn('clear','Remove scenario'):'')+
 events.map(e=>line(e.name,money(e.amount),'','',stamp(e.date))).join('')
}
function draw(){
 if(!d)return
 $('#top').innerHTML=btn('profile',preview?'D':h(me.email?.[0]?.toUpperCase()||'M'),'profile')+
 btn('profile',`<strong>Mon<span>i</span></strong><small>${preview?'Demo':h(groups.find(g=>g.household_id===scope)?.households?.name||'Personal')} ⌄</small>`,'word')+icon('alerts','alert','Notifications')
 const active=tab==='Forecast'?'Accounts':tab
 nav.innerHTML=pages.map(k=>btn('goto',ic(k)+k,active===k?'active':'',k)).join('')
 nav.querySelector('.active')?.setAttribute('aria-current','page')
 root.innerHTML=(problem?btn('sync',h(problem)+' Retry','warning'):'')+(loading?'<small role="status">Checking bank feed…</small>':'')+({Home:home,Activity:activity,Budget:budget,Accounts:accountList,Wealth:wealth,Forecast:project})[tab]()
 if(tab==='Activity')list()
}
function go(v){sheet.close();tab=v;draw();scrollTo(0,0);if(!matchMedia('(prefers-reduced-motion:reduce)').matches)root.animate([{opacity:.55,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:160})}
function editCollection(key,title,v,fields,convert){
 const existing=d[key].find(x=>x.id===v)
 modal(title,fields+(existing?btn('remove','Remove','danger',key+'|'+v):''),f=>save(data=>{
 const item={...existing,...convert(f),id:v||id()}
 if(existing)data[key][data[key].findIndex(x=>x.id===v)]=item
 else data[key].push(item)
 }))
}
function editAccount(v){
 const a=all().find(x=>x.id===v)||{},base=d.accounts.find(x=>x.id===v)
 const fields=field('name','Name',a.name)+field('group','Group',a.group||'Daily')+
 sel('kind','Purpose',['Daily','Operating','Bills','Savings','Investment','Super','Debt','Property','Rental','Asset'].map(x=>[x,x]),a.kind)+
 (a.live?line('Bank balance',money(a.balance)):cash('balance','Current balance · negative for debt',a.balance,''))+
 sel('property','Linked property',[['','None'],...options(all().filter(x=>x.kind==='Property'&&x.id!==v))],a.property)+
 check('include','Available for spending',a.include)+check('worth','Include in net worth',a.worth??true)
 const convert=f=>{
 const values={name:f.name.trim(),group:f.group.trim(),kind:f.kind,property:f.property,include:!!f.include,worth:!!f.worth}
 values.growth=f.kind==='Property'&&f.growth?Number(f.growth):null
 if(!values.name||!values.group)throw Error('Enter a name and group.')
 if(!a.live){
 const n=round(+f.balance)
 if(f.kind==='Debt'&&n>0)throw Error('Enter the amount owed as a negative number.')
 values.balance=n-sum(d.entries.filter(t=>t.accountId===v).map(t=>t.amount))
 values.asOf=n===a.balance?base.asOf:now()
 }
 return values
 }
 const extra=(a.kind==='Property'?field('growth','Annual growth estimate (%)',a.growth??'','number','min="-100" max="1000" step="0.01"'):'')+(v?btn('forecast','Forecast','',''+v)+btn('category','View activity','',v):'')
 if(a.live)modal('Linked account',fields+extra,f=>save(data=>{data.prefs[v]=convert(f)}))
 else editCollection('accounts',v?'Account':'Add account',v,fields+extra,convert)
}
const categoryOptions=()=>[...new Set([...d.targets.map(t=>t.name),...common,'Uncategorised','Principal','Investment purchase','Excluded'])].map(x=>[x,x])
function editEntry(key){
 const t=tx().find(t=>t.single===key)
 if(!t)return
 const matches=t.amount&&!t.excluded&&t.parts.length===1?tx().filter(x=>x.accountId!==t.accountId&&x.day===t.day&&x.amount===-t.amount&&x.category!=='Excluded'&&x.parts.length===1):[]
 const pair=matches.length===1?matches[0]:null
 const cats=categoryOptions()
 if(!cats.some(x=>x[0]===t.category))cats.unshift([t.category,t.category])
 modal(t.label,line(t.account,money(t.amount))+field('name','Merchant',t.label)+sel('category','Category',cats,t.category)+
 (t.repeat&&!t.excluded?sel('rule','Apply to',[['one','Only this purchase'],['account','Same merchant on this account'],['all','Same merchant across accounts']],'one'):'')+
 (pair?check('pair','Mark both sides as a transfer · '+pair.account+' · '+pair.label,false):'')+(t.parts.length>1?info('Saving a category replaces this split.'):'')+(t.amount<0&&!t.excluded?btn('split','Split purchase','soft',key):'')+
 (d.edits[key]?btn('restore','Clear correction','',key):'')+
 (d.entries.some(x=>x.single===key)?btn('deleteEntry','Delete manual entry','danger',key):''),f=>save(data=>{
 if(pair&&f.pair){data.edits[key]={name:f.name,category:'Transfer'};data.edits[pair.single]={name:pair.label,category:'Transfer'};return}
 data.edits[key]={name:f.name,category:f.category}
 if(f.rule&&f.rule!=='one'){
 const account=f.rule==='account'?t.accountId:''
 data.rules=data.rules.filter(r=>r.match!==t.repeat||r.account!==account)
 data.rules.push({id:id(),match:t.repeat,name:t.original,category:f.category,account})
 data.rules.sort((a,b)=>Number(!!b.account)-Number(!!a.account))
 }
 }))
}
function split(key){
 const t=tx().find(x=>x.single===key),cats=categoryOptions().filter(([k])=>!['Transfer','Excluded','Principal','Investment purchase'].includes(k))
 const row=(p={})=>`<div class="split">${sel('part','Category',cats,p.name)+cash('cost','Amount',p.amount?-p.amount:null,'min="0.01"')}</div>`
 modal('Split purchase',line(t.label,money(t.amount))+'<section id="parts">'+(t.parts.length>1?t.parts:[{},{}]).map(row).join('')+'</section>'+btn('another','+ Add category')+'<output></output>',(f,form)=>save(data=>{
 const values=new FormData(form),cost=values.getAll('cost')
 const parts=values.getAll('part').map((name,i)=>({name,amount:-round(+cost[i])}))
 if(sum(parts.map(p=>p.amount))!==t.amount)throw Error('Amounts must equal the purchase.')
 data.edits[key]={name:t.label,category:'Split',parts}
 }),'Save split')
 const update=()=>sheet.querySelector('output').textContent='Remaining '+money(-t.amount-sum([...sheet.querySelectorAll('[name=cost]')].map(x=>round(+x.value))))
 $('#parts').oninput=update;sheet.querySelector('[data-a=another]').onclick=()=>$('#parts').insertAdjacentHTML('beforeend',row());update()
}
function sources(){
 modal('Transactions',(preview?info('Fictional data. Changes last until reload.'):connected?line('Bank feed',savedAt,'sync')+info('Up to 90 days of settled transactions. Bank timestamps may be earlier.'):info('No linked bank. Use a manual account or statement.'))+
 (csv?btn('drop','Remove CSV'):'')+info('A CSV replaces the displayed bank transactions for this session. Include Date, Description and Amount. Corrections are saved privately.')+
 '<label>Import CSV<input type="file" accept=".csv,text/csv" id="file"></label>'+btn('manual','Record manually'))
 const g=generation
 $('#file').onchange=async e=>{
 try{
 if(loading)throw Error('Wait for the bank refresh.')
 const file=e.target.files[0];if(!file)return
 if(file.size>4000000)throw Error('Choose a smaller file.')
 const owner=me?.id||'demo',plan=scope
 const rows=await Promise.all(statement(await file.text()).map(t=>prepare(t,owner,plan)))
 if(g!==generation)return
 feed=rows;csv=true;sheet.close();filter=query='';go('Activity')
 }catch(err){if(g===generation)sheet.querySelector('[role=alert]').textContent=err.message}
 }
}
async function action(a,v){
 if(a==='close')return sheet.close()
 if(a==='login'||a==='signup')return auth(a==='signup')
 if(a==='google'||a==='apple')return sb.auth.signInWithOAuth({provider:a,options:{redirectTo:location.origin+location.pathname}})
 if(a==='reload')return location.reload()
 if(a==='logout'){reset();await sb.auth.signOut({scope:'local'});location.replace('./');return}
 if(!d)return
 const opt=[['','Unassigned'],...options()]
 switch(a){
 case 'goto':filter=query='';limit=50;go(v);break
 case 'sync':sheet.close();await sync();break
 case 'hide':hidden=!hidden;draw();break
 case 'scope':await openScope(v);break
 case 'profile':modal('Moni',info(preview?'Sample workspace':me.email)+groups.map(g=>line(g.households.name,scope===g.household_id?'Selected':'','scope',g.household_id,'Private plan')).join('')+
 line('Set up Moni','','setup')+line('Manage bank feed','','sources')+
 line(hidden?'Reveal figures':'Mask amounts','','mask')+(undo?line('Undo last change','','undo'):'')+
 '<a href="../">Open original budget ↗</a>'+(preview?'<a href="./">Leave demo</a>':btn('logout','Log out','danger')));break
 case 'setup':setup();break
 case 'mask':hidden=!hidden;sheet.close();draw();break
 case 'undo':await save(x=>Object.assign(x,undo),'Reverted',false);break
 case 'sources':sources();break
 case 'drop':feed=[];csv=false;sheet.close();if(preview)draw();else await sync();break
 case 'account':editAccount(v);break
 case 'pay':modal('Your next payday',field('name','Source',d.pay.name)+cash('amount','Take-home pay',d.pay.amount,'min="0.01"')+sel('to','Paid into',opt,d.pay.to)+freq(d.pay.freq)+field('date','Pay date',nextPay()||now(),'date')+cash('buffer','Spending buffer',d.pay.buffer),f=>save(x=>x.pay={...f,amount:round(+f.amount),buffer:round(+f.buffer)}),'Confirm payday');break
 case 'explain':{
 const r=figures()
 modal('Until payday',r.eligible.map(x=>line(x.name,money(x.usable),'account',x.id)).join('')+r.rows.map(e=>line(e.name,money(e.amount))).join('')+line('Buffer',money(-d.pay.buffer))+line('Estimated available',money(r.left))+info('Selected balances less scheduled debits before payday and your buffer. Check for already paid items. Monthly limits are not reserved.'));break}
 case 'alerts':{
 const warnings=all().filter(x=>x.balance!=null).map(x=>{
 const low=daily(x.balance,forecast(d,x.id,datePlus(now(),1),datePlus(now(),30)),now(),30).find(p=>p.balance<0)
 return low&&x.balance>=0?line(x.name,money(low.balance),'forecast',x.id,stamp(low.date)):''
 }).join('')
 modal('Coming up',warnings||info('No new projected shortfalls in the next 30 days.')+btn('goto','Review budget','','Budget'));break}
 case 'forecast':account=v;scenario=[];go('Forecast');break
 case 'horizon':horizon=+v;draw();break
 case 'scenario':modal('Try a scenario',cash('amount','Change · negative for spending',scenario[0]?.amount,'')+field('date','Date',scenario[0]?.date||datePlus(now(),1),'date','required min="'+datePlus(now(),1)+'" max="'+datePlus(now(),horizon)+'"')+info('This only changes the forecast.'),f=>{const amount=round(+f.amount);scenario=[{name:'Scenario',date:f.date,amount:Math.abs(amount),freq:'once',[amount<0?'from':'to']:account}];sheet.close();draw()},'Preview');break
 case 'clear':scenario=[];draw();break
 case 'section':section=v;draw();break
 case 'range':range=+v;limit=50;draw();break
 case 'more':limit+=50;list();break
 case 'category':case 'review':filter=a==='review'?'Uncategorised':v;query='';limit=50;go('Activity');break
 case 'filters':modal('Filter activity',sel('filter','Account or category',[['','All'],...options(),...categoryOptions()],filter),f=>{filter=f.filter;sheet.close();list();draw()},'Apply');break
 case 'entry':editEntry(v);break
 case 'split':split(v);break
 case 'restore':await save(x=>delete x.edits[v]);break
 case 'deleteEntry':modal('Remove this entry?',info('Its effect on the balance will be reversed.'),()=>save(x=>{x.entries=x.entries.filter(t=>t.single!==v);delete x.edits[v]}),'Remove');break
 case 'rules':modal('Merchant rules',d.rules.map(r=>line(r.name,r.category,'remove','rules|'+r.id,(r.account?name(r.account):'All accounts')+' · Remove')).join('')||info('Choose a transaction and apply its category to the same merchant.'));break
 case 'manual':{
 const xs=all().filter(x=>!x.live)
 if(!xs.length){editAccount('');break}
 modal('Record transaction',sel('account','Manual account',options(xs),xs[0].id)+field('name','Description')+cash('amount','Amount · negative for spending',null,'')+field('date','Date',now(),'date','required max="'+now()+'"')+sel('category','Category',categoryOptions(),'Uncategorised')+info('This changes the account balance. Record both sides of a transfer.'),async f=>{
 const g=generation
 const row=await prepare({transactionId:id(),label:f.name,amount:round(+f.amount),date:f.date,accountId:f.account,account:name(f.account),category:f.category},me?.id||'demo',scope)
 if(g===generation)await save(x=>x.entries.unshift(row))
 });break}
 case 'worth':modal('Accounts',all().filter(x=>v==='excluded'?!x.worth||x.balance==null:x.worth&&x.balance!=null&&(v==='assets'?x.balance>=0:x.balance<0)).map(x=>line(x.name,money(x.balance),'account',x.id)).join('')||info('No accounts here.'));break
 case 'remove':{
 const [key,k]=v.split('|')
 if(key==='accounts'&&(d.pay.to===k||[...d.alloc,...d.bills].some(x=>x.to===k||x.from===k)||d.entries.some(x=>x.accountId===k)||all().some(x=>x.property===k)))throw Error('Remove linked entries and schedules first.')
 modal('Remove this item?',info('Only your private plan will change.'),()=>save(x=>x[key]=x[key].filter(y=>y.id!==k)),'Remove');break}
 case 'bill':case 'alloc':case 'goal':case 'target':{
 const key=a==='alloc'?'alloc':a+'s',item=d[key].find(x=>x.id===v)||{}
 const schedule=a==='bill',goal=a==='goal'
 editCollection(key,({bill:'Scheduled payment',alloc:'Payday allocation',goal:'Goal',target:'Monthly category limit'})[a],v,
 field('name',a==='target'?'Category name':'Name',item.name)+
 (goal?cash('target','Target',item.target,'min="0.01"')+cash('saved','Saved',item.saved||0):cash('amount','Amount',item.amount,'min="0.01"'))+
 (schedule?sel('from','From',[['','External income'],...options()],item.from)+sel('to','To',[['','External payment'],...options()],item.to)+field('date','First date',item.date||datePlus(now(),1),'date')+freq(item.freq||'monthly',true):'')+
 (a==='alloc'?sel('to','Destination',opt,item.to)+info('Linked destinations move money in the forecast only.'):''),
 f=>{
 if(schedule&&f.from===f.to)throw Error('Select distinct accounts or one external endpoint.')
 if(a==='target'&&d.targets.some(x=>x.name===f.name&&x.id!==v))throw Error('That category already has a limit.')
 return goal?{...f,target:round(+f.target),saved:round(+f.saved)}:{...f,amount:round(+f.amount)}
 });break}
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b||saving)return
 action(b.dataset.a,b.dataset.v).catch(err=>{if(sheet.open)sheet.querySelector('[role=alert]').textContent=err.message;else notify(err.message)})
})
root.oninput=e=>{
 if(e.target.type==='search'){query=e.target.value;limit=50;list()}
 if(e.target.type==='range'){
 const x=all().find(a=>a.id===account),i=+e.target.value
 const p=daily(x.balance,forecast(d,account,datePlus(now(),1),datePlus(now(),i),scenario),now(),i)[i]
 $('#value').textContent=money(p.balance);$('#when').textContent=stamp(p.date)
 }
}
root.onchange=e=>{if(e.target.name==='projection'){scenario=[];account=e.target.value;draw()}}
window.addEventListener('pagehide',()=>{reset();me=null})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
if(preview){const sample=demo();d=sample.d;feed=sample.rows;draw()}
else{
 root.innerHTML=skel()
 sb.auth.onAuthStateChange((event,session)=>{
 const user=session?.user
 if(!user||user.id!==me?.id){setTimeout(()=>{if(!user||user.id!==me?.id)enter(user)},0)}
 })
 fetch(SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:SUPABASE_ANON_KEY}}).then(r=>r.json()).then(s=>{google=s.external?.google===true;apple=s.external?.apple===true;if(!me)welcome()}).catch(()=>{})
}
