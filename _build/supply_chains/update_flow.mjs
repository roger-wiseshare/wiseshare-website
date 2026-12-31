// 每日更新「法人資金流入／流出（估算）」→ supply_chains/flow.json
// 算法：三大法人買賣超股數 × 當日均價（成交金額÷成交股數），買超加總為流入、賣超加總為流出。
// 用法（在倉庫根目錄）：node _build/supply_chains/update_flow.mjs [YYYY-MM-DD] [--push]
// 結束碼：0 已更新或已是最新；3 當天沒有完整資料（休市或尚未公布），不改任何檔案；1 錯誤，不改任何檔案。
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'../..'),DIR=path.join(ROOT,'supply_chains'),OUT=path.join(DIR,'flow.json');
const IDS=['semi','telecom','cpo','optical','leo','robot'];const args=process.argv.slice(2),push=args.includes('--push');
const day=args.find(a=>/^\d{4}-\d\d-\d\d$/.test(a))||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());
const git=(...a)=>execFileSync('git',['-C',ROOT,...a],{encoding:'utf8',timeout:60000,env:{...process.env,GCM_INTERACTIVE:'never',GIT_TERMINAL_PROMPT:'0'}}).trim();
class NoData extends Error{}
const num=x=>{const s=String(x).replace(/,/g,'').trim();const v=s===''?NaN:Number(s);return Number.isFinite(v)?v:NaN};
const clean=x=>String(x).replace(/<[^>]+>|&nbsp;|\s/g,'');
const col=(f,name)=>{const i=f.map(clean).findIndex(x=>x===name||x.startsWith(name+'('));if(i<0)throw Error('官方欄位改了，找不到：'+name);return i};
const roc=s=>{const m=String(s).match(/(\d{3})\/(\d{1,2})\/(\d{1,2})/);return m?`${+m[1]+1911}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:''};
const iso=s=>String(s??'').replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
async function get(url){let e;for(let i=0;i<3;i++){try{const r=await fetch(url,{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('HTTP '+r.status);return JSON.parse(await r.text())}catch(x){e=x;await new Promise(r=>setTimeout(r,4000*(i+1)))}}throw Error('讀取失敗 '+url+' '+e.message)}
async function load(){
 const d8=day.replace(/-/g,''),ds=encodeURIComponent(day.replace(/-/g,'/'));
 const [px,t86,q,o]=await Promise.all([get(`https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?response=json&date=${d8}&type=ALLBUT0999`),get(`https://www.twse.com.tw/rwd/zh/fund/T86?response=json&date=${d8}&selectType=ALLBUT0999`),get(`https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${ds}&response=json`),get(`https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=AL&date=${ds}&response=json`)]);
 const tq=q.tables?.[0],to=o.tables?.[0],tp=px.tables?.find(t=>/每日收盤行情/.test(t.title||''));
 if(px.stat!=='OK'||t86.stat!=='OK'||!tp?.data?.length||!t86.data?.length||!tq?.data?.length||!to?.data?.length)throw new NoData('當天沒有完整資料（休市或尚未公布）');
 const dates=[iso(px.date),iso(t86.date),roc(tq.date),roc(to.date)];if(dates.some(d=>d!==day))throw new NoData('四份資料的日期不是 '+day+'：'+dates.join(' '));
 if(tp.data.length<800||t86.data.length<800||tq.data.length<500||to.data.length<500)throw Error('資料筆數異常偏少');
 const P=new Map(),I=new Map();
 const price=(t,k)=>{const [a,b,c]=[k,'成交股數','成交金額'].map(x=>col(t.fields,x));for(const r of t.data)P.set(String(r[a]).trim(),[num(r[b]),num(r[c])])};
 const inst=(t,k,v)=>{const a=col(t.fields,k),b=col(t.fields,v);for(const r of t.data)I.set(String(r[a]).trim(),num(r[b]))};
 price(tp,'證券代號');price(tq,'代號');inst(t86,'證券代號','三大法人買賣超股數');inst(to,'代號','三大法人買賣超股數合計');return {P,I}}
function calc({P,I}){const maps={},y=x=>Math.round(Math.abs(x)/1e6)/100;
 for(const id of IDS){const h=fs.readFileSync(path.join(DIR,id+'-map.html'),'utf8');const d=JSON.parse(h.match(/<script[^>]*json[^>]*>([\s\S]*?)<\/script>/)[1]);
  const tw=new Map(d.companies.filter(c=>c.market==='台股').map(c=>[String(c.ticker),c.name]));let i=0,o=0;const missing=[],rows=[];
  for(const [t,name] of tw){const p=P.get(t);if(!p||!(p[0]>0)){missing.push(name);continue}const net=I.has(t)?I.get(t):0,m=net*p[1]/p[0];if(!Number.isFinite(m))throw Error('數字異常 '+t);if(m>0)i+=m;else o-=m;rows.push([name,m])}
  if(!tw.size||missing.length>tw.size*.2)throw Error(id+' 缺太多公司：'+missing.join('、'));
  rows.sort((a,b)=>b[1]-a[1]);maps[id]={in:y(i),out:y(o),count:rows.length,missing,topIn:rows.filter(r=>r[1]>0).slice(0,3).map(r=>[r[0],y(r[1])]),topOut:rows.filter(r=>r[1]<0).reverse().slice(0,3).map(r=>[r[0],y(r[1])])}}
 return maps}
try{
 if(push){if(git('status','--porcelain','--untracked-files=no'))throw Error('倉庫有未提交的修改，先停下');git('pull','--ff-only')}
 const old=fs.existsSync(OUT)?JSON.parse(fs.readFileSync(OUT,'utf8')):null;
 if(old&&old.date>day)throw Error('線上資料 '+old.date+' 比 '+day+' 新，不覆蓋');
 const text=JSON.stringify({date:day,maps:calc(await load())},null,1)+'\n';
 for(const [id,m] of Object.entries(JSON.parse(text).maps))console.log(id,'流入',m.in,'流出',m.out,'家數',m.count,m.missing.length?'未計入 '+m.missing.join('、'):'');
 if(old&&JSON.stringify(old)===JSON.stringify(JSON.parse(text)))console.log('已是最新',day);
 else{fs.writeFileSync(OUT,text);console.log('已寫入 flow.json',day);
  if(push){git('add','supply_chains/flow.json');git('-c','user.name=Claude','-c','user.email=noreply@anthropic.com','commit','-m','更新供應鏈法人資金流向 '+day,'--','supply_chains/flow.json');
   for(let i=0;;i++){try{git('push','origin','HEAD:main');break}catch(e){if(i>=2)throw e;git('pull','--rebase')}}console.log('已推送上線',git('rev-parse','--short','HEAD'))}}
}catch(e){console.error(e instanceof NoData?'未更新：':'錯誤：',e.message);process.exitCode=e instanceof NoData?3:1}
