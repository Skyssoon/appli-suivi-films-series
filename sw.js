const C='suivi-v46',D='suivi-donnees',I='suivi-images',SHELL=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./icon-maskable-512.png'];
/* v38 : hors ligne. L'appli (index.html…) : réseau d'abord, mais si le réseau ne répond pas en 1,5 s, la copie enregistrée s'affiche (et la nouvelle version sera prise la fois suivante).
   Affiches TMDB (petites tailles w92 à w342) : gardées dans « suivi-images » (600 au plus, les plus anciennes supprimées). Grandes images : cache normal du navigateur.
   Données TMDB : gardées par l'appli elle-même (IndexedDB), pas ici. GitHub : jamais en cache. */
const IMAX=600, IRE=/^\/t\/p\/(w92|w154|w185|w300|w342)\//;
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==D&&x!==I).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET') return;
 if(u.hostname==='image.tmdb.org'&&IRE.test(u.pathname)) return e.respondWith(img(e.request));
 if(u.origin!==location.origin||u.pathname.endsWith('/__notif.json')) return; // TMDB, GitHub : jamais en cache ici
 e.respondWith(shell(e.request))});
function shell(req){return new Promise(res=>{let done=0; const ok=r=>{if(!done&&r){done=1;res(r)}};
 const old=()=>caches.match(req,{ignoreSearch:true}).then(r=>r||(req.mode==='navigate'?caches.match('./index.html'):null));
 const t=setTimeout(()=>old().then(ok),1500);
 fetch(req).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(req,c))} clearTimeout(t); ok(r)})
  .catch(()=>{clearTimeout(t); old().then(r=>{ok(r||Response.error())})})})}
let trimT=0;
async function img(req){const c=await caches.open(I), hit=await c.match(req.url); if(hit) return hit;
 try{const r=await fetch(req.url,{mode:'cors',credentials:'omit'}); if(r.ok){await c.put(req.url,r.clone()); clearTimeout(trimT); trimT=setTimeout(trim,20000)} return r}
 catch(e){return fetch(req)} /* sans CORS : affichée mais pas gardée hors ligne */}
async function trim(){const c=await caches.open(I), k=await c.keys(); for(let i=0;i<k.length-IMAX;i++) await c.delete(k[i])}
/* v35 : notifications appli fermée (Chrome ou Edge, appli installée) : nouveaux épisodes des séries suivies et sorties des films de la liste */
self.addEventListener('periodicsync',e=>{if(e.tag==='nouveautes') e.waitUntil(checkNews())});
self.addEventListener('notificationclick',e=>{e.notification.close(); const url=(e.notification.data&&e.notification.data.url)||'./';
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L) if('focus' in c) return c.focus(); return clients.openWindow(url)}))});
async function checkNews(){
 const c=await caches.open(D), r=await c.match('./__notif.json'); if(!r) return;
 const d=await r.json(); if(!d||!d.key) return;
 const t=new Date(), today=new Date(t-t.getTimezoneOffset()*6e4).toISOString().slice(0,10), since=new Date(Date.parse(today)-7*864e5).toISOString().slice(0,10);
 const ids=new Set(d.ids||[]), out=[];
 const api=async p=>{const u=new URL('https://api.themoviedb.org/3'+p), h={}; u.searchParams.set('language','fr-FR'); if(d.key.length>40) h.Authorization='Bearer '+d.key; else u.searchParams.set('api_key',d.key); const x=await fetch(u.toString(),{headers:h}); if(!x.ok) throw new Error(x.status); return x.json()};
 for(const s of (d.shows||[]).slice(0,60)){
  try{const x=await api('/tv/'+s.id), L=x.last_episode_to_air; if(!L||!(L.season_number>0)||!L.air_date||L.air_date<since||L.air_date>today) continue;
   const id='t'+s.id+':'+L.season_number+':'+L.episode_number; if(ids.has(id)||s.la==L.season_number+':'+L.episode_number) continue;
   ids.add(id); out.push(s.t+' : nouvel épisode S'+L.season_number+'.E'+L.episode_number)}catch(e){}
 }
 for(const m of (d.mv||[])){const id='m'+m.id; if(m.d&&m.d<=today&&m.d>=since&&!ids.has(id)){ids.add(id); out.push(m.t+' : sortie')}}
 if(!out.length) return;
 d.ids=[...ids].slice(-300); await c.put('./__notif.json',new Response(JSON.stringify(d),{headers:{'Content-Type':'application/json'}}));
 await self.registration.showNotification(out.length>1?out.length+' nouveautés':'Nouveauté',{body:out.slice(0,5).join('\n'),icon:'icon-192.png',badge:'icon-192.png',tag:'nouveautes',data:{url:'./#nouveautes'}});
}
