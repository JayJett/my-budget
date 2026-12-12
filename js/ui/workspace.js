import { app } from "./ctx.js";
import { esc } from "./dom.js";
import { classify, common, plansFor, prepare } from "../model/bank.js";
import { report, statement, day } from "../model/activity.js";
import { paydays } from "../model/home.js";

const cash = cents => (cents/100).toLocaleString("en-NZ",{style:"currency",currency:"NZD"});
const amount = value => cash(Math.round(value*100));
const fmt = new Intl.DateTimeFormat("en-NZ",{day:"numeric",month:"short",timeZone:"Pacific/Auckland"});
const colour = ["#7165de","#1d9986","#ce8244","#b268ae","#4d91cb","#849759"];
let session;
const current = s => !!s && s===session && s.user===app.session?.user?.id && s.plan===app.household?.id && !app.offline && !app.session?.offline;
export const enabled = () => current(session) && session.ready;
const call = async body => {
  const {error,data} = await app.sb.functions.invoke("bank-hub",{body});
  if(error || !data) throw Error("Bank service unavailable");
  return data;
};
export function clearBank(){
  session=null;
  document.querySelectorAll("[data-private-feed]").forEach(x=>x.replaceChildren());
  document.body.classList.remove("moni-next");
}
export function activate(){
  if(!app.session?.user || !app.household || app.offline || app.session.offline || !app.sb?.functions) return;
  if(current(session)) return;
  clearBank();
  const s=session={ user:app.session.user.id,plan:app.household.id,days:30,account:"",group:[],kind:"",category:"",search:"",rules:new Map(),limit:40 };
  call({action:"status"}).then(info=>{
    if(!current(s) || info.version!==2) return;
    s.info=info;s.ready=true;
    if(!app.setup && !document.querySelector("dialog[open]")) app.render();
    if(info.connected) sync(s);
  }).catch(()=>{if(current(s)) {s.error=true;paint(s);}});
}
async function sync(s, csv){
  if(!current(s) || s.busy) return;
  s.busy=true;s.error=false;paint(s);
  try {
    const [feed,saved]=await Promise.all([csv?{rows:csv,accounts:[]}:call({action:"feed"}),
      app.sb.from("bank_category_rules").select("match_key,category").match({user_id:s.user,plan_id:s.plan})]);
    if(!current(s)) return;
    if(saved.error || !Array.isArray(feed.rows) || !Array.isArray(feed.accounts)) throw Error();
    const items=await Promise.all(feed.rows.map(t=>prepare(t,s.user,s.plan)));
    if(!current(s)) return;
    s.accounts=feed.accounts;s.items=items;s.csv=!!csv;s.checked=new Date();
    s.rules=new Map(saved.data.map(x=>[x.match_key,x.category]));
    s.group=s.group.filter(id=>s.accounts.some(a=>a.id===id));
    if(csv || (s.account==="group" ? !s.group.length : !s.accounts.some(a=>a.id===s.account))) s.account="";
    s.kind=s.category=s.search="";s.limit=40;
  } catch {
    if(current(s)){
      s.error=true;
      if(!csv){s.items=null;s.accounts=[];s.rules.clear();try{s.info=await call({action:"status"});}catch{}}
    }
  } finally {s.busy=false;paint(s);}
}
export const transactions = {view:()=>'<div class="mn" data-private-feed></div>',fill(){},draw(){}};
export function layout(html){
  if(!enabled()) return html;
  const tab=app.tab, C=app.C;
  if(tab==="home") return '<div class="mn" data-private-feed></div>';
  if(tab==="plan" || tab==="budget" || tab==="spending") return `<div class="mn mn-plan"><div class="mn-row"><h1>Your budget</h1><a href="#transactions">Transactions ›</a></div>
    <div class="mn-switch"><a href="#plan" aria-current="${tab==="plan"}">Overview</a><a href="#budget" aria-current="${tab==="budget"}">Allocations</a><a href="#expenses" aria-current="${tab==="spending"}">Expenses</a></div>
    <div data-private-feed></div></div>${tab==="plan"?"":html}`;
  if(tab==="goals"){
    const goals=[app.state.goals.ef,...app.state.goals.joint,...Object.values(app.state.goals.personal||{}).flat()].filter(g=>g && +g.target>0);
    const saved=goals.reduce((n,g)=>n+(+g.saved||0),0),target=goals.reduce((n,g)=>n+(+g.target||0),0);
    return `<div class="mn mn-strip"><div><h1>Goals</h1><small>Saved towards ${goals.length} goals</small><h2>${amount(saved)}</h2></div><div><small>Total target</small><h2>${amount(target)}</h2></div></div>`+html;
  }
  if(["networth","invest","progress"].includes(tab)) return `<div class="mn mn-strip"><div><h1>Wealth</h1><small>Net worth</small><h2>${amount(C.nw.net)}</h2></div><div><small>Planned investing / month</small><h2>${amount(C.investment/12)}</h2></div></div>`+html;
  return html;
}
const slot=()=>document.querySelector("#app [data-private-feed]");
export function redraw(){
  document.body.classList.toggle("moni-next",!!enabled() && !app.setup);
  if(!app.setup && app.loaded) activate();
  if(current(session)) paint(session);
  else if(slot()) slot().innerHTML="<h1>Transactions</h1><p>Go online and sign in to view your private transactions.</p>";
}
function paint(s){
  const root=slot();
  if(!root || !current(s)) return;
  if(!s.ready){root.textContent=s.error?"Banking is temporarily unavailable. Refresh to retry.":"Opening your workspace…";return;}
  const tab=app.tab,C=app.C,home=tab==="home",activity=tab==="transactions";
  const plans=plansFor(C.sp).map(p=>({...p,annual:C.sp.find(x=>"p:"+x.id===p.key).annual}));
  const all=(s.items||[]).map(t=>({...t,...classify(t,plans,s.rules)}));
  const now=Date.now();
  const r=report(all,plans,s.days,s.account==="group"?s.group:s.account,now);
  const scope=s.csv?"Statement":s.account==="group"?s.group.length+" selected accounts":s.accounts?.find(a=>a.id===s.account)?.name||"All accounts";
  const name=k=>plans.find(p=>p.key===k)?.name||k.slice(2);
  const source=s.csv?"CSV statement":s.info?.personal?"ASB":"Akahu";
  const reviewLabel=r.review===1?"1 debit needs review":r.review+" debits need review";
  const scale=Math.max(1,r.out,r.target);
  const track=(v,max,c)=>`<div class="mn-track"><i style="width:${Math.max(0,Math.min(100,100*v/max))}%;background:${c}"></i></div>`;
  const delta=r.target-r.out;
  const compare=`<div class="mn-compare"><div class="mn-row"><b>${!r.target?"No planned expenses":cash(Math.abs(delta))+(delta<0?" over plan":" below plan")}</b><small>${cash(r.target)} planned</small></div>
    ${track(r.out,scale,delta<0?"#dd8752":"var(--accent)")}
    <small>${esc(scope)} · Debits vs ${C.multi?"household":"your"} regular expenses over ${s.days} days. Credits and transfers excluded.</small></div>`;
  const choose=`<div class="mn-controls"><select aria-label="Period" data-days>${[7,14,30,90].map(n=>`<option value="${n}" ${s.days===n?"selected":""}>Last ${n} days</option>`).join("")}</select>
    ${s.accounts?.length?`<select aria-label="Account" data-account><option value="">All accounts</option>${s.group.length?`<option value="group" ${s.account==="group"?"selected":""}>My group (${s.group.length})</option>`:""}${s.accounts.length>1?'<option value="choose">Choose accounts…</option>':""}${s.accounts.map((a,i)=>`<option value="${esc(a.id)}" ${s.account===a.id?"selected":""}>${esc(a.name)} · ${i+1}</option>`).join("")}</select>`:""}</div>`;
  const action=(id,text,cls="")=>`<button type="button" class="mn-btn ${cls}" data-do="${id}">${text}</button>`;
  const importBox=`<label class="mn-btn mn-file">Import CSV<input type="file" accept=".csv,text/csv" aria-label="Import CSV"></label>`;
  const setup=`<section class="mn-card"><h2>${s.error?"Couldn’t load your feed":"Your private transactions"}</h2>
    <p>${!s.ready?"Checking your connection…":s.info?.ready&&!s.info?.connected?"Choose which accounts to share securely through Akahu.":s.info?.connected?"Refresh your connection or open a statement.":"Bank linking for additional users awaits Akahu approval. You can review an NZD statement now."}</p>
    <div class="mn-actions">${s.info?.ready&&!s.info?.connected?action("link","Connect bank","primary"):""}${s.info?.connected||s.error?action("reload","Retry"):""}${importBox}</div>
    <p>CSV files stay in this tab until you refresh or sign out. Use Date, Description and Amount. Only your private category rules are saved.</p></section>`;
  const ready=!!s.items;
  const header=`<div class="mn-row"><h1>${home?"Overview":"Transactions"}</h1>${ready?choose:""}</div>`;
  const status=`<div class="mn-row mn-meta"><small>${source} · Only you · ${s.busy?"Refreshing…":"Checked "+s.checked?.toLocaleTimeString("en-NZ",{hour:"numeric",minute:"2-digit"})}</small>
    ${action("manage","Manage")}</div>`;
  const chooser=`<section class="mn-card mn-picker" hidden aria-label="Choose accounts">
    <h2>Choose accounts</h2><p>Compare spending from these accounts with the full expense plan. This selection stays private until you reload or switch budgets.</p>
    <div class="mn-actions">${action("pickall","Select all")}${action("picknone","Clear selection")}</div>
    <div class="mn-options">${(s.accounts||[]).map((a,i)=>`<label><input type="checkbox" value="${esc(a.id)}" ${(s.account==="group"?s.group.includes(a.id):s.account===a.id)?"checked":""}><span>${esc(a.name)}<small>${esc(a.bank||"")} · ${i+1}</small></span></label>`).join("")}</div>
    <div class="mn-actions">${action("apply","Apply","primary")}${action("cancel","Cancel")}</div></section>`;
  const manage=`<section class="mn-card mn-manage" hidden><h2>Bank access</h2><p>Your feed is private to this login. Saved rules apply to this budget only. A CSV replaces the feed for this session.</p>
    <div class="mn-actions">${s.info?.connected?action("reload",s.csv?"Return to bank":"Refresh feed"):""}${importBox}${s.csv?action("clear","Clear statement"):""}
    ${s.info?.personal?'<a href="https://my.akahu.nz/connections" rel="noopener noreferrer" target="_blank">Manage in Akahu ↗</a>':s.info?.connected?action("disconnect","Disconnect bank"):s.info?.ready?action("link","Connect bank"):""}</div>
    ${(s.accounts||[]).map(a=>`<div class="mn-row"><span>${esc(a.name)}</span><small>${esc(a.bank||"")} ${a.updated?"· "+fmt.format(new Date(a.updated)):""}</small></div>`).join("")}</section>`;
  // Use the exact rolling window of report(), including its fractional days.
  const boundary=i=>fmt.format(new Date(now-(7-i)*s.days*86400000/7));
  const intervals=r.trend.map((n,i)=>({
    label:boundary(i)+" – "+boundary(i+1),value:cash(n),
    height:100*n/Math.max(1,...r.trend)
  }));
  const hero=`<section class="mn-card mn-hero flow">
    <div><span>Money out</span><h2>${cash(r.out)}</h2>
      <div class="mn-row"><span>Money in <b>${cash(r.income)}</b></span><span>Net <b>${cash(r.income-r.out)}</b></span></div>
    </div>
    <div class="timeline">
      <div class="mn-trend" role="group" aria-label="Spending by interval">${intervals.map((x,i)=>`<button type="button" data-bin="${i}" aria-label="${x.label}, ${x.value}" aria-pressed="false"><i style="height:${Math.max(3,x.height)}%"></i></button>`).join("")}</div>
      <div class="mn-row"><small>${boundary(0)}</small><small>Today</small></div>
      <output>Choose a bar to see spending</output>
    </div></section>`;
  const progress=`<section class="mn-card"><div class="mn-row"><h2>Plan vs actual</h2><a href="#expenses">Edit plan ›</a></div>${compare}
    <details><summary>By expense</summary>${r.lines.map(p=>`<div class="mn-row"><span>${esc(p.name)}</span><b>${cash(p.actual)} / ${cash(p.target)}</b></div>`).join("")}
    <div class="mn-row"><span>Unmatched</span><b>${cash(r.unmatched)}</b></div></details></section>`;
  const categories=`<section class="mn-card"><h2>Where it went</h2>${r.top.slice(0,5).map(([k,n],i)=>`<button class="mn-cat" type="button" data-cat="${esc(k)}"><span class="mn-row"><span>${esc(name(k))}</span><b>${cash(n)}</b></span>${track(n,r.out,colour[i])}</button>`).join("")||"<p>No spending in this period.</p>"}</section>`;
  const next=paydays(app.state,C,app.today);
  const pay=`<section class="mn-card"><div class="mn-row"><h2>Next payday</h2><a href="#budget">Budget ›</a></div>${next.map(p=>`<button type="button" class="mn-pay mn-row" data-pb-open="${esc(p.id)}"><span>${esc(p.name||"Pay")}<small>${p.date?fmt.format(new Date(p.date+"T00:00:00Z")):"Set a payday"}</small></span><b>${amount(p.pay)} ›</b></button>`).join("")||'<a href="#budget">Add your pay</a>'}</section>`;
  const review=`<button class="mn-review mn-row" type="button" data-do="review"><b>${r.review?reviewLabel:"No uncategorised debits"}</b><span>${r.review?"Review":"View all"} ›</span></button>`;
  const ledger=`<section class="mn-card mn-ledger"><div class="mn-row"><h2>${home?"Recent activity":"Activity"}</h2>${home?action("all","See all ›"):""}</div>
    <div class="mn-tools" ${home?"hidden":""}><input type="search" aria-label="Search transactions" placeholder="Search merchant or account"><select aria-label="Filter transactions"></select></div>
    <p role="status"></p><div class="mn-list"></div></section>`;
  if(tab==="plan"){
    const gap=C.incTotal-C.tot.t;
    const cards=C.rows.map((a,i)=>`<button type="button" class="mn-cat" data-edit-acc="${esc(a.id)}">
      <span class="mn-row"><b>${esc(a.name||"Allocation")}</b><span>${amount(a.t/12)} ›</span></span>
      ${track(a.t,Math.max(C.incTotal,C.tot.t,1),colour[i%colour.length])}</button>`).join("");
    root.innerHTML=`<div class="mn-grid"><div>
      <section class="mn-card mn-hero"><span>Monthly take-home pay</span><h2>${amount(C.incTotal/12)}</h2>
      <div class="mn-row"><span>Allocated<b>${amount(C.tot.t/12)}</b></span><span>${gap<0?"Overallocated":"Unallocated"}<b>${amount(Math.abs(gap)/12)}</b></span></div></section>
      ${pay}
      <section class="mn-card"><div class="mn-row"><h2>Monthly expenses</h2><a href="#expenses">Edit ›</a></div>
      <div class="mn-row"><p>Planned bills</p><b>${amount(C.committed/12)}</b></div>
      ${track(C.committed,Math.max(1,C.pool.spending,C.committed),C.spBuffer<0?"#c87742":"var(--accent)")}
      <div class="mn-row"><span>${C.spBuffer<0?"Shortfall":"Room for spending"}</span><b>${amount(Math.abs(C.spBuffer)/12)}</b></div></section>
      ${ready?progress:""}</div>
      <div><section class="mn-card"><div class="mn-row"><h2>Monthly allocations</h2><a href="#budget">Manage ›</a></div>
      ${cards||'<p>Add your pay and choose where it goes.</p>'}
      <p>Monthly averages use each person’s pay frequency.</p></section></div></div>`;
    return;
  }
  if(!home&&!activity){
    root.innerHTML=ready?`<a href="#transactions" class="mn-bridge"><div class="mn-row"><b>${cash(r.out)} spent · ${s.days} days</b><span>${r.review} to review ›</span></div>${compare}</a>`:"";
    return;
  }
  root.innerHTML=header+(ready?status+chooser+manage:"")+'<p class="mn-msg" role="status"></p>'+
    (ready?`${home?`${hero}${review}<div class="mn-grid"><div>${progress}${pay}${categories}</div><div>${ledger}</div></div>`:
      `<div class="journal">${review}${ledger}<div class="journal-summary">${hero}${categories}${progress}</div></div>`}`:
      `<div class="mn-grid"><div>${home?pay:""}${s.busy?'<section class="mn-card">Reading settled transactions…</section>':setup}</div>
      <div class="mn-card"><h2>Regular expenses</h2><h2>${amount(C.committed/12)} / month</h2><p>Keep planning while your feed is offline.</p><a href="#expenses">View expenses ›</a></div></div>`);
  const note=root.querySelector(".mn-msg");
  if(s.error && ready) note.textContent="Couldn’t refresh. Showing your previous view.";
  const route=(kind="",category="")=>{
    s.kind=kind;s.category=category;s.search="";s.limit=40;
    if(home) location.hash="transactions";else {paint(s);root.querySelector(".mn-ledger")?.scrollIntoView({block:"start"});}
  };
  const picker=root.querySelector(".mn-picker");
  const checked=()=>[...picker.querySelectorAll("input:checked")].map(x=>x.value);
  const updatePicker=()=>{
    const apply=picker.querySelector("[data-do=apply]"),n=checked().length;
    apply.disabled=!n;
    apply.textContent=n?"Apply ("+n+")":"Choose at least one";
  };
  const closePicker=()=>{
    paint(s);root.querySelector("[data-account]")?.focus({preventScroll:true});
  };
  root.onkeydown=e=>{if(e.key==="Escape" && picker && !picker.hidden)closePicker();};
  root.onclick=async e=>{
    if(!current(s)||s.busy) return;
    const bar=e.target.closest("[data-bin]");
    if(bar){
      const x=intervals[Number(bar.dataset.bin)];
      root.querySelectorAll("[data-bin]").forEach(b=>b.setAttribute("aria-pressed",String(b===bar)));
      root.querySelector(".timeline output").textContent=x.label+" · "+x.value;
      return;
    }
    const cat=e.target.closest("[data-cat]");
    if(cat) return route("",cat.dataset.cat);
    const a=e.target.closest("[data-do]")?.dataset.do;
    if(!a) return;
    if(a==="pickall"||a==="picknone"){
      picker.querySelectorAll("input").forEach(x=>x.checked=a==="pickall");updatePicker();return;
    }
    if(a==="cancel"){closePicker();return;}
    if(a==="apply"){
      const ids=checked();
      if(!ids.length)return;
      if(ids.length===s.accounts.length)s.account="";
      else if(ids.length===1)s.account=ids[0];
      else {s.group=ids;s.account="group";}
      s.limit=40;closePicker();return;
    }
    if(a==="review")return route(r.review?"review":"");
    if(a==="all")return route();
    if(a==="manage"){picker.hidden=true;const m=root.querySelector(".mn-manage");m.hidden=!m.hidden;return;}
    if(a==="reload"){if(!s.ready){clearBank();activate();}else sync(s);return;}
    if(a==="clear"){s.items=null;s.csv=false;s.account="";s.search=s.category=s.kind="";paint(s);return;}
    try {
      if(a==="link"){
        const data=await call({action:"start"});
        if(!current(s)||new URL(data.url).origin!=="https://oauth.akahu.nz") throw Error();
        sessionStorage.setItem("moni-link",JSON.stringify({state:data.state,user:s.user}));
        location.assign(data.url);
      }
      if(a==="disconnect" && confirm("Disconnect your Akahu accounts from Moni Money? Your budget and private rules will stay.")){
        const data=await call({action:"disconnect"});
        if(data.connected!==false) throw Error();
        if(current(s)){clearBank();activate();}
      }
    } catch {note.textContent="Couldn’t change your connection. Retry or manage it in My Akahu.";}
  };
  root.onchange=async e=>{
    if(!current(s)||s.busy)return;
    const input=e.target;
    if(picker?.contains(input)){updatePicker();return;}
    if(input.matches("[data-account]") && input.value==="choose"){
      input.value=s.account;
      root.querySelector(".mn-manage").hidden=true;
      picker.hidden=false;updatePicker();
      picker.querySelector("input").focus({preventScroll:true});
      picker.scrollIntoView({block:"nearest"});return;
    }
    if(input.type==="file" && input.files[0]){
      try {
        const file=input.files[0];
        if(file.size>3000000) throw Error("Choose a CSV under 3 MB.");
        const rows=statement(await file.text());
        if(current(s)) await sync(s,rows);
      } catch(err){note.textContent=err.message;input.value="";}
    }
    if(input.matches("[data-days],[data-account]")){
      s.days=Number(root.querySelector("[data-days]").value);s.account=root.querySelector("[data-account]")?.value||"";
      s.limit=40;paint(s);
    }
  };
  if(!ready) return;
  const list=root.querySelector(".mn-list"),search=root.querySelector("input[type=search]"),filter=root.querySelector(".mn-tools select"),statusLine=root.querySelector(".mn-ledger p");
  const items=s.items,rules=s.rules,active=()=>current(s)&&list.isConnected,table=()=>app.sb.from("bank_category_rules"),owner={user_id:s.user,plan_id:s.plan};
  const group=(select,title,entries)=>{
    const g=document.createElement("optgroup");g.label=title;
    for(const [k,n] of entries)g.append(new Option(n,k));
    if(g.children.length)select.append(g);
  };
  const options=[...new Set([...common,...items.map(t=>t.category),"Uncategorised"])].sort();
  let busy=false;
  for(const [v,n] of [["","All activity"],["review","Needs review"],["debits","Money out"],["credits","Money in"],["rules","My corrections"],["outside","Unmatched spending"]])filter.add(new Option(n,v));
  group(filter,"Expense lines",plans.map(p=>[p.key,p.name]));
  group(filter,"Categories",options.map(n=>["c:"+n,n]));
  filter.value=s.category||s.kind;search.value=s.search;
  function render(message=""){
    if(message){paint(s);const msg=root.querySelector(".mn-msg");if(msg)msg.textContent=message;return;}
    const results=home?r.rows.slice(0,4):r.rows.filter(t=>{
      const debit=t.amount<0 && t.key!=="c:Transfer";
      const matches=!filter.value || filter.value===t.key || ({review:debit&&t.key==="c:Uncategorised",debits:debit,credits:t.amount>0&&t.key!=="c:Transfer",rules:rules.has(t.single)||rules.has(t.repeat),outside:debit&&t.key.startsWith("c:")})[filter.value];
      return matches && (t.label+" "+t.account).toLowerCase().includes(search.value.trim().toLowerCase());
    });
    statusLine.textContent=home?"":results.length+" results · "+cash(results.reduce((n,t)=>t.amount<0&&t.key!=="c:Transfer"?n-t.amount:n,0))+" out";
    let last="";
    list.innerHTML=results.slice(0,s.limit).map((t,i)=>{
      const key=day(t.date), heading=!home&&key!==last?`<h3>${fmt.format(new Date(t.date))}</h3>`:"";last=key;
      const label=t.key==="c:Transfer"?"Transfer":name(t.key);
      return heading+`<button type="button" class="mn-entry" data-row="${i}"><span class="mn-avatar" aria-hidden="true">${esc(t.label.trim().slice(0,1).toUpperCase())}</span>
        <span><b>${esc(t.label)}</b><small>${esc(label)} · ${home?fmt.format(new Date(t.date)):esc(t.account)}${t.source==="Akahu"?"":" · "+esc(t.source)}</small></span>
        <b class="${t.amount>0&&t.key!=="c:Transfer"?"mn-in":""}">${cash(t.amount)}</b></button>`;
    }).join("")||"<p>No transactions match this view.</p>";
    if(results.length>s.limit)list.insertAdjacentHTML("beforeend",action("more","Show more"));
    list.onclick=e=>{
      if(busy)return;
      if(e.target.closest("[data-do=more]")){s.limit+=40;render();return;}
      const row=e.target.closest("[data-row]");
      if(row)edit(row,results[Number(row.dataset.row)]);
    };
  }
  function edit(row, t) {
    list.querySelector(".bk-edit")?.remove();
    const editor = document.createElement("div");
    editor.className = "bk-edit";
    const canRepeat = !rules.has(t.single) && t.repeat && t.category !== "Transfer";
    const affected = items.filter(x => x.repeat === t.repeat && x.category !== "Transfer" && (x.single === t.single || !rules.has(x.single))).length;
    editor.innerHTML = `<select aria-label="Assign category"></select>
      ${canRepeat ? '<label><input type="checkbox" checked> Remember for this merchant or exact description (' + affected + ' now and future matches)</label>' : ""}
      <div class="bk-line"><button type="button" class="btn small" data-save>Save</button><button type="button" class="btn small ghost" data-cancel>Cancel</button></div>
      ${rules.has(t.single) ? '<button type="button" class="btn small ghost" data-reset>Reset this transaction</button>' : ""}
      ${rules.has(t.repeat) ? '<button type="button" class="btn small ghost" data-forget>Forget matching rule</button>' : ""}
      <small role="status"></small>`;
    row.after(editor);
    const select = editor.querySelector("select");
    if (t.amount < 0) group(select, "Planned expenses", plans.map(p => [p.key,p.name]));
    group(select, "Categories", options.map(c => ["c:" + c,c]));
    select.value = t.key;
    select.focus({ preventScroll: true });
    editor.scrollIntoView({ block: "nearest" });
    editor.querySelector("[data-cancel]").onclick = () => editor.remove();
    async function save(key, value) {
      if (!active() || busy) return;
      s.busy = busy = search.disabled = filter.disabled = true;
      editor.inert = true;
      const note = editor.querySelector("small");
      note.textContent = "Saving…";
      const record = { ...owner, match_key: key };
      try {
        const result = value ? await table().upsert({ ...record, category: value }).select("match_key").single()
          : await table().delete().match(record).select("match_key").single();
        if (result.error) throw result.error;
        if (!active()) return;
        if (value) rules.set(key, value); else rules.delete(key);
        s.busy = false;
        render(value ? "Saved. " : "Reset. ");
      } catch {
        note.textContent = "Couldn’t save. Please try again.";
      } finally {
        s.busy = busy = search.disabled = filter.disabled = false;
        editor.inert = false;
      }
    }
    editor.querySelector("[data-save]").onclick = () => save(editor.querySelector("input")?.checked ? t.repeat : t.single, select.value);
    const reset = editor.querySelector("[data-reset]"), forget = editor.querySelector("[data-forget]");
    if (reset) reset.onclick = () => save(t.single, null);
    if (forget) forget.onclick = () => save(t.repeat, null);
  }

  filter.onchange=()=>{s.category=filter.value.includes(":")?filter.value:"";s.kind=s.category?"":filter.value;s.limit=40;render();};
  search.oninput=()=>{s.search=search.value;s.limit=40;render();};
  render();
}
window.addEventListener("pagehide",clearBank);
window.addEventListener("pageshow",e=>{if(e.persisted && app.household) app.render();});
