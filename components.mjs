export function createComponents({icon,safe}){
  const Card=(body,kind='')=>'<section class="card'+(kind?' '+kind:'')+'">'+body+'</section>';
  const EmptyState=(message,action='')=>'<div class="empty"><p>'+safe(message)+'</p>'+action+'</div>';
  const ListRow=(body,kind='')=>'<div class="row'+(kind?' '+kind:'')+'">'+body+'</div>';
  const ProgressBar=(value,label)=>'<div class="bar" role="progressbar" aria-label="'+safe(label)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+value+'"><i style="width:'+value+'%"></i></div>';
  const Chip=(action,id,label,pressed)=>'<button type="button" class="pill'+(pressed?' selected':'')+
    '" data-cmd="'+action+'" data-id="'+safe(id)+'" aria-pressed="'+pressed+'">'+safe(label)+'</button>';
  function SegmentedControl(label,choices,active){
    return '<div class="segmented" role="group" aria-label="'+safe(label)+'">'+choices.map(([choice,name])=>
      '<button type="button" data-theme-choice="'+choice+'" aria-pressed="'+(choice===active)+'">'+icon(choice)+
      '<span>'+safe(name)+'</span></button>').join('')+'</div>';
  }
  const Skeleton=()=>'<div class="page-skeleton" role="status"><span class="sr">Loading your workspace…</span>'+
    Card('<i></i><i></i><i></i>','skeleton-card')+Card('<i></i><i></i><i></i>','skeleton-card')+'</div>';
  const PageHeader=(title,subtitle,actions)=>'<header class="dashboard-header"><div class="page-title"><h1>'+safe(title)+
    '</h1>'+(subtitle?'<p class="eyebrow">'+safe(subtitle)+'</p>':'')+'</div><div class="page-actions">'+actions+'</div></header>';
  const navItem=(key,label,active)=>'<button type="button" class="navitem'+(active===key?' active':'')+
    '" data-cmd="'+key+'"'+(active===key?' aria-current="page"':'')+'>'+icon(key)+'<span>'+safe(label)+'</span></button>';
  const Sidebar=(tabs,active,account)=>'<aside class="sidebar"><nav aria-label="Main navigation">'+
    Object.entries(tabs).map(([key,label])=>navItem(key,label,active)).join('')+'</nav><footer>'+account+'</footer></aside>';
  function BottomNav(tabs,active,canLog){
    const item=key=>navItem(key,tabs[key],active);
    return '<nav class="bottom-nav" aria-label="Bottom navigation">'+item('home')+item('budgets')+
      '<button class="log-spend" type="button" data-cmd="expense"'+(canLog?'':' disabled')+
      '><span class="log-spend-icon">'+icon('plus')+'</span><span>Log spend</span></button>'+item('expenses')+item('assets')+'</nav>';
  }
  const PageShell=({brand,cycle,sidebar,bottom,header,body,layout})=>'<main><header class="app-bar">'+brand+cycle+
    '</header>'+sidebar+'<div class="content '+layout+'">'+header+body+'</div>'+bottom+'</main>';
  const Modal=(title,body)=>'<div class="topline"><h2 id="modal-title">'+safe(title)+'</h2>'+
    '<button type="button" class="iconbtn" data-cmd="close" aria-label="Close">'+icon('close')+'</button></div>'+body;
  return {Card,EmptyState,ListRow,ProgressBar,Chip,SegmentedControl,Skeleton,PageHeader,Sidebar,BottomNav,PageShell,Modal};
}
