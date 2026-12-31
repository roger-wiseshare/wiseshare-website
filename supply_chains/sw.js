// 概念股供應鏈：連得上網一律拿最新版，離線時才用上次存下的內容
const CACHE='supply-chains-v1.9.1';
const CORE=['./','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','flow.json','quotes.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('supply-chains-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  const key=(u.origin+u.pathname).replace(/\/index\.html$/,'/'); // 不分網址後面的參數，只存一份
  e.respondWith(fetch(r.url,{cache:'no-cache',credentials:'same-origin'}).then(res=>{
    if(res.ok){const cp=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(key,cp)));}
    return res;
  }).catch(async err=>{
    const c=await caches.open(CACHE),m=await c.match(key)||(r.mode==='navigate'&&await c.match(self.registration.scope));
    if(m)return m;throw err;
  }));
});
