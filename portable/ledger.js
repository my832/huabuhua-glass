/* 花不花 | Standalone domain module. Input and output amounts use yuan.
 * All calculations, including the keypad, use integer fen. No DOM dependencies. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HuaLedger = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const DAY = 86400000;
  const KEY = 'hbh.ledger.v13';
  const PREVIOUS = 'hbh.previous.v13';
  const LEGACY = ['records','budget','categories','catVer','wishes','catBudgets','savings'];
  const TYPES = ['expense','income'];
  const DEFAULTS = {
    expense: {
      餐饮: ['早餐','午餐','晚餐','外卖','零食','水果','聚餐'],
      交通: ['公交','地铁','打车','共享单车','火车','加油'],
      购物: ['日用品','衣服','鞋包','数码','化妆品'],
      学习: ['书籍','网课','文具','打印','考试报名','培训'],
      居住: ['房租','水电','燃气','网费','宿舍'],
      医疗: ['药品','看病','体检','牙科'],
      娱乐: ['电影','游戏','会员','运动','旅游'],
      社交: ['请客','礼物','份子钱'],
      通讯: ['话费','流量'],
      其他: ['其他']
    },
    income: {
      生活费: ['月度','临时','家里补贴'],
      兼职: ['校内','校外','家教','实习'],
      奖学金: ['国家级','校级','比赛奖金'],
      助学金: ['助学金','勤工俭学'],
      红包: ['节日','生日','压岁钱'],
      二手: ['卖闲置','转卖'],
      理财: ['利息','基金'],
      其他: ['其他']
    }
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const clone = o => JSON.parse(JSON.stringify(o));
  const object = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const pad = n => String(n).padStart(2, '0');
  const fail = s => { throw new Error(s); };
  function guard(ok, text) { if (!ok) fail(text); }
  function parse(s, label) {
    try { return JSON.parse(s); }
    catch (_) { fail(label + '格式损坏，未更改账本'); }
  }
  function name(s, label, empty) {
    if (s == null && empty) return '';
    guard(typeof s === 'string' && (empty || s.trim()) && s.length <= 200000, label + '无效');
    return s;
  }
  function safeKey(s) {
    name(s, '分类名');
    guard(!['__proto__','constructor','prototype'].includes(s), '请使用其他分类名');
    return s;
  }
  function cents(x) {
    guard(typeof x === 'string' || typeof x === 'number','金额格式不正确');
    const s = String(x).trim();
    const m = /^([+-]?)(\d{1,13})(?:\.(\d{1,2}))?$/.exec(s);
    guard(m, '请填写金额，最多两位小数');
    const n = Number(m[2]) * 100 + Number(((m[3] || '') + '00').slice(0, 2));
    guard(Number.isSafeInteger(n), '金额过大');
    return m[1] === '-' ? -n : n;
  }
  function cash(x, canZero) {
    const n = cents(x);
    guard(canZero ? n >= 0 : n > 0, canZero ? '金额不能为负数' : '金额需大于 0');
    return n / 100;
  }
  function calc(input) {
    const s = String(input || '').trim().replace(/−/g, '-');
    guard(s.length > 0 && s.length < 150 && /^[+-]?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})(?:[+-](?:\d+(?:\.\d{1,2})?|\.\d{1,2}))*$/.test(s), '请检查金额或算式');
    const v = s.match(/[+-]?[\d.]+/g).reduce((a, n) => {
      const c = a + cents(n.replace(/^([+-]?)\./, '$10.'));
      guard(Number.isSafeInteger(c), '金额过大');
      return c;
    }, 0);
    return cash(v / 100);
  }
  function dateString(v, label) {
    guard(typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) && Number.isFinite(Date.parse(v)),label + '时间无效');
    const y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
    guard(y >= 1000 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate(), label + '日期无效');
    return v;
  }
  function dateKey(v) {
    const d = new Date(v);
    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  }
  const monthKey = v => dateKey(v).slice(0,7);
  function localTime(v) {
    const d = new Date(v);
    return dateKey(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function monthShift(period, delta) {
    const [y, m] = period.split('-').map(Number);
    return monthKey(new Date(y, m-1+delta, 1, 12));
  }
  function monthLength(period) {
    const [y, m] = period.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }
  function newId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,11);
  }
  function validId(id) {
    return (typeof id === 'string' && id.length > 0 && id.length <= 150) ||
           (typeof id === 'number' && Number.isFinite(id));
  }
  function list(raw, label, normalize) {
    guard(Array.isArray(raw), label+'列表无效');
    const seen = new Set();
    return raw.map((o, i) => {
      guard(object(o), label+'第 '+(i+1)+' 项无效');
      const id = o.id == null || o.id === '' ? newId() : o.id;
      guard(validId(id) && !seen.has(String(id)), label+'编号无效或重复');
      seen.add(String(id));
      return normalize(o, id);
    });
  }
  function record(o,id) {
    const type = o.type == null ? 'expense' : o.type;
    guard(TYPES.includes(type),'收支类型无效');
    const result = { id, type, amount: cash(o.amount), category: name(o.category,'账单分类'),
      subcategory: name(o.subcategory,'二级分类',true), note: name(o.note,'备注',true),
      time:dateString(o.time,'账单') };
    if (o.wishId != null) {
      guard(validId(o.wishId), '关联心愿无效');
      result.wishId = o.wishId;
    }
    return result;
  }
  function wish(o,id) {
    const coolMs = o.coolMs == null ? DAY : o.coolMs;
    guard(Number.isFinite(coolMs) && coolMs > 0 && coolMs <= 3155760000000, '冷静时长无效');
    const status = o.status || 'pending';
    guard(['pending','resisted','bought'].includes(status), '心愿状态无效');
    const w = { id, name:name(o.name,'心愿名'), amount:cash(o.amount), addedAt:dateString(o.addedAt,'心愿'),
      reason:name(o.reason,'原因',true), status, coolMs };
    if (o.decidedAt != null) w.decidedAt=dateString(o.decidedAt,'决定');
    if (o.recordId != null) { guard(validId(o.recordId),'关联账单无效'); w.recordId=o.recordId; }
    if (o.skipped === true) w.skipped = true;
    return w;
  }
  function goal(o,id) {
    return {id,name:name(o.name,'目标名称'),target:cash(o.target),saved:cash(o.saved == null ? 0 : o.saved,true),
      createdAt:dateString(o.createdAt || new Date().toISOString(),'存钱计划')};
  }
  function categories(raw,ver) {
    if (raw == null) return clone(DEFAULTS);
    guard(object(raw), '分类无效');
    const modern = object(raw.expense) || object(raw.income);
    const src = modern ? raw : {expense:raw, income:DEFAULTS.income};
    const result = {expense:{},income:{}};
    for (const t of TYPES) {
      guard(object(src[t]),'分类结构不完整');
      for (const [k, values] of Object.entries(src[t])) {
        safeKey(k);
        guard(Array.isArray(values),'二级分类列表无效');
        result[t][k]=Array.from(new Set(values.map(x=>name(x,'二级分类'))));
      }
      // Earlier ledgers stored a flat list of expenses. Retain custom names and add missing defaults.
      if (!modern || ver < 3) {
        for (const [k, items] of Object.entries(DEFAULTS[t])) {
          const prior=own(result[t],k) ? result[t][k] : [];
          result[t][k]=Array.from(new Set([...prior,...items]));
        }
      }
    }
    return result;
  }
  function empty() {
    return {schema:13, records:[], budget:0, categories:clone(DEFAULTS), catVer:3, wishes:[], catBudgets:{}, savings:[]};
  }
  function normalize(o) {
    guard(object(o) && (o.schema == null || o.schema === 13), '不支持此账本版本');
    const result=empty();
    for (const k of LEGACY) guard(own(o,k), '账本缺少数据项 '+k);
    const ver = o.catVer == null ? 1 : Number(o.catVer);
    guard(Number.isInteger(ver) && ver >= 0 && ver <= 3,'分类版本无法识别');
    result.records=list(o.records == null ? [] : o.records,'账单',record);
    result.budget=cash(o.budget == null ? 0 : o.budget,true);
    result.categories=categories(o.categories,ver);
    result.wishes=list(o.wishes == null ? [] : o.wishes,'心愿',wish);
    const limits=o.catBudgets == null ? {} : o.catBudgets;
    guard(object(limits),'分类预算无效');
    for(const [k,v] of Object.entries(limits)) result.catBudgets[safeKey(k)] = cash(v,true);
    result.savings=list(o.savings == null ? [] : o.savings,'存钱计划',goal);
    return result;
  }
  function fromKeys(values) {
    const decoded={};
    for (const k of LEGACY) {
      guard(own(values,k), '备份缺少数据项 '+k);
      const v=values[k];
      if (v == null) decoded[k]=null;
      else if (typeof v === 'string') {
        if (k==='budget' || k==='catVer') decoded[k]=v;
        else {
          decoded[k]=parse(v,k);
          guard(decoded[k] !== null, k+' 内容无效');
        }
      } else decoded[k]=v;
    }
    return normalize(decoded);
  }
  function fromBackup(text) {
    const o=parse(text.replace(/^\uFEFF/,''),'备份');
    guard(object(o) && o.app === '花不花' && object(o.data),'请选择花不花导出的 JSON 备份');
    guard([12,12.5,13].includes(Number(o.version)), '不支持此备份版本');
    return fromKeys(o.data);
  }
  function toBackup(ledger, time) {
    const checked=normalize(ledger), data={};
    for(const k of LEGACY) data[k]=JSON.stringify(checked[k]);
    return JSON.stringify({app:'花不花',version:13,exportedAt:(time||new Date()).toISOString(),data},null,2);
  }
  function read(storage) {
    const current=storage.getItem(KEY);
    if (current != null) return {ledger:normalize(parse(current,'当前账本')),source:'v13'};
    const legacy={};
    for (const k of LEGACY) legacy[k]=storage.getItem(k);
    if (LEGACY.every(k=>legacy[k]===null)) return {ledger:empty(),source:'new'};
    // Read only. Never migrate by clearing or rewriting the seven 12.x keys.
    return {ledger:fromKeys(legacy),source:'legacy'};
  }
  function persist(storage, ledger) {
    const clean=normalize(ledger);
    const bytes=JSON.stringify(clean);
    try { storage.setItem(KEY,bytes); }
    catch (_) { fail('保存失败，请检查可用空间。当前账本未更改'); }
    return clean;
  }
  function openStore(storage) {
    const opened=read(storage);
    let ledger=opened.ledger;
    function update(edit) {
      const candidate=clone(ledger);
      edit(candidate);
      ledger=persist(storage,candidate);
      return ledger;
    }
    function replace(other) {
      const staged=normalize(other);
      try { storage.setItem(PREVIOUS,JSON.stringify(ledger)); }
      catch (_) { fail('空间不足，未能保留当前账本，已停止导入'); }
      ledger=persist(storage,staged);
      return ledger;
    }
    function restore() {
      const prior=storage.getItem(PREVIOUS);
      guard(prior!=null,'没有可恢复的账本');
      return replace(normalize(parse(prior,'之前的账本')));
    }
    return {get data(){return ledger;}, get source(){return opened.source;},
      get canRestore(){return storage.getItem(PREVIOUS)!=null;},update,replace,restore};
  }
  const eq = (a,b) => String(a) === String(b);
  function find(items, id) {
    const value=items.find(x=>eq(x.id,id));
    guard(value,'这条记录已不存在');
    return value;
  }
  function upsertRecord(ledger, fields, editId, wishId, now) {
    const t=now == null ? Date.now() : now;
    const existing=editId==null ? null : find(ledger.records,editId);
    const value=record(Object.assign({},existing||{},fields),existing ? existing.id : newId());
    if (existing && existing.wishId != null) {
      guard(value.type==='expense','购买记录只能记为支出');
    }
    if (wishId != null) {
      guard(!existing && value.type==='expense','心愿购买需新增一笔支出');
      const w=find(ledger.wishes,wishId);
      guard(w.status==='pending','该心愿已有决定');
      guard(deadline(w) <= t,'冷静期尚未结束');
      w.status='bought';
      w.decidedAt=new Date(t).toISOString();
      w.recordId=value.id;
      value.wishId=w.id;
    }
    if (existing) ledger.records[ledger.records.indexOf(existing)]=value;
    else ledger.records.push(value);
    return value;
  }
  function removeRecord(ledger,id) {
    const item=find(ledger.records,id);
    ledger.records.splice(ledger.records.indexOf(item),1);
    if (item.wishId!=null) {
      const w=ledger.wishes.find(w=>eq(w.id,item.wishId) && eq(w.recordId,id));
      if(w) { w.status='pending'; delete w.recordId; delete w.decidedAt; }
    }
    return item;
  }
  function deadline(w){ return w.skipped ? +new Date(w.addedAt) : +new Date(w.addedAt) + w.coolMs; }
  function decideNo(ledger,id,now) {
    const w=find(ledger.wishes,id);
    guard(w.status==='pending','该心愿已有决定');
    w.status='resisted';
    w.decidedAt=new Date(now == null ? Date.now() : now).toISOString();
  }
  function removeWish(ledger,id) {
    const w=find(ledger.wishes,id);
    if(w.recordId != null) {
      const r=ledger.records.find(r=>eq(r.id,w.recordId) && eq(r.wishId,id));
      if(r) delete r.wishId;
    }
    ledger.wishes.splice(ledger.wishes.indexOf(w),1);
  }
  function deposit(ledger,id,amount) {
    const s=find(ledger.savings,id);
    s.saved=cash((cents(s.saved)+cents(cash(amount)))/100,true);
    return s;
  }
  function includesPeriod(item, period) {
    return dateKey(item.time).slice(0,period.length)===period;
  }
  function totals(records) {
    let incoming=0,outgoing=0;
    for (const item of records) {
      if(item.type==='income') incoming+=cents(item.amount);
      else outgoing+=cents(item.amount);
      guard(Number.isSafeInteger(incoming)&&Number.isSafeInteger(outgoing),'合计金额过大');
    }
    return {income:incoming/100,expense:outgoing/100,balance:(incoming-outgoing)/100,count:records.length};
  }
  function byPeriod(records,period) {
    return records.filter(o=>includesPeriod(o,period));
  }
  function byCategory(records, type) {
    const sums=new Map();
    for(const r of records) {
      if(r.type!==type) continue;
      sums.set(r.category,(sums.get(r.category)||0)+cents(r.amount));
    }
    return Array.from(sums,([category,n])=>({category,amount:n/100})).sort((a,b)=>b.amount-a.amount);
  }
  function budgetInfo(ledger,period,now) {
    const t=now==null?new Date():new Date(now);
    const days=monthLength(period);
    const leftDays=period===monthKey(t) ? days-t.getDate()+1 : period>monthKey(t) ? days : 0;
    const stats=totals(byPeriod(ledger.records,period));
    const budget=cents(ledger.budget);
    const left=budget-cents(stats.expense);
    return {stats, days, leftDays, enabled:budget>0, left:left/100,
      allowance:budget ? Math.floor(budget/days)/100 : null,
      available:budget && leftDays ? Math.floor(Math.max(0,left)/leftDays)/100 : null};
  }
  function filter(records, options) {
    const f=options||{}, q=(f.query||'').trim().toLowerCase().replace(/[,，]/g,'');
    const picked=f.categories||[];
    return records.filter(r=>{
      if (f.type && f.type!=='all' && r.type!==f.type) return false;
      if (f.from || f.to || f.period) {
        const date=dateKey(r.time);
        if (f.from && date<f.from || f.to && date>f.to || f.period && !date.startsWith(f.period)) return false;
      }
      if(picked.length && !picked.some(x=>(!x.type || x.type===r.type) && x.category===r.category &&
        (x.subcategory==null || x.subcategory===r.subcategory))) return false;
      if(!q) return true;
      const hay=[r.category,r.subcategory,r.note,String(r.amount),r.amount.toFixed(2)].join(' ').toLowerCase().replace(/[,，]/g,'');
      return q.split(/\s+/).every(s=>hay.includes(s));
    }).reverse().sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  }
  function merge(base, incoming) {
    const next=normalize(base), src=normalize(incoming);
    const summary={added:0,same:0,conflicts:0};
    for (const k of ['records','wishes','savings']) {
      const lookup=new Map(next[k].map(o=>[String(o.id),o]));
      for(const o of src[k]) {
        const prior=lookup.get(String(o.id));
        if(!prior) { next[k].push(o); summary.added++; }
        else if(JSON.stringify(prior)===JSON.stringify(o)) summary.same++;
        else summary.conflicts++;
      }
    }
    for (const type of TYPES) {
      for(const [k,v] of Object.entries(src.categories[type])) {
        const old=own(next.categories[type],k)?next.categories[type][k]:[];
        next.categories[type][k]=Array.from(new Set([...old,...v]));
      }
    }
    for(const [k,v] of Object.entries(src.catBudgets)) {
      if(!own(next.catBudgets,k)) next.catBudgets[k]=v;
      else if(next.catBudgets[k]!==v) summary.conflicts++;
    }
    if(!next.budget) next.budget=src.budget;
    else if(src.budget && next.budget!==src.budget) summary.conflicts++;
    return {ledger:normalize(next),summary};
  }
  return {DAY,KEY,PREVIOUS,LEGACY,TYPES,empty,clone,normalize,fromKeys,fromBackup,toBackup,read,openStore,
    cents,cash,calc,pad,dateKey,monthKey,monthShift,monthLength,localTime,newId,find,eq,safeKey,upsertRecord,
    removeRecord,deadline,decideNo,removeWish,deposit,byPeriod,byCategory,budgetInfo,totals,filter,merge};
});
