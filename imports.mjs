import {installNumbers} from './numbers.mjs';
export const importPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Import an alert · Cornucopia</title><link rel="stylesheet" href="/theme.css"></head><body class="import"><main><a href="/">Cornucopia home</a><header><h1>Import an alert</h1><p>Paste a transaction email or bank notification. Check the details before saving a private suggestion.</p></header><article><label for="raw">Alert text</label><textarea id="raw"></textarea><button id="extract">Read alert</button><form id="draft"><label for="amount">Amount in rupiah</label><input id="amount" type="number" step="1" required><label for="note">Merchant or description</label><input id="note" maxlength="500" required><label for="day">Transaction date</label><input id="day" type="date" required><button type="submit">Save suggestion</button></form><p id="status" role="status"></p><details><summary>Use with iPhone Shortcuts</summary><p>On iOS 27, choose a Notification trigger for your bank and filter for purchase alerts. URL-encode the transaction text and use Open URLs with the following address followed by the encoded text. This opens the review form in your signed-in browser.</p><code id="url"></code></details></article></main><script>
const el=id=>document.getElementById(id);
(${installNumbers.toString()})(document);
const alertId=crypto.randomUUID();
el('url').textContent=location.origin+'/imports#text=';
el('day').value=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
function extract(){const raw=el('raw').value.trim();if(!raw)return;
if(/one.time.password|verification code|kode verifikasi|\\botp\\b/i.test(raw)){el('raw').value='';el('amount').value='';el('note').value='';el('status').textContent='Use a purchase alert without a verification code.';return}
const match=raw.match(/(?:Rp\\.?|IDR)\\s*([0-9][0-9.,]*)/i);
if(match){const digits=match[1].replace(/[.,]00$/,'').replace(/[^0-9]/g,'');el('amount').value=Number(digits).toLocaleString('id-ID')}
const merchant=raw.match(/(?:merchant[: ]+|\\bdi |\\bat )([^\\n;,]{2,64})/i);el('note').value=merchant?merchant[1].trim():'';
el('status').textContent='Check the amount, enter the merchant and confirm the transaction date.'}
el('extract').onclick=extract;
const incoming=new URLSearchParams(location.hash.slice(1)).get('text');if(incoming){history.replaceState(null,'','/imports');el('raw').value=incoming;extract()}
el('draft').onsubmit=async e=>{e.preventDefault();try{const result=await fetch('/api/suggestion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:alertId,amount:Number(el('amount').value.replaceAll('.','')),note:el('note').value,day:el('day').value})});if(!result.ok)throw Error('Unable to save suggestion.');location.href='/#inbox'}catch(err){el('status').textContent=err.message}};
</script></body></html>`;
