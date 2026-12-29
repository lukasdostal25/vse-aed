const NB='\u00a0';
const fmt=(x,d=0)=>{const [a,b]=Math.abs(x).toFixed(d).split('.');return (x<0&&+Math.abs(x).toFixed(d)!==0?'−':'')+a.replace(/\B(?=(\d{3})+$)/g,NB)+(b?','+b:'')};
const sum=a=>a.reduce((x,y)=>x+y,0),avg=a=>sum(a)/a.length;
function typo(el){const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(n.parentElement.closest('script,style,.katex'))continue;const t=n.data.replace(/(^|[\s(\u00a0])([ksvzouaiKSVZOUAI]) /g,'$1$2'+NB).replace(/(\d) (%|°C|Kč|let|ks|bodů|body)(?![\wá-ž])/g,'$1'+NB+'$2').replace(/ (=|≈) /g,NB+'$1'+NB);if(t!==n.data)n.data=t}}
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const xb='<span class="bar">x</span>';
const s=k=>({v:k}),sq=o=>({sup:o}),par=(...a)=>({par:a}),fr=(a,b)=>({frac:[a,b]}),rt=(...a)=>({sqrt:a});
const v=(k,sym,name,num,say,given)=>({k,sym,name,num,say,given:given??num});
const ICON={play:'<svg width="18" height="18"><path d="M4 2l12 7-12 7z"/></svg>',pause:'<svg width="18" height="18"><path d="M4 2h4v14H4zM11 2h4v14h-4z"/></svg>',back:'<svg width="18" height="18"><path d="M12 2L5 9l7 7 2-2-5-5 5-5z"/></svg>'};
function fit(el){const f=el.querySelector('.fx');if(!f)return;f.classList.remove('wrap');f.style.fontSize='27px';const a=f.parentElement.clientWidth-20;if(f.scrollWidth>a){f.style.fontSize=27*Math.max(f.querySelector('.frac')?.45:.62,a/f.scrollWidth*.95)+'px';if(f.scrollWidth>a)f.classList.add('wrap')}}
function player(el,n,draw,after){if(typeof el==='string')el=document.getElementById(el);let i=0,t=null;const stop=()=>{clearInterval(t);t=null};
 function r(dir){el.innerHTML=`<div class="seg">${Array.from({length:n},(_,j)=>`<i class="${j<=i?'on':''}"></i>`).join('')}</div>${draw(i)}<div class="ctl"><button aria-label="Předchozí krok" ${i?'':'disabled'}>${ICON.back}</button>${i<n-1?`<button aria-label="Přehrát nebo pozastavit">${t?ICON.pause:ICON.play}</button><button class="go">Další krok</button>`:'<button class="go">Přehrát znovu</button>'}</div>`;
  typo(el);fit(el);const b=el.querySelectorAll('.ctl button');b[0].onclick=()=>{stop();i--;r()};
  if(i<n-1){b[1].onclick=()=>{if(t)stop();else t=setInterval(()=>{i++;if(i>=n-1)stop();r(1)},2600);r()};b[2].onclick=()=>{stop();i++;r(1)}}else b[1].onclick=()=>{stop();i=0;r()};
  after&&after(el,i,dir)}
 r();addEventListener('resize',()=>fit(el));document.fonts.ready.then(()=>fit(el))}
function render(tok,ex,st){const one=o=>{if(typeof o==='string')return `<span>${o}</span>`;
  if(o.v){const i=ex.vars.findIndex(x=>x.k===o.v),x=ex.vars[i];return `<span class="slot c-${'bpi'[i%3]} ${st.full?'full':st.lit===i?'lit':''} ${st.lit>=0&&st.lit!==i?'off':''}" data-k="${x.k}"><span>${st.full?x.num:x.sym}</span></span>`}
  if(o.sup)return `<span class="par">${one(o.sup)}<sup class="pw">2</sup></span>`;
  if(o.par)return `<span class="par">(${o.par.map(one).join('')})</span>`;
  if(o.sqrt)return `<span class="par">${o.n===3?'∛':'√'}<span class="rad">${o.sqrt.map(one).join('')}</span></span>`;
  return `<span class="frac"><span>${o.frac[0].map(one).join('')}</span><span>${o.frac[1].map(one).join('')}</span></span>`};
 const ch=[];let cur='';for(const o of tok){cur+=one(o);if(o==='+'||o==='−'){ch.push(cur);cur=''}}if(cur)ch.push(cur);return ch.map(c=>`<span class="ch">${c}</span>`).join('')}
/* krokový příklad: {title,vars,formula,steps:[[věta,výpočet]],result,meaning,chart} */
function EX(id,ex){const nv=ex.vars.length,sub=nv+1,n=nv+ex.steps.length+3;
 player(id,n,i=>{const full=i>=sub,done=i===n-1,k=i-sub-1,lit=i>=1&&i<=nv?i-1:-1;
  const say=i===0?(ex.intro||'Tohle je vzorec. Každé písmeno zastupuje jednu hodnotu ze zadání.'):lit>=0?ex.vars[lit].say:i===sub?'Dosadíme čísla ze zadání na jejich místa.':done?ex.meaning:ex.steps[k][0];
  const under=i<=sub?ex.vars.map((x,j)=>`<div class="vr ${lit>=0&&lit!==j?'off':''}"><span class="tag c-${'bpi'[j%3]}"><span>${x.sym}</span></span><span>${x.name}</span><b data-g="${x.k}">${x.given}</b></div>`).join(''):ex.steps.slice(0,done?ex.steps.length:k+1).map((q,j)=>`<div class="ln ${!done&&j<k?'old':''} ${!done&&j===k?'in':''}"><small>${j+1}</small><span>${q[1]}</span></div>`).join('');
  return `<h3 class="ext">${ex.title}</h3><div class="plane"><div class="fx">${render(ex.formula,ex,{full,lit})}</div></div>${done?`<div class="res in">${ex.result.startsWith('≈')?'':'= '}${ex.result}</div><p class="say">${say}</p>${ex.chart?ex.chart():''}`:`<p class="say">${say}</p>`}${under}`},
 (el,i,dir)=>{if(i!==sub||!dir||RM)return;el.querySelectorAll('.fx .slot').forEach((sl,j)=>{const g=el.querySelector(`[data-g="${sl.dataset.k}"]`);if(!g)return;const a=g.getBoundingClientRect(),b=sl.getBoundingClientRect();sl.animate([{transform:`translate(${a.x-b.x}px,${a.y-b.y}px)`,opacity:0},{opacity:1,offset:.2},{transform:'none',offset:.85},{transform:'scale(1.12)',offset:.92},{transform:'none'}],{duration:720,delay:j*140,easing:'cubic-bezier(.77,0,.175,1)',fill:'backwards'})})})}
/* obrázkový příběh: kroky [[věta, svg]] */
const STORY=(id,title,arr)=>player(id,arr.length,i=>`<h3 class="ext">${title}</h3>${arr[i][1]}<p class="say in">${arr[i][0]}</p>`);
/* grafy */
const svg=(h,inner,label='Graf')=>`<svg class="ch1" viewBox="0 0 340 ${h}" role="img" aria-label="${label}">${inner}</svg>`;
const txt=(x,y,t,a='middle',f='currentColor')=>`<text x="${x}" y="${y}" text-anchor="${a}" style="fill:${f}">${t}</text>`;
function bars(lab,val,o={}){const m=Math.max(...val)*1.12,w=320/val.length,g=o.gap??6;return svg(190,val.map((q,i)=>{const h=q/m*140,x=10+i*w,c=o.hi===i?'var(--pink)':'var(--blue)';return `<rect x="${x+g/2}" y="${160-h}" width="${w-g}" height="${h}" rx="${g>2?5:1}" fill="${c}"/>`+txt(x+w/2,154-h,o.fmt?o.fmt(q):fmt(q))+txt(x+w/2,178,lab[i])}).join('')+(o.line!=null?`<line x1="${o.line}" x2="${o.line}" y1="8" y2="160" stroke="var(--pink)" stroke-width="3"/>`+txt(o.line,188,o.lineText||''):''))}
function line(series,o={}){const all=series.flatMap(q=>q.y.filter(z=>z!=null)),lo=o.lo??Math.min(...all),hi=Math.max(...all),n=series[0].y.length,X=i=>24+i*(292/(n-1)),Y=q=>150-(q-lo)/(hi-lo||1)*125;
 return svg(180,[lo,hi].map(q=>`<line x1="24" x2="316" y1="${Y(q)}" y2="${Y(q)}" stroke="var(--mut)" stroke-dasharray="2 5"/>`+txt(24,Y(q)-5,fmt(q,o.d||0),'start','var(--mut)')).join('')+series.map(q=>{const p=q.y.map((z,i)=>z==null?null:`${X(i)},${Y(z)}`).filter(Boolean);const last=p[p.length-1].split(',');return `<polyline points="${p.join(' ')}" fill="none" stroke="${q.c||'var(--blue)'}" stroke-width="${q.w||4}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="5.5" fill="${q.c||'var(--blue)'}"/>`}).join('')+(o.x?o.x.map((t,i)=>t?txt(X(i),170,t):'').join(''):''))+`<p>${series.filter(q=>q.name).map(q=>`<b>${q.name}</b>`).join(', ')}</p>`}
function scatter(pts,o={}){const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x0=o.x0??Math.min(...xs)-1,x1=o.x1??Math.max(...xs)+1,y0=o.y0??Math.min(...ys)-1,y1=o.y1??Math.max(...ys)+1,X=q=>30+(q-x0)/(x1-x0)*296,Y=q=>160-(q-y0)/(y1-y0)*145;
 let g=`<line x1="30" x2="326" y1="160" y2="160" stroke="var(--line)"/><line x1="30" x2="30" y1="15" y2="160" stroke="var(--line)"/>`;
 if(o.mean){g+=`<line x1="${X(avg(xs))}" x2="${X(avg(xs))}" y1="15" y2="160" stroke="var(--mut)" stroke-dasharray="3 5"/><line x1="30" x2="326" y1="${Y(avg(ys))}" y2="${Y(avg(ys))}" stroke="var(--mut)" stroke-dasharray="3 5"/>`}
 if(o.reg){const [a,b]=o.reg;g+=`<line x1="${X(x0)}" x2="${X(x1)}" y1="${Y(a+b*x0)}" y2="${Y(a+b*x1)}" stroke="var(--pink)" stroke-width="3"/>`}
 g+=pts.map(p=>`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="6" fill="var(--blue)" opacity=".75"/>`).join('');
 return svg(186,g+txt(326,178,o.xl||'x','end')+txt(34,12,o.yl||'y','start'))}
function box(min,q1,med,q3,max,out=[],o={}){const lo=Math.min(min,...out,o.lo??min),hi=Math.max(max,...out,o.hi??max),X=q=>20+(q-lo)/(hi-lo)*300;
 return svg(100,`<line x1="${X(min)}" x2="${X(q1)}" y1="45" y2="45" stroke="currentColor" stroke-width="2"/><line x1="${X(q3)}" x2="${X(max)}" y1="45" y2="45" stroke="currentColor" stroke-width="2"/><rect x="${X(q1)}" y="22" width="${X(q3)-X(q1)}" height="46" fill="var(--blue)" fill-opacity=".18" stroke="var(--blue)" stroke-width="2"/><line x1="${X(med)}" x2="${X(med)}" y1="22" y2="68" stroke="var(--blue)" stroke-width="5"/>`+[min,max].map(q=>`<line x1="${X(q)}" x2="${X(q)}" y1="32" y2="58" stroke="currentColor" stroke-width="2"/>`+txt(X(q),88,fmt(q,q%1?2:0))).join('')+[q1,q3].map(q=>txt(X(q),14,fmt(q,q%1?2:0))).join('')+out.map(q=>`<circle cx="${X(q)}" cy="45" r="5" fill="var(--pink)"/>`+txt(X(q),88,fmt(q))).join(''),'Krabicový graf')}
/* kvíz: [otázka,[možnosti],index správné,vysvětlení] */
function QUIZ(id,list,onpick){const el=document.getElementById(id);list.forEach((q,n)=>{const d=document.createElement('div');d.className='card q';
 const ord=q[1].map((_,i)=>i).sort((a,b)=>((a*7+n*3+1)%q[1].length)-((b*7+n*3+1)%q[1].length)||a-b);
 d.innerHTML=`<div class="qt">${n+1}. ${q[0]}</div>`+ord.map((i,j)=>`<button class="opt" data-i="${i}"><i>${'ABCD'[j]}</i><span>${q[1][i]}</span></button>`).join('')+`<div class="ex">${q[3]||''}</div>`;
 d.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;d.classList.add('done');d.querySelectorAll('.opt').forEach(o=>{o.disabled=true;if(+o.dataset.i===q[2]){o.classList.add('good');o.querySelector('i').textContent='✓'}});if(i!==q[2]){b.classList.add('bad');b.querySelector('i').textContent='✗'}onpick&&onpick(i===q[2])});
 el.appendChild(d)});typo(el)}
addEventListener('DOMContentLoaded',()=>{window.renderMathInElement&&renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\(',right:'\\)',display:false}]});typo(document.body);document.fonts.ready.then(()=>document.querySelectorAll('.kf').forEach(k=>{const h=k.querySelector('.katex');if(!h)return;const a=k.clientWidth-24,w=h.getBoundingClientRect().width;if(w>a)h.style.fontSize=Math.max(.7,a/w*1.08)+'em'}));document.addEventListener('click',e=>{if(e.target.matches('figure img')){const z=document.createElement('div');z.className='zoom';z.innerHTML=`<img src="${e.target.src}" alt="">`;z.onclick=()=>z.remove();document.body.appendChild(z)}else if(e.target.closest('.zoom'))e.target.closest('.zoom').remove()})});

document.addEventListener('click',e=>{const b=e.target.closest('.vzt button');if(!b)return;const w=b.closest('.vzw'),bs=[...b.parentNode.children],open=b.getAttribute('aria-expanded')!=='true';
w.querySelectorAll('.vzp').forEach((p,i)=>{const on=open&&bs[i]===b;p.hidden=!on;bs[i].setAttribute('aria-expanded',on)})});

if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
