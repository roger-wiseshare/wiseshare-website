(()=>{
// 台股個股與加權指數即時 3 分 K：由使用者的瀏覽器用自己的富果金鑰直接向 api.fugle.tw 取得，本站不經手、不儲存行情
const S=/*STOCKS*/{},API='https://api.fugle.tw/marketdata/v1.0/stock/',KEY='daily_tracking_fugle_key',SEC=15,SLOT=91;
const $=(q,e=document)=>e.querySelector(q),dlg=$('#live'),demo=!!window.KDEMO,cache={};
const IX='IX0001',ix=()=>code===IX; // 指數：量為成交金額（元），顯示成億元；沒有單筆量與內外盤，改列委買賣
let mem='',code='',timer=0,run=0,view=null,geo=null;
const store={get(){try{return localStorage.getItem(KEY)||mem}catch(e){return mem}},set(v){mem=v;try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch(e){}}};
const nf=(v,d)=>v==null||!isFinite(v)?'－':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),
 px=v=>v==null||!isFinite(v)?'－':nf(v,ix()?2:v>=1000?0:v>=100?1:2),sg=v=>v>0?'+':'',cl=v=>v>0?'pu':v<0?'pd':'';
const tp=(d,o)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',hourCycle:'h23',...o}).format(d),
 today=()=>tp(new Date(),{year:'numeric',month:'2-digit',day:'2-digit'}),hms=d=>tp(d,{hour:'2-digit',minute:'2-digit',second:'2-digit'}),
 mins=()=>{const[h,m]=hms(new Date()).split(':');return+h*60+ +m},wd=()=>new Date(today()+'T12:00:00Z').getUTCDay();
const trading=()=>demo||(wd()>0&&wd()<6&&mins()>=535&&mins()<=815);
const shift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
class E2 extends Error{constructor(s,m){super(m);this.status=s}}
async function api(p){
 if(demo)return sim(p);
 let r;try{r=await fetch(API+p,{headers:{'X-API-KEY':store.get()},credentials:'omit',cache:'no-store'})}catch(e){throw new E2(0,'無法連線到富果，請檢查網路')}
 if(r.ok)return r.json();
 throw new E2(r.status,r.status===401||r.status===403?'金鑰無效或沒有權限，請重新輸入':r.status===429?'查詢次數已達每分鐘上限，稍後會自動重試':r.status===404?'目前沒有這個標的的資料':'富果服務暫時無法使用（'+r.status+'）')}
const ma=(a,n)=>a.map((_,i)=>i<n-1?null:a.slice(i-n+1,i+1).reduce((s,v)=>s+v,0)/n);
function sar(b){ // 拋物線指標：加速因子 0.02，上限 0.2
 if(b.length<2)return b.map(()=>({v:null}));
 let up=b[1].close>=b[0].close,af=.02,ep=up?Math.max(b[0].high,b[1].high):Math.min(b[0].low,b[1].low),s=up?Math.min(b[0].low,b[1].low):Math.max(b[0].high,b[1].high);const o=[{v:null},{v:s,up}];
 for(let i=2;i<b.length;i++){s+=af*(ep-s);s=up?Math.min(s,b[i-1].low,b[i-2].low):Math.max(s,b[i-1].high,b[i-2].high);
  if(up?b[i].low<s:b[i].high>s){up=!up;s=up?Math.min(ep,b[i].low):Math.max(ep,b[i].high);ep=up?b[i].high:b[i].low;af=.02}
  else if(up?b[i].high>ep:b[i].low<ep){ep=up?b[i].high:b[i].low;af=Math.min(.2,af+.02)}
  o.push({v:s,up,fl:up!==o[i-1].up})}
 return o}
async function past(c,date){ // 昨量、5 日均量，以及前一交易日 3 分 K（讓開盤後的均線與 SAR 有起始值）
 const k=c+date;if(cache[k])return cache[k];
 const I=c===IX,V=x=>I?x.turnover/1e8:x.volume/1000,d=await api(`historical/candles/${c}?timeframe=D&from=${shift(date,-25)}&to=${date}&fields=open,high,low,close,volume${I?',turnover':''}&sort=asc`),
  a=d.data.filter(x=>x.date.slice(0,10)<date).sort((x,y)=>x.date<y.date?-1:1),l=a[a.length-1];let pre=[];
 try{if(l){const q=l.date.slice(0,10);pre=(await api(`historical/candles/${c}?timeframe=3&from=${q}&to=${q}&sort=asc`)).data.filter(x=>x.date.slice(0,10)===q).sort((x,y)=>x.date<y.date?-1:1)}}catch(e){if(e.status===429)throw e}
 return cache[k]={yc:l?l.close:null,yv:l?V(l):null,av:a.length>=5?a.slice(-5).reduce((s,x)=>s+V(x),0)/5:null,pre}}
const slot=d=>Math.round((+d.slice(11,13)*60+ +d.slice(14,16)-540)/3);
async function load(first){
 const my=++run,c=code;clearTimeout(timer);
 if(first)msg('讀取中…');
 try{
  const[q,k]=await Promise.all([api('intraday/quote/'+c),api(`intraday/candles/${c}?timeframe=3&sort=asc`)]),h=await past(c,q.date);
  if(c!==IX&&q.total&&q.total.tradeVolumeAtBid==null){try{const d=(await api('intraday/volumes/'+c)).data||[];if(d.length){q.total.tradeVolumeAtBid=d.reduce((s,x)=>s+(x.volumeAtBid||0),0);q.total.tradeVolumeAtAsk=d.reduce((s,x)=>s+(x.volumeAtAsk||0),0)}}catch(e){if(e.status===429)throw e}} // 報價缺內外盤時，改用分價量表加總
  if(my!==run||c!==code||!dlg.open)return;
  const yi=x=>c===IX?{...x,volume:x.volume/1e8}:x,bars=(k.data||[]).filter(x=>{const i=slot(x.date);return i>=0&&i<SLOT}).map(yi),all=[...h.pre.map(yi),...bars],n=h.pre.length,cs=all.map(x=>x.close);
  view={q,bars,h,ref:q.previousClose??q.referencePrice??h.yc,m5:ma(cs,5).slice(n),m10:ma(cs,10).slice(n),...(z=>({sar:z.map(x=>x.v),dir:z}))(sar(all).slice(n)),v5:ma(all.map(x=>x.volume),5).slice(n)};
  $('.lb',dlg).hidden=false;$('.ls',dlg).hidden=true;stats();draw();
  msg((demo?'示範畫面：以下全部是模擬資料，不是實際行情。':'')+(trading()&&!q.isClose?`每 ${SEC} 秒更新一次，最近更新 ${hms(new Date())}`:`目前非交易時段，顯示 ${q.date.replace(/-/g,'/')} 的資料`));
  if(trading()&&!q.isClose)timer=setTimeout(()=>document.hidden?0:load(),SEC*1000);
 }catch(e){if(my!==run||!dlg.open)return;
  if(e.status===401||e.status===403){store.set('');setup(e.message);return}
  msg(e.status===undefined?'資料格式無法辨識，請稍後再試':e.message,1);if(e.status===429||e.status===0||e.status>=500)timer=setTimeout(()=>load(),60000)}}
const msg=(t,bad)=>{const m=$('.lm',dlg);m.textContent=t;m.classList.toggle('er',!!bad)};
function stats(){
 const{q,h,ref,bars:B}=view,I=ix(),t=q.total||{},lt=q.lastTrade||{},lb=B[B.length-1],p=q.lastPrice??q.closePrice??lt.price??(lb&&lb.close),tv=I?t.tradeValue/1e8:t.tradeVolume,eps=S[code].eps,wz=v=>I&&v>=1e5?nf(v/1e4,0)+' 萬張':nf(v,0)+' 張';
 const tm=lt.time??q.closeTime??t.time??q.lastUpdated,at=tm?hms(new Date(tm/1000)):'－',ch=q.change??(p-ref),cp=q.changePercent??ch/ref*100;
 let el=tm?(+at.slice(0,2)*60+ +at.slice(3,5)-540):270;el=Math.min(270,Math.max(1,el));
 const vr=h.av?tv/el/(h.av/270):null,c=v=>v==null?'':cl(v-ref);
 $('.lp',dlg).innerHTML=`<b class="${cl(ch)}">${px(p)}</b><span class="${cl(ch)}">${sg(ch)}${px(ch)}（${sg(cp)}${nf(cp,2)}%）</span>${q.isTrial?'<em>試撮</em>':''}`;
 const[ba,bb]=I?[t.askVolume,t.bidVolume]:[t.tradeVolumeAtBid,t.tradeVolumeAtAsk],bs=ba+bb,io=$('.io',dlg);io.hidden=!(bs>0);
 if(bs>0){const r=ba/bs*100;io.innerHTML=`<span class="pd">${I?'委賣':'內盤'} <b>${wz(ba)}</b>（${nf(r,1)}%）</span><span class="pu">${I?'委買':'外盤'} <b>${wz(bb)}</b>（${nf(100-r,1)}%）</span><i style="--r:${r.toFixed(1)}%"></i>`}
 const R=[['時間',at],['開盤價',px(q.openPrice),c(q.openPrice)],['最高價',px(q.highPrice),c(q.highPrice)],['最低價',px(q.lowPrice),c(q.lowPrice)],[I?'最新指數':'成交價',px(p),cl(ch)],I?['成交金額',nf(tv,0)+' 億']:['單量',nf(lt.size??q.lastSize,0)+' 張'],['漲跌',sg(ch)+px(ch),cl(ch)],['漲跌幅',sg(cp)+nf(cp,2)+'%',cl(cp)],['振幅',nf(q.amplitude??(q.highPrice-q.lowPrice)/ref*100,2)+'%'],...(I?[['委賣量',wz(t.askVolume),'pd'],['委買量',wz(t.bidVolume),'pu']]:[['內盤量',nf(t.tradeVolumeAtBid,0)+' 張','pd'],['外盤量',nf(t.tradeVolumeAtAsk,0)+' 張','pu']]),['本益比',eps?nf(p/eps,2)+' 倍':'不適用'],['昨收',px(ref)],[I?'昨日金額':'昨量',nf(h.yv,0)+(I?' 億':' 張')],['量比',nf(vr,2)+' 倍'],['昨量比',nf(h.yv?tv/h.yv*100:null,1)+'%']];
 $('.lg2',dlg).innerHTML=R.map(([a,b,k])=>`<div><dt>${a}</dt><dd class="${k||''}">${b.replace(/^－ .*/,'－').replace('－%','－')}</dd></div>`).join('')}
function draw(){
 if(!view)return;const box=$('.lc',dlg),w=Math.floor(box.clientWidth);if(!w)return;
 const{ref,bars:B,m5,m10,sar:P,dir:Z,v5}=view,sm=w<620,H=sm?220:290,VH=sm?70:90,T=26,gap=36,R=sm?46:56,pw=w-R,cw=pw/SLOT,bw=Math.max(2,Math.floor(cw*.66)),X=i=>(slot(B[i].date)+.5)*cw;
 const vs=[ref,...B.flatMap(b=>[b.high,b.low]),...m5,...m10,...P].filter(v=>v!=null),mx=Math.max(...vs),mn=Math.min(...vs),pd=(mx-mn||mx*.01)*.06,a=mx+pd,b0=mn-pd,Y=v=>T+(a-v)/(a-b0)*H,v0=T+H+gap,vm=Math.max(ix()?.01:1,...B.map(b=>b.volume))*1.06,VY=v=>v0+VH-v/vm*VH,tot=v0+VH+36;
 const step=(r,n)=>{const p=10**Math.floor(Math.log10(r/n));return[1,2,2.5,5,10].map(k=>k*p).find(s=>r/s<=n)};let o='';
 const st=step(a-b0,5);for(let v=Math.ceil(b0/st)*st;v<a;v+=st)o+=`<line class="g" x1="0" x2="${pw}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pw+5}" y="${Y(v)+4}">${ix()?nf(v,0):px(v)}</text>`;
 const sv=step(vm,2);for(let v=sv;v<vm*.95;v+=sv)o+=`<line class="g" x1="0" x2="${pw}" y1="${VY(v)}" y2="${VY(v)}"/><text x="${pw+5}" y="${VY(v)+4}">${nf(v,0)}</text>`;
 for(let h=9;h<=13;h++){const x=(h-9)*20*cw+cw/2;o+=`<line class="g" x1="${x}" x2="${x}" y1="${T}" y2="${v0+VH}"/><text x="${x}" y="${tot-5}" text-anchor="${h===9?'start':'middle'}">${h}:00</text>`}
 o+=`<line class="ax" x1="0" x2="${pw}" y1="${v0+VH}" y2="${v0+VH}"/><line class="rf" x1="0" x2="${pw}" y1="${Y(ref)}" y2="${Y(ref)}"/>`;
 B.forEach((b,i)=>{const c=b.close>=b.open?'u':'d',x=X(i);o+=`<line class="${c}" x1="${x}" x2="${x}" y1="${Y(b.high)}" y2="${Y(b.low)}"/><rect class="${c}" x="${x-bw/2}" y="${Y(Math.max(b.open,b.close))}" width="${bw}" height="${Math.max(1,Math.abs(Y(b.open)-Y(b.close)))}"/><rect class="${c} vo" x="${x-bw/2}" y="${VY(b.volume)}" width="${bw}" height="${v0+VH-VY(b.volume)}"/>`;if(P[i]!=null)o+=`<circle class="sr" cx="${x}" cy="${Y(P[i])}" r="${sm?1.4:1.9}"/>`});
 Z.forEach((z,i)=>{if(!z.fl)return;const x=X(i),y=v0+VH+4,s=sm?4:5;o+=`<path class="${z.up?'fu':'fd'}" d="${z.up?`M${x} ${y}l${s} ${s*1.7}h${-2*s}z`:`M${x-s} ${y}h${2*s}l${-s} ${s*1.7}z`}"><title>${B[i].date.slice(11,16)} SAR ${z.up?'翻多':'翻空'}</title></path>`});
 const line=(L,y,c)=>`<polyline class="${c}" points="${L.map((v,i)=>v==null?'':X(i).toFixed(1)+','+y(v).toFixed(1)).join(' ')}"/>`;
 o+=line(m10,Y,'l10')+line(m5,Y,'l5')+line(v5,VY,'l5');
 if(B.length){let hi=0,lo=0;B.forEach((b,i)=>{if(b.high>B[hi].high)hi=i;if(b.low<B[lo].low)lo=i});const tag=(i,v,t,up)=>{const x=X(i),y=Y(v);return`<circle class="pt" cx="${x}" cy="${y}" r="3"/><text class="tg" x="${x}" y="${up?y-9:y+18}" text-anchor="${x<85?'start':x>pw-85?'end':'middle'}">${t} ${px(v)}（${B[i].date.slice(11,16)}）</text>`};o+=tag(hi,B[hi].high,'最高',1)+tag(lo,B[lo].low,'最低',0)}
 o+=`<g class="cr" visibility="hidden"><line class="cx" y1="${T}" y2="${v0+VH}"/><line class="cx" x1="0" x2="${pw}"/></g><text class="ti" x="0" y="${v0-10}">${ix()?'成交金額（億元）':'成交量（張）'}<tspan class="t5" dx="6">━ MA5</tspan><tspan class="rv"></tspan></text>`;
 box.innerHTML=`<svg width="${w}" height="${tot}" viewBox="0 0 ${w} ${tot}" role="img" aria-label="${S[code].name} 3 分 K 線圖，共 ${B.length} 根">${o}</svg>`;geo={X,Y,cw,sm};info(B.length-1)}
function info(i){
 const{bars:B,m5,m10,sar:P,dir:Z,v5}=view,b=B[i],el=$('.lr',dlg);
 if(!b){el.textContent='尚無成交';return}
 el.innerHTML=`<span class="kt">3 分 K <i class="m5">━ MA5</i> <i class="m10">━ MA10</i> <i class="ms">● SAR</i></span><b>${b.date.slice(11,16)}</b><span>開 ${px(b.open)}</span><span>高 ${px(b.high)}</span><span>低 ${px(b.low)}</span><span>收 <b class="${cl(b.close-b.open)}">${px(b.close)}</b></span><span class="m5">MA5 ${nf(m5[i],2)}</span><span class="m10">MA10 ${nf(m10[i],2)}</span><span class="ms">SAR ${nf(P[i],2)}${Z[i].fl?`<b class="${Z[i].up?'pu':'pd'}"> ${Z[i].up?'▲ 翻多':'▼ 翻空'}</b>`:''}</span>`;
 $('.rv',dlg).innerHTML=`<tspan class="tw" dx="14">${nf(b.volume,ix()?1:0)}</tspan><tspan class="t5" dx="10">MA5 ${nf(v5[i],ix()?1:0)}</tspan>`}
function setup(t){clearTimeout(timer);run++;$('.lb',dlg).hidden=true;$('.ls',dlg).hidden=false;$('.lp',dlg).textContent='';msg(t||'',!!t);$('.ls input',dlg).value='';$('.ls input',dlg).focus()}
function open(c){code=c;view=null;const s=S[c];$('.lt',dlg).textContent=ix()?s.name:`${c} ${s.name}`;$('.ly',dlg).href=ix()?'https://tw.stock.yahoo.com/quote/%5ETWII':`https://tw.stock.yahoo.com/quote/${c}.TW`;$('.ly',dlg).textContent=ix()?'到 Yahoo 股市看加權指數':'到 Yahoo 股市看這檔';$('.n1',dlg).hidden=ix();$('.n2',dlg).hidden=!ix();$('.lp',dlg).textContent='';$('.lc',dlg).innerHTML='';$('.lr',dlg).textContent='';$('.io',dlg).hidden=true;$('.lg2',dlg).innerHTML='';if(!dlg.open)dlg.showModal();demo||store.get()?(($('.ls',dlg).hidden=true),($('.lb',dlg).hidden=false),load(1)):setup()}
document.querySelectorAll('button[data-code]').forEach(b=>b.onclick=()=>open(b.dataset.code));
$('.lx',dlg).onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});dlg.addEventListener('close',()=>{clearTimeout(timer);run++});
$('.ls form',dlg).onsubmit=e=>{e.preventDefault();const v=$('.ls input',dlg).value.trim();if(!v)return msg('請先貼上金鑰',1);store.set(v);$('.ls',dlg).hidden=true;$('.lb',dlg).hidden=false;load(1)};
$('.lk',dlg).onclick=()=>{store.set('');setup('已移除這台裝置上的金鑰')};if(demo)$('.lk',dlg).hidden=true;
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dlg.open&&view&&trading())load()});
const bx=$('.lc',dlg),mv=e=>{if(!view||!view.bars.length||!geo)return;const n=Math.floor((e.clientX-bx.getBoundingClientRect().left)/geo.cw);let i=0;view.bars.forEach((b,j)=>{if(Math.abs(slot(b.date)-n)<Math.abs(slot(view.bars[i].date)-n))i=j});const g=$('.cr',bx),[a,b]=g.children;a.setAttribute('x1',geo.X(i));a.setAttribute('x2',geo.X(i));b.setAttribute('y1',geo.Y(view.bars[i].close));b.setAttribute('y2',geo.Y(view.bars[i].close));g.setAttribute('visibility','visible');info(i)};
bx.addEventListener('pointermove',mv);bx.addEventListener('pointerdown',mv);bx.addEventListener('pointerleave',()=>{const g=$('.cr',bx);if(g){g.setAttribute('visibility','hidden');info(view.bars.length-1)}});
let ow=0;new ResizeObserver(()=>{if(bx.clientWidth!==ow){ow=bx.clientWidth;draw()}}).observe(bx);
// 以下只供預覽示範：產生與富果回傳格式相同的模擬資料
function sim(p){
 const c=code,base=S[c].close,D=today(),Y=shift(D,-1);let z=+c.replace(/\D/g,'')*7919%2147483647;const rnd=()=>(z=z*48271%2147483647)/2147483647,I=c===IX,tk=v=>{if(I)return+v.toFixed(2);const t=v>=1000?5:v>=500?1:v>=100?.5:v>=50?.1:.05;return+(Math.round(v/t)*t).toFixed(2)};
 const day=(d,s,n)=>{let v=s;const r=[];for(let i=0;i<n;i++){const o=tk(v);v*=1+(rnd()-.49)*(I?.0025:.006);const k=tk(v),h=tk(Math.max(o,k)*(1+rnd()*(I?.0007:.002))),l=tk(Math.min(o,k)*(1-rnd()*(I?.0007:.002))),m=540+i*3;r.push({date:`${d}T${String(m/60|0).padStart(2,'0')}:${String(m%60).padStart(2,'0')}:00.000+08:00`,open:o,high:h,low:l,close:k,volume:Math.round((60+rnd()*300)*(i<6?3:1))*(I?25e6:1)})}return r};
 const pre=day(Y,base*.99,90),bars=day(D,base*1.003,58);
 if(p.includes('timeframe=D'))return{data:[6,5,4,3,2,1].map(n=>({date:shift(D,-n),volume:(14000+n*900)*1000,turnover:(6200+n*300)*1e8}))};
 if(p.startsWith('historical'))return{data:pre};if(p.includes('candles'))return{data:bars};
 const l=bars[57],hi=Math.max(...bars.map(b=>b.high)),lo=Math.min(...bars.map(b=>b.low)),tv=bars.reduce((s,b)=>s+b.volume,0);
 return{date:D,previousClose:base,openPrice:bars[0].open,highPrice:hi,lowPrice:lo,lastPrice:l.close,change:l.close-base,changePercent:(l.close-base)/base*100,amplitude:(hi-lo)/base*100,total:I?{tradeValue:tv,bidVolume:9876543,askVolume:10234567}:{tradeVolume:tv,tradeVolumeAtBid:Math.round(tv*.47),tradeVolumeAtAsk:Math.round(tv*.51)},closeTime:Date.parse(D+'T11:53:40+08:00')*1000,...(I?{}:{lastTrade:{price:l.close,size:12,time:Date.parse(D+'T11:53:42+08:00')*1000}})}}
})();
