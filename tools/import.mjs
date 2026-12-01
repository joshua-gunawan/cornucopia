import {parse} from 'csv-parse/sync';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createClient} from '@libsql/client';

const [mode,file,email,source,start,...extra]=process.argv.slice(2);
function check(ok,message){if(!ok)throw Error(message)}
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const digest=(...items)=>createHash('sha256').update(JSON.stringify(items)).digest('hex');
async function run(){
 check(['preview','apply'].includes(mode)&&file&&email&&source&&validDate(start)&&start.endsWith('-28')&&!extra.length,
 'Usage: npm run import -- preview|apply FILE LOGIN_EMAIL SOURCE_ID CYCLE_START (YYYY-MM-28)');
 const rows=parse(await readFile(file,'utf8'),{bom:true,columns:true,trim:true,skip_empty_lines:true});
 check(rows.length&&['action','scope','source_row','amount_idr','pocket','description','date','proposed_L1'].every(k=>Object.hasOwn(rows[0],k)),'Use the reviewed CSV format described in the README.');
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
   if(r.action!=='income')check(r.pocket,label+'choose a pocket.');
   return true;
 });
 console.log(approved.length+' approved rows; '+(rows.length-approved.length)+' skipped.');
 if(!approved.length)return;
 const url=process.env.DATABASE_URL||process.env.TURSO_DATABASE_URL;
 check(url,'Configure DATABASE_URL or TURSO_DATABASE_URL in .env.');
 const db=createClient({url,authToken:process.env.DATABASE_AUTH_TOKEN||process.env.TURSO_AUTH_TOKEN});
 const apply=mode==='apply';
 const tx=await db.transaction(apply?'write':'read');
 try{
   const query=async(sql,args=[])=>(await tx.execute({sql,args})).rows;
   const accounts=await query('SELECT DISTINCT subject FROM sessions WHERE lower(email)=lower(?)',[email]);
   check(accounts.length===1,'Sign in to this database with the intended Google account first.');
   const owner=accounts[0].subject;
   const pockets=await query("SELECT b.*,l.amount AS allocation FROM budgets b LEFT JOIN limits_by_cycle l ON l.budget_id=b.id AND l.start=? WHERE b.owner=? OR b.scope='shared'",[start,owner]);
   const hasJournal=(await query("SELECT name FROM sqlite_master WHERE name='csv_imports'")).length;
   const history=hasJournal?await query('SELECT id,signature FROM csv_imports WHERE owner=? AND source=?',[owner,source]):[];
   const past=new Map(history.map(x=>[x.id,x.signature]));
   const statements=[],allocations=new Map(),totals={income:0,expense:0,allocation:0};
   const add=(sql,...args)=>statements.push({sql,args});
   add('CREATE TABLE IF NOT EXISTS csv_imports(id TEXT PRIMARY KEY,owner TEXT NOT NULL,source TEXT NOT NULL,signature TEXT NOT NULL)');
   for(const r of approved){
     const id='csv-'+digest(owner,source,r.source_row);
     const amount=Number(r.amount_idr);
     const signature=digest(start,r.action,r.scope,amount,r.pocket,r.date,r.description,r.proposed_L1);
     if(past.has(id)){check(past.get(id)===signature,'Previously imported row '+r.source_row+' has changed. Review the existing entry.');continue}
     if(r.action==='income'){
       add('INSERT INTO income_entries(id,owner,scope,start,name,amount,income_type) VALUES(?,?,?,?,?,?,?)',id,owner,r.scope,start,r.description,amount,r.proposed_L1);
     }else{
       const matches=pockets.filter(b=>b.scope===r.scope&&b.name.toLowerCase()===r.pocket.toLowerCase());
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
     console.log(r.source_row,r.action,r.description,r.pocket||r.scope,amount.toLocaleString('id-ID'),'IDR');
   }
   for(const [pocket,amount] of allocations)add('INSERT INTO limits_by_cycle VALUES(?,?,?) ON CONFLICT(budget_id,start) DO UPDATE SET amount=excluded.amount',pocket,start,amount);
   console.log('New totals in IDR:',totals);
   if(apply){await tx.batch(statements);await tx.commit();console.log('Import committed.')}
   else{await tx.rollback();console.log('Preview complete. No records written.')}
 }finally{tx.close();db.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
