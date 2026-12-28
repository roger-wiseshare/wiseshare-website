(()=>{
const D=/*DATA*/[],LV=/*LV*/[],box=document.getElementById('kc'),read=document.getElementById('kr'),btns=[...document.querySelectorAll('#taiex [data-d]')];
const ma=(k,n)=>D.map((_,i)=>i<n-1?null:D.slice(i-n+1,i+1).reduce((s,r)=>s+r[k],0)/n),M5=ma(4,5),M10=ma(4,10),V5=ma(5,5),I5={6:ma(6,5),7:ma(7,5)};
const F=(v,d=2)=>v==null?'－':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),day=s=>+s.slice(5,7)+'/'+ +s.slice(8);
let N=matchMedia('(max-width:700px)').matches?60:120,G;
function step(r,n){const p=10**Math.floor(Math.log10(r/n));return[1,2,2.5,5,10].map(k=>k*p).find(s=>r/s<=n)}
function info(i){const r=D[i],p=D[i-1],c=p?r[4]-p[4]:0,k=c>0?'pu':c<0?'pd':'';
 read.innerHTML=`<span class="kt">日 K 線 <i class="m5">━ MA5</i> <i class="m10">━ MA10</i></span><b>${r[0].replace(/-/g,'/')}</b><span>開 ${F(r[1])}</span><span>高 ${F(r[2])}</span><span>低 ${F(r[3])}</span><span>收 <b class="${k}">${F(r[4])}（${c>=0?'+':''}${F(c/p[4]*100)}%）</b></span><span class="m5">MA5 ${F(M5[i])}</span><span class="m10">MA10 ${F(M10[i])}</span>`;
 const S=v=>(v>0?'+':'')+F(v),T=(id,h)=>document.getElementById(id).innerHTML=h,sm=box.clientWidth<620,L=t=>sm?'':t+' ';
 T('rv',`<tspan class="tw" dx="${sm?8:18}">${L('成交')}${F(r[5],0)}</tspan><tspan class="t5" dx="${sm?7:12}">${L('量 MA5')}${F(V5[i],0)}</tspan><tspan class="to" dx="${sm?7:12}">${L('OBV')}${F(r[8],0)}</tspan>`);
 [['外資',6],['投信',7]].forEach(([n,k])=>T('r'+k,`${sm?'':`<tspan class="tw" dx="18">${n} </tspan>`}<tspan class="${r[k]>0?'pu':r[k]<0?'pd':'tw'}" dx="${sm?10:0}">${S(r[k])}</tspan><tspan class="t5" dx="${sm?8:12}">MA5 ${S(I5[k][i])}</tspan>`))}
function draw(){
 const w=Math.floor(box.clientWidth);if(!w)return;
 const sm=w<620,H=sm?250:340,VH=sm?80:110,T=24,gap=34,R=sm?50:60,pw=w-R,s=D.length-N,A=D.slice(s),cw=pw/N,bw=Math.max(2,Math.floor(cw*.68)),X=i=>(i+.5)*cw;
 let hi=0,lo=0;A.forEach((r,i)=>{if(r[2]>A[hi][2])hi=i;if(r[3]<A[lo][3])lo=i});
 const ls=[...LV.filter(v=>v).map(v=>v[1]),...M5.slice(s),...M10.slice(s)].filter(v=>v!=null),mx=Math.max(A[hi][2],...ls),mn=Math.min(A[lo][3],...ls),pd=(mx-mn)*.07,a=mx+pd,b=mn-pd,Y=v=>T+(a-v)/(a-b)*H,v0=T+H+gap,vm=Math.max(...A.map(r=>r[5]))*1.05,VY=v=>v0+VH-v/vm*VH,ph=sm?58:76,pg=32,vb=v0+VH+2*(ph+pg),tot=vb+24,ov=A.map(r=>r[8]),om=Math.min(...ov),ox=Math.max(...ov),OY=v=>v0+VH-6-(v-om)/(ox-om||1)*(VH-14);
 let o='',tt='';const st=step(a-b,sm?5:6);
 for(let v=Math.ceil(b/st)*st;v<a;v+=st)o+=`<line class="g" x1="0" x2="${pw}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pw+6}" y="${Y(v)+4}">${F(v,0)}</text>`;
 const vs=vm<=25000?5000:step(vm,4);for(let v=vs;v<vm*.9;v+=vs)o+=`<line class="g" x1="0" x2="${pw}" y1="${VY(v)}" y2="${VY(v)}"/><text x="${pw+6}" y="${VY(v)+4}">${F(v,0)}</text>`;
 o+=`<line class="ax" x1="0" x2="${pw}" y1="${v0+VH}" y2="${v0+VH}"/>`;tt+=`<text class="ti" x="0" y="${v0-9}">成交金額${w<340?'':'（億元）'}<tspan class="t5" dx="${sm?2:6}">━ 量 MA5</tspan><tspan class="to" dx="${sm?5:10}">━ OBV</tspan><tspan id="rv"></tspan></text>`;
 let last=-99;A.forEach((r,i)=>{if(i&&r[0].slice(5,7)!==A[i-1][0].slice(5,7)&&X(i)-last>40&&X(i)<pw-22){last=X(i);o+=`<line class="g" x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${vb}"/><text x="${X(i)}" y="${tot-6}" text-anchor="middle">${+r[0].slice(5,7)} 月</text>`}});
 A.forEach((r,i)=>{const c=r[4]>=r[1]?'u':'d',x=X(i),t=Y(Math.max(r[1],r[4])),h=Math.max(1,Math.abs(Y(r[1])-Y(r[4])));
  o+=`<line class="${c}" x1="${x}" x2="${x}" y1="${Y(r[2])}" y2="${Y(r[3])}"/><rect class="${c}" x="${x-bw/2}" y="${t}" width="${bw}" height="${h}"/><rect class="${c} vo" x="${x-bw/2}" y="${VY(r[5])}" width="${bw}" height="${v0+VH-VY(r[5])}"/>`});
 [['外資',6],['投信',7]].forEach(([n,k],j)=>{const p=v0+VH+pg+j*(ph+pg),q=A.map(r=>r[k]),m=Math.max(0,...q),l=Math.min(0,...q),PY=v=>p+(m-v)/(m-l||1)*ph,z=step(m-l,4);
  for(let v=Math.ceil(l/z)*z;v<=m;v+=z)o+=`<line class="${Math.abs(v)<1e-6?'ax':'g'}" x1="0" x2="${pw}" y1="${PY(v)}" y2="${PY(v)}"/><text x="${pw+6}" y="${PY(v)+4}">${F(v||0,0)}</text>`;
  tt+=`<text class="ti" x="0" y="${p-9}">${n}買賣超（億元）<tspan class="t5" dx="6">━ MA5</tspan><tspan id="r${k}"></tspan></text>`;
  q.forEach((v,i)=>{if(v)o+=`<rect class="${v>0?'u':'d'}" x="${X(i)-bw/2}" y="${PY(Math.max(v,0))}" width="${bw}" height="${Math.max(1,Math.abs(PY(v)-PY(0)))}"/>`});
  o+=`<polyline class="l5" points="${I5[k].slice(s).map((v,i)=>v==null?'':X(i).toFixed(1)+','+PY(v).toFixed(1)).join(' ')}"/>`});
 const path=(L,y,c)=>{const q=[];L.slice(s).forEach((v,i)=>{if(v!=null)q.push(X(i).toFixed(1)+','+y(v).toFixed(1))});return`<polyline class="${c}" points="${q.join(' ')}"/>`};
 o+=path(M10,Y,'l10')+path(M5,Y,'l5')+path(V5,VY,'l5')+path(D.map(r=>r[8]),OY,'lo');
 const tag=(i,v,t,up)=>{const x=X(i),y=Y(v),e=x<95?'start':x>pw-95?'end':'middle';return`<circle class="pt" cx="${x}" cy="${y}" r="3"/><text class="tg" x="${x}" y="${up?y-9:y+18}" text-anchor="${e}">${t} ${F(v)}（${day(A[i][0])}）</text>`};
 LV.forEach((v,i)=>{if(v)o+=`<line class="lv" x1="0" x2="${pw}" y1="${Y(v[1])}" y2="${Y(v[1])}"/><text class="tg" x="2" y="${Y(v[1])-7}">${i?'支撐':'壓力'} ${F(v[1])}</text>`});
 o+=tag(hi,A[hi][2],'最高',1)+tag(lo,A[lo][3],'最低',0)+`<line id="kx" class="cx" y1="${T}" y2="${vb}" visibility="hidden"/><g id="ky" visibility="hidden"><line class="cx" x1="0" x2="${w-60}" y1="0" y2="0"/><rect class="kl" x="${w-60}" y="-10" width="60" height="20" rx="3"/><text class="ct" x="${w-30}" y="4" text-anchor="middle"></text></g>`+tt;
 box.innerHTML=`<svg width="${w}" height="${tot}" viewBox="0 0 ${w} ${tot}" role="img" aria-label="加權指數近 ${N} 個交易日 K 線圖，最高 ${F(A[hi][2])}，最低 ${F(A[lo][3])}，最新收盤 ${F(A[N-1][4])}">${o}</svg>`;
 G={s,cw,X,Y};btns.forEach(b=>b.setAttribute('aria-pressed',+b.dataset.d===N));info(D.length-1)}
btns.forEach(b=>b.onclick=()=>{N=+b.dataset.d;draw()});
const mv=e=>{const i=Math.min(N-1,Math.max(0,Math.floor((e.clientX-box.getBoundingClientRect().left)/G.cw))),l=document.getElementById('kx'),h=document.getElementById('ky'),v=D[G.s+i][4];l.setAttribute('x1',G.X(i));l.setAttribute('x2',G.X(i));l.setAttribute('visibility','visible');h.setAttribute('transform',`translate(0 ${G.Y(v)})`);h.setAttribute('visibility','visible');h.lastChild.textContent=F(v);info(G.s+i)};
box.addEventListener('pointermove',mv);box.addEventListener('pointerdown',mv);box.addEventListener('pointerleave',()=>{['kx','ky'].forEach(k=>document.getElementById(k).setAttribute('visibility','hidden'));info(D.length-1)});
let ow=0;new ResizeObserver(()=>{if(box.clientWidth!==ow){ow=box.clientWidth;draw()}}).observe(box);
})();
