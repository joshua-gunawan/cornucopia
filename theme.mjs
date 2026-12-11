function initializeTheme(){
  const key='cornucopia-theme';
  const choices=['light','dark','system'];
  const preference=matchMedia('(prefers-color-scheme: dark)');
  let choice='system';
  try {
    const saved=localStorage.getItem(key);
    if(choices.includes(saved))choice=saved;
  } catch { }
  const syncChrome=()=>{
    const color=getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    if(color)document.querySelector('meta[name="theme-color"]').content=color;
  };
  function apply(){
    document.documentElement.dataset.theme=choice==='system'?(preference.matches?'dark':'light'):choice;
    if(document.readyState!=='loading')syncChrome();
  }
  apply();
  document.addEventListener('DOMContentLoaded',syncChrome,{once:true});
  preference.addEventListener('change',()=>{if(choice==='system')apply()});
  return {
    get choice(){return choice},
    select(value){
      if(!choices.includes(value))return;
      try{localStorage.setItem(key,value);choice=value}catch{choice='system'}
      apply();
    }
  };
}

export const themedHead='<meta name="theme-color" content=""><script>const cornucopiaTheme=('+initializeTheme.toString()+')();<\/script>'+
  '<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">'+
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">'+
  '<link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/theme.css">';
