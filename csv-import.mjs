import {parse} from 'csv-parse/sync';
import {createHash} from 'node:crypto';

export class ImportError extends Error {}
export const reviewedColumns=['source_row','action','scope','amount_idr','pocket','description','date','proposed_L1'];
function check(ok,message){if(!ok)throw new ImportError(message)}
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const digest=(...items)=>createHash('sha256').update(JSON.stringify(items)).digest('hex');
export function importCycle(start) {
 check(typeof start==='string'&&validDate(start)&&start.endsWith('-28'),'Choose a valid budget cycle.');
 const next=new Date(start);
 next.setUTCDate(1);
 next.setUTCMonth(next.getUTCMonth()+1);
 const source=next.toLocaleString('en-US',{month:'short',timeZone:'UTC'}).toLowerCase()+'-'+next.getUTCFullYear();
 next.setUTCDate(27);
 return {start,end:next.toISOString().slice(0,10),source};
}

export async function importCsv(db,{csv,start,source,resolveOwner,apply=false,expected}) {
 const period=importCycle(start);
 source ||= period.source;
 const {end}=period;
 let rows;
 try { rows=parse(csv,{bom:true,columns:true,trim:true,skip_empty_lines:true}); }
 catch { throw new ImportError('Use a valid reviewed CSV file.'); }
 check(rows.length&&reviewedColumns.every(k=>Object.hasOwn(rows[0],k)),'Use the reviewed CSV format described in the README.');
 const seen=new Set();
 const approved=rows.filter(r=>{
   check(['skip','income','expense','allocation'].includes(r.action),'Set action to skip, income, expense or allocation on every row.');
   if(r.action==='skip')return false;
   check(r.source_row&&!seen.has(r.source_row),'Duplicate or missing approved source_row');seen.add(r.source_row);
   const label='Row '+r.source_row+': ';
   check(['personal','shared'].includes(r.scope),label+'choose a scope.');
   check(/^\d+$/.test(r.amount_idr)&&Number.isSafeInteger(+r.amount_idr)&&+r.amount_idr>0&&+r.amount_idr<=1e12,label+'enter a positive amount in whole IDR.');
   check(r.description,label+'enter a description.');
   if(r.action==='income')check(['Salary','Bonus / THR','Others'].includes(r.proposed_L1),label+'choose a valid income type.');
   if(r.action==='expense')check(validDate(r.date)&&r.proposed_L1,label+'enter a valid transaction date and category.');
   if(r.action==='allocation'||(r.action==='expense'&&r.scope==='shared'))check(r.pocket,label+'choose a pocket.');
   return true;
 });
 const tx=await db.transaction(apply?'write':'read');
 try {
   const query=async(sql,args=[])=>(await tx.execute({sql,args})).rows;
   const owner=await resolveOwner(query);
   const pockets=await query("SELECT b.*,l.amount AS allocation FROM budgets b LEFT JOIN limits_by_cycle l ON l.budget_id=b.id AND l.start=? WHERE b.owner=? OR b.scope='shared'",[start,owner]);
   const hasJournal=(await query("SELECT name FROM sqlite_master WHERE name='csv_imports'")).length;
   const history=hasJournal?await query('SELECT id,signature FROM csv_imports WHERE owner=? AND source=?',[owner,source]):[];
   const past=new Map(history.map(x=>[x.id,x.signature]));
   const statements=[],allocations=new Map(),entries=[],totals={income:0,expense:0,allocation:0};
   const add=(sql,...args)=>statements.push({sql,args});
   add('CREATE TABLE IF NOT EXISTS csv_imports(id TEXT PRIMARY KEY,owner TEXT NOT NULL,source TEXT NOT NULL,signature TEXT NOT NULL)');
   for(const r of approved){
     const id='csv-'+digest(owner,source,r.source_row);
     const amount=Number(r.amount_idr);
     const signature=digest(start,r.action,r.scope,amount,r.pocket,r.date,r.description,r.proposed_L1);
     if(past.has(id)){check(past.get(id)===signature,'Previously imported row '+r.source_row+' has changed. Review the existing entry.');continue}
     if(r.action==='income'){
       add('INSERT INTO income_entries(id,owner,scope,start,name,amount,income_type) VALUES(?,?,?,?,?,?,?)',id,owner,r.scope,start,r.description,amount,r.proposed_L1);
     }else if(r.action==='expense'&&!r.pocket){
       add('INSERT INTO expenses(id,owner,budget_id,amount,category,note,day) VALUES(?,?,NULL,?,?,?,?)',id,owner,amount,r.proposed_L1,r.description,r.date);
     }else{
       const named=pockets.filter(b=>b.scope===r.scope&&b.name.toLowerCase()===r.pocket.toLowerCase());
       const matches=named.filter(b=>!b.archived_at);
       check(matches.length||!named.length,'Row '+r.source_row+': restore '+r.pocket+' before importing into it.');
       check(matches.length===1,'Row '+r.source_row+': choose one existing '+r.scope+' pocket named '+r.pocket+' (create or rename it in Budgets first).');
       const pocket=matches[0];
       if(r.action==='expense')add('INSERT INTO expenses(id,owner,budget_id,amount,category,note,day) VALUES(?,?,?,?,?,?,?)',id,owner,pocket.id,amount,r.proposed_L1,r.description,r.date);
       else{
         check(!pocket.allocation,'Row '+r.source_row+': this pocket already has a funded allocation. Review it in Budgets and skip the allocation row.');
         allocations.set(pocket.id,(allocations.get(pocket.id)||0)+amount);
       }
     }
     totals[r.action]+=amount;
     add('INSERT INTO csv_imports VALUES(?,?,?,?)',id,owner,source,signature);
     entries.push({row:r.source_row,action:r.action,description:r.description,pocket:r.pocket,scope:r.scope,date:r.date,amount});
   }
   for(const [pocket,amount] of allocations)add('INSERT INTO limits_by_cycle VALUES(?,?,?) ON CONFLICT(budget_id,start) DO UPDATE SET amount=excluded.amount',pocket,start,amount);
   const fingerprint=digest(owner,source,start,csv,statements);
   if(apply) {
     check(expected===undefined||expected===fingerprint,'The import changed. Preview the file again.');
     if(entries.length)await tx.batch(statements);
     await tx.commit();
   } else await tx.rollback();
   return {start,end,entries,totals,fingerprint,approved:approved.length,skipped:rows.length-approved.length,duplicates:approved.length-entries.length};
 } finally { tx.close(); }
}

export async function importAssetCsv(db,{csv,owner,apply=false,expected}){
 let rows;
 try{rows=parse(csv,{bom:true,columns:true,trim:true,skip_empty_lines:true})}
 catch{throw new ImportError('Use a valid asset CSV file.')}
 const columns=['date','name','platform','kind','classification','amount_idr'];
 check(rows.length&&columns.every(key=>Object.hasOwn(rows[0],key)),
   'Asset CSV columns must include '+columns.join(', ')+'.');
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
 const keys=new Set();
 for(const [index,row] of rows.entries()){
   const label='Row '+(index+2)+'. ';
   check(validDate(row.date)&&row.date<=today,label+'Choose a valid snapshot date through today.');
   check([row.name,row.platform,row.kind].every(v=>v&&v.length<=160),label+'Enter a holding, platform, and asset class.');
   check(['current','non-current'].includes(row.classification),label+'Choose current or non-current.');
   check(/^-?\d+$/.test(row.amount_idr)&&Number.isSafeInteger(+row.amount_idr),label+'Enter a whole-rupiah value.');
   check(+row.amount_idr>=0||row.classification==='current',label+'Use Current for a negative balance such as a cash payable.');
   const key=JSON.stringify([row.name,row.platform,row.date]);
   check(!keys.has(key),label+'This holding already has a snapshot for that date in the CSV.');
   keys.add(key);
 }
 const tx=await db.transaction(apply?'write':'read');
 try{
   const dates=rows.map(r=>r.date).sort();
   const existing=(await tx.execute({
     sql:'SELECT * FROM assets WHERE owner=? AND day BETWEEN ? AND ?',args:[owner,dates[0],dates.at(-1)]
   })).rows;
   const saved=new Map(existing.map(r=>[JSON.stringify([r.name,r.platform,r.day]),r]));
   const entries=[],statements=[];
   for(const row of rows){
     const key=JSON.stringify([row.name,row.platform,row.date]);
     const amount=Number(row.amount_idr);
     const match=saved.get(key);
     if(match){
       check(match.kind===row.kind&&match.classification===row.classification&&Number(match.quantity)*Number(match.price)*Number(match.fx)===amount,
         'An existing snapshot differs for '+row.name+' on '+row.date+'. Review that holding before importing.');
       continue;
     }
     entries.push({action:'asset',description:row.name,pocket:row.platform,scope:row.classification,date:row.date,amount});
     statements.push({sql:'INSERT INTO assets(id,owner,name,platform,kind,classification,currency,quantity,price,fx,day) VALUES(?,?,?,?,?,?,\'IDR\',1,?,1,?)',
       args:['asset-csv-'+digest(owner,key),owner,row.name,row.platform,row.kind,row.classification,amount,row.date]});
   }
   const fingerprint=digest(owner,csv,statements);
   if(apply){
     check(fingerprint===expected,'The asset import changed. Preview the file again.');
     if(statements.length)await tx.batch(statements);
     await tx.commit();
   }else await tx.rollback();
   return {entries,fingerprint,duplicates:rows.length-entries.length,skipped:0,start:dates[0],end:dates.at(-1)};
 }finally{tx.close()}
}
