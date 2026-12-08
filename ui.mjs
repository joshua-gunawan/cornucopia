import {installNumbers} from './numbers.mjs';
function client(installNumbers){
  if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)document.documentElement.classList.add('standalone');
  const icons={calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4 M17 3v4 M3 10h18',previous:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',eye:'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',eyeOff:'M3 3l18 18 M9 6.4A12 12 0 0 1 12 6c6.4 0 10 6 10 6a16 16 0 0 1-3 3.4 M6.1 7.9A17 17 0 0 0 2 12s3.6 6 10 6a11 11 0 0 0 4.1-.8',home:'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10',budgets:'M3 7h18v13H3z M4 7V5l13-2v4 M16 12h5v4h-5z',expenses:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M8 9h8 M8 13h6',assets:'M3 19h18 M5 15l5-6 4 3 6-8 M15 4h5v5',inbox:'M3 13l3-8h12l3 8v6H3z M3 13h5l2 3h4l2-3h5',user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a8 8 0 0 1 16 0v2',shared:'M13 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M3 19a7 7 0 0 1 14 0 M16 5a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 3 5',plus:'M12 5v14 M5 12h14',edit:'M4 16l-1 5 5-1 13-13-4-4z M14 6l4 4',close:'M6 6l12 12 M18 6L6 18',leaf:'M5 19C2 9 10 3 21 3c0 12-6 18-14 16 M4 21l12-12'};
  const icon=(key)=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
  const tabs={home:'Overview',budgets:'Budgets',expenses:'Expenses',assets:'Assets',inbox:'Suggestions'};
  const root=document.querySelector('#app'), dialog=document.querySelector('dialog');
  let data, loadError='', signInRequired=false, tab=location.hash.slice(1) in tabs?location.hash.slice(1):'home',scope='All',category='',loaded=0;
  let selected=new URLSearchParams(location.search).get('cycle')||'',spendingDay='';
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
  const btn=(action,text,cl='btn',id='')=>'<button type="button" class="'+cl+'" data-cmd="'+action+'" data-id="'+safe(id)+'">'+text+'</button>';
  const sum=(arr,fn)=>arr.reduce((v,r)=>v+Number(fn(r)||0),0);
  const getBudget=id=>id===null?{name:'Unbudgeted',scope:'personal'}:data.budgets.find(b=>String(b.id)===String(id));
  const spent=id=>sum(data.expenses.filter(x=>String(x.budget_id)===String(id)),x=>x.amount);
  const available=b=>Number(b.limit_idr)+Number(b.opening||0)+Number(b.adjustment||0);
  const balance=b=>available(b)-spent(b.id);
  const top=(title,extra='')=>'<div class="topline"><h2>'+title+'</h2>'+extra+'</div>';
  const card=html=>'<section class="card">'+html+'</section>';
  const empty=(text,action='')=>'<div class="empty"><p>'+text+'</p>'+action+'</div>';
  const metric=(label,value,glyph,gold=false)=>card('<div class="metric"><div class="glyph '+(gold?'gold':'')+'">'+icon(glyph)+'</div><div><span>'+label+'</span><b class="money">'+value+'</b></div></div>');
  function budgetRow(b,editable){
    const cost=spent(b.id);
    const match=editable&&data.cycle.start<=data.cycle.today?btn('match-pocket','Match bank balance','smallbtn',b.id):'';
    const parts=[fmt(b.limit_idr)+' allocated'];
    if(editable&&b.scope==='shared'&&b.my_allocation)parts.push(fmt(b.my_allocation)+' from your income');
    if(b.opening)parts.push(fmt(b.opening)+' carried in');
    if(b.adjustment)parts.push(fmt(b.adjustment)+' bank adjustment');
    parts.push(fmt(cost)+' spent');
    const remaining=available(b)-cost;
    const usage=(amountsHidden?0:Math.min(100,Math.max(0,100*cost/Math.max(1,available(b)))));
    const bar=editable?'':'<div class="bar"><i style="width:'+usage+'%"></i></div>';
    const actions=editable?(b.allocation_note?'<p class="bartext allocation-note">'+safe(b.allocation_note)+'</p>':'')+
      '<div class="sectionbuttons">'+btn('budget','Edit pocket','smallbtn',b.id)+
      btn('allocation-note',b.allocation_note?'Edit allocation note':'Add allocation note','smallbtn',b.id)+match+'</div>':'';
    if(!editable)parts.push(safe(b.scope));
    parts.push(b.rollover?'Rolls over':'Resets each month');
    return '<details class="pocket-row'+(remaining<0?' warn':'')+'"><summary><span>'+safe(b.name)+'</span><b>'+fmt(remaining)+'</b></summary>'+
      bar+'<p class="bartext">'+parts.join(' · ')+'</p>'+actions+'</details>';
  }
  function pocketList(pockets,editable,reordering=false){
    return '<div class="spread bartext"><span>Pocket</span><span>Remaining</span></div>'+pockets.map((b,i)=>reordering?pocketOrderRow(b,i,pockets):budgetRow(b,editable)).join('');
  }

  function expenseRow(x,preview=false){
    const name=x.note||x.category;
    const details=pretty(x.day)+' · '+(getBudget(x.budget_id)?.name||'Budget')+' · '+x.category;
    const label='<span class="expense-copy"><strong>'+safe(name)+'</strong><small>'+safe(details)+'</small></span>';
    return '<div class="row expense-row'+(preview?' expense-preview':'')+'">'+
      (x.mine?btn('edit-expense',label+icon('edit')+'<span class="sr">Edit expense</span>','plain',x.id):label)+
      '<strong>'+fmt(x.amount)+'</strong></div>';
  }
  function home(){const daily=data.budgets.find(b=>b.name.toLowerCase()==='daily expense'&&b.scope==='personal')||data.budgets.find(b=>b.name.toLowerCase()==='daily expense');const closed=data.cycle.end<data.cycle.today;const days=Math.max(1,Math.round((Date.parse(data.cycle.end)-Date.parse(data.cycle.start>data.cycle.today?data.cycle.start:data.cycle.asOf))/86400000)+1);return '<div class="grid overview-top"><section class="hero allowance"><h2>'+(closed?'Closing Daily Expense balance':'Daily spend allowance')+'</h2><div class="big">'+(daily?fmt(closed?balance(daily):Math.max(0,Math.floor(balance(daily)/days))):'—')+'</div><p class="detail">'+(daily?fmt(balance(daily))+(closed?' at cycle end':' left in Daily Expense · '+days+' days left'):'Set Daily Expense in Budgets to see your allowance.')+'</p><div class="herofoot">'+(data.cycle.isCurrent?btn('inbox','Review suggestions ('+data.suggestions.length+')','quiet'):btn('inbox','Review suggestions','quiet'))+'</div></section>'+dailySpendingChart(daily)+'</div><div class="grid">'+card(top('Budget usage',btn('budgets','View all','smallbtn'))+(data.budgets.length?pocketList(data.budgets.slice(0,4),false):empty('Your budget limits and spending will appear here.',btn('budgets','Open budgets'))))+card(top('Recent expenses',btn('expenses','View all','smallbtn'))+(data.expenses.slice().sort((a,b)=>b.day.localeCompare(a.day)).slice(0,4).map(x=>expenseRow(x,true)).join('')||empty('Expenses you record this month will appear here.')))+'</div>'}
  const dayMs=86400000;
  const addDays=(day,count)=>new Date(Date.parse(day)+dayMs*count).toISOString().slice(0,10);
  const cycleDays=(start,end)=>Math.max(0,Math.round((Date.parse(end)-Date.parse(start))/dayMs)+1);
  const chartX=(index,last,right=392)=>49+(right-49)*index/Math.max(1,last);
  const trendTop=11,trendBottom=115;
  function trendScale(values){
    const min=amountsHidden?0:Math.min(0,...values);
    const max=amountsHidden?1:Math.max(1,...values);
    return {min,max,y:value=>trendBottom-(trendBottom-trendTop)*(value-min)/(max-min)};
  }
  function dailyLogScale(amounts){
    const min=Math.min(0,...amounts),max=Math.max(0,...amounts);
    // The signed transform keeps zero and net refunds on the same axis as spending.
    const log=value=>Math.sign(value)*Math.log1p(Math.abs(value)/1000);
    const low=log(min),span=log(max)-low;
    const height=(trendBottom-trendTop)/2;
    return {min,max,y:value=>span?trendBottom-height*(log(value)-low)/span:trendBottom};
  }
  function trendFrame(label,scale,ticks,marks,{right=392,sideAxis=''}={}){
    const grid=amountsHidden?[]:scale.min<0?[scale.min,0,scale.max]:[0,scale.max/2,scale.max];
    return '<svg class="trend-plot" viewBox="0 0 400 140" role="img" aria-label="'+safe(label)+'">'+
      grid.map(value=>'<path class="trend-grid" d="M49 '+scale.y(value)+'H'+right+'"/><text text-anchor="end" x="44" y="'+(scale.y(value)+3)+'">'+
        compactNumber(value)+'</text>').join('')+(amountsHidden?'':marks+sideAxis)+
      ticks.map(tick=>'<text x="'+tick.x+'" y="134" text-anchor="'+(tick.anchor||'middle')+'">'+safe(tick.label)+'</text>').join('')+'</svg>';
  }
  function trendLine(points,style){
    if(!points.length)return '';
    const [x,y]=points.at(-1);
    return '<polyline class="trend-line '+style+'" points="'+points.map(p=>p.join(',')).join(' ')+'"/>'+
      '<circle class="trend-point '+style+'" cx="'+x+'" cy="'+y+'" r="3"/>';
  }
  function trendValue(label,value,style='',context=''){
    return '<div><dt>'+(style?'<i class="trend-key '+style+'" aria-hidden="true"></i>':'')+safe(label)+
      (context?' <span class="trend-context">'+safe(context)+'</span>':'')+
      '</dt><dd>'+(value==null?'—':compactMoney(value))+'</dd></div>';
  }
  function spendingPlot(chart,amounts,start,length,right){
    if(amountsHidden||!amounts.length)return chart;
    const step=(right-49)/length;
    const days=amounts.map((amount,index)=>{
      const day=addDays(start,index);
      return {day,date:pretty(day),amount:fmt(amount)};
    });
    const active=days.find(item=>item.day===spendingDay);
    // The 400-unit SVG viewBox maps four horizontal units to one percent.
    return '<div class="daily-plot" style="--days-start:'+((49+step/2)/4)+'%;--day-width:'+(step/4)+'%">'+chart+
      '<div class="daily-days" role="group" aria-label="Daily spending by date. Use the left and right arrow keys to change day.">'+
      days.map(({day,date,amount},index)=>'<button type="button" data-spending-day="'+day+'" data-date="'+safe(date)+
        '" data-amount="'+safe(amount)+'" aria-label="'+safe(date+' · Daily spend '+amount)+
        '" aria-pressed="'+(day===active?.day)+'" tabindex="'+((active?day===active.day:index===0)?0:-1)+'"></button>').join('')+
      '</div></div><div class="daily-inspector"><span class="daily-hint"'+(active?' hidden':'')+'>Tap a day for details</span>'+
      '<output class="daily-tooltip"'+(active?'':' hidden')+'><span>'+safe(active?.date)+'</span> <strong>'+
      safe(active?.amount)+'</strong></output></div>';
  }
  function dailySpendingChart(daily){
    const {start,end,asOf,today,previous}=data.cycle;
    const title='<h2>Daily Expense trend</h2>';
    if(!daily)return card(top('Daily Expense trend')+empty('Set a Daily Expense pocket to see its spending trend.'));
    const priorEnd=addDays(start,-1);
    const priorCutoff=priorEnd<today?priorEnd:today;
    const length=Math.max(cycleDays(start,end),cycleDays(previous,priorEnd));
    function dailyAmounts(expenses,first,last){
      const byDay=new Map();
      for(const entry of expenses){
        if(String(entry.budget_id)!==String(daily.id)||entry.day<first||entry.day>last)continue;
        byDay.set(entry.day,(byDay.get(entry.day)||0)+Number(entry.amount));
      }
      return Array.from({length:cycleDays(first,last)},(_,index)=>byDay.get(addDays(first,index))||0);
    }
    function cumulative(amounts){
      const series=[0];
      for(const amount of amounts)series.push(series.at(-1)+amount);
      return series;
    }
    const amounts=dailyAmounts(data.expenses,start,asOf);
    const selected=cumulative(amounts);
    const prior=cumulative(dailyAmounts(data.previousExpenses,previous,priorCutoff));
    const elapsed=amounts.length;
    const comparisonDay=Math.min(elapsed,prior.length-1);
    const right=elapsed&&!amountsHidden?350:392;
    const scale=trendScale([...selected,...prior]);
    const points=series=>series.length>1?series.map((value,index)=>[chartX(index,length,right),scale.y(value)]):[];
    function filledArea(series,style){
      if(!series.length)return '';
      const baseline=scale.y(0);
      const area=[[series[0][0],baseline],...series,[series.at(-1)[0],baseline]];
      return '<polygon class="spending-fill '+style+'" points="'+area.map(point=>point.join(',')).join(' ')+'"/>';
    }
    let bars='',sideAxis='';
    if(elapsed&&!amountsHidden){
      const dailyScale=dailyLogScale(amounts);
      const baseline=dailyScale.y(0);
      const width=(right-49)/length*.6;
      bars=amounts.map((value,index)=>value===0?'':'<rect class="daily-bar" x="'+
        (chartX(index+1,length,right)-width/2)+'" y="'+Math.min(dailyScale.y(value),baseline)+'" width="'+width+
        '" height="'+Math.abs(dailyScale.y(value)-baseline)+'" rx="2"/>').join('');
      const levels=dailyScale.min===dailyScale.max?[0]:[dailyScale.min,dailyScale.max];
      if(dailyScale.min<0&&dailyScale.max>0&&baseline-dailyScale.y(dailyScale.max)>=14){
        if(dailyScale.y(dailyScale.min)-baseline<14)levels[0]=0;
        else levels.push(0);
      }
      sideAxis=levels.map(value=>'<text class="daily-axis" x="'+(right+8)+'" y="'+(dailyScale.y(value)+3)+'">'+
        compactNumber(value)+'</text>').join('');
      if(Math.abs(baseline-scale.y(0))>1)bars='<path class="daily-baseline" d="M49 '+baseline+'H'+right+'"/>'+bars;
    }
    const priorPoints=points(prior),selectedPoints=points(selected);
    const marks=filledArea(priorPoints,'trend-previous')+filledArea(selectedPoints,'trend-current')+bars+
      trendLine(priorPoints,'trend-previous')+trendLine(selectedPoints,'trend-current');
    const ticks=[1,7,14,21,length].map(day=>({x:chartX(day,length,right),label:day===1?'Day 1':String(day)}));
    const chart=trendFrame('Cumulative Daily Expense lines and logarithmic daily net spending bars for the selected cycle',scale,ticks,marks,{right,sideAxis});
    const axes=amountsHidden?'':'<div class="daily-axes"><span>Cumulative · Rp</span>'+
      (elapsed?'<span><i class="trend-key daily-key" aria-hidden="true"></i>Daily · Rp log scale</span>':'')+'</div>';
    const legend=amountsHidden?'':'<div class="daily-legend"><span><i class="trend-key trend-current" aria-hidden="true"></i>Selected cycle</span>'+
      '<span><i class="trend-key trend-previous" aria-hidden="true"></i>Previous cycle</span></div>';
    return card('<div class="daily-heading">'+title+legend+'</div>'+
      '<div class="daily-chart">'+axes+spendingPlot(chart,amounts,start,length,right)+'</div>'+
      '<dl class="trend-values daily-values">'+trendValue('Selected cycle',elapsed?selected.at(-1):null,'',elapsed?pretty(asOf):'')+
      trendValue('Previous cycle',comparisonDay?prior[comparisonDay]:null,'',comparisonDay?pretty(addDays(previous,comparisonDay-1)):'Same day')+
      trendValue('Avg daily spend',elapsed?selected.at(-1)/elapsed:null,'',data.cycle.isCurrent?'MTD':'Full cycle')+'</dl>');
  }
  const personalIncome=()=>sum(data.incomes.filter(e=>e.mine&&e.scope==='personal'),e=>e.amount);
  function incomePanel(){
    const remaining=personalIncome()-sum(data.budgets,b=>b.my_allocation);
    const state=remaining<0?'Overallocated':'Unallocated';
    const canCopy=data.cycle.start>=data.cycle.current&&data.previousBudgets.some(b=>b.my_allocation>0);
    const entries=data.incomes.map(e=>'<li class="income-entry"><span>'+
      safe([e.scope==='shared'?'Previous shared income':'',e.income_type,e.name].filter(Boolean).join(' · '))+'</span>'+
      '<div class="income-entry-actions"><strong class="money">'+fmt(e.amount)+'</strong>'+
      (e.mine?btn('edit-income','Edit','smallbtn',e.id):'')+'</div></li>').join('');
    return '<div class="incomeplan"><div><strong>Personal income '+fmt(personalIncome())+'</strong><p>Allocated '+
     fmt(sum(data.budgets,b=>b.my_allocation))+' · '+state+' '+fmt(Math.abs(remaining))+'</p></div>'+
     (entries?'<ul class="income-entries" role="list">'+entries+'</ul>':'')+
     '<div class="sectionbuttons">'+btn('income','Add income')+btn('allocate','Allocate income')+
       (canCopy?btn('copy','Copy previous month'):'')+'</div></div>';
  }
  let reorderScope='', dragPocket, savingOrder=false;
  function budgets(){
    return '<div class="sectionbuttons">'+btn('import-csv','Import CSV','smallbtn')+'</div><div class="grid pocket-grid">'+['personal','shared'].map(scope=>{
      const pockets=data.budgets.filter(b=>b.scope===scope);
      const title=scope==='personal'?'Personal pockets':'Shared pockets';
      const reordering=reorderScope===scope;
      const controls='<div class="sectionbuttons">'+btn('budget','Add '+scope+' pocket','smallbtn',scope)+
        (pockets.length>1?btn('reorder',reordering?'Done':'Reorder','smallbtn',scope):'')+'</div>';
      return card(top(title,controls)+(scope==='personal'?incomePanel():'')+(pockets.length?
        (reordering?'<p class="muted">Drag the handle or use the up and down buttons.</p><output class="msg" role="status"></output>':'')+
        pocketList(pockets,true,reordering):empty('No '+scope+' pockets yet.')));
    }).join('')+'</div>';
  }
  function pocketOrderRow(b,index,pockets){
    const disabled=direction=>direction?' disabled':'';
    const arrow=(direction,label,atEdge)=>'<button type="button" class="smallbtn" data-cmd="move-'+direction+
      '" data-id="'+safe(b.id)+'" aria-label="Move '+safe(b.name)+' '+direction+'"'+disabled(atEdge)+'>'+label+'</button>';
    return '<div class="pocket-sort-row" data-pocket="'+safe(b.id)+'"><span class="drag-pocket" aria-hidden="true">⠿</span><div>'+
      budgetRow(b,true)+'</div><div class="pocket-arrows">'+arrow('up','↑',index===0)+arrow('down','↓',index===pockets.length-1)+'</div></div>';
  }
  async function movePocket(id,targetIndex,focusCommand){
    if(savingOrder||!data)return;
    const scope=getBudget(id)?.scope;
    const pockets=data.budgets.filter(b=>b.scope===scope).map(b=>b.id);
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
    if(target)movePocket(id,data.budgets.filter(b=>b.scope===getBudget(id)?.scope).findIndex(b=>b.id===target.dataset.pocket));
  });
  root.addEventListener('pointercancel',()=>{dragPocket=null;root.querySelector('.drop-target')?.classList.remove('drop-target')});
  const inExpenseScope=x=>scope==='All'||getBudget(x.budget_id)?.scope===scope.toLowerCase();
  function expenseChip(action,id,label,pressed){
    return '<button type="button" class="pill'+(pressed?' selected':'')+'" data-cmd="'+action+
      '" data-id="'+safe(id)+'" aria-pressed="'+pressed+'">'+safe(label)+'</button>';
  }
  const percent=value=>value.toLocaleString('en-GB',{style:'percent',maximumFractionDigits:1});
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
    const palette=['#2D5DB0','#7563A6','#3F8075','#809ECC','#A47755','#59718B','#9E84B6'];
    let position=0;
    const slices=[];
    const legend=ordered.map((row,index)=>{
      const color=palette[index]||'#8394A7';
      const share=row.amount>0?row.amount/total:null;
      if(share!==null){
        const end=position+share*100;
        slices.push(color+' '+position+'% '+Math.min(100,end)+'%');
        position=end;
      }
      const change=row.previous>0?(row.amount-row.previous)/row.previous:null;
      const difference=change===null?(row.previous===0&&row.amount>0?'New':'—'):
        (change>0?'+':'')+percent(change);
      return '<li><span class="category-name"><i class="category-dot" aria-hidden="true"'+
        ((!amountsHidden&&share!==null)?' style="--slice:'+color+'"':'')+'></i>'+safe(row.name)+'</span>'+
        '<span class="category-amount">'+compactMoney(row.amount)+'</span>'+
        '<span><span class="sr">Share </span>'+(amountsHidden?mask:share===null?'—':percent(share))+'</span>'+
        '<span><span class="sr">Change </span>'+(amountsHidden?mask:difference)+'</span></li>';
    }).join('');
    const excluded=ordered.some(row=>row.amount<0);
    const fill=slices.length===1?palette[0]:'conic-gradient('+slices.join(',')+')';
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
    const {start,end,asOf,previous}=data.cycle;
    const rows=data.expenses.filter(inExpenseScope);
    const previousEnd=addDays(start,-1);
    const elapsed=cycleDays(start,asOf);
    const compareThrough=asOf===end?previousEnd:addDays(previous,Math.min(elapsed,cycleDays(previous,previousEnd))-1);
    const current=rows.filter(x=>x.day<=asOf);
    const prior=data.previousExpenses.filter(x=>inExpenseScope(x)&&x.day<=compareThrough);
    const categories=[...new Set(rows.map(x=>x.category))].sort((a,b)=>a.localeCompare(b));
    const filtered=rows.filter(x=>!category||x.category===category).sort((a,b)=>b.day.localeCompare(a.day));
    const chips=categories.length?'<div class="chip-strip transaction-filters" role="group" aria-label="Transaction category">'+
      expenseChip('category','','All categories',!category)+categories.map(name=>expenseChip('category',name,name,category===name)).join('')+'</div>':'';
    const breakdown=elapsed?expenseBreakdown(current,prior,compareThrough):empty('This cycle hasn’t started.');
    return '<div class="chip-strip filters" role="group" aria-label="Expense scope">'+
      ['All','Personal','Shared'].map(s=>expenseChip('scope',s,s,scope===s)).join('')+'</div>'+
      '<div class="stats">'+metric('Confirmed spending',fmt(sum(rows,x=>x.amount)),'expenses')+
      metric('Transactions',String(rows.length),'budgets',true)+'</div><div class="grid">'+
      card(top('Spending by category')+breakdown)+
      card(top('Transactions',btn('export-expenses','Export CSV','smallbtn'))+chips+
        (filtered.map(x=>expenseRow(x)).join('')||empty('No transactions in this view.')))+'</div>';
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
  function assetChart(rows,asOf){
    if(!rows.length)return empty('Add your first holding to start the trend.');
    const end=new Date(asOf);
    function monthValue(day){
      const holdings=[...snapshots(rows,day).values()];
      const current=sum(holdings.filter(x=>x.classification==='current'),x=>valueOn(x,day));
      const nonCurrent=sum(holdings.filter(x=>x.classification==='non-current'),x=>valueOn(x,day));
      return {day,current,nonCurrent,total:current+nonCurrent,known:holdings.length>0};
    }
    const months=Array.from({length:12},(_,index)=>{
      const day=index===11?asOf:monthKey(new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-10+index,0)));
      return {...monthValue(day),index};
    });
    const latest=months.at(-1);
    const pastYear=end.getUTCFullYear()-1, month=end.getUTCMonth();
    const yearAgo=monthValue(monthKey(new Date(Date.UTC(pastYear,month,
      Math.min(end.getUTCDate(),new Date(Date.UTC(pastYear,month+1,0)).getUTCDate())))));
    const firstSnapshot=rows.reduce((earliest,row)=>row.day<earliest?row.day:earliest,asOf);
    const baseline=yearAgo.known?yearAgo:firstSnapshot<asOf?monthValue(firstSnapshot):null;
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
      const delta=latest[key]-baseline[key];
      const percent=baseline[key]>0?delta/baseline[key]*100:null;
      const pct=percent==null?'% unavailable':(percent>0?'+':'')+percent.toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
      return '<div><dt>'+label+'</dt><dd>'+compactMoney(delta,true)+
        (amountsHidden?'':' <small>('+pct+')</small>')+'</dd></div>';
    }
    const changes=baseline?'<p class="muted">Since '+dateLabel(baseline.day)+'</p><dl class="trend-values asset-change-values">'+fields.slice(0,2).map(([label,key])=>change(label,key)).join('')+'</dl>':
      '<p class="muted">Add another dated snapshot to see your change.</p>';
    return '<h3>'+(yearAgo.known?'12-month change':'Change since first snapshot')+'</h3>'+changes+
      trendFrame('Stacked current and non-current assets in IDR. The top line shows the combined total.',scale,ticks,marks)+
      '<div class="trend-month"><label>Values for <select data-asset-month>'+
      months.map(m=>'<option value="'+m.day+'"'+(m.day===active.day?' selected':'')+'>'+dateLabel(m.day)+'</option>').join('')+'</select></label></div>'+
      '<dl class="trend-values">'+fields.map(([label,key,style])=>trendValue(label,measure(active,key),style)).join('')+'</dl>'+
      '<details class="assetitem"><summary>All monthly values</summary><table class="month-values trend-table"><thead><tr><th scope="col">Date</th>'+
      fields.map(([label])=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table></details>';
  }
  const assetGroups=[
    ['Cash & bank accounts',['Cash','Bank account','Foreign currency']],
    ['E-wallets',['E-wallet']],
    ['Investments',['Investment account','Crypto','Bonds','Indonesian stocks','US stocks','P2P lending','Crowdfunding']],
    ['Precious metals',['Gold']],['Property & equipment',['Property','Vehicle','Electronics']],['Other balances',['Other']]
  ];
  function monthlyAssetSummary(rows,latest){
    const {start,end,asOf}=data.cycle;
    const upcoming=asOf<start;
    const openingDay=new Date(Date.parse(start)-86400000).toISOString().slice(0,10);
    const opening=[...snapshots(rows,openingDay).values()];
    const cashRows=['personal','shared'].map(scope=>{
      const income=sum(data.incomes.filter(x=>x.scope===scope),x=>x.amount);
      const expenses=sum(data.expenses.filter(x=>getBudget(x.budget_id)?.scope===scope),x=>x.amount);
      return '<tr><th scope="row">'+(scope==='personal'?'Personal':'Shared')+'</th><td>'+compactMoney(income)+'</td><td>'+compactMoney(expenses)+'</td></tr>';
    }).join('');
    let change='—';
    let detail='Add a snapshot on or before '+pretty(openingDay)+' to see the change.';
    if(upcoming){
      detail='Asset change appears once this budget month begins.';
    }else if(opening.length){
      const delta=Math.round(sum(latest,x=>valueOn(x,asOf))-sum(opening,x=>valueOn(x,openingDay)));
      change=compactMoney(delta,true);
      detail='Personal holdings since '+pretty(openingDay)+', including depreciation.';
    }
    return card(top('Monthly summary')+'<p class="muted">'+pretty(start)+' – '+pretty(upcoming?end:asOf)+'</p>'+
      '<dl class="asset-change"><dt>Net asset change</dt><dd>'+change+'</dd></dl><p class="bartext">'+detail+'</p>'+
      '<table class="month-values cash-summary" aria-label="Monthly income and expenses"><thead><tr><th scope="col">Budget</th>'+
      '<th scope="col">Income</th><th scope="col">Expenses</th></tr></thead><tbody>'+cashRows+'</tbody></table>');
  }
  function assets(){
    const rows=data.assets,day=data.cycle.asOf,latest=[...snapshots(rows,day).values()];
    function holding(x){
      const history=rows.filter(a=>key(a)===key(x)).sort((a,b)=>b.day.localeCompare(a.day));
      const schedule=x.dep_end?'<p class="bartext">Straight-line depreciation to '+fmt(x.residual)+' on '+safe(x.dep_end)+'</p>':'';
      return '<details class="holding"><summary><span class="holding-name"><strong>'+safe(x.name)+'</strong><small>'+
        safe(x.platform)+'</small></span><strong>'+compactMoney(valueOn(x,day))+'</strong></summary>'+
        '<div class="holding-details"><p class="bartext">'+safe([x.kind,x.classification,x.currency].join(' · '))+'</p>'+
        schedule+history.map(a=>'<div class="row holding-valuation"><span>'+safe(a.day)+'</span><strong>'+
        compactMoney(value(a))+'</strong></div>').join('')+btn('valuation','Record valuation','smallbtn',x.id)+'</div></details>';
    }
    const grouped=assetGroups.map(([label,kinds])=>{
      const items=latest.filter(x=>kinds.includes(x.kind)||(label==='Other balances'&&!assetGroups.some(g=>g[1].includes(x.kind))));
      return items.length?'<section class="holding-group"><h3>'+label+'</h3>'+items.map(holding).join('')+'</section>':'';
    }).join('');
    const summary=['current','non-current'].map(classification=>{
      const label=classification==='current'?'Current assets':'Non-current assets';
      const total=sum(latest.filter(x=>x.classification===classification),x=>valueOn(x,day));
      return card('<h2>'+label+'</h2><p class="big">'+compactMoney(total)+'</p>');
    }).join('');
    return '<div class="stats asset-totals">'+summary+'</div><div class="stack"><div class="grid">'+monthlyAssetSummary(rows,latest)+card(top('Trailing 12 months')+assetChart(rows,day))+'</div>'+card(top('Holdings','<div class="sectionbuttons holding-actions">'+btn('import-assets','Import CSV','smallbtn')+btn('export-assets','Export CSV','smallbtn')+btn('asset','Add holding','smallbtn')+'</div>')+(grouped||empty('Add a holding and platform to start your snapshots.')))+'</div>';
  }
  function inbox(){
    const toolbar='<div class="suggestion-tools" role="group" aria-label="Alert tools"><a class="btn" href="/imports">Import alert</a>'+
      btn('mail-relays','Email relays')+'</div>';
    if(!data.cycle.isCurrent){
      return toolbar+card(top('Suggestions are available in the current month')+
        empty('Switch months to review your pending transaction drafts.',btn('current-inbox','Open current month','action')));
    }
    const drafts=data.suggestions.map(s=>'<div class="budgetline"><div class="spread"><strong>'+safe(s.note||'Quick expense')+'</strong><b>'+fmt(s.amount)+'</b></div><p class="bartext">'+pretty(s.day)+'</p><div class="sectionbuttons">'+btn('approve','Review','btn',s.id)+btn('dismiss','Dismiss','smallbtn',s.id)+'</div></div>').join('');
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
    dialog.setAttribute('aria-label','Choose budget month');
    dialog.innerHTML=top('Choose budget month',btn('close','Close','smallbtn'))+
      '<div class="month-year spread"><button type="button" class="iconbtn" aria-label="Previous year">'+icon('previous')+'</button>'+
      '<strong aria-live="polite"></strong><button type="button" class="iconbtn" aria-label="Next year">'+icon('next')+'</button></div>'+
      '<div class="month-grid"></div><div class="month-actions"><button type="button" class="smallbtn">Current month</button></div>';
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
    dialog.addEventListener('close',()=>dialog.setAttribute('aria-label','Finance entry'),{once:true});
    renderMonths();
    dialog.showModal();
  }
  function switchMonth(next){
   selected=next;category='';selectedAssetMonth='';spendingDay='';data=null;loadError='';signInRequired=false;
   history.replaceState(null,'',location.pathname+query()+location.hash);draw();refresh();
  }
  function draw(){
    const categoryScroll=root.querySelector('.transaction-filters')?.scrollLeft;
    const focusedDay=document.activeElement?.matches('.daily-days button');
    const nav=Object.entries(tabs).map(([key,label])=>btn(key,icon(key)+'<span>'+label+'</span>','navitem '+(tab===key?'active':''))).join('');
    const capture=['expense','Add expense'];
    const primary={home:capture,budgets:['budget','New budget'],expenses:capture,assets:['snapshot','Record snapshot'],inbox:capture}[tab];
    const description=data?(tab==='assets'?'Private portfolio':tab==='inbox'?'Private transaction drafts':
      pretty(data.cycle.start)+' – '+pretty(data.cycle.end)+' '+data.cycle.end.slice(0,4)):'';
    const showAction=data&&(tab!=='inbox'||data.cycle.isCurrent)&&
      !(data.cycle.start>data.cycle.today&&['home','assets','expenses'].includes(tab));
    const visibilityLabel=amountsHidden?'Show amounts':'Hide amounts';
    root.innerHTML='<main><header class="app-bar"><div class="brand"><span class="mark" aria-hidden="true"></span>Cornucopia</div>'+monthBar()+'</header>'+
      '<aside class="sidebar"><nav aria-label="Main navigation">'+nav+'</nav><footer>'+icon('user')+
      '<span class="signedin">'+safe(data?.me?.name||'Personal workspace')+'</span><form method="post" action="/auth/logout">'+
      '<button class="smallbtn">Sign out</button></form></footer></aside>'+
      '<div class="content"><header class="dashboard-header"><div class="page-title"><h1>'+tabs[tab]+'</h1>'+
      (description?'<p class="eyebrow">'+safe(description)+'</p>':'')+'</div>'+
      (showAction?btn(primary[0],icon('plus')+' '+primary[1],'action'):'')+
      '<button type="button" class="iconbtn amount-toggle" data-cmd="toggle-amounts" aria-label="'+visibilityLabel+
      '" title="'+visibilityLabel+'">'+icon(amountsHidden?'eyeOff':'eye')+'</button></header>'+
      (loadError?'<div class="msg" role="alert">'+safe(loadError)+' '+(signInRequired?
        '<a class="smallbtn" href="/auth/login">Sign in</a>':btn('retry','Retry','smallbtn'))+'</div>':'')+
      (data?({home,budgets,expenses,assets,inbox})[tab]():(loadError?'':'<p role="status">Loading your workspace…</p>'))+'</div></main>';
    const categoryStrip=root.querySelector('.transaction-filters');
    if(categoryStrip&&categoryScroll)categoryStrip.scrollLeft=categoryScroll;
    if(focusedDay)root.querySelector('.daily-days button[tabindex="0"]')?.focus({preventScroll:true});
  }
  async function refresh(){
    const seq=++loaded;
    try{
      const res=await fetch('/api/state'+query(),{cache:'no-store'});
      if(seq!==loaded)return;
      if(res.status===401){
        signInRequired=true;
        data=null;
        loadError='Please sign in to access your household.';
        draw();
        return;
      }
      if(!res.ok)throw Error('Could not load your workspace ('+res.status+').');
      const next=await res.json();
      if(seq!==loaded)return;
      data=next;
      signInRequired=false;
      loadError='';
      const focused=document.activeElement?.matches('.month-arrow')?document.activeElement.dataset.cmd:null;
      draw();
      if(focused)root.querySelector('[data-cmd="'+focused+'"]')?.focus({preventScroll:true});
    }catch(e){
      if(seq!==loaded||signInRequired)return;
      loadError=e.message;
      draw();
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
  function modal(title,fields,action,submit,extra={}){
    const allocation=action==='allocate';
    const submitButton='<div role="alert" class="msg"></div><button class="action" type="submit">'+safe(submit)+'</button>';
    dialog.innerHTML=top(safe(title),btn('close',icon('close')+'<span class="sr">Close</span>','iconbtn'))+
      (allocation?'<form class="fields allocation-form"><div class="fields allocation-inputs">'+fields+
        '</div><div class="allocation-footer"><output aria-live="polite"></output>'+submitButton+'</div></form>':
        '<form class="fields">'+fields+submitButton+'</form>');
    installNumbers(dialog);dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.target,button=form.querySelector('[type=submit]');button.disabled=true;let body=Object.fromEntries(new FormData(form));for(const k of ['limit_idr','amount','total_value','fx','residual'])if(k in body)body[k]=numeric(body[k]);if(action==='allocate'){
     body.allocations=[...form.querySelectorAll('[data-budget]')].map(input=>({id:input.dataset.budget,amount:numeric(input.value),note:input.closest('.allocation-entry').querySelector('[name=allocation_note]').value}));
    }
    Object.assign(body,typeof extra==='function'?extra(form):extra);form.dataset.requestId||=crypto.randomUUID();body.request_id=form.dataset.requestId;try{const r=await fetch('/api/'+action+query(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok){let msg='Save failed ('+r.status+').';try{msg=(await r.json()).error||msg}catch{}throw Error(msg)}dialog.close();await refresh()}catch(err){form.querySelector('.msg').textContent=err.message;button.disabled=false}};if(!dialog.open)dialog.showModal()}
  function openMailRelays(){
    dialog.innerHTML=top('Email relays',btn('close','Close','smallbtn'))+
      '<p class="muted">Each relay sends labeled Gmail alerts to your Suggestions.</p>'+
      '<div class="relay-list"></div><form class="fields">'+
      field('mailbox','Forwarding inbox','email','','maxlength="254"')+
      field('label','Gmail label','text','Cornucopia-Bank-Alerts','maxlength="100"')+
      '<button class="action" type="submit">Create relay</button></form>'+
      '<div role="status" class="msg"></div><div class="relay-setup"></div>';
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
    dialog.innerHTML=top(assets?'Import asset snapshots':'Import CSV',btn('close','Close','smallbtn'))+
      '<form class="fields">'+(assets?'<p>Snapshots use the dates in the CSV.</p>':'<p>Budget cycle '+pretty(start)+' – '+pretty(end)+' '+end.slice(0,4)+'</p>')+
      '<label>Reviewed CSV<input type="file" accept=".csv,text/csv" required></label>'+
      '<div class="msg" role="alert"></div><button class="btn" type="submit">Preview import</button></form>'+
      '<section aria-live="polite"></section>';
    const form=dialog.querySelector('form'), file=form.querySelector('input');
    const preview=form.querySelector('button'), message=form.querySelector('.msg');
    const summary=dialog.querySelector('section');
    async function send(mode,csv,fingerprint){
      const res=await fetch('/api/csv-import',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode,csv,start,fingerprint,kind:assets?'assets':'budget'})});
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
        if(chosen.size>500000)throw Error('Choose a CSV under 500 KB.');
        const csv=await chosen.text();
        const result=await send('preview',csv);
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
            const applied=await send('apply',csv,result.fingerprint);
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
  function open(cmd,id){
    if(cmd==='mail-relays'){openMailRelays();return}
    if(cmd==='import-csv'||cmd==='import-assets'){openCsvImport(cmd==='import-assets');return}
    const today=data.cycle.asOf;
    if(data.cycle.start>data.cycle.today&&['expense','asset','snapshot','valuation'].includes(cmd)){modal('Future cycle','<p>Record actual transactions and valuations once this cycle begins.</p>','', 'Close');dialog.querySelector('form').onsubmit=e=>{e.preventDefault();dialog.close()};return}
    if(cmd==='reorder'){reorderScope=reorderScope===id?'':id;draw();return}
    if(cmd==='move-up'||cmd==='move-down'){
      const pockets=data.budgets.filter(b=>b.scope===getBudget(id)?.scope);
      movePocket(id,pockets.findIndex(b=>b.id===id)+(cmd==='move-up'?-1:1),cmd);return;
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
      const fields=['personal','shared'].map(scope=>'<h3>'+(scope==='personal'?'Personal pockets':'My contributions to shared pockets')+'</h3>'+
        data.budgets.filter(b=>b.scope===scope).map(b=>{
          const previous=data.previousBudgets.find(p=>p.id===b.id);
          return '<div class="allocation-entry">'+field('allocation',safe(b.name),'number',copying?(previous?.my_allocation||0):b.my_allocation,
            'min="0" step="1" data-budget="'+safe(b.id)+'"')+
            '<label>Note (optional)<textarea rows="1" name="allocation_note" aria-label="'+safe(b.name)+' allocation note" maxlength="500">'+
            safe(b.allocation_note)+'</textarea></label></div>';
        }).join('')).join('');
      modal(copying?'Copy previous allocations':'Allocate personal income','<p>Personal income '+fmt(total)+'</p>'+
        fields,'allocate','Apply allocations',{copy:copying});
      const form=dialog.querySelector('form');
      function validate(){
        const left=total-sum([...form.querySelectorAll('[data-budget]')],input=>numeric(input.value));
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
      modal(pocket?'Edit pocket':'Create pocket',
        field('name','Pocket name','text',pocket?.name||(cmd==='daily'?'Daily Expense':''),'maxlength="80"')+
        (pocket?'<p class="muted">'+safe(initialScope)+' pocket</p>':select('scope','Visibility',scopeList,initialScope))+
        field('limit_idr','Cycle allocation (IDR)','number',pocket?.base_limit??pocket?.limit_idr??0,'min="0" step="1"')+
        '<p class="muted" data-funded hidden>Use Allocate income to fund this pocket.</p>'+
        select('rollover','At month end',[['reset','Reset remaining balance'],['rollover','Carry positive balance forward']],pocket?.rollover?'rollover':'reset'),
        'budget','Save pocket',pocket?{id:pocket.id,scope:pocket.scope}:{});
      const form=dialog.querySelector('form'),limit=form.elements.limit_idr;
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
      dialog.innerHTML=top('Current asset snapshot',btn('close','Close','smallbtn'))+'<form class="fields">'+
        dateField('day','Snapshot date',today,{max:today})+'<button class="action">Enter balances</button></form>';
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
        '<details class="assetitem" '+(x?.dep_end?'open':'')+'><summary>Depreciation (optional)</summary><div class="fields">'+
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
    const reviewing=cmd==='approve';
    const entry=editing?data.expenses.find(x=>x.mine&&x.id===id):reviewing?data.suggestions.find(x=>x.id===id):null;
    if((editing||reviewing)&&!entry)return;
    const daily=data.budgets.find(b=>b.scope==='personal'&&b.name.toLowerCase()==='daily expense');
    const pocket=editing?entry.budget_id:daily?.id||data.budgets[0]?.id;
    const options=data.budgets.map(b=>'<option value="'+safe(b.id)+'" '+(b.id===pocket?'selected':'')+'>'+safe(b.name)+' · '+safe(b.scope)+'</option>').join('');
    const funding='<label>Spend from pocket<select name="budget_id"><optgroup label="Budgeted">'+options+'</optgroup><option value="" '+(pocket===null?'selected':'')+'>Unbudgeted</option></select></label>';
    const choices=[...new Set(['Food','Transport','Rent','Utilities','Wants','Fashion','Gifts / Charity','Others',
      ...data.expenses.map(e=>e.category),entry?.category].filter(c=>c&&c!=='Uncategorized'))];
    const details='<details class="assetitem" '+(editing||reviewing?'open':'')+'><summary>Date and category</summary><div class="fields">'+
      dateField('day','Transaction date',entry?.day||today,{max:today})+
      '<label>Category (optional)<select name="category"><option value="">Uncategorized</option>'+
      choices.map(c=>'<option value="'+safe(c)+'" '+(c===entry?.category?'selected':'')+'>'+safe(c)+'</option>').join('')+
      '<option value="">Add a custom category…</option></select></label>'+
      '<label hidden>Custom category<input name="custom_category" maxlength="80" disabled></label></div></details>';
    modal(editing?'Edit expense':reviewing?'Review expense':'Add expense',
      field('note','Expense name','text',entry?.note,'maxlength="500"')+
      field('amount','Amount (IDR)','number',entry?.amount,'step="1"')+
      funding+details+
      (editing?btn('delete-expense','Remove expense','smallbtn',id):''),reviewing?'approve':'expense','Save expense',
      form=>({...(entry?{id}:{}),budget_id:form.elements.budget_id.value||null,category:form.elements.custom_category.value.trim()||form.elements.category.value||'Uncategorized'}));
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
  function csv(kind){const rows=kind==='assets'?data.assets:data.expenses.filter(inExpenseScope).filter(x=>!category||x.category===category).map(x=>({...x,budget:getBudget(x.budget_id)?.name,scope:getBudget(x.budget_id)?.scope}));const keys=kind==='assets'?['day','name','platform','kind','classification','currency','quantity','price','fx','dep_end','residual']:['day','note','category','budget','scope','amount'];const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const blob=new Blob(['\ufeff'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(a=>a.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='cornucopia-'+kind+'-'+data.cycle.today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  function showDailySpend(button,visible){
    spendingDay=visible?button.dataset.spendingDay:'';
    for(const day of button.parentElement.children){
      day.tabIndex=day===button?0:-1;
      day.setAttribute('aria-pressed',String(day===button&&visible));
    }
    const inspector=button.closest('.daily-chart').querySelector('.daily-inspector');
    const tooltip=inspector.querySelector('.daily-tooltip');
    inspector.querySelector('.daily-hint').hidden=visible;
    tooltip.hidden=!visible;
    tooltip.querySelector('span').textContent=visible?button.dataset.date:'';
    tooltip.querySelector('strong').textContent=visible?button.dataset.amount:'';
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-spending-day]');
    if(button)showDailySpend(button,spendingDay!==button.dataset.spendingDay);
  });
  root.addEventListener('keydown',event=>{
    const button=event.target.closest('[data-spending-day]');
    if(!button)return;
    const days=button.parentElement;
    const next={ArrowLeft:button.previousElementSibling,ArrowRight:button.nextElementSibling,
      Home:days.firstElementChild,End:days.lastElementChild};
    if(event.key==='Escape')showDailySpend(button,false);
    if(!Object.hasOwn(next,event.key))return;
    event.preventDefault();
    const day=next[event.key]||button;
    showDailySpend(day,true);
    day.focus({preventScroll:true});
  });
  root.addEventListener('change',event=>{
    if(!event.target.matches('[data-asset-month]'))return;
    selectedAssetMonth=event.target.value;
    const showTable=root.querySelector('.trend-table')?.closest('details').open;
    draw();
    if(showTable)root.querySelector('.trend-table').closest('details').open=true;
    root.querySelector('[data-asset-month]')?.focus({preventScroll:true});
  });
  document.addEventListener('click',e=>{const el=e.target.closest('[data-cmd]');if(!el)return;const cmd=el.dataset.cmd,id=el.dataset.id;if(cmd==='current-inbox'){switchMonth('');return}if(cmd==='month'){chooseMonth();return}if(cmd==='previous'||cmd==='next'){stepMonth(cmd==='previous'?-1:1);return}if(cmd in tabs){tab=cmd;location.hash=cmd;category='';draw();return}if(cmd==='toggle-amounts'){
    const expanded=[...root.querySelectorAll('details')].map(el=>el.open);
    amountsHidden=!amountsHidden;
    try{localStorage.setItem('cornucopia:hide-amounts',String(amountsHidden))}catch{}
    draw();
    root.querySelectorAll('details').forEach((el,index)=>{el.open=expanded[index]});
    root.querySelector('.amount-toggle').focus({preventScroll:true});
    return;
  }if(cmd==='retry'){refresh();return}if(cmd==='close'){dialog.close();return}if(cmd==='scope'||cmd==='category'){
    if(cmd==='scope'){
      scope=id;category='';
      const categoryStrip=root.querySelector('.transaction-filters');
      if(categoryStrip)categoryStrip.scrollLeft=0;
    }
    else category=id;
    draw();
    root.querySelector('[data-cmd="'+cmd+'"][aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }if(cmd.startsWith('export-')){csv(cmd.slice(7));return}open(cmd,id)});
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
      !root.contains(e.target)||e.target.closest('button,a,input,select,textarea,summary,.drag-pocket,.chip-strip'))return;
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
    try{await refresh()}finally{pullRefreshing=false;resetPull()}
  },{passive:true});
  window.addEventListener('hashchange',()=>{tab=location.hash.slice(1) in tabs?location.hash.slice(1):'home';draw()});window.addEventListener('focus',()=>{if(!dialog.open)refresh()});setInterval(()=>{if(!document.hidden&&!dialog.open&&!dragPocket&&!savingOrder)refresh()},20000);draw();refresh();
}
export function shell(){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#F5F8FD"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><title>Cornucopia · Personal finance</title><link rel="stylesheet" href="/theme.css"></head><body><div id="app"></div><div id="pull-status" role="status"></div><dialog class="modal" aria-label="Finance entry"></dialog><script>('+client.toString()+')('+installNumbers.toString()+')<\/script></body></html>'}
