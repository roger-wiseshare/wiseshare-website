(()=>{
const REPO='https://github.com/roger-wiseshare/wiseshare-website/issues/new',KEY='daily_tracking_edit',L={tw:'台股',us:'美股'},MAX=25,RE={tw:/^\d{4,6}[A-Z]?$/,us:/^[A-Z]{1,5}([.-][A-Z])?$/};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const rows={tw:{},us:{}};
for(const m in L)$$(`#${m} tbody tr`).forEach(t=>{const c=t.cells[0].textContent.trim();rows[m][c]={name:t.cells[1].textContent.trim(),els:[t,...$$(`#move .r[data-m="${m}"]`).filter(r=>r.dataset.c===c)]}});
let S={add:[],del:[],sent:false};
try{S=Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const has=(a,m,c)=>a.some(x=>x[0]===m&&x[1]===c);
S.add=S.add.filter(([m,c])=>L[m]&&RE[m].test(c)&&!rows[m][c]);S.del=S.del.filter(([m,c])=>L[m]&&rows[m][c]);
const bar=$('#pend');
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function count(m){return Object.keys(rows[m]).length-S.del.filter(x=>x[0]===m).length+S.add.filter(x=>x[0]===m).length}
function draw(){
  for(const m in L){for(const c in rows[m])rows[m][c].els.forEach(e=>e.hidden=has(S.del,m,c));$$(`[data-n="${m}"]`).forEach(e=>e.textContent=count(m))}
  const all=[...S.add.map(x=>['add',...x]),...S.del.map(x=>['del',...x])];bar.hidden=!all.length;if(!all.length)S.sent=false;
  const box=$('.chips',bar);box.replaceChildren(...all.map(([k,m,c])=>{const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=`${k==='add'?'新增':'刪除'}${L[m]} ${c}${k==='del'?' '+rows[m][c].name:''} ✕`;b.setAttribute('aria-label',`取消${k==='add'?'新增':'刪除'} ${c}`);b.onclick=()=>{S[k]=S[k].filter(x=>!(x[0]===m&&x[1]===c));S.sent=false;save();draw()};return b}));
  $('.go',bar).href=REPO+'?title='+encodeURIComponent('追蹤清單變更')+'&body='+encodeURIComponent(all.map(([k,m,c])=>`${k==='add'?'新增':'刪除'}${L[m]} ${c}`).join('\n'));
  $('.st',bar).textContent=S.sent?'已開啟 GitHub。按下「Create」後才算送出，下一次每日更新時生效。':'尚未送出。送出時會開啟 GitHub，請登入後按「Create」。';
}
$('.go',bar).addEventListener('click',()=>{S.sent=true;save();setTimeout(draw,0)});
$('.clr',bar).onclick=()=>{S={add:[],del:[],sent:false};save();draw()};
for(const m in L){
  const sec=$('#'+m),form=$('form',sec),inp=$('input',form),msg=$('.msg',form),ab=$('[data-a=add]',sec),db=$('[data-a=del]',sec);
  $('.ed',sec).hidden=false;
  ab.onclick=()=>{form.hidden=!form.hidden;ab.setAttribute('aria-expanded',!form.hidden);msg.textContent='';if(!form.hidden)inp.focus()};
  form.onsubmit=e=>{e.preventDefault();const c=inp.value.trim().toUpperCase();
    if(!RE[m].test(c))return msg.textContent=m==='tw'?'請輸入 4～6 碼台股代號，例如 2330。':'請輸入美股代號，例如 NVDA。';
    if(has(S.del,m,c)){S.del=S.del.filter(x=>!(x[0]===m&&x[1]===c));msg.textContent=`已恢復 ${c}。`}
    else if(rows[m][c]||has(S.add,m,c))return msg.textContent=`${c} 已在清單中。`;
    else if(count(m)>=MAX)return msg.textContent=`${L[m]}最多 ${MAX} 檔，請先刪除其他個股。`;
    else{S.add.push([m,c]);msg.textContent=`已加入待送出清單：${c}。`}
    S.sent=false;inp.value='';save();draw()};
  $$('tbody tr',sec).forEach(t=>{const c=t.cells[0].textContent.trim(),b=document.createElement('button');b.type='button';b.className='x';b.textContent='刪除';b.setAttribute('aria-label',`刪除 ${c} ${rows[m][c].name}`);
    b.onclick=()=>{if(count(m)<=1)return;S.del.push([m,c]);S.sent=false;save();draw()};t.cells[0].append(b)});
  db.onclick=()=>{const on=sec.classList.toggle('deling');db.textContent=on?'完成刪除':'刪除個股';db.setAttribute('aria-pressed',on);if(on)$('.scroll',sec).scrollLeft=0};
}
draw();
})();
