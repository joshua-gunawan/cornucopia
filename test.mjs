import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {strFromU8,unzipSync} from 'fflate';
import {api} from './api.mjs';
import {monthlyReport} from './monthly-report.mjs';
import {writeMonthlyWorkbook,writeSpendingReviewWorkbook} from './monthly-workbook.mjs';
import {assetTrendChange, monthlyAssetSummary, reviewPeriods, spendingReview} from './finance-review.mjs';
import {parseBankAlert} from './mail-suggestions.mjs';

test('Gmail relay reads a BCA credit card receipt when the plain-text part is a placeholder',()=>{
 const script={Utilities:{
  base64DecodeWebSafe:value=>Array.from(Buffer.from(value,'base64url')),
  newBlob:bytes=>({getDataAsString:()=>Buffer.from(bytes).toString('utf8')})
 }};
 runInNewContext(readFileSync('tools/gmail-relay/Code.gs','utf8'),script);
 const part=(mimeType,text)=>({mimeType,body:{data:Buffer.from(text).toString('base64url')}});
 const html=part('text/html','<p>Terima kasih telah bertransaksi menggunakan Kartu Kredit BCA:</p><table>'+
  '<tr><td>Merchant / ATM</td>\n<td>:</td>\n<td><span>Example &amp; Co</span></td></tr>'+
  '<tr><td>Jenis Transaksi</td><td>:</td><td>\n<p>TRANSAKSI DENGAN OTP</p></td></tr>'+
  '<tr><td>Sejumlah</td>\n<td>:</td>\n<td>Rp245.700,00</td></tr></table><p>Jaga PIN, OTP, CVV/CVC Anda.</p>');
 const alternatives={mimeType:'multipart/alternative',parts:[part('text/plain','-'),html]};
 const message={mimeType:'multipart/related',parts:[alternatives]};
 assert.equal(script.extractPlainText(message),'');
 const card=script.extractHtmlText(message);
 assert.deepEqual(parseBankAlert(card),{amount:245700,note:'Example & Co'});
 assert.equal(parseBankAlert(card.replace('Sejumlah','Limit kartu')),null);
 assert.equal(parseBankAlert('Kode OTP Anda: 123456\n'+card),null);
 assert.equal(parseBankAlert('OTP: 123456\n'+card),null);
 alternatives.parts[0]=part('text/plain','Merchant: Example Mart\nNominal: Rp50.000');
 assert.deepEqual(parseBankAlert(script.extractPlainText(message)),{amount:50000,note:'Example Mart'});
});

test('Bank alerts still handle BCA transfers, Krom QRIS, and verification messages',()=>{
 const transfer='You just made a transaction through myBCA.\nStatus: Successful\nTransfer Type: Transfer to BCA Account\n'+
  'Beneficiary Name: Example Recipient\nTransfer Amount: IDR 15,200.00';
 assert.deepEqual(parseBankAlert(transfer),{amount:15200,note:'Example Recipient'});
 assert.equal(parseBankAlert(transfer.replace('Successful','Failed')),null);
 assert.deepEqual(parseBankAlert('Krom QRIS\nMerchant: Example Cafe\nJumlah: Rp122.000'),{amount:122000,note:'Example Cafe'});
 assert.equal(parseBankAlert('OTP transaksi Rp122.000'),null);
 assert.equal(parseBankAlert('Kode verifikasi transaksi Rp122.000'),null);
});

test('spending review lines up YTD and completed budget cycles and keeps incomplete periods visible',async()=>{
 const ytd=reviewPeriods('ytd',{end:'2024-03-27'},'2024-02-29');
 assert.deepEqual(ytd.current[1],{start:'2024-02-01',end:'2024-02-29'});
 assert.deepEqual(ytd.prior[1],{start:'2023-02-01',end:'2023-02-28'});
 const ttm=reviewPeriods('ttm',{end:'2027-01-27'},'2027-01-10');
 assert.equal(ttm.current.length,12);
 assert.deepEqual(ttm.current[0],{start:'2025-12-28',end:'2026-01-27'});
 assert.deepEqual(ttm.current.at(-1),{start:'2026-11-28',end:'2026-12-27'});
 assert.equal(ttm.prior.at(-1).end,'2025-12-27');
 const row=(id,day,amount,category,spending_type)=>({id,day,amount,category,spending_type});
 const reviewed=spendingReview(ytd,[
  row('a','2023-02-28',100,'Food','regular'),row('b','2024-02-29',180,'Food','regular'),
  row('csv-c','2024-01-01',200,'Travel','one-off'),row('d','2024-01-07',-30,'Travel','one-off'),
  row('e','2024-02-05',10,'Others','unclassified'),row('f','2024-02-01',20,'Others','unclassified'),
  row('excluded','2023-03-01',999,'Food','regular')
 ]);
 assert.equal(reviewed.current.amount,380);
 assert.equal(reviewed.prior.amount,100);
 assert.equal(reviewed.prior.recorded,1);
 assert.equal(reviewed.current.imported,1);
 assert.deepEqual(reviewed.categories[0],{name:'Travel',current:170,prior:0});
 assert.equal(spendingReview(ytd,[]).comparable,false);
 const files=unzipSync(await writeSpendingReviewWorkbook(reviewed,'ytd','mine'));
 const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);
 assert.match(sheet,/Year-to-date spending review/);
 assert.match(sheet,/<c r="D6" s="\d+"><v>280<\/v>/);
 assert.match(sheet,/Includes imports/);
 assert.match(sheet,/No records/);
 assert.doesNotMatch(sheet,/one-off|unclassified|\bregular\b/i);
});

test('category waterfall ranks absolute changes and retains offsetting changes in the share of Others',()=>{
 const periods=reviewPeriods('ytd',{end:'2025-02-27'},'2025-03-01');
 const changes=[['Others',500],['Transport',-400],['Food',-100],['Gifts',50],['Rent',-50]];
 const expenses=changes.map(([category,change],index)=>({
  id:String(index),category,day:change>0?'2025-02-01':'2024-02-01',amount:Math.abs(change)
 }));
 const {current,prior,waterfall}=spendingReview(periods,expenses);
 assert.equal(current.amount-prior.amount,0);
 assert.deepEqual(waterfall.map(({name,change})=>[name,change]),[
  ['Others',500],['Transport',-400],['Food',-100],['Other categories',0]
 ]);
 assert.equal(waterfall[3].share,100/1100);
 assert.ok(Math.abs(waterfall.reduce((sum,step)=>sum+step.share,0)-1)<Number.EPSILON);
 const currentOnly=spendingReview(periods,expenses.filter(row=>row.day.startsWith('2025')));
 assert.equal(currentOnly.waterfallBasis,'current');
 assert.equal(currentOnly.waterfall.reduce((sum,row)=>sum+row.change,0),550);
 const priorOnly=spendingReview(periods,expenses.filter(row=>row.day.startsWith('2024')));
 assert.equal(priorOnly.waterfallBasis,'prior');
 assert.equal(priorOnly.waterfall.reduce((sum,row)=>sum+row.change,0),550);
 const identical=spendingReview(periods,[
  {id:'now',category:'Food',day:'2025-02-01',amount:123},
  {id:'then',category:'Food',day:'2024-02-01',amount:123}
 ]);
 assert.equal(identical.comparable,true);
 assert.equal(identical.waterfallBasis,'current');
 assert.deepEqual(identical.waterfall,[{name:'Food',change:123,share:1}]);
 assert.deepEqual(spendingReview(periods,[]).waterfall,[]);
});

test('monthly assets uses dated values and reports partial coverage without assuming a zero opening',()=>{
 const asset=(name,day,price,extra={})=>({name,day,price,quantity:1,fx:1,platform:'Fixture',classification:'current',...extra});
 const rows=[
  asset('Bank','2026-11-24',10000000),asset('Bank','2026-12-24',13000000),asset('Bank','2026-12-29',14000000),
  asset('Car','2026-11-27',1000000,{dep_end:'2026-12-27',residual:700000,classification:'non-current'}),
  asset('New position','2026-12-17',500000,{acquired_day:'2026-12-05'}),
  asset('Opening unknown','2026-12-22',900000)
 ];
 const period={start:'2026-11-28',end:'2026-12-27'};
 const result=monthlyAssetSummary(period,period.end,rows);
 assert.equal(result.delta,3200000);
 assert.equal(result.missing,1);
 assert.equal(result.carried,1);
 assert.equal(result.holdings.find(row=>row.name==='Bank').openingDay,'2026-11-24');
 assert.equal(result.holdings.find(row=>row.name==='Bank').closingDay,'2026-12-24');
 assert.equal(result.holdings.find(row=>row.name==='New position').before,0);
 assert.equal(result.holdings.find(row=>row.name==='Opening unknown').before,null);
 assert.equal(monthlyAssetSummary(period,'2026-12-12',rows).closingDate,'2026-12-12');
 assert.equal(monthlyAssetSummary(period,'2026-11-27',rows),null);
 assert.equal(assetTrendChange(rows,period.end).fullYear,false);
 assert.equal(assetTrendChange(rows,period.end).missing,2);
});

test('monthly workbook preserves actual spending, legacy funding and category overrides',async()=>{
 const period={start:'2026-11-28',end:'2026-12-27'};
 const pockets=[
  {id:'daily',name:'Daily Expense',type:'needs',allocation:2500000},
  {id:'car',name:'Car Expense',type:'needs',allocation:500000},
  {id:'hangout',name:'Hangout',type:'wants',allocation:300000},
  {id:'groceries',name:'Groceries',type:'needs',allocation:0},
  {id:'save',name:'Savings & Investment',type:'savings',allocation:1000000}
 ];
 const incomes=[{name:'Salary',income_type:'Salary',amount:5000000}];
 const expense=(id,budget_id,amount,category,note)=>({id,budget_id,amount,category,note,day:'2026-12-02'});
 const expenses=[
  expense('a','car',200000,'Transport','Petrol'),expense('b','daily',37500,'Food','Lunch'),
  expense('c',null,97900,'Food','Unbudgeted meal'),expense('d','hangout',117000,'Food','Dinner out'),
  expense('e','groceries',81000,'Food','Market'),expense('f','daily',-10000,'Food','Refund'),
  expense('g','daily',1125,'Others','=Uncategorized purchase')
 ];
 const input={period,asOf:'2026-12-16',incomes,pockets,expenses};
 const report=monthlyReport(input);
 assert.deepEqual(report.transactions.map(row=>row.category),
  ['Needs - Transport','Needs - Food','Wants - Others','Wants - Others','Needs - Groceries','Needs - Food','']);
 assert.equal(report.transactions[0].amount,0);
 assert.equal(report.transactions[0].note,'Rp200.000 from Car Expense');
 assert.deepEqual(report.preview,{income:5000000,allocations:800000,savings:1000000,spending:524525,remaining:2992475});
 const overridden=monthlyReport({...input,overrides:new Map([['d','Needs - Food']])});
 assert.equal(overridden.transactions[3].category,'Needs - Food');
 assert.equal(report.transactions[3].category,'Wants - Others');
 assert.deepEqual(overridden.preview,report.preview);
 const files=unzipSync(await writeMonthlyWorkbook(overridden));
 const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);
 assert.match(sheet,/<f>ROUND\(G8-SUM\(G11:G208\),3\)<\/f><v>2992\.475<\/v>/);
 assert.match(sheet,/<c r="I40"[^>]+t="inlineStr"><is><t[^>]*>Needs - Food<\/t>/);
 assert.match(sheet,/<c r="E43"[^>]+t="inlineStr"><is><t[^>]*>=Uncategorized purchase<\/t>/);
 assert.match(sheet,/sqref="I11:I30 I33:I34 I37:I208"/);
 assert.match(strFromU8(files['xl/charts/chart1.xml']),/<numCache>/);
});

test('monthly workbook expands sections without dropping the final transactions',async()=>{
 const income=Array.from({length:7},()=>({name:'Income',income_type:'Salary',amount:1000}));
 const pockets=Array.from({length:26},(_,i)=>({id:'p'+i,name:'Pocket '+i,type:i<23?'needs':'savings',allocation:1000}));
 const expenses=Array.from({length:180},(_,i)=>({id:'e'+i,budget_id:null,category:'Food',amount:1000,day:'2026-12-01',note:'Purchase '+i}));
 const report=monthlyReport({period:{start:'2026-11-28',end:'2026-12-27'},asOf:'2026-12-27',incomes:income,pockets,expenses});
 const files=unzipSync(await writeMonthlyWorkbook(report));
 const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);
 assert.match(sheet,/<f>ROUND\(SUM\(G3:G9\),3\)<\/f><v>7<\/v>/);
 assert.match(sheet,/<f>ROUND\(G11-SUM\(G14:G223\),3\)<\/f><v>-199<\/v>/);
 assert.match(sheet,/<c r="E223"[^>]+t="inlineStr"><is><t[^>]*>Purchase 179<\/t>/);
 assert.match(sheet,/<mergeCell ref="D13:D223"/);
});

test('two users, cycle balances, approvals and private assets',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync('drizzle/0000_household.sql','utf8'));
 sql.exec(readFileSync('drizzle/0001_income.sql','utf8'));
 sql.exec(readFileSync('drizzle/0002_asset_depreciation.sql','utf8'));
 sql.exec(readFileSync('drizzle/0003_expense_funding.sql','utf8'));
 sql.exec(readFileSync('drizzle/0004_pocket_balances.sql','utf8'));
 sql.exec(readFileSync('drizzle/0005_merge_misc.sql','utf8'));
 sql.exec(readFileSync('drizzle/0006_shared_defaults.sql','utf8'));
 sql.exec(readFileSync('drizzle/0007_budget_plans.sql','utf8'));
 sql.exec(readFileSync('drizzle/0009_allocation_notes.sql','utf8'));
 sql.exec(readFileSync('drizzle/0010_pocket_types.sql','utf8'));
 sql.exec(readFileSync('drizzle/0011_finance_review.sql','utf8'));
 sql.exec(readFileSync('drizzle/0012_visibility.sql','utf8'));
 const DB={prepare(statement){return {bind(...args){const stmt=sql.prepare(statement);return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}}}},batch(queries){sql.exec('BEGIN');try{const result=queries.map(q=>q.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
 const get=async(user)=> (await api(new Request('https://test/api/state?cycle=2026-12-02'),{DB},user)).json();
 const post=(user,action,x)=>api(new Request('https://test/api/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)}),{DB},user);
 const first=await get('a');assert.equal(first.cycle.start,'2026-11-28');assert.deepEqual(first.budgets.map(b=>b.name),['Daily Expense','Wants','Hangout','Groceries','Gifts','Car Expense','Self-care / Fashion','Rent','Transport','Utilities','Others','Laundry']);
 assert.deepEqual(first.budgets.map(b=>b.type),['needs','wants','wants','needs','unassigned','needs','unassigned','needs','needs','needs','unassigned','needs']);
 const newPocket={request_id:'car',name:'Car',scope:'shared',limit_idr:2000000,start:'2026-11-28'};
 assert.equal((await post('a','budget',newPocket)).status,200);
 assert.equal((await get('a')).budgets.find(b=>b.id==='car').type,'unassigned');
 assert.equal((await post('a','budget',{...newPocket,id:'car',type:'needs'})).status,200);
 assert.equal((await post('a','budget',{...newPocket,id:'car'})).status,200);
 assert.equal((await post('a','budget',{...newPocket,id:'car',type:'invalid'})).status,400);
 assert.equal((await get('b')).budgets.find(b=>b.id==='car').type,'needs');
 const purchase={budget_id:'car',amount:500000,category:'Transport',note:'Petrol',day:'2026-12-01',request_id:'p'};
 await post('b','expense',purchase);await post('b','expense',purchase);
 const mine=await get('a');assert.equal(mine.expenses.length,1);assert.equal(mine.expenses[0].mine,0);assert.equal(mine.budgets.find(b=>b.id==='car').limit_idr,2000000);
 assert.equal((await post('b','expense',{...purchase,budget_id:first.budgets[0].id})).status,400);
 await post('a','delete-expense',{id:'p'});assert.equal((await get('b')).expenses.length,1);
 await post('a','suggestion',{request_id:'mail',amount:33000,day:'2026-12-01',note:'Lunch'});
 assert.equal((await get('b')).suggestions.length,0);await post('a','approve',{id:'mail',budget_id:'daily-a'});await post('a','approve',{id:'mail',budget_id:'daily-a'});assert.equal((await get('a')).expenses.length,2);
 await post('a','asset',{name:'Gold',platform:'Vault',kind:'Gold',classification:'non-current',currency:'IDR',quantity:5,price:1000000,day:'2026-11-28'});
 assert.equal((await get('a')).assets.length,1);assert.equal((await get('b')).assets.length,0);
 const monthPost=(user,action,x,date)=>api(new Request('https://test/api/'+action+'?cycle='+date,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)}),{DB},user);
 const date='2090-01-01';
 const plans=async(user,allocationDate,amount)=> {
  const state=await (await api(new Request('https://test/api/state?cycle='+allocationDate),{DB},user)).json();
  return state.budgets.map(b=>({id:b.id,amount:b.id==='car'?amount:0}));
 };
 const plan=async(user,amount)=>monthPost(user,'allocate',{allocations:(await plans(user,date,amount)).map(b=>b.id==='car'?{...b,note:user+' allocation'}:b)},date);
 const income={id:'pay-b',income_type:'Salary',notes:'Household contribution',amount:3200000};
 assert.equal((await monthPost('b','income',{...income,scope:'shared'},date)).status,400);
 assert.equal((await monthPost('b','income',income,date)).status,200);
 assert.equal((await plan('a',3200000)).status,400);
 assert.equal((await plan('b',3000000)).status,400);
 assert.equal((await plan('b',3200000)).status,200);
 assert.equal((await monthPost('a','edit-income',{...income,amount:1},date)).status,400);
 assert.equal((await monthPost('b','edit-income',{...income,amount:3300000},date)).status,200);
 await monthPost('a','income',{...income,id:'pay-a',amount:200000},date);
 assert.equal((await plan('a',200000)).status,200);
 assert.equal((await monthPost('a','approve',{id:'mail',budget_id:'car'},date)).status,400);
 assert.equal((await monthPost('a','allocate',{copy:true,allocations:[]},'2020-01-01')).status,400);
 const future=await (await api(new Request('https://test/api/state?cycle='+date),{DB},'b')).json();
 assert.equal(future.incomes[0].name,'Household contribution');
 assert.equal(future.incomes[0].amount,3300000);
 assert.equal(future.suggestions.length,0);
 assert.equal(future.budgets.find(b=>b.id==='car').limit_idr,3400000);
 assert.equal(future.budgets.find(b=>b.id==='car').my_allocation,3200000);
 assert.equal(future.budgets.find(b=>b.id==='car').allocation_note,'b allocation');
 assert.equal((await get('b')).budgets.find(b=>b.id==='car').allocation_note,'');
 assert.equal((await monthPost('b','allocation-note',{budget_id:'car',note:'Changed note'},date)).status,200);
 assert.equal((await monthPost('b','allocation-note',{budget_id:'daily-a',note:'Private'},date)).status,400);
 const otherPlan=await (await api(new Request('https://test/api/state?cycle='+date),{DB},'a')).json();
 assert.equal(otherPlan.budgets.find(b=>b.id==='car').allocation_note,'a allocation');
 assert.equal((await get('b')).budgets.find(b=>b.id==='car').limit_idr,2000000);
 const order=(await get('a')).budgets.filter(b=>b.scope==='shared').map(b=>b.id).reverse();
 assert.equal((await post('a','budget-order',{scope:'shared',pockets:order})).status,200);
 assert.deepEqual((await get('a')).budgets.filter(b=>b.scope==='shared').map(b=>b.id),order);
 assert.notDeepEqual((await get('b')).budgets.filter(b=>b.scope==='shared').map(b=>b.id),order);
 const sample={name:'Device',platform:'Personal',kind:'Electronics',classification:'current',currency:'IDR',quantity:1,price:1200000,fx:1,dep_end:'2027-11-01',residual:200000};
 const snapshot=(holdings)=>post('a','asset-snapshot',{day:'2026-11-01',holdings});
 assert.equal((await snapshot([sample,{...sample,name:'Invalid',residual:2000000}])).status,400);
 assert.equal((await get('a')).assets.some(x=>x.name==='Device'),false);
 assert.equal((await snapshot([sample])).status,200);assert.equal((await snapshot([sample])).status,200);
 const device=(await get('a')).assets.filter(x=>x.name==='Device');
 assert.equal(device.length,1);assert.equal(device[0].dep_end,'2027-11-01');
 assert.equal((await get('b')).assets.some(x=>x.name==='Device'),false);
 const currentState=async user=>(await api(new Request('https://test/api/state'),{DB},user)).json();
 const quick={request_id:'quick-petrol',amount:350000};
 const before=await currentState('a');
 for(let i=0;i<2;i++)assert.equal((await post('a','quick-add',quick)).status,200);
 const pending=await currentState('a');
 const drafts=pending.suggestions.filter(s=>s.id===quick.request_id);
 assert.equal(drafts.length,1);
 assert.equal(drafts[0].day,before.cycle.today);
 assert.equal(drafts[0].note,'');
 assert.deepEqual(pending.expenses,before.expenses);
 assert.equal((await currentState('b')).suggestions.some(s=>s.id===quick.request_id),false);
 assert.equal((await post('a','quick-add',{amount:0})).status,400);
 const review={id:quick.request_id,budget_id:'car',note:'Petrol',category:'Transport'};
 assert.equal((await post('a','approve',{...review,amount:0})).status,400);
 assert.equal((await post('a','approve',{...review,budget_id:'daily-b'})).status,400);
 for(let i=0;i<2;i++)assert.equal((await post('a','approve',review)).status,200);
 const after=await currentState('a');
 assert.equal(after.suggestions.some(s=>s.id===quick.request_id),false);
 assert.equal(after.expenses.length,before.expenses.length+1);
 assert.deepEqual(after.expenses.filter(e=>e.budget_id==='daily-a'),before.expenses.filter(e=>e.budget_id==='daily-a'));
 const posted=(await currentState('b')).expenses.find(e=>e.id==='draft-quick-petrol');
 assert.equal(posted.budget_id,'car');
 assert.equal(posted.amount,350000);
 const unplanned={id:'unplanned',budget_id:null,amount:92000,note:'Fuel',day:'2026-12-01'};
 assert.equal((await post('a','expense',unplanned)).status,200);
 assert.equal((await get('a')).expenses.find(e=>e.id===unplanned.id).category,'Uncategorized');
 assert.equal((await get('b')).expenses.some(e=>e.id===unplanned.id),false);
 assert.equal((await post('a','expense',{...unplanned,budget_id:'car',category:'Transport'})).status,200);
 assert.equal((await get('b')).expenses.find(e=>e.id===unplanned.id).budget_id,'car');
 const nextDate='2090-02-01';
 const nextAllocations=await plans('a',nextDate,200000);
 assert.equal((await monthPost('a','allocate',{copy:true,allocations:nextAllocations},nextDate)).status,400);
 await monthPost('a','income',{...income,id:'pay-a-next',amount:200000},nextDate);
 assert.equal((await monthPost('a','allocate',{copy:true,allocations:nextAllocations},nextDate)).status,200);
 const readPocket=async(user,date)=>{
  const state=await (await api(new Request('https://test/api/state?cycle='+date),{DB},user)).json();
  return state.budgets.find(b=>b.id==='trip');
 };
 const trip={request_id:'trip',name:'Travel',scope:'shared',limit_idr:500000,rollover:'rollover'};
 assert.equal((await monthPost('a','budget',trip,'2025-02-01')).status,200);
 await post('a','expense',{request_id:'fare',budget_id:'trip',amount:350000,note:'Fare',day:'2025-02-02'});
 assert.equal((await readPocket('b','2025-02-01')).bank_balance,150000);
 const match={request_id:'bank-check',budget_id:'trip',amount:140000,expected:150000,day:'2025-02-27'};
 for(let retry=0;retry<2;retry++)assert.equal((await monthPost('b','match-pocket',match,'2025-02-01')).status,200);
 assert.equal((await monthPost('a','match-pocket',{...match,request_id:'stale'},'2025-02-01')).status,400);
 const march=await readPocket('a','2025-03-01');
 assert.equal(march.rollover,1);assert.equal(march.opening,140000);assert.equal(march.bank_balance,640000);
 assert.equal((await readPocket('a','2025-04-01')).opening,640000);
 assert.equal((await monthPost('b','budget',{...trip,id:'trip',rollover:'reset'},'2025-03-01')).status,200);
 assert.equal((await readPocket('a','2025-04-01')).opening,0);
 assert.equal((await readPocket('b','2025-02-01')).adjustment,-10000);
 assert.equal((await readPocket('b','2025-02-01')).rollover,1);

 const rules=sql.prepare('SELECT * FROM pocket_rules ORDER BY budget_id,start');
 const existingRules=rules.all();
 sql.exec(readFileSync('drizzle/0013_signed_pocket_rollover.sql','utf8'));
 assert.deepEqual(rules.all(),existingRules);
 assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
 const setRollover=rollover=>monthPost('b','budget',{...trip,id:'trip',rollover},'2025-03-01');
 assert.equal((await setRollover('invalid')).status,400);
 assert.equal((await setRollover('carry-balance')).status,200);
 assert.equal((await post('b','expense',{id:'over-budget-fare',budget_id:'trip',amount:750000,note:'Tickets',day:'2025-03-05'})).status,200);
 assert.equal((await readPocket('a','2025-03-01')).bank_balance,-110000);
 for(const user of ['a','b']){
  const april=await readPocket(user,'2025-04-01');
  assert.equal(april.rollover,2);
  assert.equal(april.opening,-110000);
  assert.equal(april.bank_balance,390000);
  assert.equal((await readPocket(user,'2025-05-01')).opening,390000);
 }
 assert.equal((await setRollover('rollover')).status,200);
 assert.equal((await readPocket('a','2025-04-01')).opening,0);
 assert.equal((await readPocket('a','2025-03-01')).opening,140000);
});

test('Misc merge preserves scoped balances and historical carry',()=>{
 const sql=new DatabaseSync(':memory:');
 for(const migration of ['0000_household','0001_income','0002_asset_depreciation','0003_expense_funding','0004_pocket_balances'])sql.exec(readFileSync('drizzle/'+migration+'.sql','utf8'));
 sql.exec(`INSERT INTO budgets VALUES ('m','a','Misc','personal'),('o','a','Others','personal'),('b','b','Misc','personal'),('s','a','Misc','shared');
 INSERT INTO limits_by_cycle VALUES ('m','2025-01-28',100),('o','2025-01-28',50),('o','2025-02-28',70);
 INSERT INTO pocket_rules VALUES ('m','2025-01-28',1),('o','2025-01-28',0);
 INSERT INTO expenses VALUES ('e','a','m',10,'Others','Lunch','2025-02-02');
 INSERT INTO pocket_adjustments VALUES ('j','m','2025-02-03',95,5,'a');`);
 sql.exec(readFileSync('drizzle/0005_merge_misc.sql','utf8'));
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM budgets').get().n,3);
 assert.equal(sql.prepare("SELECT amount FROM limits_by_cycle WHERE budget_id='o' AND start='2025-02-28'").get().amount,170);
 assert.equal(sql.prepare("SELECT amount FROM pocket_merge_carry WHERE budget_id='o' AND start='2025-02-28'").get().amount,95);
 for(const table of ['expenses','pocket_adjustments'])assert.equal(sql.prepare('SELECT budget_id FROM '+table).get().budget_id,'o');
 assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);
});

test('household pockets merge into the existing shared ID for both accounts', async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const migration of ['0000_household','0001_income','0002_asset_depreciation','0003_expense_funding','0004_pocket_balances','0005_merge_misc'])sql.exec(readFileSync('drizzle/'+migration+'.sql','utf8'));
 sql.exec(`INSERT INTO budgets VALUES ('a1','a','Groceries','personal'),('b1','b','Groceries','personal'),('s','b','Groceries','shared'),('daily-a','a','Daily Expense','personal');
 INSERT INTO limits_by_cycle VALUES ('a1','2025-01-28',100),('b1','2025-01-28',50),('s','2025-01-28',25);
 INSERT INTO pocket_rules VALUES ('a1','2025-01-28',1),('s','2025-01-28',0);
 INSERT INTO expenses VALUES ('e','a','a1',10,'Food','Lunch','2025-02-02');
 INSERT INTO pocket_adjustments VALUES ('j','b1','2025-02-02',55,5,'b');`);
 sql.exec(readFileSync('drizzle/0006_shared_defaults.sql','utf8'));
 sql.exec(readFileSync('drizzle/0007_budget_plans.sql','utf8'));
 sql.exec(readFileSync('drizzle/0010_pocket_types.sql','utf8'));
 const {pocketLedger}=await import('./pockets.mjs');
 for(const user of ['a','b']){
  const read=sql.prepare(pocketLedger+"SELECT * FROM selected WHERE name='Groceries'");
  const rows=read.all('2025-01-28','2025-02-27',user);
  assert.equal(rows.length,1);assert.equal(rows[0].id,'s');assert.equal(rows[0].scope,'shared');
  assert.equal(rows[0].type,'needs');
  assert.equal(rows[0].bank_balance,170);
  assert.equal(read.get('2025-02-28','2025-03-27',user).opening,90);
 }
 assert.equal(sql.prepare("SELECT owner FROM expenses WHERE budget_id='s'").get().owner,'a');
 assert.equal(sql.prepare("SELECT scope FROM budgets WHERE id='daily-a'").get().scope,'personal');
 assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);sql.close();
});
