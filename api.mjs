import {pocketLedger} from './pockets.mjs';
class InputError extends Error {}
function check(condition,message){if(!condition) throw new InputError(message)}
function string(v,max=160){check(typeof v==='string' && v.trim() && v.trim().length<=max,'Please check the text fields.');return v.trim()}
function number(v,min,max){check(v!==null && v!=='' && Number.isFinite(Number(v)) && Number(v)>=min && Number(v)<=max,'Please check the amount.');return Number(v)}
function amount(v){const n=number(v,-1e12,1e12);check(Number.isSafeInteger(n),'Enter whole rupiah.');return n}
function day(v){check(typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v,'Choose a valid date.');return v}
function cycle(date){
 const d=new Date(day(date)),y=d.getUTCFullYear(),m=d.getUTCMonth()-(d.getUTCDate()<28?1:0);
 const iso=(offset,date)=>new Date(Date.UTC(y,m+offset,date)).toISOString().slice(0,10);
 return {start:iso(0,28),end:iso(1,27),previous:iso(-1,28)};
}
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function api(req,env,user,email=''){
 try{
 const url=new URL(req.url), action=url.pathname.slice(5), db=env.DB;
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const rows=async(sql,...args)=>(await q(sql,...args).all()).results;
 const visible="(owner=? OR scope='shared')";
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 const period=cycle(url.searchParams.get('cycle')||today);
 const current=cycle(today).start;
 const isCurrent=period.start===current;
 const asOf=period.end<today?period.end:today;
 // Retain the historical carry-forward behavior through the rollout cycle.
 const limitSQL="COALESCE((SELECT amount FROM limits_by_cycle WHERE budget_id=b.id AND (start=? OR (?<='2026-11-28' AND start<=?)) ORDER BY start DESC LIMIT 1),0)";
 const limitsFor=(start)=>rows("SELECT b.id,b.name,b.scope,"+limitSQL+" limit_idr FROM budgets b WHERE (owner=? OR scope='shared') ORDER BY name",start,start,start,user);
 const personalId='daily-'+user;
 if(req.method==='GET' && action==='state'){
 await q("INSERT OR IGNORE INTO budgets VALUES(?,?,?,'personal')",personalId,user,'Daily Expense').run();
 // Keep existing default IDs stable when the display order changes.
 const defaults={0:'Rent',1:'Utilities',3:'Groceries',4:'Transport',5:'Others',6:'Self-care / Fashion',7:'Car Expense',8:'Laundry',9:'Hangout',10:'Wants',11:'Gifts'};
 await q("INSERT OR IGNORE INTO budgets(id,owner,name,scope) SELECT 'default-'||?||'-'||j.key,?,j.value,'personal' FROM json_each(?) j WHERE NOT EXISTS (SELECT 1 FROM budgets WHERE owner=? AND scope='personal' AND lower(trim(name))=lower(j.value))",user,user,JSON.stringify(defaults),user).run();
 const [budgets,previousBudgets,allExpenses,assets,suggestions,incomes]=await Promise.all([
 rows(pocketLedger+"SELECT * FROM selected ORDER BY name",period.start,asOf,user), limitsFor(period.previous),
 rows("SELECT e.id,e.budget_id,e.amount,e.category,e.note,e.day,e.owner=? AS mine FROM expenses e LEFT JOIN budgets b ON b.id=e.budget_id WHERE (b.owner=? OR b.scope='shared' OR (e.budget_id IS NULL AND e.owner=?)) AND day BETWEEN ? AND ? ORDER BY day DESC,e.rowid DESC",user,user,user,period.previous,period.end),
 rows("SELECT id,name,platform,kind,classification,currency,quantity,price,fx,day,dep_end,residual FROM assets WHERE owner=? AND day<=? ORDER BY day DESC,rowid DESC",user,asOf),
 isCurrent?rows("SELECT id,note,amount,day FROM suggestions WHERE owner=? AND status='pending' ORDER BY day DESC",user):[],
 rows("SELECT id,name,amount,scope,income_type FROM income_entries WHERE start=? AND "+visible+" ORDER BY rowid",period.start,user)]);
 const order=['Wants','Hangout','Groceries','Gifts','Car Expense','Self-care / Fashion','Rent','Transport','Utilities','Others','Laundry','Daily Expense'].map(name=>name.toLowerCase());
 const rank=name=>{const position=order.indexOf(name.toLowerCase());return position<0?order.length:position};
 budgets.sort((a,b)=>rank(a.name)-rank(b.name)||a.name.localeCompare(b.name));
 return response({me:{name:email?.split('@')[0]||'Member'},budgets,expenses:allExpenses.filter(e=>e.day>=period.start),previousExpenses:allExpenses.filter(e=>e.day<period.start),assets,suggestions,previousBudgets,incomes,cycle:{...period,today,asOf,current,isCurrent}});
 }
 if(req.method!=='POST')return response({error:'Unknown route'},404);
 check(req.headers.get('content-type')?.includes('application/json'),'Expected JSON.');
 const origin=req.headers.get('origin');check(!origin||origin===url.origin,'Invalid origin.');
 const x=await req.json(), id=string(x.id||x.request_id||crypto.randomUUID(),256);
 const budget=async(id)=>{const row=await q("SELECT * FROM budgets WHERE id=? AND "+visible,string(id,256),user).first();check(row,'Choose an available budget.');return row};
 if(['approve','dismiss','suggestion','quick-add'].includes(action))check(isCurrent,'Suggestions are only available in the current month.');
 if(action==='income'){
 const scope=string(x.scope);check(['personal','shared'].includes(scope),'Choose personal or shared income.');
 const n=amount(x.amount);check(n>0,'Income must be positive.');
 const type=x.income_type??null;
 check(type===null||['Salary','Bonus / THR','Others'].includes(type),'Choose an income type.');
 const notes=type?String(x.notes??'').trim():string(x.name);
 check(notes.length<=500,'Keep notes under 501 characters.');
 await q("INSERT OR IGNORE INTO income_entries(id,owner,scope,start,name,amount,income_type) VALUES(?,?,?,?,?,?,?)",id,user,scope,period.start,notes,n,type).run();
 }else if(action==='allocate'){
 const scope=string(x.scope);check(['personal','shared'].includes(scope),'Choose an allocation type.');
 if(x.copy)check(period.start>=current,'Copy is available for current and future months.');
 const budgets=(await limitsFor(period.start)).filter(b=>b.scope===scope);
 const entries=x.allocations;
 check(Array.isArray(entries)&&entries.length===budgets.length&&entries.length>0,'Refresh and review your budget list.');
 const values=new Map(entries.map(e=>[string(e.id,256),amount(e.amount)]));
 check(budgets.every(b=>values.has(b.id)&&values.get(b.id)>=0),'Review the allocation amounts.');
 const total=[...values.values()].reduce((a,b)=>a+b,0);
 const incomeSQL="SELECT COALESCE(SUM(amount),0) FROM income_entries WHERE scope=? AND start=? AND (owner=? OR scope='shared')";
 const income=(await q("SELECT ("+incomeSQL+") total",scope,period.start,user).first()).total;
 check(income===total || (x.copy && income===0),'Allocate exactly the income recorded for this month.');
 // The single statement rechecks the income total when the write takes place.
 const result=await q("INSERT INTO limits_by_cycle(budget_id,start,amount) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.amount') FROM json_each(?) WHERE ("+incomeSQL+")=? ON CONFLICT(budget_id,start) DO UPDATE SET amount=excluded.amount",period.start,JSON.stringify(budgets.map(b=>({id:b.id,amount:values.get(b.id)}))),scope,period.start,user,income).run();
 check(result.meta.changes===budgets.length,'Income changed. Refresh and review the plan.');
 }else if(action==='match-pocket'){
 const pocket=await budget(x.budget_id);
 check(period.start<=today,'Choose a month that has started.');
 const actual=amount(x.amount), expected=x.expected;
 check(Number.isSafeInteger(expected),'Refresh the pocket balance before matching.');
 check(actual>=0,'Enter a nonnegative bank pocket balance.');
 const date=day(x.day);
 check(date===asOf,'Refresh the pocket balance before matching.');
 await q(pocketLedger+"INSERT OR IGNORE INTO pocket_adjustments(id,budget_id,day,actual,delta,owner) SELECT ?,id,?,?,?-bank_balance,? FROM selected WHERE id=? AND bank_balance=?",
   period.start,date,user,id,date,actual,actual,user,pocket.id,expected).run();
 const saved=await q('SELECT actual FROM pocket_adjustments WHERE id=? AND owner=? AND budget_id=? AND day=?',id,user,pocket.id,date).first();
 check(saved?.actual===actual,'The balance changed. Close this form, refresh and review the new balance.');
 }else if(action==='budget'){
 const scope=x.scope||'personal';check(['personal','shared'].includes(scope),'Choose a budget type.');
 const name=string(x.name),limit=amount(x.limit_idr);check(limit>=0,'Budget must be positive or zero.');
 if(x.id){const old=await budget(id);check(old.scope===scope,'Budget sharing cannot be changed.')}
 const start=cycle(x.start||x.cycle_start||period.start).start;
 const hasIncome=await q("SELECT 1 FROM income_entries WHERE start=? AND scope=? AND "+visible+" LIMIT 1",start,scope,user).first();
 if(hasIncome){
  const old=(await limitsFor(start)).find(b=>b.id===id);
  check(limit===(old?.limit_idr||0),'Use Allocate income to change funded limits together. Create new budgets with a zero limit first.');
 }
 const changes=[q("INSERT INTO budgets VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name WHERE budgets.owner=? OR budgets.scope='shared'",id,user,name,scope,user),
 q("INSERT INTO limits_by_cycle SELECT id,?,? FROM budgets WHERE id=? AND "+visible+" ON CONFLICT(budget_id,start) DO UPDATE SET amount=excluded.amount",start,limit,id,user)];
 if(x.rollover!==undefined){
  check(['reset','rollover'].includes(x.rollover),'Choose a month-end rule.');
  const roll=Number(x.rollover==='rollover');
  changes.push(q("INSERT INTO pocket_rules(budget_id,start,rollover) SELECT id,?,? FROM budgets WHERE id=? AND "+visible+" AND COALESCE((SELECT rollover FROM pocket_rules WHERE budget_id=budgets.id AND start<=? ORDER BY start DESC LIMIT 1),0)<>? ON CONFLICT(budget_id,start) DO UPDATE SET rollover=excluded.rollover",start,roll,id,user,start,roll));
 }
 await db.batch(changes);
 }else if(action==='expense'){
 if(x.budget_id!==null)await budget(x.budget_id);
 const n=amount(x.amount);check(n!==0,'Enter a nonzero amount.');
 const result=await q("INSERT INTO expenses VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET budget_id=excluded.budget_id,amount=excluded.amount,category=excluded.category,note=excluded.note,day=excluded.day WHERE expenses.owner=excluded.owner",id,user,x.budget_id,n,string(x.category||'Uncategorized'),String(x.note||'').slice(0,500),day(x.day)).run();check(result.meta.changes,'Expense unavailable.');
 }else if(action==='delete-expense'){await q('DELETE FROM expenses WHERE id=? AND owner=?',id,user).run()
 }else if(action==='asset'||action==='asset-snapshot'){
 const bulk=action==='asset-snapshot';
 const entries=bulk?x.holdings:[x];
 check(Array.isArray(entries)&&entries.length>0&&entries.length<=100,'Choose 1–100 holdings.');
 const recorded=day(x.day);
 check(recorded<=today,'Choose today or an earlier snapshot date.');
 const seen=new Set();
 const queries=entries.map(item=>{
  const name=string(item.name), platform=string(item.platform), key=JSON.stringify([name,platform]);
  check(!seen.has(key),'A holding appears twice in this snapshot.');seen.add(key);
  const c=string(item.classification).toLowerCase();
  check((bulk?['current']:['current','non-current']).includes(c),'Choose the right asset classification.');
  const currency=string(item.currency,3).toUpperCase();check(/^[A-Z]{3}$/.test(currency),'Choose a currency.');
  const quantity=number(item.quantity,0,1e16),price=number(item.price,0,1e16),fx=currency==='IDR'?1:number(item.fx,0.000000001,1e10);
  const end=item.dep_end?day(item.dep_end):null;
  const residual=end?number(item.residual??0,0,quantity*price*fx):0;
  check(!end||end>recorded,'Depreciation must end after the snapshot date.');
  return q('INSERT INTO assets(id,owner,name,platform,kind,classification,currency,quantity,price,fx,day,dep_end,residual) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,name,platform,day) DO UPDATE SET kind=excluded.kind,classification=excluded.classification,currency=excluded.currency,quantity=excluded.quantity,price=excluded.price,fx=excluded.fx,dep_end=excluded.dep_end,residual=excluded.residual',bulk?crypto.randomUUID():id,user,name,platform,string(item.kind),c,currency,quantity,price,fx,recorded,end,residual);
 });
 await db.batch(queries);
 }else if(action==='suggestion'||action==='quick-add'){
 const quick=action==='quick-add';
 const n=amount(x.amount);check(quick?n>0:n!==0,quick?'Enter the amount spent.':'Enter a nonzero amount.');
 const note=quick&&(x.note==null||x.note==='')?'':string(x.note,500);
 await q('INSERT OR IGNORE INTO suggestions(id,owner,note,amount,day) VALUES(?,?,?,?,?)',id,user,note,n,quick?today:day(x.day)).run()
 }else if(action==='approve'){
 const reviewedAmount=x.amount==null?null:amount(x.amount);check(reviewedAmount!==0,'Enter the actual amount charged to the pocket.');
 if(x.budget_id!==null)await budget(x.budget_id);
 await db.batch([q("INSERT OR IGNORE INTO expenses SELECT 'draft-'||id,owner,?,COALESCE(?,amount),?,COALESCE(?,note),COALESCE(?,day) FROM suggestions WHERE id=? AND owner=? AND status='pending'",x.budget_id,reviewedAmount,string(x.category||'Other'),x.note==null?null:string(x.note,500),x.day==null?null:day(x.day),id,user),q("UPDATE suggestions SET status='approved' WHERE id=? AND owner=? AND status='pending'",id,user)]);
 }else if(action==='dismiss'){await q("UPDATE suggestions SET status='dismissed' WHERE id=? AND owner=? AND status='pending'",id,user).run()}
 else return response({error:'Unknown route'},404);
 return response({ok:true,id});
 }catch(e){if(e instanceof InputError||e instanceof SyntaxError)return response({error:e.message},400);console.error('Finance request failed',e.name);return response({error:'Unable to access stored data. Please try again.'},500)}
}
