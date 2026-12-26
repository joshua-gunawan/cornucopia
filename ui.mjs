import {installNumbers} from './numbers.mjs';
import {createComponents} from './components.mjs';
import {themedHead} from './theme.mjs';
import {rolloverModes} from './pockets.mjs';
function client(installNumbers,createComponents,theme,rolloverModes){
  if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)document.documentElement.classList.add('standalone');
  const icons={calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4 M17 3v4 M3 10h18',previous:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',eye:'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',eyeOff:'M3 3l18 18 M9 6.4A12 12 0 0 1 12 6c6.4 0 10 6 10 6a16 16 0 0 1-3 3.4 M6.1 7.9A17 17 0 0 0 2 12s3.6 6 10 6a11 11 0 0 0 4.1-.8',home:'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10',budgets:'M3 7h18v13H3z M4 7V5l13-2v4 M16 12h5v4h-5z',expenses:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8 M8 13h6',assets:'M3 19h18 M5 15l5-6 4 3 6-8 M15 4h5v5',inbox:'M3 13l3-8h12l3 8v6H3z M3 13h5l2 3h4l2-3h5',user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a8 8 0 0 1 16 0v2',shared:'M13 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M3 19a7 7 0 0 1 14 0 M16 5a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 3 5',plus:'M12 5v14 M5 12h14',edit:'M4 16l-1 5 5-1 13-13-4-4z M14 6l4 4',close:'M6 6l12 12 M18 6L6 18',note:'M5 3h9l5 5v13H5z M14 3v5h5 M8 12h8 M8 16h8',trash:'M4 7h16 M6 7l1 14h10l1-14 M9 7V4h6v3 M10 11v6 M14 11v6',bankCheck:'M2.5 9 10 4.5 17.5 9H2.5z M5 11.5v5 M9 11.5v5 M13 11.5V15 M2.5 19H12.5 M14.75 16.75 17 19l4.5-5',light:'M12 4V2m0 20v-2M4 12H2m20 0h-2M6 6 4.5 4.5m15 15L18 18M6 18l-1.5 1.5m15-15L18 6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',dark:'M20.8 15a8.7 8.7 0 0 1-11.9-11.9A9 9 0 1 0 20.8 15z',system:'M3 5h18v12H3z M8 21h8m-4-4v4',up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',food:'M4 3v7a3 3 0 0 0 6 0V3 M7 3v18 M20 3c-4 0-6 5-6 9h6m0-9v18',transit:'M5 17V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9H5m0-6h14M7 17v2m10-2v2M8 14h1m6 0h1',utility:'m13 2-8 12h6l-1 8 9-12h-6l1-8',gift:'M3 9h18v4H3z M5 13v8h14v-8M12 9v12m0-12c-5 0-7-2-6-4s4-1 6 4c2-5 5-6 6-4s-1 4-6 4',fashion:'m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0',leaf:'M5 19C2 9 10 3 21 3c0 12-6 18-14 16 M4 21l12-12'};
  const icon=(key)=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
  const tabs={home:'Overview',budgets:'Budgets',expenses:'Expenses',assets:'Assets',inbox:'Suggestions'};
  const tabFromHash=()=>Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'home';
  const root=document.querySelector('#app'), dialog=document.querySelector('dialog');
  let data, loadError='', signInRequired=false, tab=tabFromHash(),scope='All',category='',loaded=0;
  let selected=new URLSearchParams(location.search).get('cycle')||'';
  let chartDays={},activeScrub=null;
  if(!/^\d{4}-\d{2}-01$/.test(selected))selected='';
  const query=()=>selected?'?cycle='+selected:'';
  const numeric=value=>Number(String(value).replaceAll('.','').replace(',','.'));
  const safe=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  let amountsHidden=false;
  const mask='••••';
  try{amountsHidden=localStorage.getItem('cornucopia:hide-amounts')==='true'}catch{}
  const exactMoney=v=>'Rp'+Math.round(Number(v)||0).toLocaleString('id-ID');
  const fmt=v=>amountsHidden?mask:exactMoney(v);
  function compactNumber(value){
    const number=Math.round(Number(value)||0);
    const magnitude=Math.abs(number);
    const scales=[[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']];
    for(const [unit,suffix] of scales){
      if(magnitude>=unit)return (number/unit).toLocaleString('id-ID',{maximumFractionDigits:1})+suffix;
    }
    return number.toLocaleString('id-ID');
  }
  function compactMoney(value,signed=false){
    if(amountsHidden)return mask;
    const sign=value<0?'−':signed&&value>0?'+':'';
    return '<span class="compact-money" title="'+sign+exactMoney(Math.abs(value))+'">'+sign+'Rp'+compactNumber(Math.abs(value))+'</span>';
  }
  const pretty=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):'';
  const btn=(action,text,cl='btn',id='',title='')=>'<button type="button" class="'+cl+'" data-cmd="'+action+'" data-id="'+safe(id)+'"'+
    (title?' title="'+safe(title)+'"':'')+'>'+text+'</button>';
  const inboxMark=count=>'<span class="inbox-symbol" aria-hidden="true">'+icon('inbox')+
    '<span class="inbox-count">'+(count>99?'99+':count)+'</span></span>';
  const {Card:card,EmptyState:empty,ListRow,ProgressBar,Chip:expenseChip,SegmentedControl,Skeleton,PageHeader,Sidebar,BottomNav,PageShell,Modal}=createComponents({icon,safe});
  const iconAction=(action,key,label,id,style='')=>btn(action,icon(key)+'<span class="sr">'+safe(label)+'</span>',
    'iconbtn row-action'+(style?' '+style:''),id,label);
  const sum=(arr,fn)=>arr.reduce((v,r)=>v+Number(fn(r)||0),0);
  const getBudget=id=>id===null?{name:'Unbudgeted',scope:'personal'}:data.budgets.find(b=>String(b.id)===String(id));
  const activePockets=()=>data.budgets.filter(b=>!b.archived_at);
  const dailyPocket=pockets=>pockets.find(b=>b.name.toLowerCase()==='daily expense'&&b.scope==='personal')||
    pockets.find(b=>b.name.toLowerCase()==='daily expense');
  const spent=id=>sum(data.expenses.filter(x=>String(x.budget_id)===String(id)),x=>x.amount);
  const available=b=>Number(b.limit_idr)+Number(b.opening||0)+Number(b.adjustment||0);
  const balance=b=>available(b)-spent(b.id);
  const top=(title,extra='')=>'<div class="topline"><h2>'+title+'</h2>'+extra+'</div>';
  function budgetRow(b){
    const cost=spent(b.id);
    const match=data.cycle.start<=data.cycle.today?iconAction('match-pocket','bankCheck','Match bank balance',b.id):'';
    const parts=[fmt(b.limit_idr)+' allocated'];
    if(b.scope==='shared'&&b.my_allocation)parts.push(fmt(b.my_allocation)+' from your income');
    if(b.opening)parts.push(fmt(b.opening)+' carried in');
    if(b.adjustment)parts.push(fmt(b.adjustment)+' bank adjustment');
    parts.push(fmt(cost)+' spent');
    const remaining=available(b)-cost;
    const usage=(amountsHidden?0:Math.min(100,Math.max(0,100*cost/Math.max(1,available(b)))));
    const bar=ProgressBar(usage,'Budget used');
    const actions=(b.allocation_note?'<p class="bartext allocation-note">'+safe(b.allocation_note)+'</p>':'')+
      '<div class="sectionbuttons">'+iconAction('budget','edit','Edit pocket',b.id)+
      iconAction('allocation-note','note',b.allocation_note?'Edit allocation note':'Add allocation note',b.id)+match+
      iconAction('archive-pocket','trash','Delete pocket',b.id,'danger-action')+'</div>';
    parts.push(rolloverModes[b.rollover].summary);
    return '<details data-disclosure="pocket:'+safe(b.id)+'" class="pocket-row'+(remaining<0?' warn':'')+'"><summary><span>'+safe(b.name)+(remaining<0&&!amountsHidden?' <small class="budget-over">Over budget</small>':'')+'</span><b>'+fmt(remaining)+'</b></summary>'+
      bar+'<p class="bartext">'+parts.join(' · ')+'</p>'+actions+'</details>';
  }
  function pocketList(pockets,reordering){
    return '<div class="spread bartext"><span>Pocket</span><span>Remaining</span></div>'+pockets.map((b,i)=>reordering?pocketOrderRow(b,i,pockets):budgetRow(b)).join('');
  }

  const expenseGlyphs={Food:'food',Transport:'transit',Rent:'home',Utilities:'utility','Gifts / Charity':'gift',Fashion:'fashion',Wants:'gift'};
  function expenseRow(x){
    const original=x.note||x.category;
    const name=original===original.toUpperCase()||original===original.toLowerCase()?
      original.toLowerCase().replace(/(^|[\s-])\p{L}/gu,letter=>letter.toUpperCase()):original;
    const details=[x.category,getBudget(x.budget_id)?.name||'Budget'].filter(Boolean).join(' · ');
    const copy='<span class="recent-glyph">'+icon(expenseGlyphs[x.category]||'expenses')+'</span>'+
      '<span class="recent-copy"><strong>'+safe(name)+'</strong><small>'+safe(details)+'</small></span>';
    return ListRow((x.mine?btn('edit-expense',copy+'<span class="recent-edit">'+icon('edit')+
      '</span><span class="sr">Edit expense</span>','recent-entry',x.id):'<div class="recent-entry">'+copy+'</div>')+
      '<strong class="money">'+fmt(x.amount)+'</strong>','overview-expense expense-row');
  }
  function expenseGroups(entries,relativeDays=false,dayLimit=Infinity){
    const {today}=data.cycle;
    const yesterday=addDays(today,-1);
    const groups=new Map();
    for(const expense of entries){
      if(!groups.has(expense.day)){
        if(groups.size>=dayLimit)break;
        groups.set(expense.day,[]);
      }
      groups.get(expense.day).push(expense);
    }
    return [...groups].map(([day,expenses])=>{
      const label=relativeDays&&day===today?'Today':relativeDays&&day===yesterday?'Yesterday':pretty(day);
      return '<section class="expense-day"><h3><time datetime="'+safe(day)+'">'+safe(label)+'</time></h3>'+
        expenses.map(expenseRow).join('')+'</section>';
    }).join('');
  }
  function recentExpenses(){
    const latest=data.expenses.slice().sort((a,b)=>b.day.localeCompare(a.day)).slice(0,4);
    return '<section class="card recent-card">'+top('Recent expenses',btn('expenses','View all','smallbtn','all'))+
      (expenseGroups(latest,true)||empty('Expenses recorded this cycle will appear here.'))+'</section>';
  }
  function home(){
    const activeDaily=dailyPocket(activePockets());
    const historicDaily=dailyPocket(data.budgets);
    const {start,end,today,asOf}=data.cycle;
    const closed=end<today;
    const daily=activeDaily||(closed?historicDaily:null);
    const days=Math.max(1,Math.round((Date.parse(end)-Date.parse(start>today?start:asOf))/86400000)+1);
    const remaining=daily?balance(daily):0;
    const amount=daily?fmt(closed?remaining:Math.max(0,Math.floor(remaining/days))):'—';
    const daysLeft=days+' '+(days===1?'day':'days')+' left.';
    let support='Set a Daily Expense pocket in Budgets to see your allowance.';
    if(daily) support=closed?'Daily Expense balance at the end of this cycle.':
      fmt(remaining)+' left in Daily Expense · '+daysLeft;
    if(daily&&remaining<0) support=fmt(Math.abs(remaining))+' over the Daily Expense budget'+(closed?' at cycle end.':' · '+daysLeft);
    const allowance='<section class="card overview-allowance"><h2>'+(closed?'Closing Daily Expense balance':'Daily spend allowance')+
      '</h2><p class="allowance-amount money">'+amount+'</p><p class="allowance-detail">'+support+'</p></section>';
    return '<div class="overview-layout"><div class="overview-charts">'+allowance+dailySpendingChart(activeDaily||historicDaily)+'</div>'+
      recentExpenses()+'</div>';
  }
  const dayMs=86400000;
  const addDays=(day,count)=>new Date(Date.parse(day)+dayMs*count).toISOString().slice(0,10);
  const cycleDays=(start,end)=>Math.max(0,Math.round((Date.parse(end)-Date.parse(start))/dayMs)+1);
  const chartX=(index,last)=>49+343*index/Math.max(1,last);
  const trendTop=11,trendBottom=115;
  function trendScale(values){
    const min=amountsHidden?0:Math.min(0,...values);
    const max=amountsHidden?1:Math.max(1,...values);
    return {min,max,y:value=>trendBottom-(trendBottom-trendTop)*(value-min)/(max-min)};
  }
  function trendFrame(label,scale,ticks,marks){
    const grid=amountsHidden?[]:scale.min<0?[scale.min,0,scale.max]:[0,scale.max/2,scale.max];
    return '<svg class="trend-plot" viewBox="0 0 400 140" role="img" aria-label="'+safe(label)+'">'+
      grid.map(value=>'<path class="trend-grid" d="M49 '+scale.y(value)+'H392"/><text text-anchor="end" x="44" y="'+(scale.y(value)+3)+'">'+
        compactNumber(value)+'</text>').join('')+(amountsHidden?'':marks)+
      ticks.map(tick=>'<text x="'+tick.x+'" y="134" text-anchor="'+(tick.anchor||'middle')+'">'+safe(tick.label)+'</text>').join('')+'</svg>';
  }
  function trendLine(points,style){
    if(!points.length)return '';
    const [x,y]=points.at(-1);
    return '<polyline class="trend-line '+style+'" points="'+points.map(p=>p.join(',')).join(' ')+'"/>'+
      '<circle class="trend-point '+style+'" cx="'+x+'" cy="'+y+'" r="3"/>';
  }
  function trendValue(label,value,style=''){
    return '<div><dt>'+(style?'<i class="trend-key '+style+'" aria-hidden="true"></i>':'')+safe(label)+
      '</dt><dd>'+(value==null?'—':compactMoney(value))+'</dd></div>';
  }
  function chartPanel(kind,graphic,days){
    chartDays[kind]=days;
    const latest=days.at(-1);
    const marker=kind==='trend'?'<i class="scrub-dot"></i>':'';
    const label=kind==='trend'?'Cumulative spending by day':'Daily spending by day';
    return '<div class="scrub-plot '+kind+'-plot">'+graphic+
      '<div class="scrub-guide" aria-hidden="true" hidden>'+marker+'</div>'+
      '<output class="scrub-tooltip" hidden><span class="scrub-date"></span><strong class="money"></strong><span class="scrub-category"></span></output>'+
      '<div class="scrub-control" data-scrub="'+kind+'" role="slider" tabindex="0" aria-label="'+label+
      '" aria-valuemin="1" aria-valuemax="'+days.length+'" aria-valuenow="'+days.length+
      '" aria-valuetext="'+safe(latest.date+', '+latest.amount)+
      '" aria-description="Use the arrow keys to change day."></div></div>';
  }
  function monotonePath(points){
    const slopes=points.slice(1).map(([x,y],index)=>(y-points[index][1])/(x-points[index][0]));
    const tangent=index=>{
      if(index===0)return slopes[0];
      if(index===points.length-1)return slopes.at(-1);
      const before=slopes[index-1],after=slopes[index];
      // A shared harmonic tangent stays within the neighboring secants at flats and reversals.
      return before*after>0?2/(1/before+1/after):0;
    };
    let path='M'+points[0].join(',');
    for(let index=1;index<points.length;index++){
      const [x0,y0]=points[index-1],[x1,y1]=points[index];
      const offset=(x1-x0)/3;
      path+=' C'+(x0+offset)+','+(y0+offset*tangent(index-1))+
        ' '+(x1-offset)+','+(y1-offset*tangent(index))+' '+x1+','+y1;
    }
    return path;
  }
  function dailySpendingChart(daily){
    const {start,end,asOf,today,previous}=data.cycle;
    if(!daily)return card(top('Spending trend')+empty('Set a Daily Expense pocket to see your spending trend.'));
    const priorEnd=addDays(start,-1);
    const priorCutoff=priorEnd<today?priorEnd:today;
    function spending(expenses,first,last){
      const byDay=new Map();
      for(const entry of expenses){
        if(String(entry.budget_id)!==String(daily.id)||entry.day<first||entry.day>last)continue;
        if(!byDay.has(entry.day))byDay.set(entry.day,new Map());
        const categories=byDay.get(entry.day);
        categories.set(entry.category,(categories.get(entry.category)||0)+Number(entry.amount));
      }
      const largest=categories=>[...categories].filter(([,value])=>value>0).sort((a,b)=>b[1]-a[1])[0]?.[0];
      const running=new Map();
      let total=0;
      return Array.from({length:cycleDays(first,last)},(_,index)=>{
        const day=addDays(first,index);
        const categories=byDay.get(day)||new Map();
        const amount=sum([...categories.values()],value=>value);
        for(const [name,value] of categories)running.set(name,(running.get(name)||0)+value);
        total+=amount;
        return {day,amount,total,dailyCategory:largest(categories),cycleCategory:largest(running)};
      });
    }
    const selectedDays=spending(data.expenses,start,asOf);
    const elapsed=selectedDays.length;
    const priorDays=spending(data.previousExpenses,previous,priorCutoff).slice(0,elapsed);
    const selectedTotal=selectedDays.at(-1)?.total??null;
    const priorTotal=priorDays.at(-1)?.total??null;
    const stat='<dl class="overview-stats">'+trendValue('Spent this cycle',selectedTotal)+
      trendValue('Last cycle at this point',priorTotal)+trendValue('Daily average',elapsed?selectedTotal/elapsed:null)+'</dl>';
    if(!elapsed||amountsHidden){
      const message=amountsHidden?'Amounts are hidden.':'Spending will appear once this cycle starts.';
      return card(top('Spending trend')+empty(message)+stat)+card(top('Daily spending')+empty(message));
    }

    const delta=priorTotal===null?null:selectedTotal-priorTotal;
    const chip=delta===null?'':'<span class="cycle-delta '+(delta>0?'delta-more':delta<0?'delta-less':'')+'">'+
      (delta>0?'↑ ':delta<0?'↓ ':'')+compactMoney(delta,true)+' <span>vs last cycle</span></span>';
    const width=600,height=180;
    const min=Math.min(0,...selectedDays.map(d=>d.total),...priorDays.map(d=>d.total));
    const max=Math.max(1,...selectedDays.map(d=>d.total),...priorDays.map(d=>d.total));
    const y=value=>height-21-(height-46)*(value-min)/(max-min);
    const points=days=>[[0,y(0)],...days.map((day,index)=>[width*(index+1)/elapsed,y(day.total)])];
    const current=points(selectedDays),prior=points(priorDays);
    const priorY=prior.at(-1)[1];
    const currentY=current.at(-1)[1];
    let currentLabelY=currentY,priorLabelY=priorY;
    if(Math.abs(currentY-priorY)<22){
      const middle=(currentY+priorY)/2;
      const offset=currentY<=priorY?-12:12;
      currentLabelY=middle+offset;
      priorLabelY=middle-offset;
    }
    const currentPath=monotonePath(current);
    const trendGraphic='<svg viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none" role="img" aria-label="Cumulative spending through the same day in both cycles">'+
      '<defs><linearGradient id="overview-area" x1="0" x2="0" y1="0" y2="1"><stop stop-opacity="0"/><stop offset="1" stop-opacity=".22"/></linearGradient></defs>'+
      '<path fill="url(#overview-area)" d="'+currentPath+' V'+height+' H0 Z"/>'+
      (priorDays.length?'<path class="overview-previous-line" d="'+monotonePath(prior)+'"/>':'')+
      '<path class="overview-current-line" d="'+currentPath+'"/></svg>'+
      '<span class="line-caption current-caption" style="--label-y:'+currentLabelY/height*100+'%">'+
      safe(monthLabel(new Date(end+'T12:00Z'),{month:'short'}))+'</span>'+
      (priorDays.length?'<span class="line-caption previous-caption" style="--label-y:'+priorLabelY/height*100+'%">'+
      safe(monthLabel(new Date(priorEnd+'T12:00Z'),{month:'short'}))+'</span>':'');
    const trendDays=selectedDays.map((day,index)=>({date:pretty(day.day),amount:fmt(day.total),category:day.cycleCategory,
      x:100*(index+1)/elapsed,y:100*y(day.total)/height}));
    const trend='<section class="card overview-trend"><div class="trend-head"><div><h2>Spending trend</h2><p class="trend-total money">'+
      compactMoney(selectedTotal)+'</p></div>'+chip+'</div>'+chartPanel('trend',trendGraphic,trendDays)+stat+'</section>';

    const activeDays=selectedDays.map(day=>Math.abs(day.amount)).filter(Boolean).sort((a,b)=>a-b);
    if(!activeDays.length)return trend+card(top('Daily spending')+empty('Daily spending will appear as you add expenses.'));
    const middle=Math.floor(activeDays.length/2);
    const median=activeDays.length%2?activeDays[middle]:(activeDays[middle-1]+activeDays[middle])/2;
    const percentile=activeDays[Math.ceil(activeDays.length*.9)-1];
    const cap=Math.min(percentile,median*2)||1;
    const hasRefund=selectedDays.some(day=>day.amount<0);
    const hasSpending=selectedDays.some(day=>day.amount>0);
    const barBottom=56;
    const barTop=7;
    const chartHeight=64;
    const baseline=hasRefund?(hasSpending?(barTop+barBottom)/2:barTop):barBottom;
    const step=width/elapsed;
    const markers=[];
    const bars=selectedDays.map(({amount},index)=>{
      if(!amount)return '';
      const center=(index+.5)*step;
      const size=Math.min(cap,Math.abs(amount))/cap*(amount<0?barBottom-baseline:baseline-barTop);
      const top=amount<0?baseline:baseline-size;
      if(Math.abs(amount)>cap){
        const edge=amount<0?top+size:top;
        markers.push('<span aria-hidden="true" class="bar-cap'+(amount<0?' below':'')+'" style="left:'+
          100*center/width+'%;top:'+100*edge/chartHeight+'%"></span>');
      }
      return '<rect class="overview-bar" x="'+(center-step*.29)+'" y="'+top+'" width="'+step*.58+'" height="'+size+'" rx="2"/>';
    }).join('');
    const dailyGraphic='<svg viewBox="0 0 '+width+' '+chartHeight+'" preserveAspectRatio="none" role="img" aria-label="Daily spending bars. Dots indicate values above the display cap.">'+
      '<path class="bar-baseline" d="M0 '+baseline+'H'+width+'"/>'+bars+'</svg>'+markers.join('');
    const dailyDays=selectedDays.map((day,index)=>({date:pretty(day.day),amount:fmt(day.amount),category:day.dailyCategory,x:100*(index+.5)/elapsed}));
    const dailyCard='<section class="card overview-daily"><div class="daily-card-head"><h2>Daily spending</h2>'+
      (markers.length?'<span class="cap-key"><i aria-hidden="true"></i>Capped</span>':'')+'</div>'+
      chartPanel('daily',dailyGraphic,dailyDays)+'<p class="daily-tap-hint">Tap a day for details</p></section>';
    return trend+dailyCard;
  }
  const personalIncome=()=>sum(data.incomes.filter(e=>e.mine&&e.scope==='personal'),e=>e.amount);
  function incomePanel(){
    const allocated=sum(data.budgets,b=>b.my_allocation);
    const remaining=personalIncome()-allocated;
    const state=remaining<0?'Overallocated':'Unallocated';
    const canCopy=data.cycle.start>=data.cycle.current&&data.previousBudgets.some(b=>!b.archived_at&&b.my_allocation>0);
    const entries=data.incomes.map(e=>'<li class="income-entry"><span>'+
      safe([e.scope==='shared'?'Previous shared income':'',e.income_type,e.name].filter(Boolean).join(' · '))+'</span>'+
      '<div class="income-entry-actions"><strong class="money">'+fmt(e.amount)+'</strong>'+
      (e.mine?iconAction('edit-income','edit','Edit income',e.id):'')+'</div></li>').join('');
    return '<div class="incomeplan"><div><strong>Personal income '+fmt(personalIncome())+'</strong><p>Allocated '+
     fmt(allocated)+' · '+state+' '+fmt(Math.abs(remaining))+'</p></div>'+
     (entries?'<ul class="income-entries" role="list">'+entries+'</ul>':'')+
     '<div class="sectionbuttons">'+btn('income','Add income')+(activePockets().length?btn('allocate','Allocate income'):'')+
       (canCopy?btn('copy','Copy previous month'):'')+'</div></div>';
  }
  const allocationTypes=[['needs','Needs'],['wants','Wants'],['savings','Savings'],['unassigned','Unassigned']];
  function allocationInsight(){
    const heading=top('Allocation');
    if(!data)return card(heading+'<p class="muted" role="status">Loading allocations…</p>');
    if(amountsHidden)return card(heading+empty('Amounts are hidden.'));
    const groups=allocationTypes.map(([type,label])=>{
      const pockets=data.budgets.filter(b=>(b.type||'unassigned')===type&&b.my_allocation>0);
      return {type,label,pockets,amount:sum(pockets,b=>b.my_allocation)};
    });
    const total=sum(groups,g=>g.amount);
    if(!total)return card(heading+empty('Allocated income will appear here.'));
    // Distribute leftover percentage points to the largest fractions so the display totals 100.
    const exact=groups.map(g=>100*g.amount/total);
    const rounded=exact.map(Math.floor);
    const rank=exact.map((_,index)=>index).sort((a,b)=>(exact[b]-rounded[b])-(exact[a]-rounded[a]));
    for(const index of rank.slice(0,100-sum(rounded,n=>n)))rounded[index]++;
    const bar=groups.filter(g=>g.amount>0).map(g=>
      '<button type="button" class="allocation-segment '+g.type+'" data-allocation-type="'+g.type+
      '" aria-label="'+g.label+' allocation" aria-controls="allocation-'+g.type+'" aria-expanded="false" style="flex-grow:'+
      (100*g.amount/total)+'"></button>').join('');
    const items=groups.map((g,index)=>{
      if(g.type==='unassigned'&&!g.amount)return '';
      const summary='<span class="allocation-name"><i class="allocation-dot '+g.type+'" aria-hidden="true"></i>'+g.label+'</span>'+
        '<strong class="money">'+fmt(g.amount)+'</strong><span>'+rounded[index]+'%</span>';
      const breakdown=g.pockets.map(b=>'<li><span>'+safe(b.name)+(b.archived_at?' · Deleted':'')+'</span><strong class="money">'+fmt(b.my_allocation)+'</strong></li>').join('');
      return '<div class="allocation-entry-row"><details id="allocation-'+g.type+'" data-disclosure="allocation-'+g.type+'"><summary>'+summary+'</summary>'+
        (breakdown?'<ul>'+breakdown+'</ul>':'<p class="muted">No allocated pockets.</p>')+'</details>'+
        (g.type==='unassigned'&&activePockets().some(b=>b.type==='unassigned')?btn('allocation-types','Set types','smallbtn'):'')+'</div>';
    }).join('');
    return card(heading+'<div class="allocation-bar" role="group" aria-label="Allocation breakdown">'+bar+
      '<i class="allocation-tick" aria-hidden="true"></i><i class="allocation-tick" aria-hidden="true"></i></div>'+
      '<div class="allocation-rows">'+items+'</div><p class="muted allocation-note">50/30/20 is a common guide, not a rule.</p>','allocation-card');
  }
  let reorderScope='', dragPocket, savingOrder=false;
  function deletedPockets(){
    const deleted=data.budgets.filter(b=>b.archived_at);
    if(!deleted.length)return '';
    const rows=deleted.map(b=>ListRow('<div><strong>'+safe(b.name)+'</strong><small>'+
      (b.scope==='shared'?'Shared':'Personal')+'</small></div>'+btn('restore-pocket','Restore<span class="sr"> '+safe(b.name)+'</span>',
      'smallbtn visibility-action',b.id),'deleted-pocket')).join('');
    return card('<details class="manage-visibility" data-disclosure="deleted-pockets"><summary>Deleted pockets <span>'+deleted.length+'</span></summary>'+
      rows+'<div class="msg" role="alert"></div></details>','deleted-pockets');
  }
  function budgets(){
    const sections=data?['personal','shared'].map(scope=>{
      const pockets=activePockets().filter(b=>b.scope===scope);
      const title=scope==='personal'?'Personal pockets':'Shared pockets';
      const reordering=reorderScope===scope;
      const controls='<div class="sectionbuttons">'+btn('budget','Add '+scope+' pocket','smallbtn',scope)+
        (pockets.length>1||reordering?btn('reorder',reordering?'Done':'Reorder','smallbtn',scope):'')+'</div>';
      return card(top(title,controls)+(pockets.length?
        (reordering?'<p class="muted">Drag the handle or use the up and down buttons.</p><output class="msg" role="status"></output>':'')+
        pocketList(pockets,reordering):empty('No '+scope+' pockets yet.')));
    }).join(''):Skeleton();
    const income=data?incomePanel():'<p class="muted">Loading income…</p>';
    return '<div class="budget-layout"><aside class="stack budget-rail">'+
      card(top('Income')+income)+allocationInsight()+
      '</aside><div class="stack pocket-grid">'+sections+(data?deletedPockets():'')+'</div></div>';
  }
  function pocketOrderRow(b,index,pockets){
    const disabled=direction=>direction?' disabled':'';
    const arrow=(direction,label,atEdge)=>'<button type="button" class="smallbtn" data-cmd="move-'+direction+
      '" data-id="'+safe(b.id)+'" aria-label="Move '+safe(b.name)+' '+direction+'"'+disabled(atEdge)+'>'+label+'</button>';
    return '<div class="pocket-sort-row" data-pocket="'+safe(b.id)+'"><span class="drag-pocket" aria-hidden="true">⠿</span><div>'+
      budgetRow(b)+'</div><div class="pocket-arrows">'+arrow('up','↑',index===0)+arrow('down','↓',index===pockets.length-1)+'</div></div>';
  }
  async function movePocket(id,targetIndex,focusCommand){
    if(savingOrder||!data)return;
    const scope=getBudget(id)?.scope;
    const pockets=activePockets().filter(b=>b.scope===scope).map(b=>b.id);
    const index=pockets.indexOf(id);
    if(index<0||targetIndex<0||targetIndex>=pockets.length||index===targetIndex)return;
    pockets.splice(index,1);
    pockets.splice(targetIndex,0,id);
    savingOrder=true;
    try{
      const res=await fetch('/api/budget-order'+query(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,pockets})});
      if(!res.ok)throw Error('Could not save the pocket order. Try again.');
      await refresh();
      if(focusCommand){
        const row=[...root.querySelectorAll('[data-pocket]')].find(el=>el.dataset.pocket===id);
        (row?.querySelector('[data-cmd="'+focusCommand+'"]:enabled')||row?.querySelector('.pocket-arrows button:enabled'))?.focus();
      }
    }catch(error){
      const status=root.querySelector('.pocket-grid output');
      if(status)status.textContent=error.message;
    }finally{savingOrder=false}
  }
  root.addEventListener('pointerdown',event=>{
    if(event.button!==0||savingOrder||!event.target.closest('.drag-pocket'))return;
    event.preventDefault();
    const handle=event.target.closest('.drag-pocket');
    handle.setPointerCapture(event.pointerId);
    dragPocket={id:handle.closest('[data-pocket]').dataset.pocket,pointer:event.pointerId};
  });
  function pocketUnderPointer(event){
    return document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-pocket]');
  }
  root.addEventListener('pointermove',event=>{
    if(dragPocket?.pointer!==event.pointerId)return;
    const target=pocketUnderPointer(event);
    for(const row of root.querySelectorAll('[data-pocket]'))row.classList.toggle('drop-target',row===target);
  });
  root.addEventListener('pointerup',event=>{
    if(dragPocket?.pointer!==event.pointerId)return;
    const {id}=dragPocket;
    const target=pocketUnderPointer(event);
    dragPocket=null;
    root.querySelector('.drop-target')?.classList.remove('drop-target');
    if(target)movePocket(id,activePockets().filter(b=>b.scope===getBudget(id)?.scope).findIndex(b=>b.id===target.dataset.pocket));
  });
  root.addEventListener('pointercancel',()=>{dragPocket=null;root.querySelector('.drop-target')?.classList.remove('drop-target')});
  const inExpenseScope=x=>scope==='All'||getBudget(x.budget_id)?.scope===scope.toLowerCase();
  const percent=value=>value.toLocaleString('en-GB',{style:'percent',maximumFractionDigits:1});
  let reviewOpen=false,reviewMode='ytd',reviewScope='mine',reviewData=null,reviewError='',reviewRequest=0;
  let showAllTransactions=false;
  function reviewUrl(download=false){
    const params=new URLSearchParams(query());
    params.set('window',reviewMode);params.set('scope',reviewScope);
    if(download)params.set('format','xlsx');
    return '/api/spending-review?'+params;
  }
  const fullDate=day=>monthLabel(new Date(day+'T12:00Z'),{day:'numeric',month:'short',year:'numeric'});
  function reviewAmount(value,signed=false){
    if(amountsHidden)return mask;
    const sign=value<0?'−':signed&&value>0?'+':'';
    return '<span class="review-amount-full">'+sign+exactMoney(Math.abs(value))+'</span>'+
      '<span class="review-amount-compact">'+compactMoney(value,signed)+'</span>';
  }
  function calculationInfo(id,label,description){
    return '<button type="button" class="calculation-info" aria-label="'+safe(label)+' calculation" aria-describedby="'+id+
      '" aria-expanded="false" data-calculation><span aria-hidden="true">i</span></button>'+
      '<span class="calculation-tip" id="'+id+'" role="tooltip">'+safe(description)+'</span>';
  }
  function reviewPlot(review){
    if(amountsHidden)return '<p class="muted">Amounts are hidden.</p>';
    const columns=review.current.months;
    const values=[...columns,...review.prior.months].map(month=>month.amount);
    const min=Math.min(0,...values),max=Math.max(1,...values),step=480/columns.length;
    const y=value=>93-81*(value-min)/(max-min);
    const bars=columns.map((month,i)=>{
      const prior=review.prior.months[i], x=20+step*i, width=Math.min(15,step*.32), middle=x+step*.5;
      function bar(item,left,style){
        if(!item.count)return '';
        return '<rect class="'+style+'" x="'+left+'" y="'+Math.min(y(0),y(item.amount))+'" width="'+width+
          '" height="'+Math.max(1,Math.abs(y(item.amount)-y(0)))+'" rx="2"/>';
      }
      return bar(prior,middle-width-1,'review-prior')+bar(month,middle+1,'review-current')+
        '<text x="'+middle+'" y="111" text-anchor="middle">'+safe(monthLabel(new Date(month.end+'T12:00Z'),{month:'short'}))+'</text>';
    }).join('');
    return '<div class="review-key"><span><i class="review-current"></i>Selected period</span><span><i class="review-prior"></i>Prior period</span></div>'+
      '<svg class="review-plot" viewBox="0 0 520 117" aria-hidden="true"><path d="M20 '+y(0)+'H500"/>'+bars+'</svg>';
  }
  function categoryWaterfall(review){
    const {waterfall:steps,waterfallBasis:basis,comparable,current,prior}=review;
    if(amountsHidden)return '<p class="muted">Amounts are hidden.</p>';
    if(!steps?.length)return '<p class="muted">'+
      (current.recorded||prior.recorded?'Category totals are zero in this view.':'Record an expense to see the category waterfall.')+'</p>';
    const comparing=basis==='change';
    const note=comparing?'Percentages show each group’s share of total movement before increases and decreases offset.':
      (comparable?'Category totals match in both periods. Showing selected-period spending.':
        basis==='current'?'No prior-period records. Showing selected-period spending.':'No selected-period records. Showing prior-period spending.')+
      ' Percentages use absolute amounts.';
    let running=0;
    const rows=steps.map(step=>{
      const start=running;
      running+=step.change;
      return {...step,start,end:running};
    });
    rows.push({name:comparing?'Net change':'Total spending',change:running,start:0,end:running,total:true});
    const minimum=Math.min(0,...rows.map(row=>row.end));
    const maximum=Math.max(0,...rows.map(row=>row.end));
    const position=value=>(value-minimum)/(maximum-minimum)*100;
    const items=rows.map(row=>{
      const from=position(row.start), to=position(row.end);
      const color=row.total?'waterfall-total':row.change<0?'waterfall-decrease':'waterfall-increase';
      const style='--zero:'+position(0)+'%;--from:'+(row.total?to:from)+'%;--to:'+to+
        '%;--left:'+Math.min(from,to)+'%;--length:'+Math.abs(to-from)+'%';
      return '<li class="waterfall-step '+color+'"><span class="waterfall-name">'+safe(row.name)+'</span>'+
        '<span class="waterfall-track" aria-hidden="true" style="'+style+'"><i class="waterfall-zero"></i><i class="waterfall-bar"></i></span>'+
        '<span class="waterfall-value">'+compactMoney(row.change,comparing)+
        (row.share===undefined?'':'<small>'+safe(row.share<.001?'<0.1%':percent(row.share))+'</small>')+'</span></li>';
    }).join('');
    return '<figure class="category-waterfall"><figcaption>'+safe(note)+'</figcaption>'+
      '<ol aria-label="'+(comparing?'Category changes and their share of movement':'Recorded spending by category')+'">'+items+'</ol></figure>';
  }
  function spendingReviewPage(){
    const controls=(cmd,active,choices,label)=>'<div class="sectionbuttons review-picker" role="group" aria-label="'+label+'">'+
      choices.map(([id,name])=>expenseChip(cmd,id,name,active===id)).join('')+'</div>';
    const filters='<div class="review-toolbar">'+controls('review-window',reviewMode,[['ytd','Year to date'],['ttm','Trailing 12 months']],'Review window')+
      controls('review-scope',reviewScope,[['mine','My spending'],['shared','Shared spending'],['total','Total spending']],'Review scope')+'</div>';
    const header='<div class="topline"><h2>Spending review</h2>'+btn('spending-review','Back to transactions','smallbtn')+'</div>'+filters;
    if(reviewError)return card(header+'<p class="msg" role="alert">'+safe(reviewError)+' '+btn('review-retry','Retry','smallbtn')+'</p>');
    if(!reviewData)return card(header+'<p class="muted" role="status">Loading spending review…</p>');
    const {current,prior,comparable,categories}=reviewData;
    const range=side=>fullDate(side.months[0].start)+' – '+fullDate(side.months.at(-1).end);
    const currentMoney=current.recorded?compactMoney(current.amount):'—', priorMoney=prior.recorded?compactMoney(prior.amount):'—';
    const difference=current.amount-prior.amount, percentage=comparable&&prior.amount>0?difference/prior.amount:null;
    const delta=comparable?compactMoney(difference,true)+(percentage===null||amountsHidden?'':' <small>('+safe((percentage>0?'+':'')+percent(percentage))+')</small>'):'—';
    const coverage=(record,label)=>label+' '+record.recorded+' of '+record.months.length+' months with records'+
      (record.imported?' · '+record.imported+' with imports':'');
    const coverageNote='<p class="bartext">'+safe(coverage(current,'Selected:')+' · '+coverage(prior,'Prior:'))+
      '. Months without records and historical imports may be incomplete.</p>';
    const rows=current.months.map((month,index)=>{
      const other=prior.months[index];
      const metric=point=>point.count?reviewAmount(point.amount)+(point.imported?' <small>Imported</small>':''):'<small>No records</small>';
      return '<tr><th scope="row">'+safe(fullDate(month.end))+'</th><td>'+metric(month)+'</td><td>'+metric(other)+'</td></tr>';
    }).join('');
    const dataCells=(now,before)=>'<td>'+(current.recorded?reviewAmount(now):'—')+'</td><td>'+(prior.recorded?reviewAmount(before):'—')+
      '</td><td>'+(comparable?reviewAmount(now-before,true):'—')+'</td>';
    const drivers=categories.map(item=>'<tr><th scope="row">'+safe(item.name)+'</th>'+dataCells(item.current,item.prior)+'</tr>').join('');
    return '<div class="stack">'+card(header+
      '<div class="review-metrics"><dl><dt>Selected period</dt><dd>'+currentMoney+'</dd><dd class="muted">'+safe(range(current))+'</dd></dl>'+
      '<dl><dt>Prior period</dt><dd>'+priorMoney+'</dd><dd class="muted">'+safe(range(prior))+'</dd></dl>'+
      '<dl class="calculation-row"><dt>Recorded change '+calculationInfo('review-calculation','Recorded change',
        'Selected spending minus prior spending. Refunds reduce spending. Percent change uses prior spending when it is positive.')+
      '</dt><dd>'+delta+'</dd></dl></div>'+
      (reviewScope==='total'?'<p class="bartext">Your expenses and all shared-pocket expenses, counted once.</p>':'')+
      coverageNote)+
      card(top('Category waterfall')+categoryWaterfall(reviewData))+
      card(top('Monthly spending','<a class="smallbtn" href="'+safe(reviewUrl(true))+'">Download Excel review</a>')+
      (current.recorded||prior.recorded?reviewPlot(reviewData):'<p class="muted">Add expenses to see the monthly trend.</p>')+
      '<details class="assetitem" data-disclosure="review-monthly-values"><summary>Monthly values</summary><table class="review-table" aria-label="Monthly spending">'+
      '<thead><tr><th scope="col">Period ending</th><th scope="col">Selected</th><th scope="col">Prior</th></tr></thead><tbody>'+
      rows+'</tbody></table></details>')+
      (drivers?card(top('Category drivers')+'<table class="review-table" aria-label="Category drivers">'+
        '<thead><tr><th scope="col">Category</th><th scope="col">Selected</th><th scope="col">Prior</th><th scope="col">Change</th></tr></thead>'+
        '<tbody>'+drivers+'</tbody></table>'):'')+'</div>';
  }
  async function loadSpendingReview(){
    const seq=++reviewRequest;
    reviewData=null;reviewError='';draw();
    try{
      const response=await fetch(reviewUrl(),{cache:'no-store'});
      if(!response.ok)throw Error('Could not load spending review. Try again.');
      const result=await response.json();
      if(seq===reviewRequest)reviewData=result;
    }catch(error){
      if(seq===reviewRequest)reviewError=error.message;
    }
    if(seq===reviewRequest&&tab==='expenses'&&reviewOpen)draw();
  }
  function expenseBreakdown(current,prior,compareThrough){
    const categories=new Map();
    for(const x of [...current,...prior]){
      if(!categories.has(x.category))categories.set(x.category,{name:x.category,amount:0,previous:0});
    }
    for(const x of current)categories.get(x.category).amount+=Number(x.amount);
    for(const x of prior)categories.get(x.category).previous+=Number(x.amount);
    if(!categories.size)return empty('Category totals appear after your first entry.');
    const ordered=[...categories.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
    const total=sum(ordered,x=>Math.max(0,x.amount));
    let position=0;
    const slices=[];
    const legend=ordered.map((row,index)=>{
      const color=index<7?'var(--chart-'+(index+1)+')':'var(--chart-other)';
      const share=row.amount>0?row.amount/total:null;
      if(share!==null){
        const end=position+share*100;
        slices.push(color+' '+position+'% '+Math.min(100,end)+'%');
        position=end;
      }
      const change=row.previous>0?(row.amount-row.previous)/row.previous:null;
      const difference=change===null?(row.previous===0&&row.amount>0?'New':'—'):
        (change>0?'+':'')+percent(change);
      return '<li><button type="button" class="category-choice" data-cmd="category" data-id="'+safe(row.name)+
        '" aria-pressed="'+(category===row.name)+'"><span class="category-name"><i class="category-dot" aria-hidden="true"'+
        ((!amountsHidden&&share!==null)?' style="--slice:'+color+'"':'')+'></i>'+safe(row.name)+'</span>'+
        '<span class="category-amount">'+compactMoney(row.amount)+'</span>'+
        '<span><span class="sr">Share </span>'+(amountsHidden?mask:share===null?'—':percent(share))+'</span>'+
        '<span><span class="sr">Change </span>'+(amountsHidden?mask:difference)+'</span></button></li>';
    }).join('');
    const excluded=ordered.some(row=>row.amount<0);
    const fill=slices.length===1?'var(--chart-1)':'conic-gradient('+slices.join(',')+')';
    const ring='<div class="category-doughnut"'+(!amountsHidden&&slices.length?' style="--slices:'+fill+'"':'')+
      '><div><span>'+(excluded?'Positive net spend':'Net spend')+'</span><strong>'+compactMoney(total)+'</strong></div></div>';
    const period=data.cycle;
    const previousLabel=pretty(period.previous)+'–'+pretty(compareThrough);
    return '<p class="muted">Net spending compared with '+safe(previousLabel)+'.</p>'+
      '<div class="category-breakdown">'+ring+'<div class="category-legend">'+
      '<div class="category-legend-head" aria-hidden="true"><span>Category</span><span>Spent</span><span>Share</span><span>Change</span></div>'+
      '<ul aria-label="Category spending, share of total, and change">'+legend+'</ul></div></div>'+
      (excluded?'<p class="bartext">Shares are based on categories with positive net spend. Categories with a net refund appear in the list.</p>':'');
  }
  function expenses(){
    if(reviewOpen)return spendingReviewPage();
    const {start,end,asOf,previous}=data.cycle;
    const rows=data.expenses.filter(inExpenseScope);
    const previousEnd=addDays(start,-1);
    const elapsed=cycleDays(start,asOf);
    const compareThrough=asOf===end?previousEnd:addDays(previous,Math.min(elapsed,cycleDays(previous,previousEnd))-1);
    const current=rows.filter(x=>x.day<=asOf);
    const prior=data.previousExpenses.filter(x=>inExpenseScope(x)&&x.day<=compareThrough);
    const categories=[...new Set([...rows.map(x=>x.category),category].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const filtered=rows.filter(x=>!category||x.category===category).sort((a,b)=>b.day.localeCompare(a.day));
    const chips=categories.length?'<div class="chip-strip transaction-filters" role="group" aria-label="Transaction category">'+
      expenseChip('category','','All categories',!category)+categories.map(name=>expenseChip('category',name,name,category===name)).join('')+'</div>':'';
    const more=new Set(filtered.map(x=>x.day)).size>2;
    const toggleLabel=showAllTransactions?'Show last 2 days':'View all';
    const toggle=more?'<button type="button" class="iconbtn transaction-toggle" data-cmd="toggle-transactions" aria-expanded="'+
      showAllTransactions+'" aria-controls="expense-transactions" aria-label="'+toggleLabel+'" title="'+toggleLabel+'">'+
      icon(showAllTransactions?'up':'down')+'</button>':'';
    const transactions=card(top('Transactions')+
      (chips||toggle?'<div class="transaction-tools">'+chips+toggle+'</div>':'')+
      '<div id="expense-transactions">'+(expenseGroups(filtered,false,showAllTransactions?Infinity:2)||empty('No transactions in this view.'))+'</div>',
      'transactions-card');
    const breakdown=elapsed?expenseBreakdown(current,prior,compareThrough):empty('This cycle hasn’t started.');
    return '<div class="expense-toolbar"><div class="chip-strip filters" role="group" aria-label="Expense scope">'+
      ['All','Personal','Shared'].map(s=>expenseChip('scope',s,s,scope===s)).join('')+'</div>'+
      btn('spending-review','Spending review','smallbtn')+'</div>'+
      '<div class="stack">'+transactions+
      card('<dl class="expense-summary"><div><dt>Confirmed spending</dt><dd class="money">'+fmt(sum(rows,x=>x.amount))+
        '</dd></div><div><dt>Transactions</dt><dd class="money">'+rows.length+'</dd></div></dl>','expense-summary-card')+
      card(top('Spending by category')+breakdown,'category-card')+'</div>';
  }
  const value=x=>Number(x.quantity)*Number(x.price)*Number(x.fx);
  const key=x=>JSON.stringify([x.name,x.platform]);
  function snapshots(rows,day){const result=new Map();for(const x of rows.filter(a=>a.day<=day).sort((a,b)=>a.day.localeCompare(b.day)))result.set(key(x),x);return result}
  function valueOn(x,day){
    const initial=value(x);
    if(!x.dep_end||day<=x.day)return initial;
    const elapsed=(Date.parse(day)-Date.parse(x.day))/(Date.parse(x.dep_end)-Date.parse(x.day));
    return initial+(x.residual-initial)*Math.min(1,elapsed);
  }
  let selectedAssetMonth='';
  function assetChart(rows,close){
    if(!rows.length)return empty('Add your first holding to start the trend.');
    const end=new Date(close);
    function monthValue(day){
      const holdings=[...snapshots(rows,day).values()];
      const current=sum(holdings.filter(x=>x.classification==='current'),x=>valueOn(x,day));
      const nonCurrent=sum(holdings.filter(x=>x.classification==='non-current'),x=>valueOn(x,day));
      return {day,current,nonCurrent,total:current+nonCurrent,known:holdings.length>0,
        carried:holdings.filter(x=>x.day<day).length};
    }
    const months=Array.from({length:12},(_,index)=>{
      const day=monthKey(new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-11+index,27)));
      return {...monthValue(day),index};
    });
    const latest=months.at(-1);
    if(!latest.known)return empty('The first valuation will appear after its budget cycle closes.');
    const annual=data.assetTrendChange;
    const active=months.find(m=>m.day===selectedAssetMonth)||latest;
    const values=months.filter(m=>m.known);
    const scale=trendScale(values.flatMap(m=>[m.current,m.total]));
    const points=key=>values.map(m=>[chartX(m.index,11),scale.y(m[key])]);
    function band(top,bottom,style){
      if(values.length<2)return '';
      return '<polygon class="'+style+'" points="'+[...top,...bottom.reverse()].map(point=>point.join(',')).join(' ')+'"/>';
    }
    const current=points('current'), combined=points('total');
    const selectedX=chartX(active.index,11);
    const marks=band(current,values.map(m=>[chartX(m.index,11),scale.y(0)]),'asset-current-area')+
      band(combined,[...current],'asset-noncurrent-area')+
      (active.known?'<path class="trend-marker" d="M'+selectedX+' 10V115"/>':'')+
      trendLine(current,'trend-current')+trendLine(combined,'trend-total');
    const dateLabel=day=>monthLabel(new Date(day+'T12:00Z'),{day:'numeric',month:'short',year:'numeric'});
    const axisLabel=day=>monthLabel(new Date(day+'T12:00Z'),{month:'short'});
    const ticks=[0,3,6,9,11].map(index=>({x:chartX(index,11),label:axisLabel(months[index].day),anchor:index===11?'end':undefined}));
    const measure=(m,key)=>m.known?m[key]:null;
    const fields=[['Current','current','trend-current'],['Non-current','nonCurrent','trend-noncurrent'],['Total','total','trend-total']];
    const table=months.map(m=>'<tr><th scope="row">'+dateLabel(m.day)+'</th>'+
      fields.map(([,key])=>'<td>'+(m.known?compactMoney(m[key]):'—')+'</td>').join('')+'</tr>').join('');
    function change(label,key){
      const type=key==='current'?'current':'non-current';
      const delta=annual.byClass[type], opening=annual.openingByClass[type];
      const percent=opening>0?delta/opening*100:null;
      const pct=percent==null?'% unavailable':(percent>0?'+':'')+percent.toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
      return '<div><dt>'+label+'</dt><dd>'+compactMoney(delta,true)+
        (amountsHidden?'':' <small>('+pct+')</small>')+'</dd></div>';
    }
    const changes=annual?.comparable?'<p class="muted">Since '+dateLabel(annual.opening)+
      (annual.missing?' · Partial comparison':'')+'</p><dl class="trend-values asset-change-values">'+fields.slice(0,2).map(([label,key])=>change(label,key)).join('')+'</dl>':
      '<p class="muted">Add an earlier valuation to compare completed cycles.</p>';
    return '<p class="bartext">Completed cycles use the latest valuation on or before the 27th.</p>'+
      '<h3>'+(annual?.fullYear?'12-month change':'Change since first snapshot')+'</h3>'+changes+
      trendFrame('Stacked current and non-current assets in IDR. The top line shows the combined total.',scale,ticks,marks)+
      '<div class="trend-month"><label>Values for <select data-asset-month>'+
      months.map(m=>'<option value="'+m.day+'"'+(m.day===active.day?' selected':'')+'>'+dateLabel(m.day)+'</option>').join('')+'</select></label></div>'+
      '<dl class="trend-values">'+fields.map(([label,key,style])=>trendValue(label,measure(active,key),style)).join('')+'</dl>'+
      (active.carried?'<p class="bartext">'+active.carried+' '+(active.carried===1?'valuation carried':'valuations carried')+' forward.</p>':'')+
      '<details class="assetitem" data-disclosure="asset-monthly-values"><summary>All monthly values</summary><table class="month-values trend-table"><thead><tr><th scope="col">Date</th>'+
      fields.map(([label])=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table></details>';
  }
  const assetGroups=[
    ['Cash & bank accounts',['Cash','Bank account','Foreign currency']],
    ['E-wallets',['E-wallet']],
    ['Investments',['Investment account','Crypto','Bonds','Indonesian stocks','US stocks','P2P lending','Crowdfunding']],
    ['Precious metals',['Gold']],['Property & equipment',['Property','Vehicle','Electronics']],['Other balances',['Other']]
  ];
  function monthlyAssetSummary(){
    const {start,end,asOf}=data.cycle;
    const heading=top('Monthly summary')+'<p class="muted">'+safe(fullDate(start)+' – '+fullDate(asOf<start?end:asOf))+'</p>';
    const movement=data.monthlyAssets;
    if(!movement)return card(heading+empty('The summary appears once this budget cycle begins.'));
    const movementLabel=movement.missing?'Partial · '+movement.missing+' '+(movement.missing===1?'holding lacks':'holdings lack')+' an opening value.':'';
    const carryLabel=movement.carried?movement.carried+' '+(movement.carried===1?'holding has':'holdings have')+' no new valuation.':'';
    const valuationRows=movement.holdings.map(holding=>{
      const opening=holding.openingDay?fullDate(holding.openingDay):holding.acquired?'Acquired '+fullDate(holding.acquired):'Opening unavailable';
      const closing=fullDate(holding.closingDay)+(holding.unchanged?' · No new valuation':'')+(holding.modelled?' · Includes depreciation':'');
      return '<div class="valuation-comparison"><h3>'+safe(holding.name)+'</h3><p class="muted">'+safe(holding.platform)+'</p>'+
        '<dl class="summary-lines"><div><dt>Opening <small>'+safe(opening)+'</small></dt><dd>'+
        (holding.before===null?'—':fmt(holding.before))+'</dd></div><div><dt>Closing <small>'+safe(closing)+
        '</small></dt><dd>'+fmt(holding.after)+'</dd></div></dl></div>';
    }).join('');
    return card(heading+
      '<dl class="asset-change calculation-row"><dt>Change in tracked assets '+calculationInfo('assets-calculation','Change in tracked assets',
        'Closing value minus opening value, using each holding’s latest valuation on or before each cutoff. Includes recorded currency conversions and scheduled depreciation.')+
      '</dt><dd>'+(movement.delta===null?'—':compactMoney(movement.delta,true))+'</dd></dl>'+
      '<p class="bartext">'+safe([movementLabel,carryLabel].filter(Boolean).join(' ')||(!movement.holdings.length?'Record valuations to see asset change.':''))+'</p>'+
      (movement.delta===null?'':'<dl class="summary-lines"><div><dt>Opening · '+safe(pretty(movement.openingDate))+'</dt><dd>'+
        compactMoney(movement.opening)+'</dd></div><div><dt>Closing · '+safe(pretty(movement.closingDate))+'</dt><dd>'+
        compactMoney(movement.closing)+'</dd></div></dl>')+
      (valuationRows?'<details class="assetitem" data-disclosure="valuation-dates"><summary>View valuation dates</summary>'+
        '<p class="muted">Cutoffs '+safe(fullDate(movement.openingDate)+' and '+fullDate(movement.closingDate))+
        '. Partial totals use holdings with a comparable opening value.</p>'+valuationRows+'</details>':''));
  }
  function assets(){
    const rows=data.assets,day=data.cycle.asOf,latest=[...snapshots(rows,day).values()];
    const visible=latest.filter(x=>!x.hidden);
    const hidden=latest.filter(x=>x.hidden);
    function holding(x){
      const history=rows.filter(a=>key(a)===key(x)).sort((a,b)=>b.day.localeCompare(a.day));
      const schedule=x.dep_end?'<p class="bartext">Straight-line depreciation to '+fmt(x.residual)+' on '+safe(x.dep_end)+'</p>':'';
      return '<details class="holding" data-disclosure="holding:'+safe(key(x))+'"><summary><span class="holding-name"><strong>'+safe(x.name)+'</strong><small>'+
        safe(x.platform)+'</small></span><strong>'+compactMoney(valueOn(x,day))+'</strong></summary>'+
        '<div class="holding-details"><p class="bartext">'+safe([x.kind,x.classification,x.currency].join(' · '))+'</p>'+
        schedule+history.map(a=>'<div class="row holding-valuation"><span>'+safe(a.day)+'</span><strong>'+
        compactMoney(value(a))+'</strong></div>').join('')+'<div class="sectionbuttons">'+btn('valuation','Record valuation','smallbtn',x.id)+
        btn(x.hidden?'unhide-holding':'hide-holding',x.hidden?'Unhide holding':'Hide holding','smallbtn visibility-action',x.id)+
        '</div></div></details>';
    }
    const grouped=assetGroups.map(([label,kinds])=>{
      const items=visible.filter(x=>kinds.includes(x.kind)||(label==='Other balances'&&!assetGroups.some(g=>g[1].includes(x.kind))));
      return items.length?'<section class="holding-group"><h3>'+label+'</h3>'+items.map(holding).join('')+'</section>':'';
    }).join('');
    const summary=['current','non-current'].map(classification=>{
      const label=classification==='current'?'Current assets':'Non-current assets';
      const total=sum(latest.filter(x=>x.classification===classification),x=>valueOn(x,day));
      return card('<h2>'+label+'</h2><p class="big">'+compactMoney(total)+'</p>');
    }).join('');
    const snapshot=data.cycle.start<=data.cycle.today?'<div class="sectionbuttons page-tools">'+btn('snapshot','Record snapshot','btn')+'</div>':'';
    const hiddenList=hidden.length?'<details class="manage-visibility" data-disclosure="hidden-holdings"><summary>Hidden holdings <span>'+
      hidden.length+'</span></summary><p class="muted">Included in asset totals.</p>'+hidden.map(holding).join('')+'</details>':'';
    const holdings=card(top('Holdings','<div class="sectionbuttons holding-actions">'+btn('import-assets','Import CSV','smallbtn')+
      btn('export-assets','Export CSV','smallbtn')+btn('asset','Add holding','smallbtn')+'</div>')+
      (grouped||empty(hidden.length?'All holdings are hidden.':'Add a holding and platform to start your snapshots.'))+hiddenList+
      '<div class="msg" role="alert"></div>','holdings-card');
    return snapshot+'<div class="stats asset-totals">'+summary+'</div><div class="workspace-split">'+holdings+
      '<aside class="stack">'+monthlyAssetSummary()+card(top('Trailing 12 months')+assetChart(rows,data.assetTrendEnd||day))+'</aside></div>';
  }
  function inbox(){
    const toolbar='<div class="suggestion-tools" role="group" aria-label="Alert tools"><a class="btn" href="/imports">Import alert</a>'+
      btn('mail-relays','Email relays')+'</div>';
    if(!data.cycle.isCurrent){
      return toolbar+card(top('Suggestions are available in the current month')+
        empty('Switch months to review your pending transaction drafts.',btn('current-inbox','Open current month','btn')));
    }
    const drafts=data.suggestions.map(s=>ListRow(btn('approve','<span class="expense-copy"><strong>'+
      safe(s.note||'Quick expense')+'</strong><small>'+pretty(s.day)+'</small></span><span class="recent-edit">'+
      icon('edit')+'</span><span class="sr">Review suggestion</span>','plain',s.id)+'<b class="money">'+fmt(s.amount)+'</b>'+
      iconAction('dismiss','close','Dismiss suggestion',s.id),'draft-row')).join('');
    return toolbar+card(top('For your review')+
      (drafts||empty('No pending suggestions. Imported transaction alerts appear here for review.')));
  }
  const monthLabel=(date,options)=>date.toLocaleDateString('en-GB',{timeZone:'UTC',...options});
  const monthKey=date=>date.toISOString().slice(0,10);
  const currentMonthKey=()=>monthKey(new Date(Date.UTC(
    Number(data.cycle.current.slice(0,4)),Number(data.cycle.current.slice(5,7)),1)));
  function monthBar(){
    const active=selected||data?.cycle.end.slice(0,7)+'-01';
    if(!selected&&!data)return '';
    const label=monthLabel(new Date(active+'T12:00Z'),{month:'short',year:'numeric'});
    const arrow=(cmd,direction)=>'<button class="iconbtn month-arrow" type="button" data-cmd="'+cmd+'" aria-label="'+direction+' month">'+icon(cmd)+'</button>';
    return '<div class="month-nav" role="group" aria-label="Budget month">'+arrow('previous','Previous')+
      '<button type="button" class="month-trigger" data-cmd="month" aria-haspopup="dialog" aria-label="Choose budget month, '+label+'">'+label+'</button>'+
      arrow('next','Next')+'</div>';
  }
  function stepMonth(offset){
    if(!data&&!selected)return;
    const active=new Date((selected||data.cycle.end.slice(0,7)+'-01')+'T12:00Z');
    active.setUTCMonth(active.getUTCMonth()+offset);
    switchMonth(monthKey(active));
    root.querySelector('[data-cmd="'+(offset<0?'previous':'next')+'"]')?.focus({preventScroll:true});
  }
  function chooseMonth(){
    if(!data)return;
    const active=data.cycle.end.slice(0,7)+'-01';
    let year=Number(active.slice(0,4));
    dialog.innerHTML=Modal('Choose budget month',
      '<div class="month-year spread"><button type="button" class="iconbtn" aria-label="Previous year">'+icon('previous')+'</button>'+
      '<strong aria-live="polite"></strong><button type="button" class="iconbtn" aria-label="Next year">'+icon('next')+'</button></div>'+
      '<div class="month-grid"></div><div class="month-actions"><button type="button" class="smallbtn">Current month</button></div>');
    const yearRow=dialog.querySelector('.month-year'), grid=dialog.querySelector('.month-grid');
    function selectMonth(key){
      dialog.close();
      if(key!==active)switchMonth(key===currentMonthKey()?'':key);
    }
    function renderMonths(){
      yearRow.querySelector('strong').textContent=year;
      grid.replaceChildren(...Array.from({length:12},(_,index)=>{
        const date=new Date(Date.UTC(year,index,1));
        const button=document.createElement('button');
        button.type='button';
        button.className='btn';
        button.textContent=monthLabel(date,{month:'short'});
        const key=monthKey(date);
        button.setAttribute('aria-label',monthLabel(date,{month:'long',year:'numeric'}));
        if(key===active)button.setAttribute('aria-current','date');
        button.onclick=()=>selectMonth(key);
        return button;
      }));
    }
    yearRow.firstElementChild.onclick=()=>{year--;renderMonths()};
    yearRow.lastElementChild.onclick=()=>{year++;renderMonths()};
    dialog.querySelector('.month-actions button').onclick=()=>selectMonth(currentMonthKey());
    renderMonths();
    dialog.showModal();
  }
  function switchMonth(next){
   selected=next;category='';showAllTransactions=false;selectedAssetMonth='';activeScrub=null;data=null;loadError='';signInRequired=false;
   history.replaceState(null,'',location.pathname+query()+location.hash);draw();refresh();
   if(tab==='expenses'&&reviewOpen)loadSpendingReview();
  }
  function accountMenu(mobile=false){
    const label=mobile?icon('user'):icon('user')+'<span>Account</span>'+icon('up');
    const panel=mobile?'profile-mobile':'profile-desktop';
    const spreadsheetTools=data?'<div class="profile-tools" role="group" aria-label="Spreadsheet tools">'+
      btn('monthly-report','Export Excel','smallbtn')+btn('export-expenses','Export CSV','smallbtn')+
      btn('import-csv','Import budgets and expenses','smallbtn')+'</div>':'';
    return '<details class="account-menu '+panel+'" data-disclosure="'+panel+'"><summary aria-label="Account">'+label+
      '</summary><div class="profile-menu"><strong>'+safe(data?.me?.name||'Personal workspace')+'</strong>'+
      SegmentedControl('Theme',[['light','Light'],['dark','Dark'],['system','System']],theme.choice)+spreadsheetTools+
      '<form method="post" action="/auth/logout"><button class="smallbtn">Sign out</button></form></div></details>';
  }
  const disclosure=key=>root.querySelector('details[data-disclosure="'+CSS.escape(key)+'"]');
  function draw(){
    const categoryScroll=root.querySelector('.transaction-filters')?.scrollLeft;
    const openDetails=new Set([...root.querySelectorAll('details[data-disclosure][open]')].map(item=>item.dataset.disclosure));
    const openCalculation=root.querySelector('[data-calculation][aria-expanded="true"]')?.getAttribute('aria-describedby');
    const focused=root.contains(document.activeElement)?document.activeElement:null;
    const focusDisclosure=focused?.closest('details[data-disclosure]')?.dataset.disclosure;
    const focusRegion=['.sidebar','.bottom-nav','.dashboard-header'].find(selector=>focused?.closest(selector));
    const focusAttrs=['data-cmd','data-id','data-scrub','data-asset-month','data-allocation-type','data-theme-choice','aria-describedby'];
    const focusSelector=focused?.matches('summary')?':scope > summary':focusAttrs.filter(name=>focused?.hasAttribute(name))
      .map(name=>'['+name+'="'+CSS.escape(focused.getAttribute(name))+'"]').join('');
    const scrub=activeScrub;
    chartDays={};
    const description=data?pretty(data.cycle.start)+' – '+pretty(data.cycle.end)+' '+data.cycle.end.slice(0,4):'';
    const canLog=Boolean(data&&data.cycle.start<=data.cycle.today);
    const visibility=amountsHidden?'Show amounts':'Hide amounts';
    const count=data?.cycle.isCurrent?data.suggestions.length:0;
    const inboxShortcut='<button type="button" class="iconbtn inbox-shortcut'+(count?' has-suggestions':'')+
      '" data-cmd="inbox" aria-label="Review suggestions" aria-description="'+count+' pending" title="Review suggestions">'+inboxMark(count)+'</button>';
    const actions=(canLog?btn('expense',icon('plus')+' Add expense','action desktop-log'):'')+inboxShortcut+
      '<button type="button" class="iconbtn amount-toggle" data-cmd="toggle-amounts" aria-label="'+visibility+
      '" aria-pressed="'+amountsHidden+'" title="'+visibility+'">'+icon(amountsHidden?'eyeOff':'eye')+'</button>'+accountMenu(true);
    const warning=loadError?'<div class="msg" role="alert">'+safe(loadError)+' '+(signInRequired?
      '<a class="smallbtn" href="/auth/login">Sign in</a>':btn('retry','Retry','smallbtn'))+'</div>':'';
    root.innerHTML=PageShell({
      brand:'<div class="brand"><span class="mark" aria-hidden="true"></span>Cornucopia</div>',
      cycle:monthBar(),sidebar:Sidebar(tabs,tab,accountMenu()),bottom:BottomNav(tabs,tab,canLog),
      header:PageHeader(tabs[tab],description,actions),
      layout:tab==='home'?'overview-page':tab==='inbox'?'list-page':'workspace-page',
      body:warning+(data?({home,budgets,expenses,assets,inbox})[tab]():(loadError?'':tab==='budgets'?budgets():Skeleton()))
    });
    for(const detail of root.querySelectorAll('details[data-disclosure]'))detail.open=openDetails.has(detail.dataset.disclosure);
    if(openCalculation)root.querySelector('[data-calculation][aria-describedby="'+CSS.escape(openCalculation)+'"]')?.setAttribute('aria-expanded','true');
    const categoryStrip=root.querySelector('.transaction-filters');
    if(categoryStrip&&categoryScroll)categoryStrip.scrollLeft=categoryScroll;
    const focusRoot=focusDisclosure?disclosure(focusDisclosure):focusRegion?root.querySelector(focusRegion):root;
    if(focusSelector)focusRoot?.querySelector(focusSelector)?.focus({preventScroll:true});
    const activeControl=scrub&&root.querySelector('[data-scrub="'+scrub.kind+'"]');
    if(activeControl)showScrub(activeControl,Math.min(scrub.index,chartDays[scrub.kind].length-1));
    else if(scrub)activeScrub=null;
  }
  let refreshInFlight=0,lastSnapshot='',pressingPage=false;
  const idleForRefresh=()=>!document.hidden&&!dialog.open&&!dragPocket&&!savingOrder&&!pressingPage&&
    !root.querySelector('input:focus,select:focus,textarea:focus,.visibility-action:disabled,.account-menu[open]');
  async function refresh({background=false}={}){
    if(background&&(refreshInFlight||!idleForRefresh()))return;
    const seq=++loaded;
    refreshInFlight=seq;
    const canApply=()=>seq===loaded&&(!background||idleForRefresh());
    try{
      const res=await fetch('/api/state'+query(),{cache:'no-store'});
      if(!canApply())return;
      if(res.status===401){
        if(signInRequired)return;
        signInRequired=true;
        data=null;
        loadError='Please sign in to access your household.';
        draw();
        return;
      }
      if(!res.ok)throw Error('Could not load your workspace ('+res.status+').');
      const snapshot=await res.text();
      if(!canApply()||(data&&snapshot===lastSnapshot&&!loadError))return;
      data=JSON.parse(snapshot);
      lastSnapshot=snapshot;
      signInRequired=false;
      loadError='';
      const scroll=window.scrollY;
      draw();
      if(window.scrollY!==scroll)window.scrollTo(0,scroll);
    }catch(e){
      if(!canApply()||signInRequired||(background&&data))return;
      loadError=e.message;
      draw();
    }finally{
      if(refreshInFlight===seq)refreshInFlight=0;
    }
  }
  const field=(name,label,type='text',val='',attrs='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+safe(val)+'" '+attrs+' required></label>';
  const dateLabel=day=>day?pretty(day)+' '+day.slice(0,4):'Choose date';
  function dateField(name,label,day,{max,optional=false}={}){
    return '<label>'+label+'<span class="date-field"><span class="date-field-text" aria-hidden="true"><time>'+
      safe(dateLabel(day))+'</time>'+icon('calendar')+'</span><input name="'+name+'" type="date" value="'+safe(day)+'"'+
      (max?' max="'+safe(max)+'"':'')+(optional?'':' required')+'></span></label>';
  }
  function syncDateField(input){
    input.closest('.date-field').querySelector('time').textContent=dateLabel(input.value);
  }
  for(const event of ['input','change'])dialog.addEventListener(event,e=>{
    if(e.target.matches('.date-field input'))syncDateField(e.target);
  });
  const select=(name,label,options,val)=>'<label>'+label+'<select name="'+name+'" required>'+options.map(([k,v])=>'<option value="'+safe(k)+'" '+(String(k)===String(val)?'selected':'')+'>'+safe(v)+'</option>').join('')+'</select></label>';
  async function saveChange(action,body){
    const response=await fetch('/api/'+action+query(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(response.ok)return;
    const result=await response.json().catch(()=>null);
    throw Error(result?.error||'Save failed ('+response.status+').');
  }
  function modal(title,fields,action,submit,extra={},sheet=false){
    dialog.classList.toggle('expense-sheet',sheet);
    const allocation=action==='allocate';
    const submitButton='<div role="alert" class="msg"></div><button class="action" type="submit">'+safe(submit)+'</button>';
    dialog.innerHTML=Modal(title,
      (allocation?'<form class="fields allocation-form"><div class="fields allocation-inputs">'+fields+
        '</div><div class="allocation-footer"><output aria-live="polite"></output>'+submitButton+'</div></form>':
        '<form class="fields">'+fields+submitButton+'</form>'));
    installNumbers(dialog);
    const form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');
    form.onsubmit=async event=>{
      event.preventDefault();
      if(button.disabled)return;
      button.disabled=true;
      try{
        const body=Object.fromEntries(new FormData(form));
        for(const name of ['limit_idr','amount','total_value','fx','residual'])if(name in body)body[name]=numeric(body[name]);
        if(allocation)body.allocations=[...form.querySelectorAll('[data-budget]')].map(input=>({
          id:input.dataset.budget,amount:numeric(input.value),note:input.closest('.allocation-entry').querySelector('[name=allocation_note]').value
        }));
        Object.assign(body,typeof extra==='function'?extra(form):extra);
        form.dataset.requestId||=crypto.randomUUID();
        body.request_id=form.dataset.requestId;
        await saveChange(action,body);
        if(form.isConnected&&dialog.open)dialog.close();
        await refresh();
        if(tab==='expenses'&&reviewOpen&&action==='expense')loadSpendingReview();
      }catch(error){
        form.querySelector('.msg').textContent=error.message;
        button.disabled=false;
      }
    };
    if(!dialog.open)dialog.showModal();
  }
  async function changeVisibility(button,action,id){
    const status=button.closest('.deleted-pockets,.holdings-card').querySelector('.msg');
    const target=action==='restore-pocket'?'pocket:'+id:action==='hide-holding'?'hidden-holdings':
      button.closest('.holding').dataset.disclosure;
    status.textContent='';
    button.disabled=true;
    try{
      await saveChange(action,{id});
      const shouldFocus=document.activeElement===button||document.activeElement===document.body;
      await refresh();
      if(shouldFocus&&document.activeElement===document.body)disclosure(target)?.querySelector('summary')?.focus({preventScroll:true});
    }catch(error){status.textContent=error.message}
    finally{button.disabled=false}
  }
  function openMailRelays(){
    dialog.innerHTML=Modal('Email relays',
      '<p class="muted">Each relay sends labeled Gmail alerts to your Suggestions.</p>'+
      '<div class="relay-list"></div><form class="fields">'+
      field('mailbox','Forwarding inbox','email','','maxlength="254"')+
      field('label','Gmail label','text','Cornucopia-Bank-Alerts','maxlength="100"')+
      '<button class="action" type="submit">Create relay</button></form>'+
      '<div role="status" class="msg"></div><div class="relay-setup"></div>');
    const list=dialog.querySelector('.relay-list');
    const form=dialog.querySelector('form');
    const button=form.querySelector('[type="submit"]');
    const status=dialog.querySelector('.msg');
    const setup=dialog.querySelector('.relay-setup');
    async function request(body){
      const res=await fetch('/api/mail-relays',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
      if(res.status===204)return;
      const result=await res.json().catch(()=>null);
      if(!res.ok)throw Error(result?.error||(res.status===401?'Sign in again to manage your relays.':'Could not update email relays. Try again.'));
      return result;
    }
    async function showRelays(){
      const {relays}=await request();
      list.replaceChildren();
      if(!relays.length)list.innerHTML='<p class="muted">No relays set up.</p>';
      for(const relay of relays){
        const row=document.createElement('div');
        row.className='row relay-row';
        row.innerHTML='<div><strong>'+safe(relay.mailbox)+'</strong><small>'+safe(relay.label)+'</small></div>'+
          '<button type="button" class="smallbtn">Revoke</button>';
        row.querySelector('button').onclick=async event=>{
          if(!confirm('Revoke this relay? It will stop creating suggestions.'))return;
          const control=event.currentTarget;
          control.disabled=true;
          status.textContent='';
          try{
            await request({action:'revoke',id:relay.id});
            if(setup.dataset.relay===relay.id)setup.replaceChildren();
            await showRelays();
            status.textContent='Relay revoked.';
          }catch(error){status.textContent=error.message;control.disabled=false}
        };
        list.append(row);
      }
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      button.disabled=true;
      status.textContent='';
      try{
        const relay=await request(Object.fromEntries(new FormData(form)));
        if(!setup.isConnected)return;
        setup.dataset.relay=relay.id;
        setup.innerHTML='<h3>Apps Script properties</h3><p class="muted">Copy the values into the forwarding inbox’s Apps Script project. The secret is shown only here.</p><dl></dl>';
        const properties={
          CORNUCOPIA_ORIGIN:location.origin,
          CORNUCOPIA_RELAY_ROUTE:relay.id,
          CORNUCOPIA_MAILBOX_EMAIL:relay.mailbox,
          CORNUCOPIA_GMAIL_LABEL:relay.label,
          CORNUCOPIA_RELAY_SECRET:relay.secret,
        };
        for(const [name,value] of Object.entries(properties)){
          const key=document.createElement('dt'), entry=document.createElement('dd');
          key.textContent=name;
          entry.textContent=value;
          setup.querySelector('dl').append(key,entry);
        }
        form.reset();
        status.textContent='Relay created.';
        await showRelays();
      }catch(error){status.textContent=error.message}
      finally{button.disabled=false}
    };
    dialog.addEventListener('close',()=>setup.replaceChildren(),{once:true});
    dialog.showModal();
    showRelays().catch(error=>{status.textContent=error.message});
  }
  function openCsvImport(assets=false){
    const {start,end}=data.cycle;
    dialog.innerHTML=Modal(assets?'Import asset snapshots':'Import budgets and expenses',
      '<form class="fields">'+(assets?'<p>Snapshots use the dates in the CSV.</p>':'<p>Budget cycle '+pretty(start)+' – '+pretty(end)+' '+end.slice(0,4)+'</p>')+
      '<label>'+(assets?'Reviewed CSV':'Reviewed Excel or CSV')+'<input type="file" accept=".csv,text/csv'+(assets?'':',.xlsx')+'" required></label>'+
      '<div class="msg" role="alert"></div><button class="btn" type="submit">Preview import</button></form>'+
      '<section aria-live="polite"></section>');
    const form=dialog.querySelector('form'), file=form.querySelector('input');
    const preview=form.querySelector('button'), message=form.querySelector('.msg');
    const summary=dialog.querySelector('section');
    async function send(mode,fileContent,fingerprint){
      const res=await fetch('/api/csv-import',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode,...fileContent,start,fingerprint,kind:assets?'assets':'budget'})});
      const result=await res.json().catch(()=>null);
      if(!res.ok||!result)throw Error(result?.error||'Import request failed ('+res.status+').');
      return result;
    }
    file.onchange=()=>{summary.replaceChildren();message.textContent=''};
    form.onsubmit=async e=>{
      e.preventDefault();
      summary.replaceChildren();
      message.textContent='';
      preview.disabled=file.disabled=true;
      try{
        const chosen=file.files[0];
        if(chosen.size>500000)throw Error('Choose a file under 500 KB.');
        const fileContent=!assets&&/\.xlsx$/i.test(chosen.name)?
          {workbook:btoa(Array.from(new Uint8Array(await chosen.arrayBuffer()),byte=>String.fromCharCode(byte)).join(''))}:
          {csv:await chosen.text()};
        const result=await send('preview',fileContent);
        summary.innerHTML='<p>'+result.entries.length+' new · '+result.duplicates+' already imported · '+result.skipped+' skipped</p>'+
          (assets?'<p>'+safe(result.start)+' to '+safe(result.end)+'</p>':'<p>Income '+fmt(result.totals.income)+' · Allocations '+fmt(result.totals.allocation)+' · Expenses '+fmt(result.totals.expense)+'</p>');
        const outside=result.entries.filter(row=>row.action==='expense'&&(row.date<start||row.date>end)).length;
        if(outside)summary.insertAdjacentHTML('beforeend','<p>'+outside+' expenses fall outside this cycle and will appear under their transaction dates.</p>');
        if(!result.entries.length)return;
        summary.insertAdjacentHTML('beforeend','<details><summary>Review rows</summary>'+result.entries.map(row=>
          '<div class="row"><div><strong>'+safe(row.description)+'</strong><small>'+
          safe([row.action,row.scope,row.pocket,row.date?pretty(row.date):''].filter(Boolean).join(' · '))+'</small></div><strong>'+fmt(row.amount)+'</strong></div>'
        ).join('')+'</details><div class="sectionbuttons"><button type="button" class="action">Confirm import</button></div>');
        const confirm=summary.querySelector('button');
        confirm.onclick=async()=>{
          confirm.disabled=preview.disabled=file.disabled=true;
          message.textContent='';
          try{
            const applied=await send('apply',fileContent,result.fingerprint);
            summary.textContent=applied.entries.length+' rows imported.';
            await refresh();
          }catch(error){
            message.textContent=error.message;
          }finally{preview.disabled=file.disabled=false}
        };
      }catch(error){
        message.textContent=error.message;
      }finally{preview.disabled=file.disabled=false}
    };
    dialog.showModal();
  }
  const scopeList=[['personal','Personal'],['shared','Shared']];
  const classes=assetGroups.flatMap(g=>g[1]);
  async function openMonthlyReport(){
    const url='/api/monthly-report?cycle='+data.cycle.end.slice(0,7)+'-01';
    dialog.innerHTML=Modal('Monthly Excel report','<div class="report-preview"><p class="muted" role="status">Preparing the report…</p></div>');
    const panel=dialog.querySelector('.report-preview');
    dialog.showModal();
    async function request(options){
      const response=await fetch(url,options);
      if(response.ok)return response;
      if(response.status===401)throw Error('Sign in again to export your report.');
      const failure=await response.json().catch(()=>({}));
      throw Error(failure.error||'The report could not be generated. Try again.');
    }
    try{
      const {report,categories}=await (await request()).json();
      if(!dialog.open||!panel.isConnected)return;
      const summary=[['Income',report.preview.income],['Pocket allocations',report.preview.allocations],
        ['Savings allocation',report.preview.savings],['Actual spending',report.preview.spending],['Workbook remaining budget',report.preview.remaining]];
      const rows=[...report.transactions].sort((a,b)=>Number(Boolean(a.category))-Number(Boolean(b.category)));
      const options=categories.map(category=>[category,category]);
      const categoryRows=rows.map((row,index)=>{
        const id='report-category-'+index;
        return '<div class="report-category"><label for="'+id+'"><strong>'+safe(row.description)+'</strong>'+
          '<span class="muted">'+safe(pretty(row.day)+' · '+row.pocket)+' · '+fmt(row.actual)+'</span></label>'+
          '<select id="'+id+'" data-expense="'+safe(row.id)+'" data-category="'+safe(row.category)+'">'+
          [['','Uncategorized'],...options].map(([value,label])=>'<option value="'+safe(value)+'"'+
            (value===row.category?' selected':'')+'>'+safe(label)+'</option>').join('')+'</select></div>';
      }).join('');
      const needsReview=rows.some(row=>!row.category);
      panel.innerHTML='<p>'+safe(pretty(report.period.start)+' – '+pretty(report.period.end)+' '+report.period.end.slice(0,4))+
        '</p><p class="muted">Your income, purchases, and shared-pocket contributions. The workbook uses thousands of rupiah.</p>'+
        '<dl class="report-totals">'+summary.map(([label,value])=>'<div><dt>'+safe(label)+'</dt><dd>'+fmt(value)+'</dd></div>').join('')+'</dl>'+
        '<p class="muted" role="status" data-category-review></p>'+
        (categoryRows?'<details class="assetitem"'+(needsReview?' open':'')+'><summary>Review expense categories</summary>'+
          '<div class="report-categories">'+categoryRows+'</div></details>':'')+
        '<div class="msg" role="alert"></div><button class="action" type="button" data-download>Download Excel</button>';
      const picks=[...panel.querySelectorAll('select')];
      const allocationWarnings=report.allocations.filter(row=>!row.category).length;
      function updateReview(){
        const unresolved=picks.filter(select=>!select.value).length;
        panel.querySelector('[data-category-review]').textContent=[
          unresolved?unresolved+' uncategorized '+(unresolved===1?'expense':'expenses')+'.':'',
          allocationWarnings?allocationWarnings+' uncategorized '+(allocationWarnings===1?'allocation':'allocations')+'.':''
        ].filter(Boolean).join(' ');
      }
      panel.addEventListener('change',updateReview);
      updateReview();
      const download=panel.querySelector('[data-download]');
      const message=panel.querySelector('.msg');
      download.onclick=async()=>{
        download.disabled=true;
        download.textContent='Generating Excel…';
        message.textContent='';
        try{
          const categories=picks.filter(select=>select.value!==select.dataset.category);
          const response=await request({method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({categories:categories.map(select=>[select.dataset.expense,select.value])})});
          const blob=await response.blob();
          if(!dialog.open||!panel.isConnected)return;
          const link=document.createElement('a');
          link.href=URL.createObjectURL(blob);
          link.download='cornucopia-'+report.period.end.slice(0,7)+'.xlsx';
          document.body.append(link);
          link.click();
          link.remove();
          setTimeout(()=>URL.revokeObjectURL(link.href),30000);
          dialog.close();
        }catch(error){
          message.textContent=error.message;
        }finally{
          download.disabled=false;
          download.textContent='Download Excel';
        }
      };
    }catch(error){
      panel.querySelector('[role="status"]').textContent=error.message;
    }
  }
  function open(cmd,id){
    if(cmd==='monthly-report'){openMonthlyReport();return}
    if(cmd==='allocation-types'){
      const unassigned=activePockets().filter(b=>(b.type||'unassigned')==='unassigned');
      dialog.innerHTML=Modal('Set allocation types',unassigned.map(b=>ListRow(
        btn('budget','<span>'+safe(b.name)+'</span><span class="recent-edit">'+icon('edit')+
          '</span><span class="sr">Edit pocket</span>','plain',b.id),'allocation-edit-row')).join(''));
      dialog.showModal();
      return;
    }
    if(cmd==='mail-relays'){openMailRelays();return}
    if(cmd==='import-csv'||cmd==='import-assets'){openCsvImport(cmd==='import-assets');return}
    const today=data.cycle.asOf;
    if(data.cycle.start>data.cycle.today&&['expense','asset','snapshot','valuation'].includes(cmd)){modal('Future cycle','<p>Record actual transactions and valuations once this cycle begins.</p>','', 'Close');dialog.querySelector('form').onsubmit=e=>{e.preventDefault();dialog.close()};return}
    if(cmd==='reorder'){reorderScope=reorderScope===id?'':id;draw();return}
    if(cmd==='move-up'||cmd==='move-down'){
      const pockets=activePockets().filter(b=>b.scope===getBudget(id)?.scope);
      movePocket(id,pockets.findIndex(b=>b.id===id)+(cmd==='move-up'?-1:1),cmd);return;
    }
    if(cmd==='archive-pocket'){
      const b=getBudget(id);
      if(!b||b.archived_at)return;
      const description=b.scope==='shared'?'This removes the pocket from everyone’s active budgets.':'This removes the pocket from your active budgets.';
      modal('Delete '+b.name+'?','<p>'+description+' Its transactions stay linked. You can restore it from Deleted pockets.</p>',cmd,'Delete pocket',{id});
      return;
    }
    if(cmd==='income'||cmd==='edit-income'){
      const entry=cmd==='edit-income'?data.incomes.find(e=>e.id===id&&e.mine):null;
      if(cmd==='edit-income'&&!entry)return;
      modal(entry?'Edit income':'Add personal income',
        select('income_type','Income type',['Salary','Bonus / THR','Others'].map(t=>[t,t]),entry?.income_type||'Others')+
        '<label>Notes (optional)<input name="notes" maxlength="500" value="'+safe(entry?.name)+'"></label>'+
        field('amount','Amount (IDR)','number',entry?.amount,'min="1" step="1"'),cmd,'Save income',entry?{id}:{});
      return;
    }
    if(cmd==='allocation-note'){
      const pocket=getBudget(id);
      if(!pocket)return;
      modal('Allocation note for '+pocket.name,'<label>Note (optional)<textarea name="note" maxlength="500">'+
        safe(pocket.allocation_note)+'</textarea></label>','allocation-note','Save note',{budget_id:id});
      return;
    }
    if(cmd==='allocate'||cmd==='copy'){
      const copying=cmd==='copy';
      const total=personalIncome();
      const retained=sum(data.budgets.filter(b=>b.archived_at),b=>b.my_allocation);
      const pockets=activePockets();
      const fields=['personal','shared'].map(scope=>{
        const inScope=pockets.filter(b=>b.scope===scope);
        if(!inScope.length)return '';
        return '<h3>'+(scope==='personal'?'Personal pockets':'My contributions to shared pockets')+'</h3>'+inScope.map(b=>{
          const previous=data.previousBudgets.find(p=>p.id===b.id&&!p.archived_at);
          return '<div class="allocation-entry">'+field('allocation',safe(b.name),'number',copying?(previous?.my_allocation||0):b.my_allocation,
            'min="0" step="1" data-budget="'+safe(b.id)+'"')+
            '<label>Note (optional)<textarea rows="1" name="allocation_note" aria-label="'+safe(b.name)+' allocation note" maxlength="500">'+
            safe(b.allocation_note)+'</textarea></label></div>';
        }).join('');
      }).join('');
      modal(copying?'Copy previous allocations':'Allocate personal income','<p>Personal income '+fmt(total)+'</p>'+
        (retained?'<p class="muted">'+fmt(retained)+' is allocated to deleted pockets. Restore a pocket to adjust its allocation.</p>':'')+
        fields,'allocate','Apply allocations',{copy:copying});
      const form=dialog.querySelector('form');
      function validate(){
        const left=total-retained-sum([...form.querySelectorAll('[data-budget]')],input=>numeric(input.value));
        form.querySelector('output').textContent=(left<0?'Overallocated ':'Unallocated ')+fmt(Math.abs(left));
        form.querySelector('[type=submit]').disabled=left!==0;
      }
      form.addEventListener('input',validate);validate();return;
    }
    if(cmd==='match-pocket'){
      const b=getBudget(id);
      modal('Match '+b.name+' to bank','<p>App balance on '+pretty(data.cycle.asOf)+': <b>'+fmt(b.bank_balance)+'</b></p>'+
        field('amount','Actual bank pocket balance (IDR)','number',Math.max(0,b.bank_balance),'step="1" min="0"')+
        '<output aria-live="polite"></output><p class="muted">This adjustment only affects this pocket.</p>',
        'match-pocket','Save adjustment',{budget_id:id,day:data.cycle.asOf,expected:b.bank_balance});
      const form=dialog.querySelector('form');
      function preview(){form.querySelector('output').textContent='Adjustment '+fmt(numeric(form.elements.amount.value)-b.bank_balance)}
      form.addEventListener('input',preview);preview();return;
    }
    if(cmd==='budget'||cmd==='daily'){
      const pocket=data.budgets.find(b=>b.id===id);
      const initialScope=pocket?.scope||(id==='shared'?'shared':'personal');
      const settingAllocationType=dialog.open;
      modal(pocket?'Edit pocket':'Create pocket',
        field('name','Pocket name','text',pocket?.name||(cmd==='daily'?'Daily Expense':''),'maxlength="80"')+
        (pocket?'<p class="muted">'+safe(initialScope)+' pocket</p>':select('scope','Visibility',scopeList,initialScope))+
        field('limit_idr','Cycle allocation (IDR)','number',pocket?.base_limit??pocket?.limit_idr??0,'min="0" step="1"')+
        '<p class="muted" data-funded hidden>Use Allocate income to fund this pocket.</p>'+
        select('type','Allocation type',allocationTypes,pocket?.type||'unassigned')+
        select('rollover','At month end',rolloverModes.map(({value,label})=>[value,label]),rolloverModes[pocket?.rollover??0].value),
        'budget','Save pocket',pocket?{id:pocket.id,scope:pocket.scope}:{});
      const form=dialog.querySelector('form'),limit=form.elements.limit_idr;
      if(settingAllocationType)form.elements.type.focus();
      function updateFunding(){
        const funded=personalIncome()>0;
        limit.readOnly=funded;
        if(funded)limit.value=Number(pocket?.base_limit??pocket?.limit_idr??0).toLocaleString('id-ID');
        form.querySelector('[data-funded]').hidden=!funded;
      }
      form.elements.scope?.addEventListener('change',updateFunding);
      updateFunding();return;
    }
    if(cmd==='snapshot'){
      if(!data.assets.some(x=>x.classification==='current')){open('asset','');return}
      dialog.innerHTML=Modal('Current asset snapshot','<form class="fields">'+
        dateField('day','Snapshot date',today,{max:today})+'<button class="action">Enter balances</button></form>');
      dialog.querySelector('form').onsubmit=e=>{
        e.preventDefault();const day=e.target.elements.day.value;
        const holdings=[...snapshots(data.assets,day).values()].filter(x=>x.classification==='current');
        if(!holdings.length){
          dialog.close();open('asset','');
          const input=dialog.querySelector('[name=day]');
          input.value=day;syncDateField(input);return;
        }
        const fields=holdings.map((x,i)=>'<fieldset><legend>'+safe(x.name)+' · '+safe(x.platform)+'</legend>'+
          field('v'+i,'Total value ('+safe(x.currency)+')','number',valueOn(x,day)/x.fx,'step="any"')+
          (x.currency==='IDR'?'':field('f'+i,'IDR per '+safe(x.currency),'number',x.fx,'min="0.00000001" step="any"'))+'</fieldset>').join('');
        modal('Current assets · '+pretty(day),'<p class="muted">Enter the total value for each holding.</p>'+
          fields,'asset-snapshot','Save snapshot',form=>({day,holdings:holdings.map((x,i)=>({
            ...x,total_value:numeric(form.elements['v'+i].value),
            fx:x.currency==='IDR'?1:numeric(form.elements['f'+i].value),dep_end:x.dep_end>day?x.dep_end:null
          }))}));
      };
      dialog.showModal();return;
    }
    if(cmd==='asset'||cmd==='valuation'){
      const x=data.assets.find(a=>String(a.id)===String(id));
      modal(x?'Record asset valuation':'Add holding',
        field('name','Holding name or ticker','text',x?.name)+field('platform','Platform or custodian','text',x?.platform)+
        select('kind','Asset class',classes.map(k=>[k,k]),x?.kind)+
        select('classification','Classification',[['current','Current'],['non-current','Non-current']],x?.classification)+
        field('total_value','Total value in original currency','number',x?valueOn(x,today)/x.fx:'','step="any"')+
        field('currency','Currency','text',x?.currency||'IDR','pattern="[A-Za-z]{3}" maxlength="3"')+
        field('fx','IDR per unit of currency','number',x&&x.currency!=='IDR'?x.fx:'','min="0.00000001" step="any"')+
        dateField('day','Valuation date',today,{max:today})+
        '<details class="assetitem" '+(x?.dep_end?'open':'')+'><summary>Acquisition date and depreciation (optional)</summary><div class="fields">'+
        dateField('acquired_day','Acquisition date',x?.acquired_day||'',{optional:true,max:today})+
        '<p class="muted">Reduce this snapshot’s IDR value evenly to a residual value by the end date. Leave the end date blank to turn it off.</p>'+
        dateField('dep_end','Depreciation end date',x?.dep_end>today?x.dep_end:'',{optional:true})+
        field('residual','Residual value (IDR)','number',x?.residual||0,'min="0" step="1"')+'</div></details>',
        'asset','Save valuation');
      const form=dialog.querySelector('form'),currency=form.elements.currency,fx=form.elements.fx;
      const updateFx=()=>{
        const idr=currency.value.toUpperCase()==='IDR';
        fx.disabled=idr;
        fx.closest('label').hidden=idr;
      };
      currency.addEventListener('input',updateFx);
      updateFx();
      return;
    }
    if(cmd==='dismiss'){modal('Dismiss suggestion?','<p>The draft will be removed from your review queue.</p>','dismiss','Dismiss draft',{id});return}
    if(cmd==='delete-expense'){modal('Remove expense?','<p>The budget balance will update when this expense is removed.</p>','delete-expense','Remove expense',{id});return}
    const editing=cmd==='edit-expense';
    const quickLog=cmd==='expense'&&matchMedia('(max-width:767px)').matches;
    const reviewing=cmd==='approve';
    const entry=editing?data.expenses.find(x=>x.mine&&x.id===id):reviewing?data.suggestions.find(x=>x.id===id):null;
    if((editing||reviewing)&&!entry)return;
    const active=activePockets();
    const daily=active.find(b=>b.scope==='personal'&&b.name.toLowerCase()==='daily expense');
    const pocket=editing?entry.budget_id:daily?.id||active[0]?.id||null;
    const options=data.budgets.filter(b=>!b.archived_at||(editing&&pocket===b.id)).map(b=>'<option value="'+safe(b.id)+'" '+
      (b.id===pocket?'selected':'')+'>'+safe(b.name)+' · '+safe(b.scope)+(b.archived_at?' · Deleted':'')+'</option>').join('');
    const funding='<div class="expense-funding"><label>Spend from pocket<select name="budget_id" aria-describedby="expense-pocket-info">'+
      (options?'<optgroup label="Budgeted">'+options+'</optgroup>':'')+
      '<option value="" '+(pocket===null?'selected':'')+'>Unbudgeted</option></select></label>'+
      '<small id="expense-pocket-info" class="expense-pocket-info" role="status"></small></div>';
    const choices=[...new Set(['Food','Transport','Rent','Utilities','Wants','Fashion','Gifts / Charity','Others',
      ...data.expenses.map(e=>e.category),entry?.category].filter(c=>c&&c!=='Uncategorized'))];
    const details='<details class="assetitem" '+(editing||reviewing?'open':'')+'><summary>Date and category</summary><div class="fields">'+
      dateField('day','Transaction date',entry?.day||today,{max:today})+
      '<label>Category (optional)<select name="category"><option value="">Uncategorized</option>'+
      choices.map(c=>'<option value="'+safe(c)+'" '+(c===entry?.category?'selected':'')+'>'+safe(c)+'</option>').join('')+
      '<option value="">Add a custom category…</option></select></label>'+
      '<label hidden>Custom category<input name="custom_category" maxlength="80" disabled></label></div></details>';
    modal(editing?'Edit expense':reviewing?'Review expense':quickLog?'What did you spend?':'Add expense',
      field('note','Expense name','text',entry?.note,'maxlength="500"'+(quickLog?' placeholder="Where at?"':''))+
      field('amount','Amount (IDR)','number',entry?.amount,'step="1"'+(quickLog?' placeholder="How much?"':''))+
      funding+details+
      (editing?btn('delete-expense','Remove expense','smallbtn',id):''),reviewing?'approve':'expense',quickLog?'Log it':'Save expense',
      form=>({...(entry?{id}:{}),budget_id:form.elements.budget_id.value||null,category:form.elements.custom_category.value.trim()||form.elements.category.value||'Uncategorized'}),quickLog);
    const pocketPicker=dialog.querySelector('[name="budget_id"]');
    const pocketInfo=dialog.querySelector('#expense-pocket-info');
    function updatePocketInfo(){
      const selectedPocket=getBudget(pocketPicker.value);
      const allocation=selectedPocket?.limit_idr;
      pocketInfo.innerHTML=selectedPocket?'<span>'+fmt(balance(selectedPocket))+' remaining</span>'+
        (allocation>0?'<span>'+(amountsHidden?mask:percent(spent(selectedPocket.id)/allocation))+' used</span>':''):'';
    }
    pocketPicker.addEventListener('change',updatePocketInfo);
    updatePocketInfo();
    const categoryPicker=dialog.querySelector('select[name="category"]');
    const customCategory=dialog.querySelector('input[name="custom_category"]');
    categoryPicker.onchange=()=>{
      const adding=categoryPicker.selectedIndex===categoryPicker.options.length-1;
      customCategory.closest('label').hidden=!adding;
      customCategory.disabled=!adding;
      customCategory.required=adding;
      if(adding)customCategory.focus();
      else customCategory.value='';
    };

  }
  function csv(kind){
    const useFilters=tab==='expenses'&&!reviewOpen;
    const rows=kind==='assets'?data.assets:data.expenses.filter(x=>!useFilters||(inExpenseScope(x)&&(!category||x.category===category)))
      .map(x=>({...x,budget:getBudget(x.budget_id)?.name,scope:getBudget(x.budget_id)?.scope}));
    const keys=kind==='assets'?['day','name','platform','kind','classification','currency','quantity','price','fx','dep_end','residual']:
      ['day','note','category','budget','scope','amount'];
    const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
    const blob=new Blob(['\ufeff'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(a=>a.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='cornucopia-'+kind+'-'+data.cycle.today+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function showScrub(control,index){
    const kind=control.dataset.scrub;
    const plot=control.parentElement;
    const item=chartDays[kind][index];
    activeScrub={kind,index};
    plot.style.setProperty('--guide-x',item.x+'%');
    plot.style.setProperty('--guide-y',(item.y??50)+'%');
    plot.querySelector('.scrub-guide').hidden=false;
    const output=plot.querySelector('output');
    output.hidden=false;
    output.querySelector('.scrub-date').textContent=item.date;
    output.querySelector('strong').textContent=item.amount;
    output.querySelector('.scrub-category').textContent=item.category?'Top category · '+item.category:'No spending category';
    control.setAttribute('aria-valuenow',String(index+1));
    control.setAttribute('aria-valuetext',[item.date,item.amount,item.category].filter(Boolean).join(', '));
  }
  function clearScrub(control){
    if(!control)return;
    const plot=control.parentElement;
    plot.querySelector('.scrub-guide').hidden=true;
    plot.querySelector('output').hidden=true;
    if(activeScrub?.kind===control.dataset.scrub)activeScrub=null;
  }
  function scrubPointer(event,control){
    const rect=control.getBoundingClientRect();
    const length=chartDays[control.dataset.scrub].length;
    const position=(event.clientX-rect.left)/rect.width*length;
    const nearest=control.dataset.scrub==='trend'?Math.round(position)-1:Math.floor(position);
    const index=Math.max(0,Math.min(length-1,nearest));
    if(activeScrub?.kind!==control.dataset.scrub||activeScrub.index!==index)showScrub(control,index);
  }
  root.addEventListener('pointerdown',event=>{
    const control=event.target.closest('[data-scrub]');
    if(!control||!event.isPrimary||event.button!==0)return;
    if(event.pointerType!=='mouse')control.setPointerCapture(event.pointerId);
    scrubPointer(event,control);
  });
  root.addEventListener('pointermove',event=>{
    const control=event.target.closest('[data-scrub]');
    if(control&&(event.pointerType==='mouse'||control.hasPointerCapture(event.pointerId)))scrubPointer(event,control);
  });
  root.addEventListener('pointerout',event=>{
    const control=event.target.closest('[data-scrub]');
    if(control&&event.pointerType==='mouse'&&!control.contains(event.relatedTarget)&&!control.matches(':focus-visible'))clearScrub(control);
  });
  root.addEventListener('pointercancel',event=>clearScrub(event.target.closest('[data-scrub]')));
  root.addEventListener('focusin',event=>{
    const control=event.target.closest('[data-scrub]');
    if(control?.matches(':focus-visible'))showScrub(control,Number(control.getAttribute('aria-valuenow'))-1);
  });
  root.addEventListener('focusout',event=>clearScrub(event.target.closest('[data-scrub]')));
  root.addEventListener('keydown',event=>{
    const control=event.target.closest('[data-scrub]');
    if(!control)return;
    if(event.key==='Escape'){clearScrub(control);return}
    const current=Number(control.getAttribute('aria-valuenow'))-1;
    const last=chartDays[control.dataset.scrub].length-1;
    const next={ArrowLeft:current-1,ArrowDown:current-1,ArrowRight:current+1,ArrowUp:current+1,Home:0,End:last};
    if(!Object.hasOwn(next,event.key))return;
    event.preventDefault();
    showScrub(control,Math.max(0,Math.min(last,next[event.key])));
  });
  root.addEventListener('click',event=>{
    const choice=event.target.closest('[data-theme-choice]');
    if(choice){
      theme.select(choice.dataset.themeChoice);
      for(const button of root.querySelectorAll('[data-theme-choice]')){
        button.setAttribute('aria-pressed',String(button.dataset.themeChoice===theme.choice));
      }
      return;
    }
    const segment=event.target.closest('[data-allocation-type]');
    if(segment){
      const details=document.getElementById(segment.getAttribute('aria-controls'));
      details.open=!details.open;
    }
  });
  root.addEventListener('toggle',event=>{
    if(!event.target.matches('.allocation-entry-row details'))return;
    const controls=root.querySelector('[aria-controls="'+event.target.id+'"]');
    controls?.setAttribute('aria-expanded',String(event.target.open));
  },true);
  root.addEventListener('change',event=>{
    if(!event.target.matches('[data-asset-month]'))return;
    selectedAssetMonth=event.target.value;
    draw();
  });
  document.addEventListener('click',event=>{
    const profile=root.querySelector('.account-menu[open]');
    if(profile&&!profile.contains(event.target))profile.open=false;
    const selected=event.target.closest('[data-calculation]');
    for(const button of root.querySelectorAll('[data-calculation][aria-expanded="true"]')){
      if(button!==selected){
        button.setAttribute('aria-expanded','false');
        button.setAttribute('data-dismissed','');
      }
    }
    if(selected){
      const open=selected.getAttribute('aria-expanded')!=='true';
      selected.setAttribute('aria-expanded',String(open));
      selected.toggleAttribute('data-dismissed',!open);
    }
  });
  root.addEventListener('pointerout',event=>{
    const info=event.target.closest('[data-calculation]');
    if(info&&!info.contains(event.relatedTarget)&&!info.matches(':focus'))info.removeAttribute('data-dismissed');
  });
  root.addEventListener('focusout',event=>{
    const info=event.target.closest('[data-calculation]');
    if(info&&!info.matches(':hover'))info.removeAttribute('data-dismissed');
  });
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      for(const button of root.querySelectorAll('[data-calculation]:is([aria-expanded="true"],:hover,:focus-visible)')){
        button.setAttribute('aria-expanded','false');
        button.setAttribute('data-dismissed','');
      }
    }
    const profile=event.target.closest('.account-menu[open]');
    if(profile&&event.key==='Escape'){
      profile.open=false;
      profile.querySelector('summary').focus();
    }
  });
  function showTab(next,allTransactions=false){
    tab=next;category='';reviewOpen=false;showAllTransactions=allTransactions;draw();
  }
  document.addEventListener('click',e=>{const el=e.target.closest('[data-cmd]');if(!el)return;const cmd=el.dataset.cmd,id=el.dataset.id;
  const account=el.closest('.profile-tools')?.closest('.account-menu');
  if(account){account.open=false;account.querySelector('summary').focus({preventScroll:true})}
  if(cmd==='current-inbox'){switchMonth('');return}if(cmd==='month'){chooseMonth();return}if(cmd==='previous'||cmd==='next'){stepMonth(cmd==='previous'?-1:1);return}if(Object.hasOwn(tabs,cmd)){location.hash=cmd;showTab(cmd,cmd==='expenses'&&id==='all');return}if(cmd==='spending-review'){
    reviewOpen=!reviewOpen;
    if(reviewOpen)loadSpendingReview();
    else draw();
    root.querySelector('[data-cmd="spending-review"]')?.focus({preventScroll:true});
    return;
  }if(cmd==='review-window'||cmd==='review-scope'||cmd==='review-retry'){
    if(cmd==='review-window')reviewMode=id;
    if(cmd==='review-scope')reviewScope=id;
    loadSpendingReview();return;
  }if(cmd==='toggle-amounts'){
    amountsHidden=!amountsHidden;
    try{localStorage.setItem('cornucopia:hide-amounts',String(amountsHidden))}catch{}
    draw();
    root.querySelector('.amount-toggle').focus({preventScroll:true});
    return;
  }if(cmd==='toggle-transactions'){
    showAllTransactions=!showAllTransactions;
    draw();
    return;
  }if(['restore-pocket','hide-holding','unhide-holding'].includes(cmd)){
    changeVisibility(el,cmd,id);return;
  }if(cmd==='retry'){refresh();return}if(cmd==='close'){dialog.close();return}if(cmd==='scope'||cmd==='category'){
    if(cmd==='scope'){
      scope=id;category='';
      const categoryStrip=root.querySelector('.transaction-filters');
      if(categoryStrip)categoryStrip.scrollLeft=0;
    }
    else category=id;
    draw();
    const origin=el.matches('.category-choice')?'.category-choice':'.filter-chip';
    root.querySelector(origin+'[data-cmd="'+cmd+'"][aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }if(cmd.startsWith('export-')){csv(cmd.slice(7));return}open(cmd,id)});
  dialog.addEventListener('close',()=>{if(!dialog.open)dialog.classList.remove('expense-sheet')});
  const pullStatus=document.querySelector('#pull-status');
  let pullStart,pullReady=false,pullRefreshing=false;
  function resetPull(){
    pullStart=null;
    pullReady=false;
    pullStatus.textContent='';
  }
  window.addEventListener('touchstart',e=>{
    if(pullRefreshing)return;
    resetPull();
    if(window.scrollY>1||dialog.open||e.touches.length!==1||
      !root.contains(e.target)||e.target.closest('button,a,input,select,textarea,summary,.drag-pocket,.chip-strip,[data-scrub]'))return;
    pullStart={x:e.touches[0].clientX,y:e.touches[0].clientY};
  },{passive:true});
  window.addEventListener('touchmove',e=>{
    if(!pullStart)return;
    if(e.touches.length!==1||window.scrollY>1||dialog.open){resetPull();return}
    const {clientX,clientY}=e.touches[0];
    const distance=clientY-pullStart.y;
    if(distance< -8||Math.abs(clientX-pullStart.x)>Math.max(12,distance)){resetPull();return}
    if(distance<12&&!pullReady)return;
    if(e.cancelable)e.preventDefault();
    pullReady=distance>=72;
    pullStatus.textContent=pullReady?'Release to refresh':'Pull to refresh';
  },{passive:false});
  window.addEventListener('touchcancel',resetPull,{passive:true});
  window.addEventListener('touchend',async()=>{
    if(!pullStart||pullRefreshing)return;
    const triggered=pullReady;
    resetPull();
    if(!triggered)return;
    pullRefreshing=true;
    pullStatus.textContent='Refreshing…';
    try{await refresh();if(tab==='expenses'&&reviewOpen)await loadSpendingReview()}finally{pullRefreshing=false;resetPull()}
  },{passive:true});
  window.addEventListener('pointerdown',event=>{if(event.isPrimary)pressingPage=root.contains(event.target)},true);
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,event=>{if(event.isPrimary)pressingPage=false},true);
  window.addEventListener('blur',()=>{pressingPage=false});
  window.addEventListener('hashchange',()=>{const next=tabFromHash();if(next!==tab)showTab(next)});
  const backgroundRefresh=()=>refresh({background:true});
  window.addEventListener('focus',backgroundRefresh);
  setInterval(backgroundRefresh,20000);
  draw();refresh();
}
export function shell(){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="Cornucopia"><link rel="manifest" href="/manifest.webmanifest"><title>Cornucopia · Personal finance</title>'+themedHead+'</head><body><div id="app"></div><div id="pull-status" role="status"></div><dialog class="modal" aria-labelledby="modal-title"></dialog><script>('+client.toString()+')('+installNumbers.toString()+','+createComponents.toString()+',cornucopiaTheme,'+JSON.stringify(rolloverModes)+')<\/script></body></html>'}
