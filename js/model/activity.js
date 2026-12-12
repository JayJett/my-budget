// All values are integer NZ cents. Calendar grouping follows New Zealand dates.
const nz = new Intl.DateTimeFormat("en-CA",{timeZone:"Pacific/Auckland",year:"numeric",month:"2-digit",day:"2-digit"});
export function day(iso) {
  const p = Object.fromEntries(nz.formatToParts(new Date(iso)).map(x => [x.type,x.value]));
  return p.year+"-"+p.month+"-"+p.day;
}
export function report(rows,plans,days,account,now=Date.now()) {
  const start = now - days*86400000;
  const group = Array.isArray(account) ? new Set(account) : null;
  const selected = rows.filter(t => (group ? group.has(t.accountId) : !account || t.accountId === account) && Date.parse(t.date)>=start && Date.parse(t.date)<=now);
  const sums = new Map(), lines = plans.map(p=>({...p,target:Math.round(p.annual*100*days/365),actual:0}));
  const trend = Array(7).fill(0);
  let income=0,out=0,review=0,unmatched=0;
  for(const t of selected){
    if(t.key==="c:Transfer") continue;
    if(t.amount>=0){ income+=t.amount; continue; }
    out-=t.amount;
    if(t.key==="c:Uncategorised") review++;
    const p=lines.find(x=>x.key===t.key);
    if(p) p.actual-=t.amount; else unmatched-=t.amount;
    sums.set(t.key,(sums.get(t.key)||0)-t.amount);
    const bin=Math.min(6,Math.floor(7*(Date.parse(t.date)-start)/(days*86400000)));
    trend[bin]-=t.amount;
  }
  return {rows:selected,lines,trend,income,out,review,unmatched,target:lines.reduce((s,p)=>s+p.target,0),top:[...sums].sort((a,b)=>b[1]-a[1])};
}

function parseCSV(text) {
  let row=[], cell="", quoted=false;
  const records=[];
  for(let i=0;i<=text.length;i++){
    const c=text[i]??"\n";
    if(c==='"'){
      if(quoted && text[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    } else if(!quoted && (c===","||c==="\n")){
      row.push(cell.trim()); cell="";
      if(c==="\n"){ if(row.some(Boolean)) records.push(row); row=[]; }
    } else if(c!=="\r") cell+=c;
  }
  if(quoted) throw Error("Check the quotation marks in your CSV.");
  return records;
}
export function statement(text,now=Date.now()){
  const records=parseCSV(text.replace(/^\uFEFF/,""));
  const index=records.findIndex(row=>row.some(h=>/^(transaction )?date$/i.test(h))&&row.some(h=>/^(amount|debit|withdrawals?|transaction amount)$/i.test(h)));
  if(index<0) throw Error("Use a CSV with Date, Description and Amount columns, or separate Debit and Credit columns.");
  const headers=records[index].map(h=>h.toLowerCase());
  const col=(...names)=>headers.findIndex(h=>names.includes(h));
  const d=col("date","transaction date"),amt=col("amount","transaction amount"),debit=col("debit","withdrawal","withdrawals"),credit=col("credit","deposit","deposits");
  const label=col("description","payee","merchant","details","particulars","transaction description","narrative");
  if(label<0 || (amt<0 && credit<0)) throw Error("Include Description or Payee and a signed Amount, or Debit and Credit.");
  const cents=v=>{
    if(!v) return 0;
    const raw=v.replace(/[$,\s]/g,"").replace(/^\((.*)\)$/,"-$1");
    if(!/^[+-]?\d+(\.\d{1,2})?$/.test(raw)) return NaN;
    return Math.round(Number(raw)*100);
  };
  const seen=new Map(), rows=[];
  for(const [i,r] of records.slice(index+1).entries()){
    const bits=(r[d]||"").split(/[\/.-]/);
    if(bits[0]?.length!==4) bits.reverse();
    const [year,m,dt]=bits.map(Number);
    const when=new Date(Date.UTC(year,m-1,dt,0));
    const amount=amt>=0?cents(r[amt]):Math.abs(cents(r[credit]))-Math.abs(cents(r[debit]));
    if(!r[d] || bits.length!==3 || year<1900 || when.getUTCFullYear()!==year || when.getUTCMonth()!==m-1 || when.getUTCDate()!==dt ||
      !Number.isSafeInteger(amount) || (amt>=0?!r[amt]:(!r[credit]&&!r[debit])) || !r[label])
      throw Error("Check the date, description and amount on record "+(index+i+2)+".");
    if(day(when)>day(now)) continue;
    const date=new Date(Math.min(+when,now)).toISOString();
    const key=JSON.stringify([r[d],r[label],amount]);
    const copy=seen.get(key)||0;seen.set(key,copy+1);
    rows.push({transactionId:"csv:"+key+":"+copy,date,amount,label:r[label],account:"Statement",accountId:"csv",category:"Uncategorised"});
  }
  if(!rows.length || rows.length>5000) throw Error("Choose a statement with 1 to 5,000 transactions.");
  return rows.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
}