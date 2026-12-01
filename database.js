import { createClient } from '@libsql/client';
import { readFile } from 'node:fs/promises';

export const client = createClient({url: process.env.DATABASE_URL || 'file:cornucopia.db', authToken:process.env.DATABASE_AUTH_TOKEN});
if (process.env.VERCEL && !/^(libsql|https):\/\//.test(process.env.DATABASE_URL || '')) throw Error('Vercel requires a remote DATABASE_URL');

export async function migrate() {
  const tx = await client.transaction('write');
  try {
    await tx.execute('CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)');
    for (const name of ['0000_household','0001_income','0002_asset_depreciation']) {
      if ((await tx.execute({sql:'SELECT name FROM migrations WHERE name=?', args:[name]})).rows.length) continue;
      const source = await readFile(new URL('./drizzle/'+name+'.sql',import.meta.url),'utf8');
      for (const sql of source.split('--> statement-breakpoint')) await tx.execute(sql.trim());
      await tx.execute({sql:'INSERT INTO migrations VALUES (?)',args:[name]});
    }
    await tx.execute('CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, subject TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL)');
    await tx.commit();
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
