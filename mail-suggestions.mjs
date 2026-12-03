export function parseBankAlert(raw){
  if(/one.time.password|verification code|kode verifikasi|\botp\b/i.test(raw))return null;
  const text=raw.replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n');
  // Stop at the next field when Gmail flattens a table into one line.
  const labels='Status|Transaction Date|Transfer Type|Source of Fund|Source Currency|Beneficiary Account|Transfer Currency|Beneficiary Name|Transfer Amount|Remarks|Reference No\\.|Tanggal & Waktu|Dari|Nama Merchant|Merchant|Nama Penerima|Recipient Name|Jumlah|Nominal';
  const field=label=>text.match(new RegExp('(?:^|\\s)(?:'+label+')\\s*:\\s*([^\\n]+?)(?=\\s+(?:'+labels+')\\s*:|\\n|$)','i'))?.[1].trim();
  const bcaTransfer=/\bmyBCA\b|Bank Central Asia/i.test(text)&&/\b(?:Transfer Type|Beneficiary Name)\s*:/i.test(text);
  const kromQris=/\bQRIS\b/i.test(text)&&/\bKrom\b/i.test(text);
  const status=bcaTransfer?field('Status'):null;
  if(status&&!/^Successful$/i.test(status))return null;
  const amountText=bcaTransfer?field('Transfer Amount'):kromQris?field('Jumlah'):field('Transfer Amount|Jumlah|Nominal')||text;
  const match=amountText?.match(/(?:Rp\.?|IDR)\s*([0-9]+(?:[.,][0-9]+)*)/i);
  if(!match)return null;
  const amount=Number(match[1].replace(/[.,]00$/,'').replace(/[^0-9]/g,''));
  if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)return null;
  const name=bcaTransfer?field('Beneficiary Name'):field('Nama Merchant|Merchant|Beneficiary Name|Nama Penerima|Recipient Name');
  return {amount,note:name?.slice(0,160)||'Bank alert'};
}
