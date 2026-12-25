import {parseBankAlert} from './mail-suggestions.mjs';
import {installNumbers} from './numbers.mjs';
import {themedHead} from './theme.mjs';
export const encodedImportPath = /^\/imports%23text(?:%3D|=)/i;
export const importPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Import an alert · Cornucopia</title>${themedHead}</head><body class="import"><main><a href="/">Cornucopia home</a><header><h1>Import an alert</h1><p>Paste a transaction email or bank notification. Check the details before saving a private suggestion.</p></header><article><label for="raw">Alert text</label><textarea id="raw"></textarea><button id="extract">Read alert</button><form id="draft"><label for="amount">Amount in rupiah</label><input id="amount" type="number" step="1" required><label for="note">Merchant or description</label><input id="note" maxlength="500" required><label for="day">Transaction date</label><input id="day" type="date" required><button type="submit">Save suggestion</button></form><p id="status" role="status"></p><details><summary>Use with iPhone Shortcuts</summary><ol><li>Run <strong>URL Encode</strong> on the notification text.</li><li>In a <strong>Text</strong> action, add this prefix and put the encoded text variable immediately after the equals sign.<code id="url"></code></li><li>Pass the combined text to <strong>Open URLs</strong> to review the alert in your signed-in browser.</li></ol></details></article></main><script>
const el=id=>document.getElementById(id);
(${installNumbers.toString()})(document);
const alertId=crypto.randomUUID();
el('url').textContent=location.origin+'/imports#text=';
el('day').value=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
function extract(){const raw=el('raw').value.trim();if(!raw)return;
if(/one.time.password|verification code|kode verifikasi|\\botp\\b/i.test(raw)){el('raw').value='';el('amount').value='';el('note').value='';el('status').textContent='Use a purchase alert without a verification code.';return}
const result=(${parseBankAlert.toString()})(raw);
el('amount').value=result?result.amount.toLocaleString('id-ID'):'';
el('note').value=result&&result.note!=='Bank alert'?result.note:'';
el('status').textContent='Check the amount, enter the merchant and confirm the transaction date.'}
el('extract').onclick=extract;
const encodedPath=location.pathname.match(${encodedImportPath});
let incoming=new URLSearchParams(location.hash.slice(1)).get('text');
if(encodedPath){
  try{incoming=decodeURIComponent(location.pathname.slice(encodedPath[0].length))}
  catch{el('status').textContent='This link could not be read. Paste the alert text to continue.'}
}
if(incoming||encodedPath)history.replaceState(null,'','/imports');
if(incoming){el('raw').value=incoming;extract()}
el('draft').onsubmit=async e=>{e.preventDefault();try{const result=await fetch('/api/suggestion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:alertId,amount:Number(el('amount').value.replaceAll('.','')),note:el('note').value,day:el('day').value})});if(!result.ok)throw Error('Unable to save suggestion.');location.href='/#inbox'}catch(err){el('status').textContent=err.message}};
</script></body></html>`;
