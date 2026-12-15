import {pocketLedger} from './pockets.mjs';
import {monthlyReport, spendingCategories} from './monthly-report.mjs';
import {assetTrendChange, lastCompletedClose, monthlyAssetSummary, reviewPeriods, spendingReview, spendingTypes} from './finance-review.mjs';
class InputError extends Error {}
function check(condition,message){if(!condition) throw new InputError(message)}
function string(v,max=160){check(typeof v==='string' && v.trim() && v.trim().length<=max,'Please check the text fields.');return v.trim()}
function allocationNote(value){
 check(typeof value==='string'&&value.trim().length<=500,'Keep allocation notes under 501 characters.');
 return value.trim();
}
function number(v,min,max){check(v!==null && v!=='' && Number.isFinite(Number(v)) && Number(v)>=min && Number(v)<=max,'Please check the amount.');return Number(v)}
function amount(v){const n=number(v,-1e12,1e12);check(Number.isSafeInteger(n),'Enter whole rupiah.');return n}
function day(v){check(typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v,'Choose a valid date.');return v}
function cycle(date){
 const d=new Date(day(date)),y=d.getUTCFullYear(),m=d.getUTCMonth()-(d.getUTCDate()<28?1:0);
 const iso=(offset,date)=>new Date(Date.UTC(y,m+offset,date)).toISOString().slice(0,10);
 return {start:iso(0,28),end:iso(1,27),previous:iso(-1,28)};
}
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const excelResponse=(value,mime,filename)=>new Response(value,{headers:{
 'Content-Type':mime,'Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'private, no-store'
}});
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
 const ownContributionSQL="COALESCE((SELECT amount FROM shared_contributions WHERE budget_id=b.id AND start=? AND owner=?),0)";
 const personalIncomeSQL="SELECT COALESCE(SUM(amount),0) FROM income_entries WHERE scope='personal' AND start=? AND owner=?";
 const personalId='daily-'+user;
 if(req.method==='GET' && action==='spending-review'){
  const mode=url.searchParams.get('window')||'ytd', scope=url.searchParams.get('scope')||'mine';
  check(['ytd','ttm'].includes(mode)&&['mine','shared'].includes(scope),'Choose a review window and scope.');
  const periods=reviewPeriods(mode,period,today);
  const expenses=await rows(`SELECT e.id,e.owner,e.amount,e.category,e.day,e.note,e.spending_type FROM expenses e
    LEFT JOIN budgets b ON b.id=e.budget_id
    WHERE ${scope==='shared'?"b.scope='shared'":"e.owner=? AND (b.owner=? OR b.scope='shared' OR e.budget_id IS NULL)"}
    AND e.day BETWEEN ? AND ? ORDER BY e.day,e.rowid`,
    ...(scope==='shared'?[]:[user,user]),periods.prior[0].start,periods.current.at(-1).end);
  const review=spendingReview(periods,expenses,user);
  if(url.searchParams.get('format')==='xlsx'){
   const {spreadsheetMime,writeSpendingReviewWorkbook}=await import('./monthly-workbook.mjs');
   const month=periods.current.at(-1).end.slice(0,7);
   return excelResponse(await writeSpendingReviewWorkbook(review,mode,scope),spreadsheetMime,'cornucopia-'+mode+'-'+scope+'-'+month+'.xlsx');
  }
  return response(review);
 }
 if(action==='monthly-report' && ['GET','POST'].includes(req.method)){
  let overrides=new Map();
  if(req.method==='POST'){
   check(req.headers.get('content-type')?.includes('application/json'),'Expected JSON.');
   const origin=req.headers.get('origin');check(!origin||origin===url.origin,'Invalid origin.');
   const {categories}=await req.json().catch(()=>null)||{};
   check(Array.isArray(categories)&&categories.every(pair=>Array.isArray(pair)&&pair.length===2&&
     typeof pair[0]==='string'&&(pair[1]===''||spendingCategories.includes(pair[1]))),'Review the report categories.');
   overrides=new Map(categories);
  }
  const [incomes,pockets,expenses]=await Promise.all([
   rows("SELECT name,income_type,amount FROM income_entries WHERE start=? AND owner=? ORDER BY rowid",period.start,user),
   rows(`SELECT b.id,b.name,b.type,COALESCE(CASE WHEN b.scope='shared' THEN c.amount ELSE l.amount END,0) allocation,
    COALESCE(n.note,'') note FROM budgets b
    LEFT JOIN limits_by_cycle l ON l.budget_id=b.id AND l.start=?
    LEFT JOIN shared_contributions c ON c.budget_id=b.id AND c.start=? AND c.owner=?
    LEFT JOIN allocation_notes n ON n.budget_id=b.id AND n.start=? AND n.owner=?
    WHERE b.owner=? OR b.scope='shared'`,period.start,period.start,user,period.start,user,user),
   rows(`SELECT e.id,e.budget_id,e.amount,e.category,e.note,e.day FROM expenses e
    LEFT JOIN budgets b ON b.id=e.budget_id WHERE e.owner=? AND (b.owner=? OR b.scope='shared' OR e.budget_id IS NULL)
    AND e.day BETWEEN ? AND ? ORDER BY e.day,e.rowid`,user,user,period.start,asOf)
  ]);
  const expenseIds=new Set(expenses.map(expense=>expense.id));
  check([...overrides.keys()].every(id=>expenseIds.has(id)),'One of the selected expenses changed. Reopen the report and review it again.');
  const report=monthlyReport({period,asOf,incomes,pockets,expenses,overrides});
  if(req.method==='GET')return response({report,categories:spendingCategories});
  const {writeMonthlyWorkbook,spreadsheetMime}=await import('./monthly-workbook.mjs');
  return excelResponse(await writeMonthlyWorkbook(report),spreadsheetMime,'cornucopia-'+period.end.slice(0,7)+'.xlsx');
 }
 if(req.method==='GET' && action==='state'){
 await q("INSERT OR IGNORE INTO budgets(id,owner,name,scope,type) VALUES(?,?,?,'personal','needs')",personalId,user,'Daily Expense').run();
 // Keep existing default IDs stable when the display order changes.
 const defaults={4:'Transport',5:'Others',9:'Hangout',10:'Wants'};
 await q("INSERT OR IGNORE INTO budgets(id,owner,name,scope,type) SELECT 'default-'||?||'-'||j.key,?,j.value,'personal',CASE j.value WHEN 'Transport' THEN 'needs' WHEN 'Wants' THEN 'wants' WHEN 'Hangout' THEN 'wants' ELSE 'unassigned' END FROM json_each(?) j WHERE NOT EXISTS (SELECT 1 FROM budgets WHERE owner=? AND scope='personal' AND lower(trim(name))=lower(j.value))",user,user,JSON.stringify(defaults),user).run();
 const [budgets,previousBudgets,allExpenses,assets,suggestions,incomes,contributions,orderRows,notes]=await Promise.all([
 rows(pocketLedger+"SELECT * FROM selected ORDER BY name",period.start,asOf,user), limitsFor(period.previous),
 rows("SELECT e.id,e.budget_id,e.amount,e.category,e.note,e.day,e.spending_type,e.owner=? AS mine FROM expenses e LEFT JOIN budgets b ON b.id=e.budget_id WHERE (b.owner=? OR b.scope='shared' OR (e.budget_id IS NULL AND e.owner=?)) AND day BETWEEN ? AND ? ORDER BY day DESC,e.rowid DESC",user,user,user,period.previous,period.end),
 rows("SELECT id,name,platform,kind,classification,currency,quantity,price,fx,day,dep_end,residual,acquired_day FROM assets WHERE owner=? AND day<=? ORDER BY day DESC,rowid DESC",user,asOf),
 isCurrent?rows("SELECT id,note,amount,day FROM suggestions WHERE owner=? AND status='pending' ORDER BY day DESC",user):[],
 rows("SELECT id,name,amount,scope,income_type,owner=? AS mine FROM income_entries WHERE start=? AND "+visible+" ORDER BY rowid",user,period.start,user),
 rows("SELECT b.id,"+limitSQL+" AS base,"+ownContributionSQL+" AS current,"+ownContributionSQL+" AS previous FROM budgets b WHERE scope='shared'",period.start,period.start,period.start,period.start,user,period.previous,user),
 rows("SELECT scope,pockets FROM budget_order WHERE owner=?",user),
 rows("SELECT budget_id,note FROM allocation_notes WHERE owner=? AND start=?",user,period.start)]);
 const order=['Daily Expense','Wants','Hangout','Groceries','Gifts','Car Expense','Self-care / Fashion','Rent','Transport','Utilities','Others','Laundry'].map(name=>name.toLowerCase());
 const rank=name=>{const position=order.indexOf(name.toLowerCase());return position<0?order.length:position};
 budgets.sort((a,b)=>rank(a.name)-rank(b.name)||a.name.localeCompare(b.name));
 for(const {scope,pockets} of orderRows){
  const positions=new Map(JSON.parse(pockets).map((id,index)=>[id,index]));
  const ordered=budgets.filter(b=>b.scope===scope).sort((a,b)=>(positions.get(a.id)??Infinity)-(positions.get(b.id)??Infinity));
  let index=0;
  for(let i=0;i<budgets.length;i++)if(budgets[i].scope===scope)budgets[i]=ordered[index++];
 }
 const contributionsById=new Map(contributions.map(c=>[c.id,c]));
 const notesById=new Map(notes.map(n=>[n.budget_id,n.note]));
 for(const b of budgets){
  const contribution=contributionsById.get(b.id);
  b.my_allocation=contribution?.current??b.limit_idr;
  b.base_limit=contribution?.base??b.limit_idr;
  b.allocation_note=notesById.get(b.id)||'';
 }
 for(const b of previousBudgets)b.my_allocation=b.scope==='shared'?contributionsById.get(b.id)?.previous||0:b.limit_idr;
 const assetTrendEnd=lastCompletedClose(period,today);
 return response({me:{name:email?.split('@')[0]||'Member'},budgets,expenses:allExpenses.filter(e=>e.day>=period.start),previousExpenses:allExpenses.filter(e=>e.day<period.start),assets,suggestions,previousBudgets,incomes,
  monthlyAssets:monthlyAssetSummary(period,asOf,assets,incomes,allExpenses),assetTrendEnd,assetTrendChange:assetTrendChange(assets,assetTrendEnd),
  cycle:{...period,today,asOf,current,isCurrent}});
 }
 if(req.method!=='POST')return response({error:'Unknown route'},404);
 check(req.headers.get('content-type')?.includes('application/json'),'Expected JSON.');
 const origin=req.headers.get('origin');check(!origin||origin===url.origin,'Invalid origin.');
 const x=await req.json(), id=string(x.id||x.request_id||crypto.randomUUID(),256);
 const budget=async(id)=>{const row=await q("SELECT * FROM budgets WHERE id=? AND "+visible,string(id,256),user).first();check(row,'Choose an available budget.');return row};
 if(['approve','dismiss','suggestion','quick-add'].includes(action))check(isCurrent,'Suggestions are only available in the current month.');
 if(action==='income'||action==='edit-income'){
 const n=amount(x.amount);check(n>0,'Income must be positive.');
 const type=x.income_type??null;
 check(type===null||['Salary','Bonus / THR','Others'].includes(type),'Choose an income type.');
 const notes=type?String(x.notes??'').trim():string(x.name);
 check(notes.length<=500,'Keep notes under 501 characters.');
 if(action==='edit-income'){
  const updated=await q("UPDATE income_entries SET name=?,amount=?,income_type=? WHERE id=? AND owner=? AND start=?",notes,n,type,id,user,period.start).run();
  check(updated.meta.changes,'Choose your own income entry from this cycle.');
 }else{
  check(x.scope===undefined||x.scope==='personal','Record new income under Personal.');
  await q("INSERT OR IGNORE INTO income_entries(id,owner,scope,start,name,amount,income_type) VALUES(?,?,'personal',?,?,?,?)",id,user,period.start,notes,n,type).run();
 }
 }else if(action==='allocation-note'){
 const pocket=await budget(x.budget_id);
 const note=allocationNote(x.note);
 await q("INSERT INTO allocation_notes(owner,start,budget_id,note) VALUES(?,?,?,?) ON CONFLICT(owner,start,budget_id) DO UPDATE SET note=excluded.note",user,period.start,pocket.id,note).run();
 }else if(action==='allocate'){
 if(x.copy)check(period.start>=current,'Copy is available for current and future months.');
 const budgets=await limitsFor(period.start);
 const entries=x.allocations;
 check(Array.isArray(entries)&&entries.length===budgets.length&&entries.length>0,'Refresh and review your budget list.');
 const values=new Map(entries.map(e=>[string(e.id,256),amount(e.amount)]));
 check(budgets.every(b=>values.has(b.id)&&values.get(b.id)>=0),'Review the allocation amounts.');
 const notes=entries.filter(entry=>entry.note!==undefined).map(entry=>({id:entry.id,note:allocationNote(entry.note)}));
 const total=[...values.values()].reduce((a,b)=>a+b,0);
 const income=(await q("SELECT ("+personalIncomeSQL+") total",period.start,user).first()).total;
 check(income===total,'Allocate exactly your personal income for this month.');
 const personal=budgets.filter(b=>b.scope==='personal');
 const shared=budgets.filter(b=>b.scope==='shared');
 const amounts=list=>JSON.stringify(list.map(b=>({id:b.id,amount:values.get(b.id)})));
 const records="SELECT json_extract(value,'$.id'),?,json_extract(value,'$.amount') FROM json_each(?) WHERE ("+personalIncomeSQL+")=?";
 const changes=await db.batch([
  q("INSERT INTO limits_by_cycle(budget_id,start,amount) "+records+" ON CONFLICT(budget_id,start) DO UPDATE SET amount=excluded.amount",period.start,amounts(personal),period.start,user,income),
  q("INSERT INTO shared_contributions(budget_id,start,amount,owner) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.amount'),? FROM json_each(?) WHERE ("+personalIncomeSQL+")=? ON CONFLICT(budget_id,start,owner) DO UPDATE SET amount=excluded.amount",period.start,user,amounts(shared),period.start,user,income),
  q("INSERT INTO allocation_notes(owner,start,budget_id,note) SELECT ?,?,json_extract(value,'$.id'),json_extract(value,'$.note') FROM json_each(?) WHERE ("+personalIncomeSQL+")=? ON CONFLICT(owner,start,budget_id) DO UPDATE SET note=excluded.note",user,period.start,JSON.stringify(notes),period.start,user,income)
 ]);
 check(changes.every((change,index)=>(change.meta?.changes??change.rowsAffected)===[personal.length,shared.length,notes.length][index]),'Income changed. Refresh and review the plan.');
 }else if(action==='budget-order'){
 const scope=string(x.scope);
 check(['personal','shared'].includes(scope),'Choose a pocket group.');
 const budgets=(await limitsFor(period.start)).filter(b=>b.scope===scope);
 const ids=Array.isArray(x.pockets)?new Set(x.pockets):new Set();
 check(ids.size===budgets.length&&ids.size===x.pockets?.length&&budgets.every(b=>ids.has(b.id)),'Refresh and review your pocket list.');
 await q("INSERT INTO budget_order(owner,scope,pockets) VALUES(?,?,?) ON CONFLICT(owner,scope) DO UPDATE SET pockets=excluded.pockets",user,scope,JSON.stringify([...ids])).run();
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
 const pocketType=x.type??null;
 check(pocketType===null||['needs','wants','savings','unassigned'].includes(pocketType),'Choose an allocation type.');
 const name=string(x.name),limit=amount(x.limit_idr);check(limit>=0,'Budget must be positive or zero.');
 if(x.id){const old=await budget(id);check(old.scope===scope,'Budget sharing cannot be changed.')}
 const start=cycle(x.start||x.cycle_start||period.start).start;
 const hasIncome=await q("SELECT 1 FROM income_entries WHERE start=? AND scope='personal' AND owner=? LIMIT 1",start,user).first();
 if(hasIncome){
  const old=(await limitsFor(start)).find(b=>b.id===id);
  check(limit===(old?.limit_idr||0),'Use Allocate income to change funded limits together. Create new budgets with a zero limit first.');
 }
 const changes=[q("INSERT INTO budgets(id,owner,name,scope,type) VALUES(?,?,?,?,COALESCE(?,'unassigned')) ON CONFLICT(id) DO UPDATE SET name=excluded.name,type=COALESCE(?,budgets.type) WHERE budgets.owner=? OR budgets.scope='shared'",id,user,name,scope,pocketType,pocketType,user),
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
 const type=x.spending_type??null;
 check(type===null||spendingTypes.includes(type),'Choose a spending pattern.');
 const result=await q("INSERT INTO expenses(id,owner,budget_id,amount,category,note,day,spending_type) VALUES(?,?,?,?,?,?,?,COALESCE(?,'unclassified')) ON CONFLICT(id) DO UPDATE SET budget_id=excluded.budget_id,amount=excluded.amount,category=excluded.category,note=excluded.note,day=excluded.day,spending_type=COALESCE(?,expenses.spending_type) WHERE expenses.owner=excluded.owner",id,user,x.budget_id,n,string(x.category||'Uncategorized'),String(x.note||'').slice(0,500),day(x.day),type,type).run();check(result.meta.changes,'Expense unavailable.');
 }else if(action==='spending-type'){
 check(spendingTypes.includes(x.spending_type),'Choose a spending pattern.');
 const result=await q('UPDATE expenses SET spending_type=? WHERE id=? AND owner=?',x.spending_type,id,user).run();
 check(result.meta.changes,'Expense unavailable.');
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
  // Store an entered total as one balance; earlier unit-valued snapshots keep their representation.
  const usesTotal=item.total_value!==undefined;
  const quantity=usesTotal?1:number(item.quantity,0,1e16);
  const price=number(usesTotal?item.total_value:item.price,-1e16,1e16);
  const fx=currency==='IDR'?1:number(item.fx,0.000000001,1e10);
  const end=item.dep_end?day(item.dep_end):null;
  check(price>=0||c==='current','Use Current for a negative balance such as a cash payable.');
  check(price>=0||!end,'Depreciation is unavailable for negative balances.');
  const residual=end?number(item.residual??0,0,quantity*price*fx):0;
  check(!end||end>recorded,'Depreciation must end after the snapshot date.');
  const acquired=item.acquired_day?day(item.acquired_day):null;
  check(!acquired||acquired<=recorded,'The acquisition date must be on or before the valuation date.');
  return q('INSERT INTO assets(id,owner,name,platform,kind,classification,currency,quantity,price,fx,day,dep_end,residual,acquired_day) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,name,platform,day) DO UPDATE SET kind=excluded.kind,classification=excluded.classification,currency=excluded.currency,quantity=excluded.quantity,price=excluded.price,fx=excluded.fx,dep_end=excluded.dep_end,residual=excluded.residual,acquired_day=COALESCE(excluded.acquired_day,assets.acquired_day)',bulk?crypto.randomUUID():id,user,name,platform,string(item.kind),c,currency,quantity,price,fx,recorded,end,residual,acquired);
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
 const type=x.spending_type??'unclassified';
 check(spendingTypes.includes(type),'Choose a spending pattern.');
 await db.batch([q("INSERT OR IGNORE INTO expenses(id,owner,budget_id,amount,category,note,day,spending_type) SELECT 'draft-'||id,owner,?,COALESCE(?,amount),?,COALESCE(?,note),COALESCE(?,day),? FROM suggestions WHERE id=? AND owner=? AND status='pending'",x.budget_id,reviewedAmount,string(x.category||'Other'),x.note==null?null:string(x.note,500),x.day==null?null:day(x.day),type,id,user),q("UPDATE suggestions SET status='approved' WHERE id=? AND owner=? AND status='pending'",id,user)]);
 }else if(action==='dismiss'){await q("UPDATE suggestions SET status='dismissed' WHERE id=? AND owner=? AND status='pending'",id,user).run()}
 else return response({error:'Unknown route'},404);
 return response({ok:true,id});
 }catch(e){if(e instanceof InputError||e instanceof SyntaxError)return response({error:e.message},400);console.error('Finance request failed',e.name);return response({error:'Unable to access stored data. Please try again.'},500)}
}
