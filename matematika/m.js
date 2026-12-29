
function rm(el){renderMathInElement(el,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false,strict:false});
el.querySelectorAll('.katex').forEach(k=>{if(k.closest('.katex-display'))return;const w=document.createElement('span');w.className='m';k.parentNode.insertBefore(w,k);w.appendChild(k)})}
document.addEventListener('click',e=>{const b=e.target.closest('.ex button.nx');if(b){const x=b.parentNode,s=[...x.querySelectorAll('.st:not(.on)')];
if(s.length){s[0].classList.add('on');if(s.length===1){x.querySelector('.res').classList.add('on');b.textContent='Skrýt'}}
else if(x.querySelector('.res.on')){x.querySelectorAll('.st,.res').forEach(q=>q.classList.remove('on'));b.textContent='Ukázat krok'}
else{x.querySelector('.res').classList.add('on');b.textContent='Skrýt'}}
const t=e.target.closest('button[data-t]');if(t){document.querySelectorAll('.tab').forEach(q=>q.classList.toggle('on',q.id===t.dataset.t));document.querySelectorAll('button[data-t]').forEach(q=>q.classList.toggle('on',q===t));scrollTo(0,0)}});
rm(document.body);
