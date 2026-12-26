import { createClient } from '@libsql/client';
import { readFile } from 'node:fs/promises';

const configuredDatabaseUrl = process.env.DATABASE_URL?.trim();
const tursoDatabaseUrl = process.env.TURSO_DATABASE_URL?.trim();
const databaseUrl = configuredDatabaseUrl || tursoDatabaseUrl;
const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || process.env.TURSO_AUTH_TOKEN?.trim();
if ((process.env.VERCEL || process.env.VERCEL_ENV) && !/^(libsql|https):\/\//.test(databaseUrl || '')) {
  throw Error('Set DATABASE_URL to a remote libSQL database in Vercel Environment Variables, then redeploy.');
}
export const client = createClient({url:databaseUrl || 'file:cornucopia.db', authToken});

export async function migrate() {
  let stage='opening migration transaction';
  const tx = await client.transaction('write').catch(error=>{
    console.error('Database initialization failed',stage,error.code||error.name);
    throw error;
  });
  try {
    await tx.execute('CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)');
    for (const name of ['0000_household','0001_income','0002_asset_depreciation','0003_expense_funding','0004_pocket_balances','0005_merge_misc','0006_shared_defaults','0007_budget_plans','0008_mail_relays','0009_allocation_notes','0010_pocket_types','0011_finance_review','0012_visibility','0013_signed_pocket_rollover']) {
      stage=name;
      if ((await tx.execute({sql:'SELECT name FROM migrations WHERE name=?', args:[name]})).rows.length) continue;
      const source = await readFile(new URL('./drizzle/'+name+'.sql',import.meta.url),'utf8');
      await tx.batch([...source.split('--> statement-breakpoint').map(sql=>sql.trim()),
        {sql:'INSERT INTO migrations VALUES (?)',args:[name]}]);
    }
    stage='sessions and commit';
    await tx.execute('CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, subject TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL)');
    await tx.execute('CREATE TABLE IF NOT EXISTS google_accounts(email TEXT PRIMARY KEY, subject TEXT NOT NULL)');
    await tx.execute('INSERT OR IGNORE INTO google_accounts SELECT email,MIN(subject) FROM sessions GROUP BY email HAVING COUNT(DISTINCT subject)=1');
    await tx.commit();
  } catch(error){
    console.error('Database initialization failed',stage,error.code||error.name);
    throw error;
  } finally { tx.close(); }
}
export const DB = {
  prepare(sql) { return {bind(...args) {
    const statement={sql,args};
    return {statement, all:async()=>({results:(await client.execute(statement)).rows}),
      first:async()=>(await client.execute(statement)).rows[0],
      run:async()=>({meta:{changes:(await client.execute(statement)).rowsAffected}})};
  }}; },
  batch:items=>client.batch(items.map(i=>i.statement),'write')
};
