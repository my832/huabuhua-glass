/* 花不花 — portable UI. No network, no third party assets, no sample data at first launch. */
(function(){
 'use strict';
 const H=window.HuaLedger, I=window.icon, $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
 const screen=$('#screen'),dock=$('#dock'),shade=$('#overlays'),shell=$('#shell');
 const e=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const now=()=>new Date(),today=()=>H.dateKey(now()),thisMonth=()=>H.monthKey(now()),iso=()=>now().toISOString();
 const native=window.HuaNative;
 const mode=window.matchMedia('(prefers-color-scheme: dark)');
 const storage=native&&typeof native.readItem==='function' ? {
  getItem(k){return native.readItem(k)},
  setItem(k,v){if(!native.writeItem(k,v)) throw Error('写入失败')}
 } : window.localStorage;
 const prefs=(k,v)=>{try {return storage.getItem('hbh.ui.'+k)||window.localStorage.getItem('hbh.ui.'+k)||v;}catch(_){return v;}};
 const preference=(k,v)=>{try{storage.setItem('hbh.ui.'+k,v);}catch(_){}};
 const D=()=>store.data;
 const defaultFilter=()=>({range:'all',from:'',to:'',type:'all',categories:[],group:'day',query:''});
 let store, view='home', month=thisMonth(), annual=false, statType='both', calType='both', filtering=defaultFilter(),wishTab='pending',categoryType='expense';
 let theme=prefs('theme','system'),hidden=prefs('hidden','0')==='1',motion=prefs('motion','system'),pendingImport=null,edit=null,backAt=0;
 let modal=null,modalLeave=null,priorFocus=null,stack=[],toastTimer,toastCallback,lastView='',onConfirm;
 const tabs=[['home','home','首页'],['ledger','book','账单'],['add','plus','记一笔'],['wish','heart','心愿'],['stats','chart','统计']];
 const major=v=>tabs.some(x=>x[0]===v&&v!=='add');
 const num=(v,p=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:p,maximumFractionDigits:p});
 const amount=(v,p=2)=>hidden?'••••':num(v,p);
 const money=(v,p=2)=>hidden?'••••':(v<0?'−':'')+'¥'+num(Math.abs(v),p);
 const short=v=>money(v,Number.isInteger(v)?0:2);
 const sign=r=>hidden?'••••':(r.type==='income'?'+':'−')+money(r.amount);
 const pct=(a,b)=>b?Math.min(100,Math.max(0,100*a/b)):0;
 const timeOf=t=>H.localTime(t).slice(11,16);
 const dateLabel=k=>`${Number(k.slice(5,7))}月${Number(k.slice(8))}日`;
 const monthName=(m=month)=>m.slice(0,4)+'年'+Number(m.slice(5))+'月';
 const periodText=m=>(m===thisMonth()?'本月':Number(m.slice(5))+' 月');
 const fmtDate=k=>k===today()?'今天':k===H.dateKey(new Date(now().getFullYear(),now().getMonth(),now().getDate()-1))?'昨天':(k.slice(0,4)===today().slice(0,4)?'':k.slice(0,4)+'年')+dateLabel(k);
 const getValue=s=>{const o=$(s);return o?o.value.trim():''};
 const press=(action,body,cl='',data='',extra='')=>`<button type="button" class="${cl}" data-act="${action}" data-val="${e(data)}" ${extra}>${body}</button>`;
 function round(action,symbol,title,val='',cls=''){return press(action,I(symbol,21),'round '+cls,val,`aria-label="${e(title)}"`)}
 const textBtn=(action,txt,val='',arrow=false)=>press(action,e(txt)+(arrow?I('right',15):''),'text-btn',val);
 const badge=(symbol,tone='',size=21)=>`<span class="badge ${tone}">${I(symbol,size)}</span>`;
 const heading=(title,action='')=>`<div class="section-title"><h2>${e(title)}</h2>${action}</div>`;
 const field=(title,id,placeholder='',val='',attrs='')=>`<label class="field"><span>${e(title)}</span><input id="${id}" placeholder="${e(placeholder)}" value="${e(val)}" ${attrs}></label>`;
 const cashField=(title,id,placeholder,val)=>field(title,id,placeholder,val,'inputmode="decimal" autocomplete="off" maxlength="16"');
 const option=(v,t,sel)=>`<option value="${e(v)}" ${String(v)===String(sel)?'selected':''}>${e(t)}</option>`;
 const select=(label,id,options)=>`<label class="field"><span>${e(label)}</span><select id="${id}">${options}</select></label>`;
 const fact=(label,val)=>`<div class="fact"><span>${e(label)}</span><b>${e(val)}</b></div>`;
 const row=(a,s,label,value='',val='',tone='')=>press(a,`${badge(s,tone,19)}<b class="grow">${e(label)}</b><span class="caption">${e(value)}</span>${I('right',16)}`,'setting',val);
 const actions=(ok,label='保存',cancel='close',cls='primary',val='')=>`<div class="actions">${press(cancel,'取消','secondary')}${press(ok,e(label),cls,val)}</div>`;
 const blank=(s,title,detail,action='',label='')=>`<div class="card empty">${badge(s,'',25)}<h3>${e(title)}</h3><p class="muted">${e(detail)}</p>${action?press(action,e(label),'primary'):''}</div>`;
 const chip=(a,label,v,selected,icon='')=>press(a,(icon?I(icon,16):'')+e(label),'chip'+(selected?' active':''),v,'aria-pressed="'+!!selected+'"');
 function seg(action,items,value){
   const n=items.length, idx=Math.max(0,items.findIndex(([v])=>String(v)===String(value)));
   return `<div class="seg" role="group"><i class="slider" style="width:calc((100% - ${8+(n-1)*3}px)/${n});transform:translateX(calc(${idx*100}% + ${idx*3}px))"></i>${items.map(([v,label])=>press(action,e(label),'',v,'aria-pressed="'+(String(v)===String(value))+'"')).join('')}</div>`;
 }
 function track(value,total){
   const p=pct(value,total);return `<div class="track ${total&&value>total?'over':p>=80?'warn':''}" role="progressbar" aria-label="进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${hidden?0:Math.round(p)}"><i style="width:${hidden?0:p}%"></i></div>`;
 }
 function trio(items){
   return `<div class="trio">${items.map(([label,val,cl])=>`<div><small>${e(label)}</small><b class="${cl||''} ${String(val).length>9?'long':''}">${e(val)}</b></div>`).join('')}</div>`;
 }
 function categoryBadge(cat,type){
   const items={餐饮:['food','apricot'],交通:['travel','blue'],购物:['shopping','purple'],学习:['study','blue'],居住:['home','apricot'],医疗:['health','pink'],娱乐:['fun','purple'],社交:['gift','pink'],通讯:['phone','blue'],兼职:['work',''],红包:['gift','pink'],奖学金:['study',''],二手:['shopping',''],生活费:['wallet',''],理财:['chart','']};
   return badge(...(Object.prototype.hasOwnProperty.call(items,cat)?items[cat]:[type==='income'?'income':'tag',type==='income'?'':'blue']));
 }
 function useTheme(){
   const dark=theme==='dark'||(theme==='system'&&(native&&native.systemDark?native.systemDark():mode.matches));
   document.documentElement.dataset.theme=dark?'dark':'light';
   document.documentElement.dataset.motion=motion;
   const background=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
   $('meta[name="theme-color"]').content=background;
   if(native&&native.theme)native.theme(dark,background);
 }
 function toast(txt,caption,callback){
   const box=$('#toast'); clearTimeout(toastTimer);toastCallback=callback;
   box.innerHTML=`<span>${e(txt)}</span>${callback?press('toastAction',e(caption)):''}`;
   box.hidden=false;toastTimer=setTimeout(()=>{box.hidden=true;toastCallback=null},callback?5200:2400);
 }
 function report(err){
   const msg=err&&err.message||'操作未完成，请重试';
   const node=$('.panel .form-error')||$('#compose-error');
   if(node){node.textContent=msg;node.scrollIntoView({block:'nearest'});}else toast(msg);
 }
 function dismissToast(){
   clearTimeout(toastTimer);
   toastCallback=null;
   $('#toast').hidden=true;
 }
 function popup(title,html,leave=null){
   dismissToast();
   if(!modal)priorFocus=document.activeElement;
   modal=title;modalLeave=leave;
   document.body.classList.add('lock');shell.setAttribute('inert','');
   shade.innerHTML=`<div class="shade"><section class="panel" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" tabindex="-1">
    <div class="handle"></div><div class="panel-head"><h2 id="sheetTitle">${e(title)}</h2>${round('close','x','关闭','','flat')}</div>
    ${html}<div class="form-error" role="alert"></div></section></div>`;
   $('.panel').focus({preventScroll:true});
 }
 function close(leave=false){
   const after=modalLeave;modal=null;modalLeave=null;shade.innerHTML='';shell.removeAttribute('inert');
   document.body.classList.remove('lock');
   if(priorFocus&&priorFocus.isConnected) priorFocus.focus({preventScroll:true});
   priorFocus=null;
   if(leave&&after)after();
 }
 function confirmBox(title,body,ok,fn,risky=false,cancel=null){
   onConfirm=fn;popup(title,`<p class="muted">${e(body)}</p>${actions('confirm',ok,'close',risky?'destructive':'primary')}`,cancel);
 }
 function open(viewName){
   if(modal)close();
   stack.push({view,y:window.scrollY});
   view=viewName;draw(0);
 }
 function go(viewName){
   if(modal)close();
   stack=[];edit=null;view=viewName;draw(0);
 }
 function back(hardware=false){
   if(modal){close(true);return true}
   if(view==='compose')edit=null;
   if(stack.length){const previous=stack.pop();view=previous.view;draw(previous.y);return true}
   if(view!=='home'){go('home');return true}
   if(hardware&&Date.now()-backAt<2000)return false;
   if(hardware){backAt=Date.now();toast('再按一次返回键退出花不花')}
   return true;
 }
 window.hbhBack=()=>back(true);
 function nav(){
   dock.hidden=!major(view);if(dock.hidden)return;
   const ready=D().wishes.some(w=>w.status==='pending'&&H.deadline(w)<=Date.now());
   if(!dock.children.length)dock.innerHTML=tabs.map(([v,s,t],i)=>v==='add'?
     press('add',I('plus',28,2.1),'add','','aria-label="记一笔"'):
     press('tab',I(s,22)+`<span>${t}</span>${v==='wish'?'<i hidden></i>':''}`,'tab',v)).join('');
   $$('.tab').forEach(x=>{if(x.dataset.val===view)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});
   $('.tab i').hidden=!ready;
 }
 function draw(y){
   if(view!==lastView)dismissToast();
   const pos=y==null?window.scrollY:y;
   const views={home:homeView,ledger:ledgerView,stats:statsView,wish:wishView,preferences:preferencesView,alerts:alertsView,settings:settingsView,budget:budgetView,
     goals:goalsView,cats:catsView,backup:backupView,calendar:calendarView,compose:composeView};
   screen.dataset.view=view;
   screen.classList.toggle('subpage',!major(view));
   screen.innerHTML=views[view]();
   if(view==='home'){
     for(const [k,q] of Object.entries({budget:'.budget-link',daily:'.daily-limit',wish:'.shortcut[data-act=wish]',goals:'.shortcut[data-act=goals]',week:'.week'})){
       if(!enabled(k))screen.querySelector(q)?.remove();
     }
     if(!$('.shortcut'))$('.shortcuts')?.remove();
   }
   if(view==='compose')preview();
   syncAlerts();
   nav();
   if(view!==lastView){screen.classList.remove('enter');void screen.offsetWidth;screen.classList.add('enter');lastView=view}
   window.scrollTo(0,pos);updateTimes();
 }
 function lead(title,extra='',backButton=!major(view)){
   return `<header class="lead"><div class="icon-title">${backButton?round('back','back','返回'):''}<h1 class="${backButton?'title-compact':''}">${e(title)}</h1></div><div class="controls g8">${extra}</div></header>`;
 }
 function monthBtn(label=monthName(),yearOnly=false){
   return press('picker',e(label)+I('down',16),'month-switch',yearOnly?'year':'month','aria-label="选择'+(yearOnly?'年份':'月份')+'"');
 }
 function periodControls(isAnnual=false){
   return `<div class="between mb10">${round('prev','back',isAnnual?'上一年':'上个月')}${monthBtn(isAnnual?month.slice(0,4)+'年':monthName(),isAnnual)}${round('next','right',isAnnual?'下一年':'下个月')}</div>`;
 }
 function heroAmount(value){
   const str=amount(Math.abs(value)),parts=str.split('.');
   return `<div class="hero-amount ${str.length>13?'tiny':str.length>10?'compact':''}">${hidden?'':`<span class="yen">${value<0?'−':''}¥</span>`}<span>${parts[0]}${parts[1]?`<span class="frac">.${parts[1]}</span>`:''}</span></div>`;
 }
 function bill(r,showDate=false){
   const desc=[showDate?fmtDate(H.dateKey(r.time)):'',timeOf(r.time),r.note||(r.subcategory?r.category:'')].filter(Boolean).join('  ·  ');
   return press('detail',`${categoryBadge(r.category,r.type)}<div class="grow">
     <b class="truncate">${e(r.subcategory||r.category)}</b><div class="desc truncate">${e(desc)}</div></div>
     <span class="amt ${r.type==='income'?'income':'expense'}">${e(sign(r))}</span>`,'bill',r.id);
 }
 function weekChart(){
   const base=now(),days=[];
   for(let i=6;i>=0;i--){
     const d=new Date(base.getFullYear(),base.getMonth(),base.getDate()-i,12);
     days.push({key:H.dateKey(d),label:i===0?'今':String(d.getDate()),sum:0});
   }
   for(const r of D().records) if(r.type==='expense'){
     const slot=days.find(x=>x.key===H.dateKey(r.time));if(slot)slot.sum+=H.cents(r.amount);
   }
   const max=Math.max(1,...days.map(d=>d.sum)),total=days.reduce((a,b)=>a+b.sum,0)/100;
   return press('weekly',`<div class="sum"><div class="muted">近 7 天支出</div><b class="expense">${short(total)}</b></div>
   <div class="spark">${days.map(d=>`<span class="${d.label==='今'?'today':''} ${d.sum?'':'zero'}" aria-label="${d.key} ${short(d.sum/100)}"><i style="--bar-height:${hidden?4:Math.max(4,Math.round(d.sum/max*42))}px"></i>${d.label}</span>`).join('')}</div>`,'card week full align-left');
 }
 function homeView(){
   const d=D(),info=H.budgetInfo(d,month),s=info.stats,records=H.filter(d.records,{period:month});
   const wishes=d.wishes.filter(w=>w.status==='pending'),ready=wishes.filter(w=>H.deadline(w)<=Date.now()).length;

   const wishHint=ready?ready+' 件可决定':wishes.length?wishes.length+' 件冷静中':'添加心愿';
   const budgetHint=info.enabled?
     (info.left<0?'超出 ':'剩余 ')+short(Math.abs(info.left)):'设置月预算';
   const cashTile=(type,label,value)=>press('monthType',
     `<span><i>${type==='income'?'↙':'↗'}</i>${label}</span><b>${short(value)}</b>`,
     'cash-tile '+type,type);
   return `<header class="lead"><div class="icon-title">${round('drawer','menu','打开菜单')}<h1 class="title-compact">花不花</h1></div>
     <div class="controls g6">${monthBtn()}</div></header>
    <section class="overview">
     <div class="balance-title">${periodText(month)}结余${round('hide',hidden?'hide':'eye',hidden?'显示金额':'隐藏金额')}</div>
     ${heroAmount(s.balance)}
     <div class="cash-grid">${cashTile('expense','支出',s.expense)}${cashTile('income','收入',s.income)}</div>
     ${press('budget',I('wallet',18)+'<span class="budget-name">'+(info.enabled?'月预算 '+short(d.budget):budgetHint)+'</span>'+
       (info.enabled?track(s.expense,d.budget)+'<span class="budget-left">'+budgetHint+'</span>':'<span class="grow"></span>')+I('right',15),'budget-link')}
     ${info.enabled&&info.available!=null?'<p class="daily-limit">剩余日均 '+short(info.available)+'</p>':''}
    </section>
    <div class="shortcuts">
     ${press('wish',I('hour',20)+'<span><b>购物冷静期</b><small>'+e(wishHint)+'</small></span>','shortcut')}
     ${press('goals',I('goal',20)+'<span><b>存钱计划</b><small>'+(d.savings.length?d.savings.length+' 个目标':'新建目标')+'</small></span>','shortcut')}
    </div>
    ${month===thisMonth()?weekChart():''}
    ${heading(periodText(month)+'账单',textBtn('allMonth','查看全部','',true))}
    ${records.length?`<div class="card list">${records.slice(0,6).map(r=>bill(r,true)).join('')}</div>`:
      blank('book','还没有账单','先记一笔收支，或从旧版备份导入。','add','记一笔')}
    ${!d.records.length?`<div class="center mt6">${textBtn('backup','从旧账本导入','',true)}</div>`:''}`;
 }
 let visibleCount=60,tempFilter=null,monthPickerYear=0;
 function ledgerView(){
   const f=filtering;
   return lead('账单',monthBtn(f.range==='month'?monthName(f.from.slice(0,7)):'选月份')+round('calendar','calendar','日历报告'))+
     `<div class="searchbox">${I('search',21)}<input id="search" type="search" enterkeyhint="search" placeholder="搜索分类、备注或金额" aria-label="搜索账单" value="${e(f.query)}"></div>
       <div class="chip-bar">${chip('quick','全部','all',f.range==='all'&&f.type==='all'&&!f.categories.length)}
       ${chip('quick','本月','month',f.range==='month'&&f.from===thisMonth()+'-01')}
       ${chip('quick','支出','expense',f.type==='expense')}${chip('quick','收入','income',f.type==='income')}
       ${chip('filters','筛选'+(f.categories.length?' · '+f.categories.length:''),'',f.range!=='all'&&f.range!=='month'||f.categories.length,'filter')}</div>
       <div id="results">${ledgerResults()}</div>`;
 }
 function ledgerResults(){
   const f=filtering,rows=H.filter(D().records,f),s=H.totals(rows);
   const label=f.from||f.to?`${f.from||'最早'} 至 ${f.to||'今天'}`:'全部日期';
   const groups=new Map();
   for(const r of rows.slice(0,visibleCount)){
     const k=f.group==='none'?'':f.group==='month'?H.monthKey(r.time):H.dateKey(r.time);
     if(!groups.has(k))groups.set(k,[]);
     groups.get(k).push(r);
   }
   let body=`<div class="between muted mt10 mb10"><span>${e(label)} · ${rows.length} 笔</span>${textBtn('filters',({day:'按日',month:'按月',none:'不分组'})[f.group])}</div>
     <div class="card ledger-summary">${trio([['支出',short(s.expense),'expense'],['收入',short(s.income),'income'],['结余',short(s.balance)]])}</div>`;
   if(!rows.length)return body+blank('search','没有匹配的账单',D().records.length?'可以改一下关键词或筛选范围。':'记一笔收支，账单会显示在这里。',D().records.length?'resetFilter':'add',D().records.length?'清空筛选':'记一笔');
   groups.forEach((items,k)=>{
     const totals=H.totals(items);
     const more=visibleCount<rows.length&&k&&(f.group==='month'?H.monthKey(rows[visibleCount].time):H.dateKey(rows[visibleCount].time))===k;
     body+=k?`<div class="date-line"><b>${k.length===7?monthName(k):fmtDate(k)}</b><span>${more?'本页 · ':''}<span class="income">收 ${short(totals.income)}</span>　<span class="expense">支 ${short(totals.expense)}</span></span></div>`:'';
     body+=`<div class="card list">${items.map(r=>bill(r,f.group!=='day')).join('')}</div>`;
   });
   if(visibleCount<rows.length)body+=press('more','再看 '+Math.min(60,rows.length-visibleCount)+' 笔','secondary full mt14');
   return body;
 }
 function applyRange(f,key,period=month){
   const year=now().getFullYear();
   const p=key==='last'?H.monthShift(thisMonth(),-1):period;
   f.range=key;
   if(key==='all'){f.from=f.to=''}
   else if(key==='month'||key==='last'){f.from=p+'-01';f.to=p+'-'+H.pad(H.monthLength(p))}
   else if(key==='week'){
     const t=now();t.setDate(t.getDate()-6);
     f.from=H.dateKey(t);f.to=today();
   } else if(key!=='custom'){
     f.from=(key==='year'?year:year-1)+'-01-01';
     f.to=(key==='lastYear'?year-1:year)+'-12-31';
   }
 }
 function resultsFor(f){
   filtering=Object.assign(defaultFilter(),f);visibleCount=60;
   if(view==='ledger')draw(0);else open('ledger');
 }
 function filterPanel(keep=false){
   if(!keep)tempFilter=H.clone(filtering);
   const f=tempFilter;
   popup('筛选账单',`<div class="between"><h3>日期</h3>${textBtn('clearTemp','重置')}</div>
    <div class="chips">${[['all','全部'],['month','本月'],['last','上月'],['year','今年'],['lastYear','去年'],['two','近两年']].map(([v,t])=>chip('range',t,v,f.range===v&&(v!=='month'||f.from===thisMonth()+'-01'))).join('')}</div>
    <div class="flex g8">${field('开始日期','from','',f.from,'type="date"')}${field('结束日期','to','',f.to,'type="date"')}</div>
    <h3 class="mt18 mb10">类型</h3>${seg('fType',[['all','全部'],['expense','支出'],['income','收入']],f.type)}
    ${row('filterCats','tag','选择分类',f.categories.length?f.categories.length+' 项':'全部','','blue')}
    <h3 class="mb10">分组</h3>${seg('group',[['none','不分组'],['day','按日'],['month','按月']],f.group)}
    ${press('applyFilter','查看结果','primary full mt18')}`);
 }
 function filterCats(){
   const f=tempFilter,chosen=f.categories.map(x=>JSON.stringify(x));
   const pieces=H.TYPES.filter(t=>f.type==='all'||t===f.type).map(t=>{
     const current=H.clone(D().categories[t]);
     D().records.filter(r=>r.type===t).forEach(r=>{
       if(!Object.prototype.hasOwnProperty.call(current,r.category))Object.defineProperty(current,r.category,{value:[],enumerable:true});
       if(r.subcategory&&!current[r.category].includes(r.subcategory))current[r.category].push(r.subcategory);
     });
     const pick=(label,c,s)=>{const v=JSON.stringify({type:t,category:c,subcategory:s});return chip('pickCategory',label,v,chosen.includes(v))};
     return `<h3 class="mt14 mb10">${t==='expense'?'支出':'收入'}</h3>`+Object.entries(current).map(([cat,subs])=>`<div class="chips mb10">${pick(cat,cat)}${subs.map(s=>pick(s,cat,s)).join('')}</div>`).join('');
   });
   popup('大类与二级分类',`<p class="muted">可多选。选择大类会包含它的所有子分类。</p>${pieces.join('')}${press('filterDone','完成','primary full mt14')}`,()=>filterPanel(true));
 }
 function details(id){
   const r=H.find(D().records,id);
   popup('账单详情',`<div class="flex">${categoryBadge(r.category,r.type)}<h3>${e([r.category,r.subcategory].filter(Boolean).join(' / '))}</h3></div>
     <div class="detail-amt ${r.type==='income'?'income':'expense'}">${sign(r)}</div>
     ${fact('时间',H.localTime(r.time).replace('T',' '))}${fact('备注',r.note||'无') }${r.wishId!=null?fact('来源','冷静清单'):''}
     <div class="actions">${press('copyBill',I('copy',18)+'复制','secondary',id)}${press('editBill',I('edit',18)+'修改','primary',id)}</div>
     ${press('deleteBill',I('delete',18)+'删除这笔账单','text-btn danger full mt10',id)}`);
 }

 function showEntryChoices(){
   const choice=(type,icon,title,hint)=>press('startEntry',
     badge(icon)+`<div class="grow"><b>${title}</b><small>${hint}</small></div>`+I('right',17),
     'choice '+type,type);
   popup('记一笔',
     choice('expense','shopping','记支出','已付款，计入当月支出')+
     choice('income','wallet','记收入','已到账，计入当月收入')+
     choice('wish','hour','先想想','放进冷静清单，购买后再记账'));
 }
 function openTab(target){
   if(target==='ledger'&&view!=='ledger'){
     filtering=defaultFilter();
     applyRange(filtering,'month',month);
     visibleCount=60;
   }
   go(target);
 }
 function selectLedgerMonth(){
   if(view!=='ledger')return;
   applyRange(filtering,'month',month);
   visibleCount=60;
 }
 function compose(id=null,wishId=null,type='expense'){
   const record=id!=null?H.find(D().records,id):null;
   const wish=wishId!=null?H.find(D().wishes,wishId):null;
   const opts=D().categories[type];
   const def=wish&&Object.hasOwnProperty.call(opts,'购物')?'购物':ordered(type)[0]||'其他';
   edit=record?{...record,expr:String(record.amount),date:H.localTime(record.time),purchase:null}:
     {id:null,type,category:def,subcategory:wish?'':(opts[def]||[])[0]||'',note:wish?wish.name:'',date:H.localTime(now()),expr:wish?String(wish.amount):enabled('remember',false)?prefs('last'+type,''):'',purchase:wish?wish.id:null};
   open('compose');
 }
 function keepForm(){
   if(edit&&$('#memo')){edit.note=$('#memo').value;edit.date=$('#time').value;edit.expr=$('#amount').value}
 }
 const keypad=[['1','1'],['2','2'],['3','3'],['del',I('erase',22)],['4','4'],['5','5'],['6','6'],['−',I('minus',21)],['7','7'],['8','8'],['9','9'],['+',I('smallPlus',23)],['again','再记'],['0','0'],['.','.'],['ok','保存']];
 function composeView(){
   const a=edit,isWish=a.purchase!=null||a.wishId!=null;
   const cats=D().categories[a.type], names=ordered(a.type),subs=Object.prototype.hasOwnProperty.call(cats,a.category)?[...cats[a.category]]:[];
   if(a.category&&!names.includes(a.category))names.unshift(a.category);
   if(a.subcategory&&!subs.includes(a.subcategory))subs.unshift(a.subcategory);
   const label=a.id!=null?'修改账单':isWish?'记下这次购买':'记一笔';
   return `<div class="entry-page">
     ${lead(label,a.type==='expense'&&!isWish&&a.id==null?textBtn('deferEntry','先想想'):'')}
     ${isWish?'<div class="tip">这是一笔购买支出。保存后会同步冷静清单。</div>':seg('billType',[['expense','支出'],['income','收入']],a.type)}
     <div class="entry-value ${a.type}"><div class="flex g8"><span>¥</span><input id="amount" aria-label="金额或加减算式" inputmode="none" type="text" autocomplete="off" placeholder="0.00" value="${e(a.expr)}" maxlength="80">${press('clearAmt',I('x',20),'round flat','','aria-label="清空金额"')}</div>
        <p id="preview" class="muted">可直接输入加减算式</p></div>
     <div class="quick-cats">${names.map(name=>press('entryCat',categoryBadge(name,a.type)+'<span>'+e(name)+'</span>','entry-cat',name,'aria-pressed="'+(name===a.category)+'"')).join('')}${press('manageCats',I('grid',19)+'分类管理','entry-cat manage-cats')}</div>
     <div class="card entry-form">
       <div class="flex g8">${select('分类','category',names.map(n=>option(n,n,a.category)).join(''))}
         ${select('二级分类','subcategory',option('','不细分',a.subcategory)+subs.map(n=>option(n,n,a.subcategory)).join(''))}</div>
       ${field('备注','memo','例如，和朋友一起吃饭',a.note,'autocomplete="off"')}
       ${field('时间','time','',a.date,'type="datetime-local"')}
     </div>
     <div class="form-error" id="compose-error" role="alert"></div>
     <div class="keypad">${keypad.map(([v,l])=>{
       if(v==='again'&&(a.id!=null||isWish))return press('cancelEdit','取消','key small');
       return press('key',l,'key '+(v==='ok'?'ok':v==='again'?'small':v==='del'||v==='−'||v==='+'?'operator':''),v,
         v==='del'?'aria-label="退格"':v==='−'?'aria-label="减"':v==='+'?'aria-label="加"':'');
     }).join('')}</div></div>`;
 }
 function entryImpact(amount){
   const date=getValue('#time');
   if(!date||!Number.isFinite(Date.parse(date)))return '请选择时间';
   const period=H.monthKey(new Date(date));
   const records=H.byPeriod(D().records,period).filter(r=>edit.id==null||!H.eq(r.id,edit.id));
   const totals=H.totals(records);
   const delta=H.cents(amount);
   const balance=H.cents(totals.balance)+(edit.type==='income'?delta:-delta);
   const labels=['记后结余 '+short(balance/100)];
   if(edit.type==='expense'){
     const limit=(name,remaining)=>labels.push(name+(remaining<0?'超出 ':'剩余 ')+short(Math.abs(remaining)/100));
     if(D().budget)limit('月预算',H.cents(D().budget)-H.cents(totals.expense)-delta);
     const cap=D().catBudgets[edit.category];
     if(typeof cap==='number'&&cap>0){
       const used=H.totals(records.filter(r=>r.category===edit.category)).expense;
       limit(edit.category,H.cents(cap)-H.cents(used)-delta);
     }
   }
   if(/[+−-]/.test(edit.expr))labels.unshift('= ¥'+num(amount));
   return labels.join(' · ');
 }
 function preview(){
   const s=$('#amount').value;
   edit.expr=s;
   $('#compose-error').textContent='';
   let label='可直接输入加减算式';
   if(s)try{label=entryImpact(H.calc(s))}catch(_){label='请补全金额或算式'}
   $('#preview').textContent=label;
 }
 function key(k){
   if(k==='ok'||k==='again'){submitRecord(k==='again');return}
   const input=$('#amount');let s=input.value;
   if(k==='del')s=s.slice(0,-1);
   else if(k==='clear')s='';
   else if(k==='+'||k==='−'){
     if(!s||s.endsWith('.'))return;
     s=s.replace(/[+\-−]$/,'')+k;
   }else{
     const part=s.split(/[+\-−]/).pop();
     if(k==='.'){if(part.includes('.'))return;s+=part?'.':'0.'}
     else if(!/^\d+$/.test(k)||part.includes('.')&&part.split('.')[1].length>=2)return;
     else s=(part==='0'?s.slice(0,-1):s)+k;
   }
   if(s.length<=80){input.value=s;preview();input.scrollLeft=input.scrollWidth;}
 }
 function submitRecord(again){
   keepForm();
   const a=edit;
   if(!a.category)throw Error('请选择分类');
   if(!a.date||!Number.isFinite(Date.parse(a.date)))throw Error('请选择有效时间');
   const time=a.time&&a.date===H.localTime(a.time)?a.time:new Date(a.date).toISOString();
   const fields={type:a.type,category:a.category,subcategory:a.subcategory,note:a.note.trim(),amount:H.calc(a.expr),time};
   let savedId;
   store.update(d=>{savedId=H.upsertRecord(d,fields,a.id,a.purchase).id});
   if(enabled('remember',false)&&a.id==null)preference('last'+a.type,String(fields.amount));
   month=H.monthKey(fields.time);
   if(filtering.range==='month')applyRange(filtering,'month',month);
   if(again&&a.id==null&&a.purchase==null){
     a.note='';a.expr='';draw(0);toast('已记一笔，继续记账');return;
   }
   const label=a.purchase!=null?'已购买，支出已入账':a.id!=null?'账单已更新':'已记一笔';
   if(a.purchase!=null)wishTab='bought';
   back();
   const savedLedger=D();
   toast(label,'查看',()=>{
     if(D()===savedLedger&&!modal&&view!=='compose')details(savedId);
   });
 }
 function catsView(){
   const entries=Object.entries(D().categories[categoryType]);
   return lead('分类管理',round('newCat','plus','添加大类'))+
      seg('catType',[['expense','支出分类'],['income','收入分类']],categoryType)+
      `<p class="muted mt10 mb10">点二级分类可移除。过去的账单仍会保留原分类。</p>`+
      entries.map(([c,subs])=>`<div class="card cat-card"><div class="between mb10"><div class="flex">${categoryBadge(c,categoryType)}<h3>${e(c)}</h3></div>${textBtn('delCat','移除',c)}</div>
        <div class="chips">${subs.map(s=>press('delSub',e(s)+I('x',13),'chip',JSON.stringify([c,s]))).join('')}${press('newSub',I('smallPlus',16)+'二级分类','chip green',c)}</div></div>`).join('')+
      press('newCat',I('plus',18)+'添加大类','secondary full mt14');
 }
 let parentCat='';
 function addCat(parent){
   parentCat=parent;popup(parent?'添加二级分类':'添加大类',`${field(parent?'所属分类 · '+parent:'分类名称','cat-name','输入名称','','maxlength="30"')}${actions('saveCat')}`);
 }
 function saveCat(){
   const val=H.safeKey(getValue('#cat-name'));
   store.update(d=>{
     const cats=d.categories[categoryType];
     if(parentCat){if(cats[parentCat].includes(val))throw Error('已有相同二级分类');cats[parentCat].push(val);}
     else{if(Object.prototype.hasOwnProperty.call(cats,val))throw Error('已有同名分类');cats[val]=[];}
   });
   if(edit&&edit.type===categoryType){edit.category=parentCat||val;edit.subcategory=parentCat?val:''}
   close();draw();toast('分类已添加');
 }
 function deleteCat(c,sub){
   const t=categoryType,cats=D().categories[t];
   if(!sub&&Object.keys(cats).length<=1)throw Error('至少保留一个大类');
   const hasLimit=!sub&&t==='expense'&&D().catBudgets[c];
   confirmBox('移除「'+(sub||c)+'」？','已有账单中的分类名称会保留。'+(hasLimit?'该分类的月度限额也会移除。':''),'移除',()=>{
     store.update(d=>{
       if(sub)d.categories[t][c]=d.categories[t][c].filter(s=>s!==sub);
       else{delete d.categories[t][c];if(hasLimit)delete d.catBudgets[c]}
     });
     if(edit&&edit.type===t&&edit.id==null&&edit.category===c){
       if(!sub)edit.category=Object.keys(D().categories[t])[0]||'其他';
       if(!sub||edit.subcategory===sub)edit.subcategory='';
     }
     close();draw();toast('分类已移除');
   },true);
 }
 function changeType(type){
   keepForm();if(type===edit.type)return;
   const cats=D().categories[type];edit.type=type;edit.category=ordered(type)[0]||'其他';edit.subcategory=(cats[edit.category]||[])[0]||'';
   draw();
 }
 function coolText(ms){
   const total=Math.max(0,Math.ceil(ms/1000)),days=Math.floor(total/86400),hours=Math.floor(total/3600)%24;
   return (days?days+' 天 ':'')+H.pad(hours)+':'+H.pad(Math.floor(total/60)%60)+':'+H.pad(total%60);
 }
 function duration(ms){
   const hours=ms/3600000;
   return hours%24===0?hours/24+' 天':Number(hours.toFixed(3))+' 小时';
 }
 function consequence(price){
   const d=D(),b=H.budgetInfo(d,thisMonth());
   if(!d.budget)return '设置月预算后，可查看这笔购买会占用几天的额度。';
   const left=(H.cents(b.left)-H.cents(price))/100;
   return `约占 ${hidden?'••':Number((price*b.days/d.budget).toFixed(1))} 天预算，买后${left<0?'超出':'还剩'} ${short(Math.abs(left))}。`;
 }
 function wishView(){
   const d=D(),pending=d.wishes.filter(w=>w.status==='pending');
   const saved=d.wishes.filter(w=>w.status==='resisted').reduce((s,w)=>s+H.cents(w.amount),0)/100;
   const cost=pending.reduce((s,w)=>s+H.cents(w.amount),0)/100;
   const list=d.wishes.filter(w=>w.status===wishTab).slice().sort((a,b)=>wishTab==='pending'?H.deadline(a)-H.deadline(b):Date.parse(b.decidedAt||b.addedAt)-Date.parse(a.decidedAt||a.addedAt));
   const emptyText={pending:['给心愿一点时间','把想买的东西存进来，冷静后再决定。'],resisted:['还没有放下的心愿','决定不花后，这笔钱会计入累计省下。'],bought:['还没有已购心愿','决定花并保存支出后，心愿会出现在这里。']};
   return lead('心愿清单',press('newWish',I('smallPlus',19)+'记心愿','pill'))+
     `<section class="hero wishes"><div class="hero-small">累计省下</div>${heroAmount(saved)}
       <div class="hero-small">${pending.length} 件待决定　·　合计 ${short(cost)}</div><img src="pig.png" class="floating-coin" alt=""></section>
     ${seg('wishTab',[['pending','待决定'],['resisted','不花了'],['bought','已购买']],wishTab)}
     <div class="mt14">${list.length?list.map(wishCard).join(''):blank('hour',...emptyText[wishTab],wishTab==='pending'?'newWish':'','添加心愿')}</div>`;
 }
 function wishCard(w){
   const pending=w.status==='pending',ready=H.deadline(w)<=Date.now(),id=w.id;
   const title=`<div class="between"><div class="grow"><h3>${e(w.name)}</h3><div class="wish-price">${money(w.amount)}</div></div>${round('wishMore','more','管理心愿',id,'flat')}</div>
     ${w.reason?`<p class="muted mt6">${e(w.reason)}</p>`:''}`;
   const end=w.status==='bought'?'已购买':'决定不花';
   return `<article class="card wish-card">${title}${pending?`
     <div class="inset mt14"><div class="between g6"><span class="flex g6 muted">${I('hour',16)}冷静 ${duration(w.coolMs)}</span>
       <b class="green countdown" data-until="${H.deadline(w)}" data-ready="${ready}">${ready?'可以决定了':coolText(H.deadline(w)-Date.now())}</b></div>
       <p class="muted mt10">${e(consequence(w.amount))}</p></div>
       <div class="actions">${press('resist','不花了','secondary',id)}${ready?press('buy','花，去记账','warm-btn',id):press('waiting','继续冷静','secondary',id,'aria-label="继续冷静，长按可提前决定"')}</div>`:
     `<div class="between muted mt10"><span>${end} · ${H.dateKey(w.decidedAt||w.addedAt)}</span>${w.recordId!=null&&D().records.some(r=>H.eq(r.id,w.recordId))?textBtn('detail','相关账单',w.recordId,true):''}</div>`}</article>`;
 }
 function updateTimes(){
   let need=false;
   $$('.countdown').forEach(el=>{
     const left=Number(el.dataset.until)-Date.now();
     if(left<=0&&el.dataset.ready==='false'){need=true;return}
     el.textContent=left<=0?'可以决定了':coolText(left);
   });
   if(need&&!modal)draw();
   if(!dock.hidden&&$('.tab i'))$('.tab i').hidden=!D().wishes.some(w=>w.status==='pending'&&H.deadline(w)<=Date.now());
 }
 function wishEditor(id='',draft=null){
   const w=id!==''?H.find(D().wishes,id):null;
   const hours=w?w.coolMs/3600000:24,choices=[1,12,24,72,168],custom=!choices.includes(hours);
   popup(w?'修改心愿':'记下心愿',`${field('想买什么','wish-name','例如，降噪耳机',w?w.name:draft?draft.name:'')}
      ${cashField('价格（元）','wish-price','0.00',w?w.amount:draft?draft.amount:'')}
      <p id="wish-impact" class="muted mt6">${w?e(consequence(w.amount)):draft&&draft.amount?e(consequence(draft.amount)):''}</p>
      ${field('为什么想买（选填）','wish-reason','会经常用到吗？',w?w.reason:'')}
      ${select('冷静多久','wish-duration',choices.map(h=>option(h,duration(h*3600000),hours)).join('')+option('custom','自定义',custom?'custom':''))}
      <div id="custom-row" ${custom?'':'hidden'}>${cashField('小时数，至少 0.1 小时','wish-hours','例如 6.5',custom?hours:'')}</div>
      ${w?'<p class="muted mt10">修改时长后从原添加时间算起。</p>':''}
      ${actions('saveWish',w?'保存':'开始冷静','close','primary',id)}`);
 }
 function saveWish(id){
   const name=getValue('#wish-name'),amount=H.cash(getValue('#wish-price')),reason=getValue('#wish-reason');
   const h=Number(getValue('#wish-duration')==='custom'?getValue('#wish-hours'):getValue('#wish-duration'));
   if(!name)throw Error('请填写心愿名称');
   if(!(h>=.1&&h<=876000))throw Error('请输入有效的冷静时长，至少 0.1 小时');
   store.update(d=>{
     const item={name,amount,reason,coolMs:Math.round(h*3600000)};
     if(id!==''){
       const old=H.find(d.wishes,id);
       if(old.coolMs!==item.coolMs)delete old.skipped;
       Object.assign(old,item);
     }else d.wishes.push({...item,id:H.newId(),addedAt:iso(),status:'pending'});
   });
   close();
   if(id==='')wishTab='pending';
   if(view!=='wish')go('wish');else draw(0);
   toast(id===''?'心愿已保存，尚未计入支出':'心愿已更新');
 }
 function wishMenu(id){
   const w=H.find(D().wishes,id);
   popup(w.name,`${fact('加入时间',H.localTime(w.addedAt).replace('T',' '))}${fact('金额',money(w.amount))}${w.reason?fact('想买的原因',w.reason):''}
    <div class="card list mt10">${w.status==='pending'?row('editWish','edit','修改心愿','',id):''}
     ${w.status==='pending'&&H.deadline(w)>Date.now()?row('skip','hour','提前结束冷静期','',id,'apricot'):''}
     ${w.status==='resisted'?row('reconsider','undo','重新考虑','',id):''}
     ${row('deleteWish','delete','移除心愿','',id,'pink')}</div>`);
 }
 function skip(id){
   confirmBox('提前做决定？','冷静期将立即结束。你仍可以选择不花，也可以继续考虑。','结束冷静期',()=>{
     store.update(d=>{H.find(d.wishes,id).skipped=true;});close();draw();
   });
 }
 function resist(id){
   const w=H.find(D().wishes,id);
   confirmBox('这次不花了？',`放下「${w.name}」，累计省下将增加 ${short(w.amount)}。这不会增加收入。`,'确认不花',()=>{
     store.update(d=>H.decideNo(d,id));close();wishTab='resisted';draw(0);toast('已计入省下的金额','存入计划',()=>{
       if(!D().savings.length){open('goals');toast('请先新建存钱计划');return}
       popup('选择存钱计划','<p class="muted">确认存入后只更新计划进度，不增加收入。</p>'+D().savings.map(g=>row('allocate','goal',g.name,short(w.amount),g.id)).join(''));
       allocation=w.amount;
     });
   });
 }
 function statsView(){
   const period=annual?month.slice(0,4):month, records=H.byPeriod(D().records,period),s=H.totals(records);
   const days=annual?H.monthLength(period+'-02')===29?366:365:H.monthLength(period);
   const daily=(Math.round(H.cents(s.expense)/days)/100);
   const scope=statType==='income'?'income':'expense';
   const groups=H.byCategory(records,scope),sum=s[scope];
   const bucket=new Map();
   const n=annual?12:days;
   for(let i=1;i<=n;i++)bucket.set(period+'-'+H.pad(i),[]);
   for(const item of records)bucket.get(H.dateKey(item.time).slice(0,annual?7:10)).push(item);
   const cols=Array.from(bucket,([key,rows])=>({key,...H.totals(rows)}));
   const max=Math.max(1,...cols.map(c=>Math.max(statType==='expense'?0:c.income,statType==='income'?0:c.expense)));
   const bar=(v,cl)=>`<i class="${cl} ${v?'':'zero'}" style="height:${hidden?3:Math.max(v?4:2,Math.round(112*v/max))}px"></i>`;
   return lead('统计',round('calendar','calendar','日历报告')+
     press('scope',annual?'按年':'按月','pill'))+periodControls(annual)+
     `<section class="card stat-total">${trio([['总支出',short(s.expense),'expense'],['总收入',short(s.income),'income'],['结余',short(s.balance)]])}
      <div class="line"></div><div class="between muted"><span>${s.count} 笔账单</span><span>日均支出 ${short(daily)}</span></div></section>
      <div class="trend-switch">${seg('statType',[['both','收支'],['expense','支出'],['income','收入']],statType)}</div>
      <div class="card trend"><div class="card-title"><h2>${annual?'每月':'每日'}趋势</h2><div class="flex muted">${statType!=='income'?'<span><i class="dot spend"></i>支出</span>':''}${statType!=='expense'?'<span><i class="dot earn"></i>收入</span>':''}</div></div>
       <div class="chart-area" role="group" aria-label="趋势图，可点击查看账单">${cols.map((c,i)=>
        press('periodDetail',`<span class="bar-pair">${statType!=='income'?bar(c.expense,'spend'):''}${statType!=='expense'?bar(c.income,'earn'):''}</span>
          <span>${annual||i===0||(i+1)%5===0?i+1:''}</span>`,'chart-button',c.key,`aria-label="${c.key}，支出 ${short(c.expense)}，收入 ${short(c.income)}"`)).join('')}</div>
       <p class="muted mt10">${!s.count?'此期间还没有账单':'点按柱形查看对应账单'}</p></div>
      <div class="card"><div class="card-title"><h2>${scope==='expense'?'支出':'收入'}构成</h2><span class="muted">${groups.length} 个分类</span></div>
       ${groups.length?groups.map(g=>{
          const percent=sum?g.amount*100/sum:0;
          const body=categoryBadge(g.category,scope)+`<div class="grow">
            <div class="between"><b class="truncate">${e(g.category)}</b><small>${hidden?'••':percent.toFixed(1)+'%'}</small></div>
            <div class="share"><i style="width:${hidden?0:percent}%"></i></div></div>
            <b class="${scope}">${short(g.amount)}</b>`;
          return press('byCat',body,'item composition '+scope+'-row',g.category);
       }).join(''):'<p class="muted">还没有对应记录。</p>'}</div>
      ${heading(annual?'每月明细':'每日明细')}<div class="card list">${cols.filter(c=>c.count).reverse().map(c=>press('periodDetail',`<span class="grow">${annual?Number(c.key.slice(5))+' 月':dateLabel(c.key)}</span><span class="expense">支 ${short(c.expense)}</span><span class="income">收 ${short(c.income)}</span>${I('right',15)}`,'item',c.key)).join('')||'<p class="muted mt14 mb10">暂无明细</p>'}</div>`;
 }
 function calendarView(){
   const [y,m]=month.split('-').map(Number),start=(new Date(y,m-1,1).getDay()+6)%7;
   const list=H.byPeriod(D().records,month),tot=H.totals(list),n=H.monthLength(month);
   const tiny=v=>hidden?'••':Math.abs(v)>=10000?Number((v/10000).toFixed(1))+'万':Number(v.toFixed(2)).toString();
   let cells='<span></span>'.repeat(start);
   const groups=new Map();
   for(const r of list){const key=H.dateKey(r.time);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
   for(let i=1;i<=n;i++){
     const k=month+'-'+H.pad(i),s=H.totals(groups.get(k)||[]);
     const label=calType==='both'?(s.expense?`<span class="expense">−${tiny(s.expense)}</span>`:'')+(s.income?`<span class="income">+${tiny(s.income)}</span>`:''):
       s.count?`<span class="${calType==='balance'?'':calType}">${tiny(s[calType])}</span>`:'';
     cells+=press('day',`<b>${i}</b>${label}`,'day'+(k===today()?' current':''),k,'aria-label="'+k+'，'+s.count+' 笔"');
   }
   return lead('日历报告',textBtn('today','今天'))+periodControls()+
    `<div class="card">${trio([['支出',short(tot.expense),'expense'],['收入',short(tot.income),'income'],['结余',short(tot.balance)]])}</div>
     <div class="mt14 mb10">${seg('calType',[['both','收支'],['balance','结余'],['expense','支出'],['income','收入']],calType)}</div>
     <div class="card calendar"><div class="calendar-grid">${['一','二','三','四','五','六','日'].map(d=>'<span class="caption">'+d+'</span>').join('')}${cells}</div></div>
     <p class="muted mt14 center">点日期看明细，或补记当天的收支。</p>`;
 }
 function daySheet(k){
   const list=H.filter(D().records,{from:k,to:k}),s=H.totals(list);
   popup(fmtDate(k)+' · '+list.length+' 笔',`${trio([['支出',short(s.expense),'expense'],['收入',short(s.income),'income'],['结余',short(s.balance)]])}
     <div class="mt14">${list.map(r=>bill(r)).join('')}</div>${press('addDay',I('plus',18)+'记在这一天','primary full mt14',k)}`);
 }
 function pickPeriod(yearOnly=false){
   let y=monthPickerYear||Number(month.slice(0,4));monthPickerYear=y;
   const values=Array.from({length:12},(_,i)=>yearOnly?String(y-5+i):y+'-'+H.pad(i+1));
   popup(yearOnly?'选择年份':'选择月份',`<div class="between">${round('pickerShift','back','上一组',yearOnly?-12:-1,'flat')}<h3>${yearOnly?values[0]+' – '+values[11]:y+' 年'}</h3>
     ${round('pickerShift','right','下一组',yearOnly?12:1,'flat')}</div><div class="month-grid">${values.map((v,i)=>press('pickPeriod',yearOnly?v:(i+1)+' 月',month.startsWith(v)?'active':'',v)).join('')}</div>
     ${press('today','回到本月','secondary full mt14')}`);
 }
 function settingsView(){
   const d=D();
   return lead('外观与隐私')+
    `<div class="profile flex g12"><img src="pig.png" class="settings-icon" alt=""><div class="grow"><h2>花不花</h2><p class="muted">本地账本 · ${d.records.length} 笔</p></div><span class="caption">16.0</span></div>
    ${heading('外观与隐私')}<div class="card">
     <h3 class="mb10">主题模式</h3>${seg('theme',[['system','跟随系统'],['light','浅色'],['dark','深色']],theme)}

     <div class="mt10">${switcher('hide','隐藏概览金额',hidden)}${native?.deviceLock?switcher('deviceLock','应用锁 · 系统验证',enabled('lock',false)):''}${switcher('motion','减少动态效果',motion==='reduce')}</div>
    </div><p class="muted mt14">数据保存在本机。换设备前请导出备份并核对文件。</p>`;
 }
 function switcher(a,label,b){
   return press(a,`<span class="grow">${label}</span><span class="switch ${b?'on':''}"><i></i></span>`,'setting','','role="switch" aria-checked="'+b+'"');
 }
 function budgetView(){
   const d=D(),info=H.budgetInfo(d,month),records=H.byPeriod(d.records,month);
   const values=H.byCategory(records,'expense'),spent=new Map(values.map(r=>[r.category,r.amount]));
   const cats=Array.from(new Set([...Object.keys(d.categories.expense),...Object.keys(d.catBudgets),...spent.keys()]));
   const total=Object.values(d.catBudgets).reduce((s,x)=>s+H.cents(x),0)/100;
   const over=cats.filter(c=>d.catBudgets[c]>0&&spent.get(c)>d.catBudgets[c]).length;
   return lead('预算管理')+periodControls()+
     `<div class="card"><div class="between"><h2>每月预算</h2>${textBtn('editBudget',d.budget?'调整':'设置')}</div>
      <div class="detail-amt">${info.enabled?money(d.budget):'未设置'}</div>${track(info.stats.expense,d.budget)}
      <div class="between muted mt10"><span>已花 ${short(info.stats.expense)}</span><b class="${info.left<0&&info.enabled?'danger':'green'}">${info.enabled?(info.left<0?'超出 ':'剩余 ')+short(Math.abs(info.left)):'未限额'}</b></div>
      ${info.enabled?`<div class="line"></div>${fact('预算日均',short(info.allowance))}${fact('剩余日均',info.available==null?'本月已结束':short(info.available))}`:''}
      <p class="muted mt6">各月沿用同一套预算。剩余日均按含今天的剩余天数计算。</p></div>
      ${heading('分类预算',textBtn('manageCats','管理分类','',true))}
      <div class="between muted mb10"><span>已分配 ${short(total)}</span><span>${over} 项超支</span></div>
      ${total>d.budget&&d.budget?'<p class="tip warm mb10">已分配额度超出月预算，请核对分类限额。</p>':''}
      <div class="card list">${cats.map(c=>{
        const lim=Object.prototype.hasOwnProperty.call(d.catBudgets,c)?d.catBudgets[c]:0,used=spent.get(c)||0;
        return press('editBudget',`${categoryBadge(c,'expense')}<div class="grow">
          <div class="between"><b>${e(c)}</b><span class="muted ${lim&&used>lim?'danger':lim&&used>=.8*lim?'orange':''}">${short(used)} / ${lim?short(lim):'不限'}</span></div>
          ${lim?`<div class="mt6">${track(used,lim)}</div>`:''}</div>${I('right',15)}`,'item',c);
      }).join('')}</div>`;
 }
 function editBudget(c){
   const value=c?D().catBudgets[c]:D().budget;
   popup(c?c+' · 分类预算':'每月预算',`<p class="muted">${c?'设置此分类每月最多想花的金额。':'设置每月计划支出的总额。'}填 0 则不限额。</p>
    ${cashField('每月限额（元）','limit','0.00',value||'')}${actions('saveBudget','保存','close','primary',c)}`);
 }
 function saveBudget(c){
   const value=H.cash(getValue('#limit'),true);
   store.update(d=>{
     if(c){H.safeKey(c);if(value)d.catBudgets[c]=value;else delete d.catBudgets[c]}
     else d.budget=value;
   });close();draw();toast('预算已更新');
 }
 function goalsView(){
   const list=D().savings,total=list.reduce((s,x)=>s+H.cents(x.saved),0)/100;
   return lead('存钱计划',round('newGoal','plus','新建目标'))+
     `<section class="hero"><p class="hero-small">已存下</p>${heroAmount(total)}
      <div class="hero-small">达成 ${list.filter(o=>o.saved>=o.target).length} / ${list.length} 个目标</div></section>
      ${list.length?list.map(x=>{
        const remain=(H.cents(x.target)-H.cents(x.saved))/100;
        return `<div class="card"><div class="between"><div class="flex">${badge('goal','apricot')}<h3>${e(x.name)}</h3></div>${round('moreGoal','more','管理目标',x.id,'flat')}</div>
         <div class="between mt14 mb10"><b>${short(x.saved)} / ${short(x.target)}</b><span class="green">${hidden?'••':Math.floor(pct(x.saved,x.target))+'%'}</span></div>
         ${track(Math.min(x.saved,x.target),x.target)}
         <div class="between mt10"><span class="muted">${remain>0?'还差 '+short(remain):'已达成目标'}</span>${textBtn('deposit','存一笔',x.id,true)}</div></div>`;
      }).join(''):blank('save','想为自己存点什么？','给目标设个金额，每次存钱都能看到进度。','newGoal','新建目标')}
      <p class="muted mt14">存入金额只更新目标进度，不会重复计入账单支出。</p>`;
 }
 function goalEdit(id=''){
   const s=id?H.find(D().savings,id):null;
   popup(s?'修改目标':'新建存钱目标',`${field('目标名称','goal-name','例如，旅行基金',s?s.name:'')}
     ${cashField('目标金额（元）','goal-target','0.00',s?s.target:'')}${cashField('已经存了（元）','goal-saved','0.00',s?s.saved:'')}
     ${actions('saveGoal','保存','close','primary',id)}`);
 }
 function saveGoal(id){
   const name=getValue('#goal-name'),target=H.cash(getValue('#goal-target')),saved=H.cash(getValue('#goal-saved')||0,true);
   if(!name)throw Error('请填写目标名称');
   store.update(d=>{
     if(id)Object.assign(H.find(d.savings,id),{name,target,saved});
     else d.savings.push({name,target,saved,id:H.newId(),createdAt:iso()});
   });
   close();draw();toast('存钱目标已保存');
 }
 function backupView(){
   const d=D();
   return lead('备份与迁移')+
    `<div class="card"><div class="flex">${badge('lock')}<h2>本机账本</h2></div>
      <div class="mt18">${trio([['账单',d.records.length+' 笔'],['心愿',d.wishes.length+' 件'],['存钱计划',d.savings.length+' 个']])}</div>
      <div class="line"></div><p class="muted">备份包含账单、预算、分类、心愿和存钱计划。JSON 文件是明文，请妥善保管。</p>
      ${press('export',I('export',19)+'导出备份','primary full mt14')}</div>
      ${heading('导入旧账本')}
      <div class="card"><p class="muted">支持花不花 12.5 导出的 JSON 文件。选择文件后先预览，再决定合并或替换。</p>
      ${press('import',I('download',19)+'选择备份文件','secondary full mt14')}
      <p class="muted mt14">请保留旧版。若旧版显示导出成功但找不到文件，请先核对下载目录，勿卸载或清空数据。</p>
      ${store.canRestore?`<div class="line"></div>${row('restore','undo','恢复上次导入前的账本')}`:''}</div>
      <div class="mt14" id="file-status" role="status"></div>`;
 }
 function fileStatus(text,warning=false){
   const node=$('#file-status');if(node){node.className='tip mt14'+(warning?' warm':'');node.textContent=text}else toast(text);
 }
 function exportFile(){
   const text=H.toBackup(D()),filename='花不花备份_'+today()+'.json';
   if(native&&native.createBackup){native.createBackup(filename,text);return}
   const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),15000);fileStatus('已请求下载，请确认文件存在后再离开。');
 }
 function importFile(){
   if(native&&native.chooseBackup)native.chooseBackup();
   else $('#backup-input').click();
 }
 function previewBackup(text){
   pendingImport=null;
   try{
     const source=H.fromBackup(text),merged=H.merge(D(),source),s=H.totals(source.records);
     pendingImport={source,merged};
     const fresh=!D().records.length&&!D().wishes.length&&!D().savings.length&&!D().budget&&!Object.keys(D().catBudgets).length;
     popup('核对备份',`<div class="inset">${trio([['账单',s.count+' 笔'],['心愿',source.wishes.length+' 件'],['目标',source.savings.length+' 个']])}</div>
       ${fact('总收入',money(s.income))}${fact('总支出',money(s.expense))}${fact('月预算',money(source.budget))}
       <div class="line"></div><p class="muted">合并将新增 ${merged.summary.added} 条记录，跳过 ${merged.summary.same} 条重复项。${merged.summary.conflicts?'有 '+merged.summary.conflicts+' 处冲突，将保留当前内容。':''}</p>
       ${press('merge','合并到账本','primary full mt14')}
       ${press('replace',fresh?'完整恢复这份备份':'替换当前账本','secondary full mt10')}
       <p class="muted mt10">导入前自动保留一份当前账本，可在这里恢复。</p>`,()=>{pendingImport=null});
   }catch(err){fileStatus(err.message,true)}
 }
 function finishImport(merged){
   if(!pendingImport)throw Error('请重新选择备份文件');
   store.replace(merged?pendingImport.merged.ledger:pendingImport.source);
   pendingImport=null;close();filtering=defaultFilter();month=thisMonth();draw(0);
   fileStatus('导入完成，当前账本共有 '+D().records.length+' 笔。');
 }
 window.hbhFileResult=function(type,value){
   if(type==='import')previewBackup(value);
   else fileStatus(type==='export'?'备份已写入所选位置。':type==='cancel'?'已取消，账本未更改。':value||'文件操作未完成，请重试。',type==='error');
 };
 
 function saveFilterDates(){
   const from=getValue('#from'),to=getValue('#to');
   if(from!==tempFilter.from||to!==tempFilter.to)Object.assign(tempFilter,{from,to,range:'custom'});
 }
 function selectPeriod(value){
   month=value.length===4?value+month.slice(4):value;
   selectLedgerMonth();
   close();draw(0);
 }
 function periodFilter(key){
   const type=statType==='both'?'all':statType;
   if(key.length===10)return {range:'custom',from:key,to:key,type};
   if(key.length===7)return {range:'custom',from:key+'-01',to:key+'-'+H.pad(H.monthLength(key)),type};
   return {range:'custom',from:key+'-01-01',to:key+'-12-31',type};
 }
 function copyRecord(id){
   compose(id);
   Object.assign(edit,{id:null,wishId:null,time:null,date:H.localTime(now())});
   draw(0);preview();
 }
 function manageGoal(id){
   const goal=H.find(D().savings,id);
   popup(goal.name,row('editGoal','edit','修改目标','',id)+row('removeGoal','delete','删除目标','',id));
 }
 function removeGoal(id){
   confirmBox('删除存钱目标？','此目标及其存钱进度将被移除。','删除',()=>{
     store.update(d=>{d.savings=d.savings.filter(goal=>!H.eq(goal.id,id))});
     close();draw();toast('目标已删除');
   },true);
 }
 function depositGoal(id,value=''){
   popup('存一笔',cashField('存入金额（元）','deposit-value','0.00',value)+actions('saveDeposit','存入','close','primary',id));
 }
 function confirmImport(merge){
   const title=merge?'合并到账本？':'恢复这份备份？';
   const body=merge?'会按记录 ID 跳过已有记录。':'当前账本将由所选备份替换。';
   confirmBox(title,body,merge?'确认合并':'确认恢复',()=>finishImport(merge),!merge,
     ()=>{pendingImport=null});
 }
 let yearPicker=false;

 let allocation=0,drag=null,lastSchedule='';
 const enabled=(k,def=true)=>prefs('v16.'+k,def?'1':'0')==='1';
 const flip=(k,def)=>preference('v16.'+k,enabled(k,def)?'0':'1');
 const blocks={budget:'月预算',daily:'剩余日均',week:'近七天支出',wish:'购物冷静期',goals:'存钱计划'};
 function ordered(type){
   const pin=prefs('pin.'+type,'');
   return Object.keys(D().categories[type]).sort((a,b)=>Number(b===pin)-Number(a===pin));
 }
 function drawer(){
   popup('花不花',`
    ${switcher('drawerHide','显示金额',!hidden)}
    ${heading('账本管理')}
    ${row('budget','wallet','预算管理')}
    ${row('goals','goal','存钱计划')}
    ${row('manageCats','grid','分类管理')}
    ${row('calendar','calendar','日历报告')}
    ${heading('偏好与数据')}
    ${row('preferences','edit','记账与首页')}
    ${row('settings','system','外观与隐私',({system:'跟随系统',light:'浅色',dark:'深色'})[theme])}
    ${row('alerts','clock','提醒设置')}
    ${row('backup','download','备份与恢复')}
    <p class="muted mt14">花不花 16.0 · 本地账本</p>`);
   $('.shade').classList.add('side');
   $('#sheetTitle').insertAdjacentHTML('afterbegin','<img src="pig.png" class="brand" alt="">');
 }
 document.addEventListener('touchstart',ev=>{
   drag=null;
   if(ev.touches.length!==1||view!=='home')return;
   const t=ev.touches[0];
   if((!modal&&t.clientX<=42)||$('.side'))drag=[t.clientX,t.clientY,!!modal];
 },{passive:true});
 document.addEventListener('touchcancel',()=>drag=null);
 document.addEventListener('touchend',ev=>{
   if(!drag)return;
   const [x,y,out]=drag,t=ev.changedTouches[0];drag=null;
   const dx=t.clientX-x;
   if(Math.abs(dx)<52||Math.abs(dx)<1.8*Math.abs(t.clientY-y))return;
   if(out&&dx<0&&$('.side'))close();
   else if(!out&&dx>0&&!modal)drawer();
 },{passive:true});
 function preferencesView(){
   return lead('记账与首页')+heading('点击加号时')+`<div class="card">
    ${seg('defaultAdd',[['ask','先选择'],['expense','记支出'],['income','记收入']],prefs('defaultAdd','ask'))}
    <p class="muted mt14">长按加号始终可选择三种操作。</p>
    ${switcher('remember','记住上次金额',enabled('remember',false))}
    ${['expense','income'].map(t=>select((t==='expense'?'支出':'收入')+'置顶分类','pin-'+t,option('','不置顶',prefs('pin.'+t,''))+Object.keys(D().categories[t]).map(n=>option(n,n,prefs('pin.'+t,''))).join(''))).join('')}
   </div>`+heading('首页显示')+'<div class="card">'+Object.entries(blocks).map(([k,v])=>switcher('block'+k,v,enabled(k))).join('')+'</div>';
 }
 const alerts={dailyNotice:'每日记账提醒',wishNotice:'冷静期到期',limitNotice:'月预算达到 80%'};
 let requestedNotice='';
 window.hbhPermission=()=>{
   if(requestedNotice&&native.notificationsAllowed())preference('v16.'+requestedNotice,'1');
   else toast('通知未获允许，可在系统设置中开启');
   requestedNotice='';if(view==='alerts')draw();else syncAlerts();
 };
 function alertsView(){
   return lead('提醒设置')+heading('本机通知')+'<div class="card">'+Object.entries(alerts).map(([k,v])=>switcher(k,v,enabled(k,false))+(k==='dailyNotice'&&enabled(k,false)?field('提醒时间','remind-time','',prefs('notifyTime','21:00'),'type="time"'):'')).join('')+'</div><p class="muted mt14">通知不含金额。系统省电策略可能延迟提醒。'+(native?.notificationsAllowed&&!native.notificationsAllowed()?'请允许系统通知。':'')+'</p>';
 }
 function syncAlerts(){
   if(!native?.schedule)return;
   const info=H.budgetInfo(D(),thisMonth());
   const config=JSON.stringify({daily:enabled('dailyNotice',false)?prefs('notifyTime','21:00'):'',
    due:enabled('wishNotice',false)?D().wishes.filter(w=>w.status==='pending').map(H.deadline).filter(t=>t>Date.now()).sort((a,b)=>a-b):[],
    limit:enabled('limitNotice',false)&&D().budget>0&&info.stats.expense>=D().budget*.8?thisMonth():''});
   if(config!==lastSchedule){native.schedule(config);lastSchedule=config}
 }
 let addTimer,suppressAdd=false;
 dock.addEventListener('pointerdown',ev=>{
   if(!ev.target.closest('.add'))return;
   suppressAdd=false;
   addTimer=setTimeout(()=>{suppressAdd=true;showEntryChoices()},500);
 });
 for(const name of ['pointerup','pointercancel','scroll'])document.addEventListener(name,()=>clearTimeout(addTimer),true);
 dock.addEventListener('contextmenu',ev=>ev.preventDefault());
 const handlers={
   drawer,drawerHide:()=>{handlers.hide();const b=document.querySelector('[data-act=drawerHide]');b.setAttribute('aria-checked',String(!hidden));b.querySelector('.switch').classList.toggle('on',!hidden)},
   preferences:()=>open('preferences'),alerts:()=>open('alerts'),
   allocate:id=>depositGoal(id,allocation),
   deviceLock:()=>{if(!native.deviceLock(!enabled('lock',false)))return toast('请先设置系统锁屏密码');draw()},
   defaultAdd:v=>{preference('defaultAdd',v);draw()},
   remember:()=>{flip('remember',false);preference('lastexpense','');preference('lastincome','');draw()},
   ...Object.fromEntries(Object.keys(blocks).map(k=>['block'+k,()=>{flip(k,true);draw()}])),
   ...Object.fromEntries(Object.keys(alerts).map(k=>[k,()=>{
     if(!enabled(k,false)&&!native?.notificationsAllowed()){requestedNotice=k;native?.askNotifications();toast('请允许系统通知');return}
     flip(k,false);draw()
   }])),

   add:()=>{if(suppressAdd){suppressAdd=false;return}const t=prefs('defaultAdd','ask');if(t==='ask')showEntryChoices();else compose(null,null,t)}, tab:openTab,
   startEntry:type=>{
     if(type==='wish'){wishEditor();return}
     compose(null,null,type);
   },
   deferEntry:()=>{
     keepForm();
     const amount=edit.expr?H.calc(edit.expr):'';
     wishEditor('',{name:edit.note,amount});
   }, back:()=>back(), cancelEdit:()=>back(), close:()=>close(true),
   confirm:()=>onConfirm(), toastAction:()=>{const callback=toastCallback;$('#toast').hidden=true;if(callback)callback()},
   home:()=>go('home'), wish:()=>{wishTab='pending';go('wish')}, settings:()=>open('settings'), budget:()=>open('budget'),
   goals:()=>open('goals'), backup:()=>open('backup'), calendar:()=>open('calendar'),
   picker:v=>{monthPickerYear=0;yearPicker=v==='year';pickPeriod(yearPicker)},
   pickerShift:v=>{monthPickerYear+=Number(v);pickPeriod(yearPicker)},
   pickPeriod:selectPeriod, today:()=>selectPeriod(thisMonth()),
   prev:()=>{month=H.monthShift(month,view==='stats'&&annual?-12:-1);draw(0)},
   next:()=>{month=H.monthShift(month,view==='stats'&&annual?12:1);draw(0)},
   hide:()=>{hidden=!hidden;preference('hidden',hidden?'1':'0');draw()},
   theme:v=>{theme=v;preference('theme',v);useTheme();draw()},
   motion:()=>{motion=motion==='reduce'?'system':'reduce';preference('motion',motion);useTheme();draw()},
   weekly:()=>{const f={type:'expense'};applyRange(f,'week');resultsFor(f)},
   monthType:type=>{const f={type};applyRange(f,'month');resultsFor(f)},
   allMonth:()=>{const f={};applyRange(f,'month');resultsFor(f)},
   quick:v=>{
     if(v==='all'){resultsFor({});return}
     const f=H.clone(filtering);
     if(v==='month'){month=thisMonth();applyRange(f,'month',month)}
     else{f.type=f.type===v?'all':v;f.categories=[]}
     resultsFor(f);
   },
   resetFilter:()=>resultsFor({}), more:()=>{visibleCount+=60;draw()},
   filters:()=>filterPanel(), clearTemp:()=>{tempFilter=defaultFilter();filterPanel(true)},
   range:v=>{applyRange(tempFilter,v,thisMonth());filterPanel(true)},
   fType:v=>{saveFilterDates();tempFilter.type=v;tempFilter.categories=[];filterPanel(true)},
   group:v=>{saveFilterDates();tempFilter.group=v;filterPanel(true)},
   filterCats:()=>{saveFilterDates();filterCats()},
   pickCategory:v=>{
     const value=JSON.parse(v),idx=tempFilter.categories.findIndex(item=>JSON.stringify(item)===v);
     if(idx>=0)tempFilter.categories.splice(idx,1);else tempFilter.categories.push(value);
     filterCats();
   },
   filterDone:()=>filterPanel(true),
   applyFilter:()=>{
     saveFilterDates();
     if(tempFilter.from&&tempFilter.to&&tempFilter.from>tempFilter.to)throw Error('开始日期不能晚于结束日期');
     if(tempFilter.range==='month')month=tempFilter.from.slice(0,7);
     close();resultsFor(tempFilter);
   },
   detail:details, copyBill:copyRecord, editBill:v=>compose(v),
   deleteBill:v=>confirmBox('删除这笔账单？','删除后不会出现在账单和统计中。','删除',()=>{
     store.update(d=>H.removeRecord(d,v));close();draw();toast('账单已删除');
   },true),
   entryCat:name=>{
     const offset=$('.quick-cats').scrollLeft;
     keepForm();
     edit.category=name;
     edit.subcategory=(D().categories[edit.type][name]||[])[0]||'';
     draw();
     $('.quick-cats').scrollLeft=offset;
   },
   key, clearAmt:()=>key('clear'), billType:changeType,
   manageCats:()=>{if(view==='compose')keepForm();categoryType=edit?edit.type:'expense';open('cats')},
   catType:v=>{categoryType=v;draw(0)}, newCat:()=>addCat(''), newSub:addCat, saveCat,
   delCat:v=>deleteCat(v), delSub:v=>deleteCat(...JSON.parse(v)),
   newWish:()=>wishEditor(), editWish:wishEditor, saveWish, wishMore:wishMenu, skip, resist,
   wishTab:v=>{wishTab=v;draw(0)}, buy:v=>compose(null,v),
   waiting:()=>toast('冷静期未结束，可长按提前决定'),
   reconsider:v=>{
     store.update(d=>{
       const w=H.find(d.wishes,v);
       w.status='pending';w.addedAt=iso();delete w.decidedAt;delete w.skipped;
     });
     close();wishTab='pending';draw(0);
   },
   deleteWish:v=>confirmBox('移除心愿？','关联的账单会保留。','移除',()=>{
     store.update(d=>H.removeWish(d,v));close();draw();toast('心愿已移除');
   },true),
   scope:()=>{annual=!annual;draw(0)}, statType:v=>{statType=v;draw()}, calType:v=>{calType=v;draw()},
   day:daySheet, addDay:v=>{compose();edit.date=v+'T'+edit.date.slice(11);draw(0)},
   periodDetail:v=>resultsFor(periodFilter(v)),
   byCat:v=>{
     const f=periodFilter(annual?month.slice(0,4):month),type=statType==='income'?'income':'expense';
     resultsFor({...f,type,categories:[{type,category:v}]});
   },
   editBudget, saveBudget, newGoal:()=>goalEdit(), editGoal:goalEdit, moreGoal:manageGoal, saveGoal, removeGoal,
   deposit:depositGoal, saveDeposit:v=>{
     const value=H.cash(getValue('#deposit-value'));
     store.update(d=>H.deposit(d,v,value));close();draw();toast('已存入');
   },
   export:exportFile, import:importFile, merge:()=>confirmImport(true), replace:()=>confirmImport(false),
   restore:()=>confirmBox('恢复上次导入前的账本？','当前和备份账本将交换，可再次恢复。','恢复',()=>{
     store.restore();close();filtering=defaultFilter();month=thisMonth();draw(0);toast('已恢复之前的账本');
   },true)
 };
 
 let waitingTimer,ignoreWaitingClick=false;
 document.addEventListener('pointerdown',event=>{
   const button=event.target.closest('[data-act="waiting"]');
   if(!button)return;
   ignoreWaitingClick=false;
   waitingTimer=setTimeout(()=>{ignoreWaitingClick=true;skip(button.dataset.val)},550);
 });
 for(const name of ['pointerup','pointercancel','pointerout','scroll']){
   document.addEventListener(name,()=>clearTimeout(waitingTimer),true);
 }
 document.addEventListener('contextmenu',event=>{
   if(event.target.closest('[data-act="waiting"]'))event.preventDefault();
 });
 document.addEventListener('click',event=>{
   if(event.target.classList.contains('shade')){close(true);return}
   const button=event.target.closest('[data-act]');
   if(!button)return;
   const action=button.dataset.act;
   if(action==='waiting'&&ignoreWaitingClick){ignoreWaitingClick=false;return}
   const handler=handlers[action];
   if(handler)try{handler(button.dataset.val)}catch(error){report(error)}
 });
 document.addEventListener('input',event=>{
   const {id,value}=event.target;
   if(id==='amount')preview();
   if(id==='search'){
     filtering.query=value;visibleCount=60;$('#results').innerHTML=ledgerResults();
   }
   if(id==='wish-price'){
     try{$('#wish-impact').textContent=consequence(H.cash(value))}catch(_){$('#wish-impact').textContent=''}
   }
 });
 document.addEventListener('change',async event=>{
   const {id,value}=event.target;
   if(id.startsWith('pin-'))preference('pin.'+id.slice(4),value);
   if(id==='remind-time'){preference('notifyTime',value||'21:00');draw()}
   if(id==='category'){
     keepForm();
     edit.category=value;edit.subcategory=(D().categories[edit.type][value]||[])[0]||'';
     draw();
   }
   if(id==='time')preview();
   if(id==='subcategory')edit.subcategory=value;
   if(id==='wish-duration')$('#custom-row').hidden=value!=='custom';
   if(id==='backup-input'){
     const file=event.target.files[0];
     event.target.value='';
     if(file)try{previewBackup(await file.text())}catch(error){fileStatus(error.message,true)}
   }
 });
 document.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();back()}
 });
 window.hbhSystemTheme=useTheme;
 if(mode.addEventListener)mode.addEventListener('change',useTheme);
 else mode.addListener(useTheme);
 try{
   store=H.openStore(storage);
   useTheme();
   draw(0);
   setInterval(updateTimes,1000);
 }catch(error){
   screen.innerHTML='<div class="card"><h1>无法打开账本</h1><p class="muted">'+e(error.message)+'</p></div>';
   dock.hidden=true;
 }
})();


