'use strict';
// Synthetic ledger generated in a fresh Android 16 emulator by using the 12.5 UI.
const {test} = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../ledger.js');
const text=fs.readFileSync(path.join(__dirname,'legacy-export.json'),'utf8');
const old=()=>JSON.parse(text);
const seed=()=>H.fromBackup(text);
const when='2026-12-12T05:00:00.000Z';
function memory(initial={}) {
  const values=new Map(Object.entries(initial));
  return {values,block:null,getItem:k=>values.has(k)?values.get(k):null,
    setItem(k,v) { if(this.block===k)throw Error('quota'); values.set(k,v); }};
}
function fields(amount=12) {
  return {type:'expense',amount,category:'餐饮',subcategory:'午餐',time:when,note:'临时'};
}
test('12.5 APK 生成的 12.0 备份，完整七项、浮点 ID 与准确收支',()=>{
  const o=seed();
  a.deepEqual(H.totals(o.records),{income:4500,expense:30.5,balance:4469.5,count:3});
  a.equal(o.records[0].id,1797051653376.146);
  a.equal(o.records[0].time,when);
  a.equal(o.wishes[0].name,'降噪耳机');
  a.equal(o.savings[0].saved,1250);
  a.equal(o.catBudgets.餐饮,900);
  a.equal(o.categories.income.兼职[3],'实习');
  a.equal(o.catVer,3);
  a.equal(o.budget,3200);
});
test('新版备份再读入，全部字段一致',()=>{
  a.deepEqual(H.fromBackup(H.toBackup(seed())),seed());
  a.deepEqual(H.fromBackup('\uFEFF'+text),seed());
});
test('首次读取和后续写入均不改旧账本七键',()=>{
  const s=memory(old().data);
  const store=H.openStore(s);a.equal(store.source,'legacy');
  a.deepEqual(Object.fromEntries(s.values),old().data);
  store.update(d=>H.upsertRecord(d,fields(3.5)));
  for (const k of H.LEGACY) a.equal(s.getItem(k),old().data[k]);
  a.equal(H.read(s).source,'v13');a.equal(H.read(s).ledger.records.length,4);
});
test('旧平铺分类、自建日用品、缺类型、无二级分类、无时长的记录',()=>{
  const src=old().data;src.categories=JSON.stringify({日用品:['自定义']});src.catVer='1';
  src.records=JSON.stringify([{time:when,category:'日用品',amount:12}]);
  const wishes=JSON.parse(src.wishes);delete wishes[0].coolMs;src.wishes=JSON.stringify(wishes);
  const d=H.fromKeys(src);
  a.equal(d.records[0].type,'expense');a.equal(d.records[0].subcategory,'');
  a.deepEqual(d.categories.expense.日用品,['自定义']);
  a.ok(d.categories.income.生活费);a.equal(d.wishes[0].coolMs,H.DAY);
});
test('明确为空的导入不会混入旧项目，恢复与反向恢复',()=>{
  const o=old();for(const k of H.LEGACY)o.data[k]=null;
  const s=memory(old().data), store=H.openStore(s);
  store.replace(H.fromBackup(JSON.stringify(o)));a.deepEqual(store.data,H.empty());
  store.restore();a.deepEqual(store.data,seed());store.restore();a.deepEqual(store.data,H.empty());
});
test('损坏、跨应用和缺项备份都不可导入',()=>{
  for(const s of ['{','{}','[]',JSON.stringify({...old(),app:'别的软件'}),JSON.stringify({...old(),version:90})])
    a.throws(()=>H.fromBackup(s));
  const o=old();delete o.data.records;a.throws(()=>H.fromBackup(JSON.stringify(o)));
  for(const [k,v] of [['categories','[]'],['savings','null'],['wishes','oops'],['records','{}'],['budget','-5'],['catBudgets','{"__proto__":5}'],['records','[{"amount":3,"time":"2026-02-30T10:00:00Z","category":"A"}]']]) {
    const o=old();o.data[k]=v;a.throws(()=>H.fromBackup(JSON.stringify(o)),k);
  }
});
test('写入失败、导入空间不足或损坏快照均保留已保存的状态',()=>{
  const s=memory(old().data),store=H.openStore(s);s.block=H.KEY;
  a.throws(()=>store.update(d=>d.budget=1));a.deepEqual(store.data,seed());
  a.throws(()=>store.replace(H.empty()));a.deepEqual(H.read(s).ledger,seed());
  s.block=H.PREVIOUS;
  a.throws(()=>store.replace(H.empty()));a.deepEqual(store.data,seed());
  s.block=null;s.setItem(H.KEY,'{');a.throws(()=>H.read(s));a.equal(s.getItem(H.KEY),'{');
});
test('新增、修改、复制和删除，子分类移除后历史照常检索',()=>{
  const d=seed(), r=H.upsertRecord(d,fields(2.5));
  H.upsertRecord(d,fields(9.99),r.id);a.equal(H.find(d.records,r.id).amount,9.99);
  const c=H.upsertRecord(d,{...fields(9.99),time:'2026-12-12T07:30:00Z'});
  a.notEqual(c.id,r.id);
  delete d.categories.expense.餐饮;a.equal(H.filter(d.records,{query:'食堂 午餐'}).length,1);
  H.removeRecord(d,c.id);H.removeRecord(d,r.id);a.deepEqual(H.totals(d.records),H.totals(seed().records));
});
test('金额键盘按分运算、拒绝尾符号、超精度、空值和负数',()=>{
  for(const [s,v] of [['18+12+5',35],['0.1+0.2',.3],['1-.50',.5],['.5+.25',.75],['10−2.65',7.35],['0.29+0.01',.3]]) a.equal(H.calc(s),v);
  for(const s of ['','0','-1','1+','2++1','1.111','1e2','+','4-4','3..2','1+alert(0)','30000000000000']) a.throws(()=>H.calc(s),s);
  a.equal(H.totals(Array.from({length:1000},()=>fields(0.01))).expense,10);
});
test('月份进退、闰年、月底、时区边界与同一天首尾',()=>{
  a.equal(H.monthShift('2026-12',1),'2027-01');a.equal(H.monthShift('2027-01',-1),'2026-12');
  a.equal(H.monthLength('2024-02'),29);a.equal(H.monthLength('2026-02'),28);
  const d=H.empty();
  for(const [date,amount] of [['2026-12-31T23:59:59',7],['2027-01-01T00:00:00',9],['2027-01-01T23:59:59',11]])
    H.upsertRecord(d,{...fields(amount),time:new Date(date).toISOString()});
  a.equal(H.byPeriod(d.records,'2026').length,1);
  a.equal(H.totals(H.filter(d.records,{from:'2027-01-01',to:'2027-01-01'})).expense,20);
  a.equal(H.totals(H.byPeriod(d.records,'2027-01')).expense,20);
});
test('预算不与收入混算，超支、余额、剩余天数及末日',()=>{
  const d=seed();let b=H.budgetInfo(d,'2026-12','2026-12-12T12:00:00');
  a.equal(b.left,3169.5);a.equal(b.leftDays,20);a.equal(b.available,158.47);a.equal(b.allowance,103.22);
  d.budget=10;b=H.budgetInfo(d,'2026-12','2026-12-31T23:55:00');
  a.equal(b.left,-20.5);a.equal(b.available,0);a.equal(b.leftDays,1);
  d.budget=0;a.equal(H.budgetInfo(d,'2026-12',when).available,null);
  a.deepEqual(H.byCategory(d.records,'expense'),[{category:'餐饮',amount:24.5},{category:'交通',amount:6}]);
});
test('多选大类和子类、类型相同与自动匹配格式化金额',()=>{
  const list=seed().records;
  a.equal(H.filter(list,{categories:[{category:'餐饮',subcategory:'午餐'},{category:'交通'}]}).length,2);
  a.equal(H.filter(list,{categories:[{category:'餐饮',subcategory:'外卖'}]}).length,0);
  a.equal(H.filter(list,{type:'income',query:'4,500.00'}).length,1);
  a.equal(H.filter(list,{type:'expense',query:'实习'}).length,0);
});
test('取消购买后另记账，冷静期约束、支出购买、避免重复并关联删除',()=>{
  const d=seed(),w=d.wishes[0], t=H.deadline(w);
  H.upsertRecord(d,fields(9));a.equal(w.status,'pending');
  a.throws(()=>H.upsertRecord(d,fields(329),null,w.id,t-1));
  a.throws(()=>H.upsertRecord(d,{...fields(329),type:'income'},null,w.id,t));
  const bought=H.upsertRecord(d,fields(329),null,w.id,t);
  a.equal(w.status,'bought');a.equal(w.recordId,bought.id);
  a.throws(()=>H.upsertRecord(d,fields(329),null,w.id,t));
  a.throws(()=>H.upsertRecord(d,{...fields(329),type:'income'},bought.id));
  H.removeRecord(d,bought.id);a.equal(w.status,'pending');a.equal(w.recordId,undefined);
  H.decideNo(d,w.id,t);a.equal(w.status,'resisted');a.throws(()=>H.decideNo(d,w.id));
});
test('删除已购心愿不会删除关联支出',()=>{
  const d=seed(),w=d.wishes[0];w.skipped=true;
  const r=H.upsertRecord(d,fields(329),null,w.id,H.deadline(w));
  H.removeWish(d,w.id);a.equal(d.records.length,4);a.equal(r.wishId,undefined);
});
test('存钱进度独立于支出',()=>{
  const d=seed(),s=d.savings[0];
  H.deposit(d,s.id,99.99);a.equal(s.saved,1349.99);a.equal(d.records.length,3);
  a.throws(()=>H.deposit(d,s.id,0));a.throws(()=>H.deposit(d,s.id,-2));
});
test('按 ID 合并，重复导入幂等，冲突保留现有状态',()=>{
  const base=seed(),incoming=seed();
  incoming.records[0].note='冲突';H.upsertRecord(incoming,fields(15));incoming.catBudgets.交通=200;
  const out=H.merge(base,incoming);
  a.equal(out.summary.conflicts,1);a.equal(out.summary.added,1);a.equal(out.ledger.records[0].note,'食堂午餐');
  a.equal(out.ledger.catBudgets.交通,200);a.equal(H.merge(out.ledger,incoming).summary.added,0);
  a.equal(base.records.length,3);
});
