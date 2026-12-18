const CACHE='expense-v1.1.4';
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('expense-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  /* 網頁本身一律向網站拿最新版（不用瀏覽器暫存），離線時才用存起來的版本 */
  const page=r.mode==='navigate';
  e.respondWith(fetch(page?new Request(r.url,{cache:'no-store',credentials:'same-origin'}):r).then(res=>{const cp=res.clone();caches.open(CACHE).then(c=>c.put(page?'./':r,cp));return res;}).catch(()=>caches.match(page?'./':r).then(m=>m||caches.match('./'))));
});
