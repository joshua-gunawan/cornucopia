// Input follows the dashboard locale: periods group thousands and commas mark decimals.
export function installNumbers(container){
 for(const input of container.querySelectorAll('input[type=number]')){
  const decimal=input.step==='any';
  const initial=input.value;
  const min=input.min===''?-Infinity:Number(input.min);
  input.type='text';
  input.inputMode=decimal?'decimal':'numeric';
  input.dataset.numeric='true';
  input.value=initial===''?'':new Intl.NumberFormat('id-ID',{maximumFractionDigits:20}).format(Number(initial));
  function format(){
   const left=input.value.slice(0,input.selectionStart).replaceAll('.','').length;
   const raw=input.value.replaceAll('.','');
   const valid=(decimal?/^-?\d*(,\d*)?$/:/^-?\d*$/).test(raw);
   const n=Number(raw.replace(',','.'));
   input.setCustomValidity(valid && (!raw || (Number.isFinite(n)&&n>=min))?'':'Check the amount. Use a comma for decimals.');
   if(!valid)return;
   const [whole,fraction]=raw.split(',');
   input.value=whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(fraction===undefined?'':','+fraction);
   let pos=0,count=0;
   while(pos<input.value.length && count<left){if(input.value[pos++]!=='.')count++}
   input.setSelectionRange(pos,pos);
  }
  input.addEventListener('input',format);
 }
}
