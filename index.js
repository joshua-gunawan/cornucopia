import express from 'express';
import cookies from 'cookie-parser';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DB, client, migrate } from './database.js';
import { importAssetCsv, importCsv, ImportError } from './csv-import.mjs';
import { parseBankAlert } from './mail-suggestions.mjs';
import { api } from './api.mjs';
import { shell } from './ui.mjs';
import { importPage } from './imports.mjs';

const app=express();
export default app;
const deploymentHost = process.env.VERCEL_ENV === 'production'
  ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
  : process.env.VERCEL_URL;
const configuredOrigin = process.env.APP_ORIGIN?.trim() || (deploymentHost && 'https://' + deploymentHost);
if (!configuredOrigin || !URL.canParse(configuredOrigin)) {
  throw Error('Set APP_ORIGIN to the full HTTPS address used to open Cornucopia.');
}
const origin = new URL(configuredOrigin).origin;
const secure=origin.startsWith('https://');
if (!secure && !['localhost','127.0.0.1'].includes(new URL(origin).hostname)) throw Error('APP_ORIGIN must use HTTPS');
const allow=new Set((process.env.ALLOWED_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean));
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const missing = [];
if (!googleClientId) missing.push('GOOGLE_CLIENT_ID');
if (!googleClientSecret) missing.push('GOOGLE_CLIENT_SECRET');
if (!allow.size) missing.push('ALLOWED_EMAILS');
if (missing.length) throw Error('Missing or empty environment variables: ' + missing.join(', '));
const callback=origin+'/auth/callback';
const cookie={httpOnly:true, secure, sameSite:'lax',path:'/'};
const prefix=secure?'__Host-corn-':'corn-';
const token=()=>randomBytes(32).toString('hex');
const hash=value=>createHash('sha256').update(value).digest('hex');
const file=name=>fileURLToPath(new URL(name,import.meta.url));
let ready;
app.use(cookies(),express.text({type:'application/json',limit:'1mb'}));
app.use(async(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  ready ||= migrate().catch(e=>{ready=undefined;throw e});
  await ready;
  next();
});
app.get('/auth/login',(req,res)=>{
  const state=token();
  res.cookie(prefix+'state',state,{...cookie,maxAge:600000});
  const query=new URLSearchParams({client_id:googleClientId,redirect_uri:callback,response_type:'code',scope:'openid email',state});
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?'+query);
});
app.get('/auth/callback',async(req,res)=>{
  const state=req.cookies[prefix+'state'];
  res.clearCookie(prefix+'state',cookie);
  if(!state || req.query.state!==state || typeof req.query.code!=='string') return res.status(400).send('Sign-in expired. Open the app again.');
  const exchange=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:req.query.code,grant_type:'authorization_code',redirect_uri:callback,client_id:googleClientId,client_secret:googleClientSecret})});
  if(!exchange.ok) return res.sendStatus(401);
  const {access_token}=await exchange.json();
  const profile=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token}});
  if(!profile.ok) return res.sendStatus(401);
  const {sub,email,email_verified}=await profile.json();
  if(!sub || email_verified!==true || !allow.has(email?.toLowerCase())) return res.status(403).send('This Google account is not invited.');
  const key=token(), maxAge=90*86400000;
  await client.batch([
    {sql:'DELETE FROM sessions WHERE expires<=?',args:[Date.now()]},
    {sql:'INSERT INTO sessions VALUES (?,?,?,?)',args:[hash(key),sub,email.toLowerCase(),Date.now()+maxAge]},
    {sql:'INSERT INTO google_accounts VALUES (?,?) ON CONFLICT(email) DO UPDATE SET subject=excluded.subject',args:[email.toLowerCase(),sub]},
  ],'write');
  res.cookie(prefix+'session',key,{...cookie,maxAge}).redirect('/');
});
function receiveMailSuggestion(secretVariable,ownerVariable,secondary=false){
  return async(req,res)=>{
    const secret=process.env[secretVariable]?.trim();
    const email=process.env[ownerVariable]?.trim().toLowerCase();
    if(!secret||!email||!allow.has(email))return res.sendStatus(503);
    if(secondary&&(secret===process.env.GMAIL_SUGGESTION_SECRET?.trim()||
      email===process.env.GMAIL_SUGGESTION_OWNER_EMAIL?.trim().toLowerCase()))return res.sendStatus(503);
    const supplied=req.get('authorization')||'';
    if(!timingSafeEqual(Buffer.from(hash(supplied),'hex'),Buffer.from(hash('Bearer '+secret),'hex')))return res.sendStatus(401);
    let input;
    try { input=JSON.parse(req.body); } catch { return res.sendStatus(400); }
    if(typeof input?.id!=='string'||! /^[a-z0-9_-]{1,128}$/i.test(input.id)||
      typeof input.text!=='string'||input.text.length>100000||
      !Number.isSafeInteger(input.receivedAt)||input.receivedAt<=0||input.receivedAt>Date.now()+60000)return res.sendStatus(400);
    const draft=parseBankAlert(input.text);
    if(!draft)return res.sendStatus(422);
    const account=(await client.execute({sql:'SELECT subject FROM google_accounts WHERE email=?',args:[email]})).rows[0];
    if(!account)return res.status(409).json({error:'The configured owner must sign in to Cornucopia once.'});
    const day=new Date(input.receivedAt+7*3600000).toISOString().slice(0,10);
    const id='gmail-'+hash(account.subject+':'+input.id);
    const result=await client.execute({sql:'INSERT OR IGNORE INTO suggestions(id,owner,note,amount,day) VALUES(?,?,?,?,?)',
      args:[id,account.subject,draft.note,draft.amount,day]});
    res.json({created:result.rowsAffected===1});
  };
}
app.post('/api/mail-suggestion',receiveMailSuggestion('GMAIL_SUGGESTION_SECRET','GMAIL_SUGGESTION_OWNER_EMAIL'));
app.post('/api/mail-suggestion/marianna',receiveMailSuggestion('GMAIL_MARIANNA_SECRET','GMAIL_MARIANNA_OWNER_EMAIL',true));
app.use(async(req,res,next)=>{
  const key=req.cookies[prefix+'session'];
  const session=typeof key==='string' && (await client.execute({sql:'SELECT subject,email FROM sessions WHERE hash=? AND expires>?',args:[hash(key),Date.now()]})).rows[0];
  if(!session || !allow.has(session.email)) return req.path.startsWith('/api/')?res.sendStatus(401):res.redirect('/auth/login');
  res.locals.session=session;
  if(req.method==='POST' && req.get('origin')!==origin) return res.sendStatus(403);
  next();
});
app.post('/auth/logout',async(req,res)=>{
  await client.execute({sql:'DELETE FROM sessions WHERE hash=?',args:[hash(req.cookies[prefix+'session'])]});
  res.clearCookie(prefix+'session',cookie).redirect('/');
});
app.post('/api/csv-import',async(req,res)=>{
  let input;
  try { input=JSON.parse(req.body); } catch {}
  if(!input || typeof input.csv!=='string' || !['preview','apply'].includes(input.mode) ||
    (input.mode==='apply' && (typeof input.fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(input.fingerprint)))) {
    return res.status(400).json({error:'Choose a reviewed CSV and preview it before importing.'});
  }
  try {
    const owner=res.locals.session.subject;
    const options={csv:input.csv,apply:input.mode==='apply',expected:input.fingerprint};
    const result=input.kind==='assets'
      ?await importAssetCsv(client,{...options,owner})
      :await importCsv(client,{...options,start:input.start,resolveOwner:()=>owner});
    res.json(result);
  } catch(error) {
    if(error instanceof ImportError)return res.status(400).json({error:error.message});
    throw error;
  }
});
app.use('/api',async(req,res)=>{
  const {email,subject}=res.locals.session;
  const request=new Request(origin+req.originalUrl,{method:req.method,headers:{'content-type':req.get('content-type')||'','origin':origin},body:req.method==='POST'?req.body:undefined});
  const result=await api(request,{DB},subject,email);
  res.status(result.status).type('application/json').send(await result.text());
});
app.get('/manifest.webmanifest',(req,res)=>res.json({name:'Cornucopia',short_name:'Cornucopia',display:'standalone',start_url:'/',theme_color:'#2D5DB0'}));
app.get('/',(req,res)=>res.send(shell().replace('</head>','<link rel="manifest" href="/manifest.webmanifest"></head>')));
app.get('/imports',(req,res)=>res.send(importPage));
app.get('/theme.css',(req,res)=>res.sendFile(file('./theme.css')));
app.use('/fonts',express.static(file('./fonts')));
app.use((err,req,res,next)=>res.status(500).send('Service unavailable. Check the server configuration.'));
