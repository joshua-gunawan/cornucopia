import {readFile} from 'node:fs/promises';
import {createClient} from '@libsql/client';
import {importCsv} from '../csv-import.mjs';

const [mode,file,email,source,start,...extra]=process.argv.slice(2);
async function run() {
 if(!['preview','apply'].includes(mode)||!file||!email||!source||!start||extra.length)
   throw Error('Usage: npm run import -- preview|apply FILE LOGIN_EMAIL SOURCE_ID CYCLE_START (YYYY-MM-28)');
 const url=process.env.DATABASE_URL?.trim()||process.env.TURSO_DATABASE_URL?.trim();
 if(!url)throw Error('Configure DATABASE_URL or TURSO_DATABASE_URL in .env.');
 const db=createClient({url,authToken:process.env.DATABASE_AUTH_TOKEN?.trim()||process.env.TURSO_AUTH_TOKEN?.trim()});
 try {
   const result=await importCsv(db,{csv:await readFile(file,'utf8'),start,source,apply:mode==='apply',
     async resolveOwner(query) {
       const accounts=await query('SELECT DISTINCT subject FROM sessions WHERE lower(email)=lower(?)',[email]);
       if(accounts.length!==1)throw Error('Sign in to this database with the intended Google account first.');
       return accounts[0].subject;
     }});
   console.log(result.approved+' approved rows; '+result.skipped+' skipped; '+result.duplicates+' already imported.');
   for(const row of result.entries)console.log(row.row,row.action,row.description,row.pocket||row.scope,row.amount.toLocaleString('id-ID'),'IDR');
   console.log('New totals in IDR:',result.totals);
   console.log(mode==='apply'?'Import committed.':'Preview complete. No records written.');
 } finally { db.close(); }
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
