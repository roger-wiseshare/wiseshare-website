(()=>{
// 台股個股與加權指數即時 3 分 K：由使用者的瀏覽器用自己的富果金鑰直接向 api.fugle.tw 取得，本站不經手、不儲存行情
const S=/*STOCKS*/{},API='https://api.fugle.tw/marketdata/v1.0/stock/',KEY='daily_tracking_fugle_key',SEC=15,SLOT=91;
const $=(q,e=document)=>e.querySelector(q),dlg=$('#live'),demo=!!window.KDEMO,cache={};
const IX='IX0001',ix=()=>code===IX; // 指數：量為成交金額（元），顯示成億元；沒有單筆量與內外盤，改列委買賣
let W0=0,follow=true;const sq=$('.lq',dlg),sp=$('i',sq); // 每頁最多 90 根（手機 60 根），超過就左右捲動，預設跟著最新一根
let code='',timer=0,run=0,view=null,geo=null;
const UK='daily_tracking_alpaca_key',mm={};
const store={get(){const k=us()?UK:KEY;let v=mm[k]||'';try{v=localStorage.getItem(k)||v}catch(e){}if(!us())return v;try{return v?JSON.parse(v):''}catch(e){return''}},set(v){const k=us()?UK:KEY;if(v&&us())v=JSON.stringify(v);mm[k]=v;try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}}};
const nf=(v,d)=>v==null||!isFinite(v)?'－':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),
 px=v=>v==null||!isFinite(v)?'－':nf(v,ix()||us()?2:v>=1000?0:v>=100?1:2),sg=v=>v>0?'+':'',cl=v=>v>0?'pu':v<0?'pd':'';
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
// 日 K 壓力／支撐：與首頁加權指數 K 線圖同一算法，近 120 日最近一個「前後各 3 日內最高（低），且之後未再超過（跌破）」的波段高（低）點；d 只含前一交易日（含）以前
function levels(d){const W=d.slice(-120),f=(k,s)=>{for(let i=W.length-4;i>2;i--)if(W.slice(i-3).every(x=>s*x[k]<=s*W[i][k]))return{v:W[i][k],d:W[i].date.slice(0,10)};return null};return W.length<20||W.some(x=>!(x.high>0&&x.low>0))?null:[f('high',1),f('low',-1)]}
async function past(c,date){ // 昨量、5 日均量，以及前一交易日 3 分 K（讓開盤後的均線與 SAR 有起始值）
 const k=c+date;if(cache[k])return cache[k];
 const I=c===IX,V=x=>I?x.turnover/1e8:x.volume/1000,d=await api(`historical/candles/${c}?timeframe=D&from=${shift(date,-200)}&to=${date}&fields=open,high,low,close,volume${I?',turnover':''}&sort=asc`),
  a=d.data.filter(x=>x.date.slice(0,10)<date).sort((x,y)=>x.date<y.date?-1:1),l=a[a.length-1];let pre=[];
 try{if(l){const q=l.date.slice(0,10);pre=(await api(`historical/candles/${c}?timeframe=3&from=${q}&to=${q}&sort=asc`)).data.filter(x=>x.date.slice(0,10)===q).sort((x,y)=>x.date<y.date?-1:1)}}catch(e){if(e.status===429)throw e}
 return cache[k]={yc:l?l.close:null,yv:l?V(l):null,av:a.length>=5?a.slice(-5).reduce((s,x)=>s+V(x),0)/5:null,pre,lv:levels(a)}}
const sl=b=>b.s??slot(b.date),slot=d=>Math.round((+d.slice(11,13)*60+ +d.slice(14,16)-540)/3);
async function load(first){
 if(us())return loadU(first);
 const my=++run,c=code;clearTimeout(timer);
 if(first)msg('讀取中…');
 try{
  const[q,k]=await Promise.all([api('intraday/quote/'+c),api(`intraday/candles/${c}?timeframe=3&sort=asc`)]),h=await past(c,q.date);
  if(c!==IX&&q.total&&q.total.tradeVolumeAtBid==null){try{const d=(await api('intraday/volumes/'+c)).data||[];if(d.length){q.total.tradeVolumeAtBid=d.reduce((s,x)=>s+(x.volumeAtBid||0),0);q.total.tradeVolumeAtAsk=d.reduce((s,x)=>s+(x.volumeAtAsk||0),0)}}catch(e){if(e.status===429)throw e}} // 報價缺內外盤時，改用分價量表加總
  if(my!==run||c!==code||!dlg.open)return;
  const yi=x=>c===IX?{...x,volume:x.volume/1e8}:x,bars=(k.data||[]).filter(x=>{const i=slot(x.date);return i>=0&&i<SLOT}).map(yi),all=[...h.pre.map(yi),...bars],n=h.pre.length,cs=all.map(x=>x.close);
  view={q,bars,h,lv:h.lv,p:q.lastPrice??q.closePrice??(bars.length?bars[bars.length-1].close:null),ref:q.previousClose??q.referencePrice??h.yc,m5:ma(cs,5).slice(n),m10:ma(cs,10).slice(n),...(z=>({sar:z.map(x=>x.v),dir:z}))(sar(all).slice(n)),v5:ma(all.map(x=>x.volume),5).slice(n)};
  $('.lb',dlg).hidden=false;$('.ls',dlg).hidden=true;stats();lvs(view.p??view.ref);draw();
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
function draw(keep){
 if(!view)return;const box=$('.lsvg',dlg),w=Math.floor(box.clientWidth);if(!w)return;
 const{ref,bars:B,m5,m10,sar:P,dir:Z,v5}=view,sm=w<620,H=sm?220:290,VH=sm?70:90,T=view.lv&&view.lv[0]?50:26,gap=view.lv&&view.lv[1]?64:36,R=sm?46:56,both=!!(view.lv&&view.lv[0]&&view.lv[1]),BR=both?(sm?18:22):0,pw=w-R-BR,PN=view.p,U=us(),N=sm?60:90,TS=Math.max(N,B.length?sl(B[B.length-1])+1:0),cw=pw/N,bw=Math.max(2,Math.floor(cw*.66)), _w=(W0=follow?TS-N:Math.min(W0,TS-N)),X=i=>(sl(B[i])-_w+.5)*cw,In=i=>sl(B[i])>=_w&&sl(B[i])<_w+N,VI=B.map((_,i)=>i).filter(In),VB=VI.map(i=>B[i]),cut=L=>VI.map(i=>L[i]);
 const v1=VB.flatMap(b=>[b.high,b.low]),h1=Math.max(...v1),l1=Math.min(...v1),rin=!v1.length||Math.max(ref-h1,l1-ref)<=(h1-l1)*.3,LV=(view.lv||[]).map((v,i)=>v&&{...v,i,on:v1.length&&Math.max(v.v-h1,l1-v.v)<=(h1-l1)*.6}).filter(Boolean),vs=[...(rin?[ref]:[]),...LV.filter(v=>v.on).map(v=>v.v),PN,...VB.flatMap(b=>[b.high,b.low]),...cut(m5),...cut(m10),...cut(P)].filter(v=>v!=null),mx=Math.max(...vs),mn=Math.min(...vs),pd=(mx-mn||mx*.01)*.06,a=mx+pd,b0=mn-pd,Y=v=>T+(a-v)/(a-b0)*H,v0=T+H+gap,vm=Math.max(ix()||U?.01:1,...VB.map(b=>b.volume))*1.06,VY=v=>v0+VH-v/vm*VH,tot=v0+VH+36;
 const step=(r,n)=>{const p=10**Math.floor(Math.log10(r/n));return[1,2,2.5,5,10].map(k=>k*p).find(s=>r/s<=n)};let o='';const AL=[],hd=[]; // 價格刻度文字最後才畫，避開現價標籤與百分比
 const st=step(a-b0,5);for(let v=Math.ceil(b0/st)*st;v<a;v+=st)o+=`<line class="g" x1="0" x2="${pw}" y1="${Y(v)}" y2="${Y(v)}"/>`,AL.push(v);
 const sv=step(vm,2);for(let v=sv;v<vm*.95;v+=sv)o+=`<line class="g" x1="0" x2="${pw}" y1="${VY(v)}" y2="${VY(v)}"/><text x="${pw+5}" y="${VY(v)+4}">${nf(v,sv<1?1:0)}</text>`;
 if(U){const o0=B[0].t-B[0].s*18e4;for(let s=10;s<=130;s+=20){if(s<_w)continue;const x=(s-_w)*cw+cw/2,q=pt(twF,new Date(o0+s*18e4));if(x>pw)break;o+=`<line class="g" x1="${x}" x2="${x}" y1="${T}" y2="${v0+VH}"/><text x="${x}" y="${tot-5}" text-anchor="${x<16?'start':x>pw-10?'end':'middle'}">${+q.h}:${q.i}</text>`}}else for(let h=9;h<=13;h++){const x=((h-9)*20-_w)*cw+cw/2;if(x<0||x>pw)continue;o+=`<line class="g" x1="${x}" x2="${x}" y1="${T}" y2="${v0+VH}"/><text x="${x}" y="${tot-5}" text-anchor="${x<16?'start':x>pw-10?'end':'middle'}">${h}:00</text>`}
 o+=`<line class="ax" x1="0" x2="${pw}" y1="${v0+VH}" y2="${v0+VH}"/>${rin?`<line class="rf" x1="0" x2="${pw}" y1="${Y(ref)}" y2="${Y(ref)}"/>`:''}`;
 VI.forEach(i=>{const b=B[i],c=b.close>=b.open?'u':'d',x=X(i);o+=`<line class="${c}" x1="${x}" x2="${x}" y1="${Y(b.high)}" y2="${Y(b.low)}"/><rect class="${c}" x="${x-bw/2}" y="${Y(Math.max(b.open,b.close))}" width="${bw}" height="${Math.max(1,Math.abs(Y(b.open)-Y(b.close)))}"/><rect class="${c} vo${b.part?' pa':''}" x="${x-bw/2}" y="${VY(b.volume)}" width="${bw}" height="${v0+VH-VY(b.volume)}"/>`;if(P[i]!=null)o+=`<circle class="sr" cx="${x}" cy="${Y(P[i])}" r="${sm?1.4:1.9}"/>`});
 Z.forEach((z,i)=>{if(!z.fl||!In(i))return;const x=X(i),y=v0+VH+4,s=sm?4:5;o+=`<path class="${z.up?'fu':'fd'}" d="${z.up?`M${x} ${y}l${s} ${s*1.7}h${-2*s}z`:`M${x-s} ${y}h${2*s}l${-s} ${s*1.7}z`}"><title>${B[i].date.slice(11,16)} SAR ${z.up?'翻多':'翻空'}</title></path>`});
 const line=(L,y,c)=>`<polyline class="${c}" points="${L.map((v,i)=>v==null||!In(i)?'':X(i).toFixed(1)+','+y(v).toFixed(1)).join(' ')}"/>`;
 const bz=[];if(VI.length)[1,0].forEach(k=>{const m=VI.reduce((m,j)=>(k?B[j].high>B[m].high:B[j].low<B[m].low)?j:m,VI[0]),y=k?Y(B[m].high)-9:Y(B[m].low)+18;if(X(m)>pw-(sm?250:290))bz.push(y)}); // 文字固定在虛線右端；與最高／最低標註或另一條線的文字重疊時上下錯開
 const LY=[];LV.forEach(v=>{const n=v.i?'支撐':'壓力',up=v.v>h1,y=v.on?Y(v.v):up?T-14:T+H+14,c=v.on?(v.i?[16,32,-7,-23]:[-7,-23,16,32]):up?[-7,-23]:[16,32],ty=y+(c.find(k=>bz.every(z=>Math.abs(z-y-k)>=16))??c[0]);bz.push(ty);LY[v.i]=y;o+=`<line class="lv" x1="0" x2="${pw}" y1="${y}" y2="${y}"${v.on?'':' opacity=".55"'}/><text class="tg lvx" x="${pw-2}" y="${ty}" text-anchor="end">${n} ${px(v.v)}${v.on?'':up?' ↑（在畫面上方）':' ↓（在畫面下方）'}</text>`});
 let pl='';if(PN!=null){ // 現價線（亮橘色）對準 K 線的價格刻度；右側直立 bar 依真實距離分配：百分比＝（現價－支撐）÷（壓力－支撐），以上紅、以下綠。兩者高度不同時用橘色折線相連
  const y=Y(PN),bx=pw+R+(sm?8:10),bw2=sm?8:10,gx=pw+R+(sm?4:5);hd.push(y);
  if(both){const[t,b]=LY,q=view.lv[0].v-view.lv[1].v,k=q>0?(PN-view.lv[1].v)/q:null;
   if(k!=null){const m=b-(b-t)*Math.min(1,Math.max(0,k)),In1=k>=0&&k<=1,far=In1&&Math.abs(m-y)>=19,ly=far?m:y-18;hd.push(ly);
    pl+=`<rect class="u" x="${bx}" y="${t}" width="${bw2}" height="${m-t}"/><rect class="d" x="${bx}" y="${m}" width="${bw2}" height="${b-m}"/>`+(In1?`<path class="pj" d="M${pw+R} ${y}H${gx}V${m}H${bx+bw2}"/>`:'')+`<text class="pp" x="${pw+R/2+1}" y="${ly+5}" text-anchor="middle">${nf(k*100,1)}%</text>`}}
  pl+=`<line class="pl" x1="0" x2="${pw+R}" y1="${y}" y2="${y}"/><rect class="pg" x="${pw+1}" y="${y-9}" width="${R-1}" height="18" rx="3"/><text class="pt2" x="${pw+R/2+1}" y="${y+4}" text-anchor="middle">${ix()?nf(PN,0):px(PN)}</text>`}
 AL.forEach(v=>{if(hd.every(h=>Math.abs(h-Y(v))>=16))o+=`<text x="${pw+5}" y="${Y(v)+4}">${ix()?nf(v,0):px(v)}</text>`});
 o+=line(m10,Y,'l10')+line(m5,Y,'l5')+line(v5,VY,'l5');
 if(VI.length){let hi=VI[0],lo=hi;VI.forEach(i=>{const b=B[i];if(b.high>B[hi].high)hi=i;if(b.low<B[lo].low)lo=i});const dh=Math.max(...B.map(b=>b.high)),dl=Math.min(...B.map(b=>b.low));const tag=(i,v,t,up)=>{const x=X(i),y=Y(v);return`<circle class="pt" cx="${x}" cy="${y}" r="3"/><text class="tg" x="${x}" y="${up?y-9:y+18}" text-anchor="${x<85?'start':x>pw-85?'end':'middle'}">${t} ${px(v)}（${B[i].date.slice(11,16)}）</text>`};o+=tag(hi,B[hi].high,B[hi].high<dh?'本頁最高':'最高',1)+tag(lo,B[lo].low,B[lo].low>dl?'本頁最低':'最低',0)}
 o+=pl+`<g class="cr" visibility="hidden"><line class="cx" y1="${T}" y2="${v0+VH}"/><line class="cx" x1="0" x2="${pw}"/></g><text class="ti" x="0" y="${v0-10}">${ix()?'成交金額（億元）':U?'成交量（萬股）':'成交量（張）'}<tspan class="t5" dx="6">━ MA5</tspan><tspan class="rv"></tspan></text>`;
 box.innerHTML=`<svg width="${w}" height="${tot}" viewBox="0 0 ${w} ${tot}" role="img" aria-label="${S[code].name} 3 分 K 線圖，共 ${B.length} 根">${o}</svg>`;geo={X,Y,cw,sm,VI};info(VI.length?VI[VI.length-1]:-1);
 const sc=TS>N,t=i=>B[i].date.slice(11,16);sq.classList.toggle('on',sc);sq.style.width=pw+'px';sq.style.height=tot+(sc?16:0)+'px';box.style.paddingBottom=sc?'16px':'0';sp.style.width=TS*cw+'px';if(!keep)sq.scrollLeft=W0*cw;
 const z=$('.lz',dlg);z.hidden=!sc;if(sc&&VI.length){$('span',z).textContent=`顯示 ${t(VI[0])}～${t(VI[VI.length-1])}，左右滑動看其他時段`;$('button',z).style.visibility=follow?'hidden':'visible'}}
sq.addEventListener('scroll',()=>{if(!view||!geo||!sq.classList.contains('on'))return;const n=Math.round(sq.scrollLeft/geo.cw);follow=sq.scrollLeft>=sq.scrollWidth-sq.clientWidth-Math.max(2,geo.cw/2);if(n!==W0||follow!==($('.lz button',dlg).style.visibility==='hidden')){W0=n;draw(1)}});
$('.lz button',dlg).onclick=()=>{follow=true;draw()};
function lvs(p){const el=$('.lvt',dlg),L=view.lv;el.innerHTML=!L?'日 K 資料不足，無法計算壓力與支撐':L.map((v,i)=>{const n=i?'支撐':'壓力';if(!v)return`<span>${n} <b>近 120 日無符合的價位</b></span>`;const x=i?p<v.v:p>v.v;return`<span>${n} <b>${px(v.v)}</b>（${+v.d.slice(5,7)}/${+v.d.slice(8)} ${i?'低':'高'}點，${x?(i?'已跌破 ':'已站上 '):'距現價 '}${x?nf(Math.abs(p/v.v-1)*100,2):sg(v.v-p)+nf((v.v/p-1)*100,2)}%）</span>`}).join('')}
function info(i){
 const{bars:B,m5,m10,sar:P,dir:Z,v5}=view,b=B[i],el=$('.lr',dlg);
 if(!b){el.textContent='尚無成交';return}
 el.innerHTML=`<span class="kt">3 分 K <i class="m5">━ MA5</i> <i class="m10">━ MA10</i> <i class="ms">● SAR</i></span><b>${b.date.slice(11,16)}</b><span>開 ${px(b.open)}</span><span>高 ${px(b.high)}</span><span>低 ${px(b.low)}</span><span>收 <b class="${cl(b.close-b.open)}">${px(b.close)}</b></span><span class="m5">MA5 ${nf(m5[i],2)}</span><span class="m10">MA10 ${nf(m10[i],2)}</span><span class="ms">SAR ${nf(P[i],2)}${Z[i].fl?`<b class="${Z[i].up?'pu':'pd'}"> ${Z[i].up?'▲ 翻多':'▼ 翻空'}</b>`:''}</span>`;
 $('.rv',dlg).innerHTML=`<tspan class="tw" dx="14">${nf(b.volume,ix()||us()?1:0)}${b.part?'（僅 IEX）':''}</tspan><tspan class="t5" dx="10">MA5 ${nf(v5[i],ix()||us()?1:0)}</tspan>`}
function setup(t){clearTimeout(timer);run++;const U=us();$('.s1',dlg).hidden=U;$('.s2',dlg).hidden=!U;$('.lb',dlg).hidden=true;$('.ls',dlg).hidden=false;$('.lp',dlg).textContent='';msg(t||'',!!t);dlg.querySelectorAll('.ls input').forEach(x=>x.value='');$(U?'#ak':'#fk',dlg).focus()}
function open(c){code=c;view=null;follow=true;W0=0;sq.classList.remove('on');$('.lz',dlg).hidden=true;const s=S[c];$('.lt',dlg).textContent=ix()?s.name:`${c} ${s.name}`;$('.ly',dlg).href=ix()?'https://tw.stock.yahoo.com/quote/%5ETWII':us()?`https://tw.stock.yahoo.com/quote/${c}`:`https://tw.stock.yahoo.com/quote/${c}.TW`;$('.ly',dlg).textContent=ix()?'到 Yahoo 股市看加權指數':'到 Yahoo 股市看這檔';$('.n1',dlg).hidden=ix()||us();$('.n3',dlg).hidden=!us();$('.sc',dlg).textContent=us()?'Alpaca（IEX 即時＋全市場延遲 15 分鐘）':'富果 Fugle';$('.n2',dlg).hidden=!ix();$('.lp',dlg).textContent='';$('.lsvg',dlg).innerHTML='';$('.lr',dlg).textContent='';$('.lvt',dlg).textContent='';$('.io',dlg).hidden=true;$('.lg2',dlg).innerHTML='';if(!dlg.open)dlg.showModal();demo||store.get()?(($('.ls',dlg).hidden=true),($('.lb',dlg).hidden=false),load(1)):setup()}
document.querySelectorAll('button[data-code]').forEach(b=>b.onclick=()=>open(b.dataset.code));
$('.lx',dlg).onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});dlg.addEventListener('close',()=>{clearTimeout(timer);run++});
dlg.querySelectorAll('.ls form').forEach(f=>f.onsubmit=e=>{e.preventDefault();let v=$('#fk',dlg).value.trim();if(us()){const id=$('#ak',dlg).value.trim(),sec=$('#as',dlg).value.trim();if(/^AK/i.test(id))return msg('這看起來是真實交易帳戶的金鑰，為了安全請改用 Paper（模擬）帳戶的金鑰',1);v=id&&sec?{id,sec}:''}if(!v)return msg('請先貼上金鑰',1);store.set(v);$('.ls',dlg).hidden=true;$('.lb',dlg).hidden=false;load(1)});
$('.lk',dlg).onclick=()=>{store.set('');setup('已移除這台裝置上的金鑰')};if(demo)$('.lk',dlg).hidden=true;
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dlg.open&&view&&(us()?liveU():trading()))load()});
const bx=$('.lc',dlg),mv=e=>{if(!view||!view.bars.length||!geo)return;const n=Math.floor((e.clientX-bx.getBoundingClientRect().left)/geo.cw)+W0;if(!geo.VI.length)return;let i=geo.VI[0];geo.VI.forEach(j=>{const b=view.bars[j];if(Math.abs(sl(b)-n)<Math.abs(sl(view.bars[i])-n))i=j});const g=$('.cr',bx),[a,b]=g.children;a.setAttribute('x1',geo.X(i));a.setAttribute('x2',geo.X(i));b.setAttribute('y1',geo.Y(view.bars[i].close));b.setAttribute('y2',geo.Y(view.bars[i].close));g.setAttribute('visibility','visible');info(i)};
bx.addEventListener('pointermove',mv);bx.addEventListener('pointerdown',mv);bx.addEventListener('pointerleave',()=>{const g=$('.cr',bx);if(g){g.setAttribute('visibility','hidden');info(geo.VI[geo.VI.length-1])}});
let ow=0;new ResizeObserver(()=>{if(bx.clientWidth!==ow){ow=bx.clientWidth;draw()}}).observe(bx);
// ── 美股（TSM、GOOG、NVDA）：使用者自己的 Alpaca 模擬帳戶金鑰。免費方案的全市場資料延遲 15 分鐘，最近一段先用 IEX 單一交易所的即時成交補上
const AP='https://data.alpaca.markets/v2/stocks/',MN=6e4,us=()=>!!(S[code]&&S[code].us),
 fo={hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'},
 nyF=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',...fo}),twF=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',...fo}),
 pt=(F,d)=>{const[y,m,a,h,i]=F.format(d).match(/\d+/g);return{d:`${y}-${m}-${a}`,h,i,n:+h*60+ +i}},iso=t=>new Date(t).toISOString().slice(0,19)+'Z';
const dow=d=>new Date(d+'T12:00:00Z').getUTCDay();
const early=d=>{const m=d.slice(5,7),a=+d.slice(8),w=dow(d);return m==='12'&&a===24||m==='11'&&w===5&&a>=23&&a<=29||m==='07'&&a===3&&w>0&&w<5}; // 提早 13:00 收盤
const NS=d=>early(d)?70:130,nowU=()=>{if(!demo)return new Date();let d=pt(nyF,new Date()).d;while(dow(d)%6===0||early(d))d=shift(d,-1);return new Date(d+'T20:31:20Z')};
const liveU=()=>{const n=pt(nyF,nowU());return dow(n.d)%6!==0&&n.n>=570&&n.n<570+NS(n.d)*3+17};
async function apiU(p){
 if(demo)return simU(p);
 const k=store.get();let r;try{r=await fetch(AP+p,{headers:{'APCA-API-KEY-ID':k.id,'APCA-API-SECRET-KEY':k.sec},credentials:'omit',cache:'no-store'})}catch(e){throw new E2(0,'無法連線到 Alpaca，請檢查網路')}
 if(r.ok)return r.json();
 throw new E2(r.status,r.status===401||r.status===403?'金鑰無效或沒有權限，請重新輸入':r.status===429?'查詢次數已達每分鐘上限，稍後會自動重試':'Alpaca 服務暫時無法使用（'+r.status+'）')}
async function barsU(c,tf,feed,start,end){let o=[],t='';for(let i=0;i<6;i++){const j=await apiU(`bars?symbols=${c}&timeframe=${tf}&feed=${feed}&start=${start}&end=${end}&adjustment=split&limit=10000&sort=asc${t?'&page_token='+encodeURIComponent(t):''}`);o=o.concat((j.bars&&j.bars[c])||[]);t=j.next_page_token;if(!t)break}return o}
function days(a,part){ // 依美東日期分組，只留正規交易時段；收盤競價另計成交量
 const D={};a.forEach(x=>{const d=new Date(x.t),e=pt(nyF,d),s=(e.n-570)/3,n=NS(e.d);if(s<0||s>n||s%1)return;const g=D[e.d]=D[e.d]||{b:[],auc:0};if(s===n){g.auc=x.v/1e4;return}
  const w=pt(twF,d);g.b.push({date:`${w.d}T${w.h}:${w.i}`,s,t:+d,open:x.o,high:x.h,low:x.l,close:x.c,volume:x.v/1e4,n:x.n||0,vw:x.vw||x.c,part})});return D}
async function loadU(first){
 const my=++run,c=code;clearTimeout(timer);if(first)msg('讀取中…');
 try{
  const now=nowU(),T=pt(nyF,now).d,cut=+now-16*MN,live=liveU(),key='U'+c+T+(live?'L':Math.floor(+now/6e5));
  let H=cache[key];
  if(!H){const g=async f=>{const e=iso(f==='sip'?cut:now),st=shift(T,-16);const[m,d]=await Promise.all([barsU(c,'3Min',f,st,e),barsU(c,'1Day',f,shift(T,-200),e)]);return{f,D:days(m),day:d.map(x=>({date:pt(nyF,new Date(x.t)).d,high:x.h,low:x.l})),C:Object.fromEntries(d.map(x=>[pt(nyF,new Date(x.t)).d,x.c]))}};
   try{H=await g('sip')}catch(e){if(e.status!==403)throw e;H=await g('iex')}cache[key]=H}
  const D={...H.D};let tr=null;
  if(live){const sip=H.f==='sip',[a,b,l]=await Promise.all([sip&&pt(nyF,new Date(cut)).n>=573?barsU(c,'3Min','sip',T,iso(cut)):[],barsU(c,'3Min','iex',T,iso(now)),apiU(`trades/latest?symbols=${c}&feed=iex`)]);
   const A=days(a)[T],B=days(b,sip)[T],m={};((B&&B.b)||[]).forEach(x=>m[x.s]=x);((A&&A.b)||[]).forEach(x=>{if(x.t+3*MN<=cut)m[x.s]=x});
   delete D[T];const v=Object.values(m).sort((x,y)=>x.s-y.s);if(v.length)D[T]={b:v,auc:((sip?A:B)||{auc:0}).auc};tr=l.trades&&l.trades[c]}
  if(my!==run||c!==code||!dlg.open)return;
  const ks=Object.keys(D).filter(k=>D[k].b.length).sort(),d=ks.pop();if(!d)throw new E2(404,'目前沒有這個標的的資料');
  const g=D[d],B=g.b,P=ks.map(k=>D[k]),L=P[P.length-1],vol=x=>x.b.reduce((s,y)=>s+y.volume,0)+x.auc,pre=L?L.b:[],all=[...pre,...B],n=pre.length,cs=all.map(x=>x.close),on=live&&d===T,W=B.filter(x=>!x.part),five=ks.slice(-5);
  let lt=null;if(on&&tr){const e=pt(nyF,new Date(tr.t));if(e.d===T&&e.n>=570&&e.n<570+NS(T)*3)lt=tr}
  const last=B[B.length-1],end=pt(nyF,now).n>=570+NS(T)*3,p=on&&!end?(lt?lt.p:last.close):((d!==T||!live)&&H.C[d]||last.close),sv=W.reduce((s,x)=>s+x.volume,0);
  view={us:1,lv:levels(H.day.filter(x=>x.date<d)),d,bars:B,lt,p,ref:(ks.length&&H.C[ks[ks.length-1]])||(L?L.b[L.b.length-1].close:B[0].open),tv:W.length?sv+g.auc:null,el:on&&!end?W.length&&(W[W.length-1].s+1)*3:NS(d)*3,yv:L?vol(L):null,am:five.length===5?five.reduce((s,k)=>s+vol(D[k]),0)/five.reduce((s,k)=>s+NS(k)*3,0):null,
   avg:sv?W.reduce((s,x)=>s+x.vw*x.volume,0)/sv:null,cnt:W.reduce((s,x)=>s+x.n,0),iex:H.f==='iex',at:lt?new Date(lt.t):new Date(last.t+3*MN),
   m5:ma(cs,5).slice(n),m10:ma(cs,10).slice(n),...(z=>({sar:z.map(x=>x.v),dir:z}))(sar(all).slice(n)),v5:ma(all.map(x=>x.volume),5).slice(n).map((v,i)=>B[i].part?null:v)};
  $('.lb',dlg).hidden=false;$('.ls',dlg).hidden=true;statsU();lvs(p);draw();
  msg((demo?'示範畫面：以下全部是模擬資料，不是實際行情。':'')+(on?`每 ${SEC} 秒更新一次，最近更新 ${hms(new Date())}`:`目前非交易時段，顯示美東 ${d.replace(/-/g,'/')} 的資料`)+(view.iex?'。您的金鑰只能讀 IEX，成交量只是全市場的一小部分':''));
  if(live)timer=setTimeout(()=>document.hidden?0:loadU(),SEC*1000);
 }catch(e){if(my!==run||!dlg.open)return;
  if(e.status===401||e.status===403){store.set('');setup(e.message);return}
  msg(e.status===undefined?'資料格式無法辨識，請稍後再試':e.message,1);if(e.status===429||e.status===0||e.status>=500)timer=setTimeout(()=>loadU(),60000)}}
function statsU(){
 const{p,ref,bars:B,tv,el,yv,am,avg,cnt,lt,at}=view,ch=p-ref,cp=ch/ref*100,c=v=>cl(+(v-ref).toFixed(4)),hi=Math.max(p,...B.map(b=>b.high)),lo=Math.min(p,...B.map(b=>b.low)),eps=S[code].eps;
 $('.lp',dlg).innerHTML=`<b class="${cl(ch)}">${px(p)}</b><span class="${cl(ch)}">${sg(ch)}${px(ch)}（${sg(cp)}${nf(cp,2)}%）</span>`;$('.io',dlg).hidden=true;
 const w=v=>v==null?'－':nf(v,v<1000?1:0)+' 萬股';
 const R=[['時間',hms(at)],['開盤價',px(B[0].open),c(B[0].open)],['最高價',px(hi),c(hi)],['最低價',px(lo),c(lo)],['成交價',px(p),cl(ch)],['單量',lt?nf(lt.s,0)+' 股':'－'],['漲跌',sg(ch)+px(ch),cl(ch)],['漲跌幅',sg(cp)+nf(cp,2)+'%',cl(cp)],['振幅',nf((hi-lo)/ref*100,2)+'%'],['成交均價',px(avg)],['成交筆數',cnt?nf(cnt,0)+' 筆':'－'],['本益比',eps?nf(p/eps,2)+' 倍':'不適用'],['昨收',px(ref)],['昨量',w(yv)],['量比',tv!=null&&el&&am?nf(tv/el/am,2)+' 倍':'－'],['昨量比',tv!=null&&yv?nf(tv/yv*100,1)+'%':'－']];
 $('.lg2',dlg).innerHTML=R.map(([a,b,k])=>`<div><dt>${a}</dt><dd class="${k||''}">${b}</dd></div>`).join('')}
// 預覽示範用的美股模擬資料（格式與 Alpaca 相同）
function simU(p){
 const q=new URLSearchParams(p.split('?')[1]),c=q.get('symbols'),base=S[c].close,now=+nowU(),T=pt(nyF,new Date(now)).d;if(p.startsWith('trades')){const b=simU(`bars?symbols=${c}&timeframe=3Min&feed=iex&start=${T}&end=${iso(now)}`).bars[c].pop();return{trades:{[c]:{t:iso(now-4000),p:b.c,s:100}}}}
 const e0=Date.parse(q.get('end')),iex=q.get('feed')==='iex',D=[];let z=[...c].reduce((s,x)=>s*31+x.charCodeAt(0),7)%2147483647;const rnd=()=>(z=z*48271%2147483647)/2147483647;
 let d=shift(T,-13),v=base*.985;for(;d<=T;d=shift(d,1))if(dow(d)%6)D.push(d);
 const out=[],dy=[];D.forEach(x=>{const n=NS(x),o0=Date.parse(x+'T14:30:00Z');let V=0;if(x===T)v=base*1.004;for(let s=0;s<n;s++){const o=v;v*=1+(rnd()-.495)*.0032;const h=Math.max(o,v)*(1+rnd()*.0007),l=Math.min(o,v)*(1-rnd()*.0007),k=Math.round((3e4+rnd()*9e4)*(s<8||s>n-8?2.6:1)*(c==='NVDA'?9:1)),t=o0+s*18e4;V+=k;if(t<=e0)out.push({t:iso(t),o:+o.toFixed(2),h:+h.toFixed(2),l:+l.toFixed(2),c:+v.toFixed(2),v:iex?Math.round(k*.03):k,n:Math.round(k/90),vw:+((h+l+v)/3).toFixed(2)})}
  if(D.indexOf(x)===D.length-2)v=base;dy.push({t:x+'T05:00:00Z',c:+v.toFixed(2),h:+(v*1.012).toFixed(2),l:+(v*.988).toFixed(2),v:V})});
 const od=[];for(let i=190,e=shift(T,-14);i>=0;i--){const x=shift(e,-i),m=base*(.99+.05*Math.sin(i/9));if(dow(x)%6)od.push({t:x+'T05:00:00Z',c:m,h:+(m*1.01).toFixed(2),l:+(m*.99).toFixed(2),v:1e7})}dy.unshift(...od);
 return{bars:{[c]:q.get('timeframe')==='1Day'?dy.filter(x=>x.t.slice(0,10)<T):out.filter(x=>x.t>=q.get('start'))}}}
// 以下只供預覽示範：產生與富果回傳格式相同的模擬資料
function sim(p){
 const c=code,base=S[c].close,D=today(),Y=shift(D,-1);let z=+c.replace(/\D/g,'')*7919%2147483647;const rnd=()=>(z=z*48271%2147483647)/2147483647,I=c===IX,tk=v=>{if(I)return+v.toFixed(2);const t=v>=1000?5:v>=500?1:v>=100?.5:v>=50?.1:.05;return+(Math.round(v/t)*t).toFixed(2)};
 const day=(d,s,n)=>{let v=s;const r=[];for(let i=0;i<n;i++){const o=tk(v);v*=1+(rnd()-.49)*(I?.0025:.006);const k=tk(v),h=tk(Math.max(o,k)*(1+rnd()*(I?.0007:.002))),l=tk(Math.min(o,k)*(1-rnd()*(I?.0007:.002))),m=540+i*3;r.push({date:`${d}T${String(m/60|0).padStart(2,'0')}:${String(m%60).padStart(2,'0')}:00.000+08:00`,open:o,high:h,low:l,close:k,volume:Math.round((60+rnd()*300)*(i<6?3:1))*(I?25e6:1)})}return r};
 const pre=day(Y,base*.99,90),bars=day(D,base*1.003,91);
 if(p.includes('timeframe=D'))return{data:Array.from({length:130},(_,i)=>130-i).map(n=>{const m=base*(.99+(I?.022:.045)*Math.sin(n/7));return{date:shift(D,-n),high:tk(m*1.006),low:tk(m*.994),close:n===1?base:tk(m),volume:(14000+n%6*900)*1000,turnover:(6200+n%6*300)*1e8}})};
 if(p.startsWith('historical'))return{data:pre};if(p.includes('candles'))return{data:bars};
 const l=bars[90],hi=Math.max(...bars.map(b=>b.high)),lo=Math.min(...bars.map(b=>b.low)),tv=bars.reduce((s,b)=>s+b.volume,0);
 return{date:D,previousClose:base,openPrice:bars[0].open,highPrice:hi,lowPrice:lo,lastPrice:l.close,change:l.close-base,changePercent:(l.close-base)/base*100,amplitude:(hi-lo)/base*100,total:I?{tradeValue:tv,bidVolume:9876543,askVolume:10234567}:{tradeVolume:tv,tradeVolumeAtBid:Math.round(tv*.47),tradeVolumeAtAsk:Math.round(tv*.51)},closeTime:Date.parse(D+'T13:30:00+08:00')*1000,...(I?{}:{lastTrade:{price:l.close,size:12,time:Date.parse(D+'T13:30:00+08:00')*1000}})}}
})();
