(()=>{const D=JSON.parse(document.getElementById('enc').textContent),K='m4key:'+D.s;
const u=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function open_(raw){const k=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
const p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(D.i)},k,u(D.c))));
document.body.innerHTML=p.h;
for(const src of p.j){await new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.body.appendChild(s)})}
for(const t of p.x){const s=document.createElement('script');s.textContent=t;document.body.appendChild(s)}
if(location.hash){const e=document.getElementById(location.hash.slice(1));if(e)e.scrollIntoView()}}
const get=()=>{try{return localStorage.getItem(K)}catch(e){return null}};
document.getElementById('lock').addEventListener('submit',async e=>{e.preventDefault();const err=document.getElementById('err');err.textContent='Odemykám…';
try{const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(document.getElementById('pw').value.trim()),'PBKDF2',false,['deriveBits']);
const raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:u(D.s),iterations:600000},base,256));
await open_(raw);try{localStorage.setItem(K,btoa(String.fromCharCode(...raw)))}catch(x){}}catch(x){err.textContent='Špatné heslo.'}});
const s=get();if(s)open_(u(s)).catch(()=>{});})();
