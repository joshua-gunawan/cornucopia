export function parseBankAlert(raw){
  if(/one.time.password|verification code|kode verifikasi|\botp\b/i.test(raw))return null;
  const match=raw.match(/(?:Rp\.?|IDR)\s*([0-9][0-9.,]*)/i);
  if(!match)return null;
  const amount=Number(match[1].replace(/[.,]00$/,'').replace(/[^0-9]/g,''));
  if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)return null;
  const merchant=raw.match(/(?:merchant[: ]+|\bdi |\bat )([^\n;,]{2,64})/i);
  return {amount,note:merchant?.[1].trim()||'Bank alert'};
}
