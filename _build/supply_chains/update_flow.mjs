// 每日更新 (1)「法人資金流入／流出（估算）」→ supply_chains/flow.json (2) 公司漲跌幅 → supply_chains/quotes.json
// 算法：三大法人買賣超股數 × 當日均價（成交金額÷成交股數），買超加總為流入、賣超加總為流出。
// 用法（在倉庫根目錄）：node _build/supply_chains/update_flow.mjs [YYYY-MM-DD] [--push]
// 漲跌幅：台股用證交所／櫃買中心收盤；海外股用 Yahoo Finance 最近一次已收盤日線。查不到的公司不寫入，不補假數字。
// 結束碼：0 已更新或已是最新；3 台股當天沒有完整資料（休市或尚未公布），台股數字不動、只更新海外股；1 錯誤，不推送。
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'../..'),DIR=path.join(ROOT,'supply_chains'),OUT=path.join(DIR,'flow.json'),QOUT=path.join(DIR,'quotes.json');
const IDS=['power','asic','odc','abf','aiserver','gpu','tsmc','semi','telecom','cpo','optical','leo','robot'];const args=process.argv.slice(2),push=args.includes('--push');
const day=args.find(a=>/^\d{4}-\d\d-\d\d$/.test(a))||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());
const git=(...a)=>execFileSync('git',['-C',ROOT,...a],{encoding:'utf8',timeout:60000,env:{...process.env,GCM_INTERACTIVE:'never',GIT_TERMINAL_PROMPT:'0'}}).trim();
// 地圖上「其他」市場的代號沒有交易所後綴，必須逐一指定，避免查到同代號的別家公司。沒列出的不查。
const SYM={'5802':'5802.T','6857':'6857.T','6861':'6861.T','6324':'6324.T','6268':'6268.T','6954':'6954.T','6506':'6506.T','300394':'300394.SZ','300308':'300308.SZ','300308／3308':'300308.SZ','300502':'300502.SZ','688836':'688836.SS',IQE:'IQE.L',ETL:'ETL.PA',AIR:'AIR.PA',MDA:'MDA.TO',ABBN:'ABBN.SW',NOK:'NOK'};
class NoData extends Error{}
const num=x=>{const s=String(x).replace(/,/g,'').trim();const v=s===''?NaN:Number(s);return Number.isFinite(v)?v:NaN};
const clean=x=>String(x).replace(/<[^>]+>|&nbsp;|\s/g,'');
const col=(f,name)=>{const i=f.map(clean).findIndex(x=>x===name||x.startsWith(name+'('));if(i<0)throw Error('官方欄位改了，找不到：'+name);return i};
const roc=s=>{const m=String(s).match(/(\d{3})\/(\d{1,2})\/(\d{1,2})/);return m?`${+m[1]+1911}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:''};
const iso=s=>String(s??'').replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
async function get(url,tries=3){let e;for(let i=0;i<tries;i++){try{const r=await fetch(url,{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('HTTP '+r.status);return JSON.parse(await r.text())}catch(x){e=x;await new Promise(r=>setTimeout(r,4000*(i+1)))}}throw Error('讀取失敗 '+url+' '+e.message)}
async function load(){
 const d8=day.replace(/-/g,''),ds=encodeURIComponent(day.replace(/-/g,'/'));
 const [px,t86,q,o]=await Promise.all([get(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?response=json&date=${d8}&type=ALLBUT0999`),get(`https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${d8}&selectType=ALLBUT0999`),get(`https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${ds}&response=json`),get(`https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=AL&date=${ds}&response=json`)]);
 const tq=q.tables?.[0],to=o.tables?.[0],tp=px.tables?.find(t=>/每日收盤行情/.test(t.title||''));
 if(px.stat!=='OK'||t86.stat!=='OK'||!tp?.data?.length||!t86.data?.length||!tq?.data?.length||!to?.data?.length)throw new NoData('當天沒有完整資料（休市或尚未公布）');
 const dates=[iso(px.date),iso(t86.date),roc(tq.date),roc(to.date)];if(dates.some(d=>d!==day))throw new NoData('四份資料的日期不是 '+day+'：'+dates.join(' '));
 if(tp.data.length<800||t86.data.length<800||tq.data.length<500||to.data.length<500)throw Error('資料筆數異常偏少');
 const P=new Map(),I=new Map(),T=new Map();
 const price=(t,k)=>{const [a,b,c]=[k,'成交股數','成交金額'].map(x=>col(t.fields,x));for(const r of t.data)P.set(String(r[a]).trim(),[num(r[b]),num(r[c])])};
 const inst=(t,k,v)=>{const a=col(t.fields,k),b=col(t.fields,v);for(const r of t.data)I.set(String(r[a]).trim(),num(r[b]))};
 price(tp,'證券代號');price(tq,'代號');inst(t86,'證券代號','三大法人買賣超股數');inst(to,'代號','三大法人買賣超股數合計');
 const put=(t,k,c,ch)=>{const [a,b]=[k,c].map(x=>col(t.fields,x));for(const r of t.data){const z=num(r[b]),v=ch(r);if(z>0&&Number.isFinite(v)&&z-v>0)T.set(String(r[a]).trim(),{c:z,p:Math.round(v/(z-v)*1e4)/100,d:day})}};
 const si=tp.fields.findIndex(f=>clean(f)==='漲跌(+/-)'),di=col(tp.fields,'漲跌價差'),qi=col(tq.fields,'漲跌');if(si<0)throw Error('官方欄位改了，找不到：漲跌(+/-)');
 put(tp,'證券代號','收盤價',r=>{const g=clean(r[si]);return g==='X'?NaN:num(r[di])*(g==='-'?-1:1)}); // X＝不比價（例如剛除權息）
 put(tq,'代號','收盤',r=>num(clean(r[qi]).replace(/^\+/,'')));return {P,I,T}}
function companies(){const m=new Map();for(const id of IDS){const h=fs.readFileSync(path.join(DIR,id+'-map.html'),'utf8');for(const c of JSON.parse(h.match(/<script[^>]*json[^>]*>([\s\S]*?)<\/script>/)[1]).companies){const t=String(c.ticker);m.set(c.market+':'+t,{name:c.name,market:c.market,t,s:c.market==='美股'?t:c.market==='其他'?(/\.[A-Z]+$/.test(t)?t:SYM[t]):null})}}return m}
async function yahoo(s){const j=await get('https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(s)+'?range=1mo&interval=1d',2);const x=j.chart.result[0],m=x.meta,c=x.indicators.quote[0].close||[];const dd=t=>new Date((t+m.gmtoffset)*1e3).toISOString().slice(0,10),now=Date.now()/1e3;
 const b=(x.timestamp||[]).map((t,i)=>[dd(t),c[i]]).filter(e=>e[1]>0);if(b.length&&b.at(-1)[0]===dd(now)&&now<m.currentTradingPeriod.regular.end)b.pop(); // 盤中未收盤，用前一交易日
 if(b.length<2)throw Error('資料不足');const [d,z]=b.at(-1),y=b.at(-2)[1];if(now-Date.parse(d)/1e3>12*86400)throw Error('太久沒有成交 '+d);
 return {v:{c:Math.round(z*100)/100,p:Math.round((z/y-1)*1e4)/100,d},n:m.longName||m.shortName||''}}
async function quotes(T,old){const all=companies(),q={},miss=[],fail=[];const list=[...all].filter(([,c])=>c.market!=='台股');
 for(const [k,c] of all)if(c.market==='台股'){const v=T?T.get(c.t):old?.q?.[k];if(v)q[k]=v;else miss.push(c.name)}
 const got={},syms=[...new Set(list.map(([,c])=>c.s).filter(Boolean))];let i=0;await Promise.all(Array.from({length:8},async()=>{while(i<syms.length){const s=syms[i++];try{got[s]=await yahoo(s)}catch(e){fail.push(s)}}}));
 const broken=fail.length>syms.length/2;if(broken)console.log('Yahoo 多數讀取失敗，海外股沿用上次數字');
 for(const [k,c] of list){const v=broken?old?.q?.[k]:got[c.s]?.v;if(v)q[k]=v;else miss.push(c.name);if(args.includes('--names')&&got[c.s])console.log(c.name,'=',c.s,'→',got[c.s].n,got[c.s].v.p+'%',got[c.s].v.d)}
 console.log('漲跌幅',Object.keys(q).length,'／',all.size,'家；沒有數字：',miss.join('、')||'無');return Object.fromEntries(Object.entries(q).sort((a,b)=>a[0]<b[0]?-1:1))}
function calc({P,I}){const maps={},y=x=>Math.round(Math.abs(x)/1e6)/100;
 for(const id of IDS){const h=fs.readFileSync(path.join(DIR,id+'-map.html'),'utf8');const d=JSON.parse(h.match(/<script[^>]*json[^>]*>([\s\S]*?)<\/script>/)[1]);
  const tw=new Map(d.companies.filter(c=>c.market==='台股').map(c=>[String(c.ticker),c.name]));let i=0,o=0;const missing=[],rows=[];
  for(const [t,name] of tw){const p=P.get(t);if(!p||!(p[0]>0)){missing.push(name);continue}const net=I.has(t)?I.get(t):0,m=net*p[1]/p[0];if(!Number.isFinite(m))throw Error('數字異常 '+t);if(m>0)i+=m;else o-=m;rows.push([name,m])}
  if(!tw.size||missing.length>tw.size*.2)throw Error(id+' 缺太多公司：'+missing.join('、'));
  rows.sort((a,b)=>b[1]-a[1]);maps[id]={in:y(i),out:y(o),count:rows.length,missing,topIn:rows.filter(r=>r[1]>0).slice(0,3).map(r=>[r[0],y(r[1])]),topOut:rows.filter(r=>r[1]<0).reverse().slice(0,3).map(r=>[r[0],y(r[1])])}}
 return maps}
try{
 if(push){if(git('status','--porcelain','--untracked-files=no'))throw Error('倉庫有未提交的修改，先停下');git('pull','--ff-only')}
 const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null,old=read(OUT),oldQ=read(QOUT);const changed=[];
 if(old&&old.date>day)throw Error('線上資料 '+old.date+' 比 '+day+' 新，不覆蓋');
 let data=null;try{data=await load()}catch(e){if(!(e instanceof NoData))throw e;console.log('台股未更新：',e.message);process.exitCode=3}
 const flow=data&&{date:day,maps:calc(data)};
 if(flow)for(const [id,m] of Object.entries(flow.maps))console.log(id,'流入',m.in,'流出',m.out,'家數',m.count,m.missing.length?'未計入 '+m.missing.join('、'):'');
 const q=await quotes(data&&data.T,oldQ);
 if(flow&&JSON.stringify(old)!==JSON.stringify(flow)){fs.writeFileSync(OUT,JSON.stringify(flow,null,1)+'\n');changed.push('supply_chains/flow.json')}
 if(JSON.stringify(oldQ?.q)!==JSON.stringify(q)){fs.writeFileSync(QOUT,JSON.stringify({updated:new Date().toISOString(),q},null,1)+'\n');changed.push('supply_chains/quotes.json')}
 if(!changed.length)console.log('已是最新',day);else{console.log('已寫入',changed.join('、'));
  if(push){git('add',...changed);git('-c','user.name=Claude','-c','user.email=noreply@anthropic.com','commit','-m','更新供應鏈法人資金流向與漲跌幅 '+day,'--',...changed);
   for(let i=0;;i++){try{git('push','origin','HEAD:main');break}catch(e){if(i>=2)throw e;git('pull','--rebase')}}console.log('已推送上線',git('rev-parse','--short','HEAD'))}}
}catch(e){console.error('錯誤：',e.message);process.exitCode=1}
