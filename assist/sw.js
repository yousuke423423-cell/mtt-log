/* MTT ASSIST: lets the app open with no connection.
   With a connection every file still comes from the network, so a new version is never held back. What was fetched is kept,
   and the kept copy is used only when the network does not answer (or answers too slowly, or with an error).
   version.json is never kept: it is how the app learns that a new version exists. */
const C='mtt-assist-v1',SCOPE=self.registration.scope,HOME=new URL(SCOPE).pathname;
const CORE=['./','manifest.webmanifest','icon-192.png','icon-180.png','favicon-32.png','ranges.enc'];
// one kept copy per file whatever the query (?v=…, ?r=…); every way of opening the app shares the copy of the page
const keyOf=(u,nav)=>{u=new URL(u,SCOPE);u.search='';u.hash='';if(nav||u.pathname===HOME+'index.html')u.pathname=HOME;return u.href};
// a page may not be answered with a response that followed a redirect, so such a response is copied into a plain one
const clean=async r=>r&&r.redirected?new Response(await r.blob(),{status:r.status,statusText:r.statusText,headers:r.headers}):r;
self.addEventListener('install',e=>{e.waitUntil(caches.open(C)
  .then(c=>Promise.all(CORE.map(p=>fetch(new Request(new URL(p,SCOPE).href,{cache:'reload'})).then(r=>r.ok?c.put(keyOf(p),r):null).catch(()=>null))))
  .then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys()
  .then(ks=>Promise.all(ks.filter(k=>k.startsWith('mtt-assist-')&&k!==C).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(SCOPE)||/\/(version\.json|sw\.js)$/.test(u.pathname))return;
  // whatever goes wrong in here, the request is handed to the network as if this file did not exist
  e.respondWith((async()=>{try{const nav=req.mode==='navigate',k=keyOf(req.url,nav),c=await caches.open(C),held=await c.match(k);
    // always ask the server itself (the browser's own short-lived copy could be an older version than the one kept here)
    const net=fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(clean).then(r=>{if(r&&r.ok&&r.type==='basic')c.put(k,r.clone()).catch(()=>{});return r});
    if(!held)return net;                                   // nothing kept yet: only the network can answer
    net.catch(()=>{});                                     // a late failure after the kept copy was used is not an error
    const slow=new Promise(done=>setTimeout(()=>done(null),nav?3500:6000));
    try{const r=await Promise.race([net,slow]);if(r&&r.ok)return r}catch(_){}
    return held}catch(_){return fetch(req)}})())});
