const D=[];
let tab='p',listY=0,dirty=false,sdirty=false,mode='new',target=null,db=makeDb(window.CONFIG),queue=Promise.resolve();
const LV=['','Facile','Media','Impegnativa'];
const VIEWS={A:'?',B:'?vista=mappa',C:'?vista=calendario',E:'?vista=clic'};
let V={mappa:'B',calendario:'C',clic:'E'}[new URLSearchParams(location.search).get('vista')]||'A',open_=null,vi=0,sort=['driveMin',1],maps=[],more=false,shown=false,pick=null;
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uniq=a=>[...new Set(a)].sort();
const rng=(x,k)=>{const a=x.variants.map(v=>v[k]),m=Math.min(...a),M=Math.max(...a);return m===M?m:m+'–'+M};
const lvl=x=>x.level?`<span class="badge lv${x.level}">${LV[x.level]}</span>`:'—';
const tags=a=>a.map(t=>`<span class="tag">${esc(t)}</span>`).join('');
const short=a=>a.length?tags(a.slice(0,1))+(a.length>1?`<span class="tag" title="${esc(a.slice(1).join(', '))}">+${a.length-1}</span>`:''):'';
const shapes=x=>uniq(x.variants.map(v=>v.shape||'—')).join(', ');
const allTopics=()=>uniq(D.flatMap(x=>x.topics));

// chip = scelta multipla (basta una delle voci scelte); range = valore massimo; yn = sì/no
const MAIN=[
 {k:'zone',l:'Zona',o:()=>uniq(D.filter(x=>!x.empty&&x.zone!=='—').map(x=>x.zone)),get:x=>[x.zone]},
 {k:'level',l:'Livello',o:()=>LV.slice(1),get:x=>[LV[x.level]]},
 {k:'shape',l:'Percorso',o:()=>['Anello','Andata e ritorno','Traversata'],get:x=>x.variants.map(v=>v.shape)},
 {k:'km',l:'Km fino a',range:[4,16,1,'km'],get:x=>Math.min(...x.variants.map(v=>v.km))},
 {k:'up',l:'Dislivello fino a',range:[100,800,50,'m'],get:x=>Math.min(...x.variants.map(v=>v.up))},
 {k:'hours',l:'Durata fino a',range:[2,8,.5,'ore'],get:x=>x.hours},
 {k:'season',l:'Stagione',o:()=>['Primavera','Estate','Autunno','Inverno'],get:x=>x.seasons},
 {k:'status',l:'Stato',o:()=>['Idea','Provata','Pronta','Accantonata'],get:x=>[x.status]}];
const MORE=[
 {k:'topic',l:'Argomenti',o:allTopics,get:x=>x.topics},
 {k:'activity',l:'Attività',o:()=>uniq(D.filter(x=>!x.empty).map(x=>x.activity)),get:x=>[x.activity]},
 {k:'drive',l:'Auto da Catania fino a',range:[30,100,5,'min'],get:x=>x.driveMin},
 {k:'water',l:'Acqua',yn:1,get:x=>x.water},
 {k:'kids',l:'Bambini',yn:1,get:x=>x.kids}];
const ALL=[...MAIN,...MORE];
let F={},q='';
const match=x=>x.name.toLowerCase().includes(q.trim().toLowerCase())&&ALL.every(f=>{const v=F[f.k];
 if(v===undefined)return true;
 if(f.range)return !x.empty&&f.get(x)<=v;
 if(f.yn)return !x.empty&&f.get(x)===(v==='Sì');
 return f.get(x).some(a=>v.includes(a))});
const list=()=>D.filter(match);

function control(f){
 if(f.range){const[min,max,step,u]=f.range,v=F[f.k]??max;return `<div class="group"><b>${f.l}: <output id="o-${f.k}">${F[f.k]===undefined?'qualsiasi':v+' '+u}</output></b><input type="range" data-r="${f.k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${f.l}"></div>`}
 if(f.yn)return `<div class="group"><b>${f.l}</b>${['Sì','No'].map(o=>`<button class="chip ${F[f.k]===o?'on':''}" data-yn="${f.k}" data-o="${o}">${o}</button>`).join('')}</div>`;
 return `<div class="group"><b>${f.l}</b>${f.o().map(o=>`<button class="chip ${F[f.k]?.includes(o)?'on':''}" data-c="${f.k}" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>`}
const moreCount=()=>MORE.filter(f=>F[f.k]!==undefined).length;
function panel(){return `<aside class="filters"><input type="search" id="q" placeholder="Cerca per nome" value="${esc(q)}"><details id="allf" ${innerWidth>700||shown?'open':''}><summary>Filtri</summary>${MAIN.map(control).join('')}<details id="moref" ${more?'open':''}><summary id="mores">Altri filtri</summary>${MORE.map(control).join('')}</details><button data-reset>Azzera filtri</button></details></aside>`}

const narrow=()=>innerWidth<=700;
function card(x,cls){return `<div class="card ${cls} bg${x.level}" data-x="${D.indexOf(x)}" tabindex="0"><b class="one">${esc(x.name)}</b>${x.empty?'<i>Idea</i>':`<div>${x.level?lvl(x):''}${cls==='mcard'?` <span class="badge">${x.status}</span>`:''}</div><div class="one">${x.activity} · ${cls==='mcard'?x.zone+' · ':''}${shapes(x)}</div><div class="one">${rng(x,'km')} km · +${rng(x,'up')} m · ${x.driveMin} min${cls==='mcard'&&x.hours!=='—'?' · '+x.hours+' ore':''}</div>${cls==='mcard'?`<div class="one">${short(x.topics)}</div>`:''}`}</div>`}
function activeChips(){const out=[],chip=(k,o,label)=>out.push(`<button data-off="${k}" data-o="${esc(o)}" aria-label="Togli il filtro ${esc(label)}">${esc(label)} ✕</button>`);
 if(q.trim())chip('q','',`Nome: ${q.trim()}`);
 ALL.forEach(f=>{const v=F[f.k];if(v===undefined)return;if(f.range)chip(f.k,'',`${f.l} ${v} ${f.range[3]}`);else if(f.yn)chip(f.k,'',`${f.l}: ${v}`);else v.forEach(o=>chip(f.k,o,o))});
 return out.join('')}
const COLS=[['name','Esperienza'],['activity','Attività'],['zone','Zona'],['shape','Percorso'],['km','Km'],['up','D+'],['driveMin','Da Catania'],['hours','Ore'],['level','Livello'],['status','Stato']];
function results(){const l=list(),n=moreCount();$('#mores').textContent='Altri filtri'+(n?` (${n} attivi)`:'');$('#count').innerHTML=`<b>${l.length}</b> di ${D.length} esperienze`;$('#active').innerHTML=activeChips();
 maps.forEach(m=>m.remove());maps=[];
 const g=x=>x[sort[0]]??x.variants[0][sort[0]];l.sort((a,b)=>(!!a.empty-!!b.empty)||(g(a)>g(b)?1:g(a)<g(b)?-1:0)*sort[1]);
 if(V==='A'&&narrow()){$('#res').innerHTML=`<label class="f">Ordina per<select id="msort">${COLS.filter(c=>c[0]!=='shape').map(c=>`<option value="${c[0]}" ${sort[0]===c[0]?'selected':''}>${c[1]==='D+'?'Dislivello':c[1]}</option>`).join('')}</select></label>${l.map(x=>card(x,'mcard')).join('')}`;return}
 if(V==='A'){$('#res').innerHTML=`<div class="scroll"><table><thead><tr>${COLS.map(c=>`<th data-s="${c[0]}">${c[1]} ${sort[0]===c[0]?(sort[1]>0?'▲':'▼'):''}</th>`).join('')}</tr></thead><tbody>${l.map(x=>`<tr class="bg${x.level}" data-x="${D.indexOf(x)}">${x.empty?`<td><div class="name">${esc(x.name)}</div></td><td colspan="9"><i>Idea</i></td>`:`<td><div class="name" title="${esc(x.name)}">${esc(x.name)}</div><div class="one">${short(x.topics)}</div></td><td>${x.activity}</td><td>${x.zone}</td><td>${shapes(x)}</td><td>${rng(x,'km')}</td><td>${rng(x,'up')}</td><td>${x.driveMin} min</td><td>${x.hours}</td><td>${lvl(x)}</td><td><span class="badge">${x.status}</span></td>`}</tr>`).join('')}</tbody></table></div>`;return}
 $('#res').innerHTML=`<div class="mapview"><div id="bmap"></div><div class="list">${l.map(x=>card(x,'')).join('')}</div></div>`;
 const m=mkmap('bmap'),layers={},pts=[];
 const hl=(i,on)=>{const y=layers[i];if(!y)return;y.line.setStyle({color:on?'#17181a':'#c4471d',weight:on?7:3});y.pin.setRadius(on?15:9);if(on){y.line.bringToFront();y.pin.bringToFront()}};
 l.filter(x=>!x.empty).forEach(x=>{const i=D.indexOf(x),ll=x.variants[0].pts.map(a=>[a[0],a[1]]),el=document.createElement('div');
  el.innerHTML=`<b>${esc(x.name)}</b><p>${lvl(x)} ${rng(x,'km')} km</p><button class="primary">Apri scheda</button>`;el.querySelector('button').onclick=()=>openCard(i);
  const line=L.polyline(ll,{color:'#c4471d'}).addTo(m),pin=L.circleMarker(ll[0],{radius:9,color:['#6b7280','#2e9e44','#e8b500','#d23b2e'][x.level],fillOpacity:.8}).bindPopup(el).addTo(m);
  pin.on('popupopen',()=>hl(i,true)).on('popupclose',()=>hl(i,false));layers[i]={line,pin};pts.push(ll[0])});
 document.querySelectorAll('.list .card').forEach(c=>{const i=+c.dataset.x;['mouseenter','focus'].forEach(e=>c.addEventListener(e,()=>hl(i,true)));['mouseleave','blur'].forEach(e=>c.addEventListener(e,()=>hl(i,false)))});
 pts.length?m.fitBounds(pts,{padding:[30,30]}):m.setView([37.4,15],9)}
function mkmap(id){const m=L.map(id);L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap, OpenTopoMap'}).addTo(m);maps.push(m);return m}
const km1=v=>v.toFixed(1).replace('.',',');
let here;
function profile(p,v){const box=$('#prof'),W=Math.max(280,box.clientWidth-26),H=190,L_=46,R=10,T=18,B=24;
 const h=p.map(a=>a[2]),lo=Math.min(...h),hi=Math.max(...h),K=p[p.length-1][3];
 const nice=(span,n)=>[.5,1,2,5,10,20,25,50,100,200,250,500,1000].find(s=>span/s<=n)||1000;
 const ys=nice(hi-lo,4),y0=Math.floor(lo/ys)*ys,y1=Math.ceil(hi/ys)*ys||y0+ys,xs=nice(K,W<420?4:8);
 const X=k=>L_+k/K*(W-L_-R),Y=e=>T+(y1-e)/(y1-y0||1)*(H-T-B);
 let g='';for(let e=y0;e<=y1;e+=ys)g+=`<line x1="${L_}" x2="${W-R}" y1="${Y(e)}" y2="${Y(e)}" stroke="#ececee"/><text x="${L_-6}" y="${Y(e)+4}" text-anchor="end">${e} m</text>`;
 for(let k=0;k<=K;k+=xs)g+=`<text x="${X(k)}" y="${H-6}" text-anchor="${!k?'start':X(k)>W-R-20?'end':'middle'}">${k} km</text>`;
 const pts=p.map(a=>X(a[3])+','+Y(a[2])).join(' '),top=p[h.indexOf(hi)],tx=Math.min(Math.max(X(top[3]),L_+30),W-40);
 box.innerHTML=`<div class="stats"><div><small>Partenza</small><b>${Math.round(h[0])} m</b></div><div><small>Quota minima</small><b>${Math.round(lo)} m</b></div><div><small>Quota massima</small><b>${v.max} m</b></div><div><small>Dislivello +</small><b>${v.up} m</b></div><div><small>Lunghezza</small><b>${km1(v.km)} km</b></div></div>
 <svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profilo altimetrico">${g}<polygon points="${L_},${H-B} ${pts} ${W-R},${H-B}" fill="#12801f" opacity=".1"/><polyline points="${pts}" fill="none" stroke="#12801f" stroke-width="2" stroke-linejoin="round"/>
 <circle cx="${X(top[3])}" cy="${Y(top[2])}" r="4" fill="#12801f" stroke="#fff" stroke-width="2"/><text x="${tx}" y="${Y(top[2])-7}" text-anchor="middle">${Math.round(hi)} m</text>
 <g id="cross" style="display:none"><line y1="${T}" y2="${H-B}" stroke="#70757d" stroke-dasharray="3 3"/><circle r="5" fill="#12801f" stroke="#fff" stroke-width="2"/></g></svg><div id="tip"></div>`;
 const svg=box.querySelector('svg'),cr=box.querySelector('#cross'),tip=box.querySelector('#tip');
 const move=e=>{const r=svg.getBoundingClientRect(),k=Math.min(K,Math.max(0,((e.clientX-r.left)*W/r.width-L_)/(W-L_-R)*K));
  let i=p.findIndex(a=>a[3]>=k);if(i<0)i=p.length-1;const a=p[i],b=p[Math.max(0,i-4)],c=p[Math.min(p.length-1,i+4)],sl=c[3]>b[3]?Math.round((c[2]-b[2])/((c[3]-b[3])*10)):0,x=X(a[3]);
  cr.style.display='';cr.firstElementChild.setAttribute('x1',x);cr.firstElementChild.setAttribute('x2',x);cr.lastElementChild.setAttribute('cx',x);cr.lastElementChild.setAttribute('cy',Y(a[2]));
  tip.style.display='block';tip.textContent=`km ${km1(a[3])} · ${Math.round(a[2])} m · pendenza ${sl>0?'+':''}${sl}%`;
  tip.style.left=Math.max(4,Math.min(x-70,W-190))+'px';tip.style.top=(svg.offsetTop+2)+'px';
  here?here.setLatLng([a[0],a[1]]):here=L.circleMarker([a[0],a[1]],{radius:7,color:'#fff',weight:3,fillColor:'#12801f',fillOpacity:1}).addTo(dm)};
 const off=()=>{cr.style.display='none';tip.style.display='none';here?.remove();here=null};
 svg.addEventListener('pointermove',move);svg.addEventListener('pointerdown',move);svg.addEventListener('pointerleave',off)}
const POINTS={park:['P','Parcheggio',''],meet:['I','Punto d’incontro','m']};
let dm,marks={};
function drawPoint(x,k){marks[k]?.remove();delete marks[k];const p=x[k],[s,l,c]=POINTS[k];
 if(p)marks[k]=L.marker(p,{icon:L.divIcon({className:'pin '+c,html:s,iconSize:[26,26]})}).bindTooltip(l).addTo(dm);
 $('#p-'+k).innerHTML=`<b>${l}:</b> ${p?p[0].toFixed(5)+', '+p[1].toFixed(5):'non impostato'} <button data-pick="${k}">${p?'Sposta':'Scegli sulla mappa'}</button> <button data-coord="${k}">Coordinate</button>${p?` <button data-del="${k}">Togli</button>`:''}`}
let slayer,editing=-1,draftPick=false;
const fmt=p=>p[0].toFixed(5)+', '+p[1].toFixed(5);
function coords(s){if(!s.includes('.'))s=s.replace(/(\d),(\d)/g,'$1.$2');
 const n=(s.match(/-?\d+(\.\d+)?/g)||[]).map(Number);let p;
 if(n.length===2)p=n;else if(n.length===4&&n[1]<60&&n[3]<60)p=[n[0]+n[1]/60,n[2]+n[3]/60];else if(n.length===6&&n[1]<60&&n[2]<60&&n[4]<60&&n[5]<60)p=[n[0]+n[1]/60+n[2]/3600,n[3]+n[4]/60+n[5]/3600];else return null;
 if(p[0]>=6&&p[0]<=19&&p[1]>=35&&p[1]<=48)p=[p[1],p[0]];
 return Math.abs(p[0])<=90&&Math.abs(p[1])<=180?p:null}
function stops(x){slayer.clearLayers();
 x.stops.forEach((s,i)=>{if(s.pt)L.marker(s.pt,{icon:L.divIcon({className:'pin s',html:i+1,iconSize:[26,26]})}).bindTooltip(esc(s.title)).addTo(slayer)});
 $('#stops').innerHTML=x.stops.length?x.stops.map((s,i)=>`<div class="card bg${x.level}"><button class="edit" data-edit="${i}">Modifica</button><b>Sosta ${i+1}: ${esc(s.title)}</b><br>${tags(s.topics)}<div>${esc(s.note)}</div>${s.pt?`<small>Punto: ${fmt(s.pt)}</small>`:''}</div>`).join(''):'<p><i>Nessuna sosta.</i></p>';$('#xtopics').innerHTML=tags(x.topics)}
function openStop(i){editing=i;const s=i<0?{title:'',note:'',topics:[],pt:null}:D[open_].stops[i];
 $('#shead').textContent=i<0?'Nuova sosta':'Modifica sosta';$('#sdel').style.display=i<0?'none':'';
 $('#stitle').value=s.title;$('#snew').value='';$('#snote').value=s.note;$('#scoord').value=s.pt?fmt(s.pt):'';$('#serr').textContent='';
 $('#stopics').innerHTML=allTopics().map(o=>`<button type="button" class="chip ${s.topics.includes(o)?'on':''}">${esc(o)}</button>`).join('');$('#sdlg').returnValue='';sdirty=false;$('#sdlg').showModal()}
const TABS=[['p','Percorso'],['t','Scheda tecnica'],['d','Scheda didattica']];
function drawProfile(){const x=D[open_];if(!x||x.empty||tab!=='p'||!$('#prof'))return;const v=x.variants[vi]||x.variants[0];here?.remove();here=null;v.pts.every(a=>a[2]!==null)?profile(v.pts,v):$('#prof').textContent='Il file GPX non ha le quote.'}
function showTab(k){tab=k;document.querySelectorAll('[data-p]').forEach(s=>s.hidden=s.dataset.p!==k);document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===k));if(k==='p'){dm.invalidateSize();drawProfile()}}
function detail(){const x=D[open_],head=`<div class="row"><button data-back>‹ ${V==='C'?'Calendario':'Elenco'}</button><button data-modify>Modifica</button></div><h2>${esc(x.name)}</h2>${bookLink(x)}${planBox(x)}`;
 if(x.empty){app.innerHTML=`<div class="detail">${head}<div class="card"><i>Idea</i></div><button class="primary" data-promote>Aggiungi traccia e completa</button></div>`;return}
 const v=x.variants[vi]||x.variants[0],fact=(l,c)=>`<div class="bg${x.level}"><small>${l}</small>${c}</div>`;
 app.innerHTML=`<div class="detail">${head}${x.variants.length>1?'<p>Variante: '+x.variants.map((a,i)=>`<button class="chip ${i===vi?'on':''}" data-v="${i}">${a.name}</button>`).join(' ')+'</p>':''}<div class="tabs">${TABS.map(([k,l])=>`<button data-tab="${k}">${l}</button>`).join('')}</div>
 <section data-p="p"><p id="hint"></p><div id="dmap"></div><p id="p-park"></p><p id="p-meet"></p><h3>Altimetria</h3><div class="chart" id="prof"></div></section>
 <section data-p="t"><div class="facts">${fact('Lunghezza',v.km+' km')}${fact('Dislivello +',v.up+' m')}${fact('Quota massima',v.max+' m')}${fact('Percorso',v.shape)}${fact('Durata',x.hours+' ore')}${fact('Difficoltà CAI',x.cai||'—')}${fact('Livello',lvl(x))}${fact('Da Piazza Duomo',x.driveKm+' km, '+x.driveMin+' min')}${fact('Stagioni',x.seasons.join(', ')||'—')}${fact('Attività',x.activity)}${fact('Acqua',x.water?'Sì':'No')}${fact('Bambini',x.kids?'Sì':'No')}${fact('Stato',x.status)}</div></section>
 <section data-p="d"><p id="xtopics"></p><div id="stops"></div><button data-stop>+ Aggiungi sosta</button></section></div>`;
 dm=mkmap('dmap');slayer=L.layerGroup().addTo(dm);marks={};pick=null;const ll=v.pts.map(a=>[a[0],a[1]]),line=L.polyline(ll,{color:'#c4471d',weight:4}).addTo(dm);
 L.circleMarker(ll[0],{radius:6,color:'#27432f'}).bindTooltip('Partenza della traccia').addTo(dm);dm.fitBounds(line.getBounds());
 dm.on('click',e=>{if(!pick)return;if(pick==='stop'){$('#scoord').value=fmt([e.latlng.lat,e.latlng.lng]);sdirty=true;endPick();showTab('d');$('#sdlg').returnValue='';$('#sdlg').showModal();return}x[pick]=[e.latlng.lat,e.latlng.lng];drawPoint(x,pick);persist(x);endPick()});
 drawPoint(x,'park');drawPoint(x,'meet');stops(x);here=null;showTab(tab)}
function endPick(){pick=null;$('#hint').textContent='';$('#dmap').classList.remove('picking')}

// ---------- calendario delle uscite ----------
const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dayName=(s,o={weekday:'short',day:'numeric',month:'long',year:'numeric'})=>new Date(s+'T12:00').toLocaleDateString('it-IT',o);
let month=new Date(new Date().getFullYear(),new Date().getMonth(),1),oday=null;
const outings=()=>D.flatMap(x=>x.outings.map(o=>({x,o}))).sort((a,b)=>a.o.day.localeCompare(b.o.day)||a.x.name.localeCompare(b.x.name));
const siteBtn=o=>`<button type="button" data-osite="${o.id}">${site?.has(o.id)?'Sul sito ✓':'Metti sul sito'}</button>`;
const outRow=({x,o},date)=>`<div class="card out bg${x.level}" data-x="${D.indexOf(x)}" tabindex="0">${date?`<small>${dayName(o.day)}</small>`:''}<b>${esc(x.name)}</b>${o.note?`<span>${esc(o.note)}</span>`:''}${date&&site?.has(o.id)?'<span class="badge">Sul sito</span>':''}</div>`;
function calendar(){const y=month.getFullYear(),m=month.getMonth(),today=iso(new Date()),all=outings(),start=(month.getDay()+6)%7,days=new Date(y,m+1,0).getDate();
 let cells=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map(d=>`<small>${d}</small>`).join('')+'<span></span>'.repeat(start);
 for(let n=1;n<=days;n++){const day=iso(new Date(y,m,n)),here=all.filter(a=>a.o.day===day);
  cells+=`<button class="day ${day===today?'today':''}" data-day="${day}" aria-label="${dayName(day)}, ${here.length} uscite"><b>${n}</b>${here.map(a=>`<i class="bg${a.x.level}">${esc(a.x.name)}</i>`).join('')}</button>`}
 const next=all.filter(a=>a.o.day>=today);
 app.innerHTML=`<div class="top"><h1>Calendario</h1><div><button data-month="-1" aria-label="Mese precedente">‹</button> <button data-month="0">Oggi</button> <button data-month="1" aria-label="Mese successivo">›</button></div></div>
 <p class="sub"><b>${month.toLocaleDateString('it-IT',{month:'long',year:'numeric'})}</b> · tocca un giorno per programmare un’uscita</p><div class="cal">${cells}</div>
 <h3>Prossime uscite</h3>${next.length?next.map(a=>outRow(a,true)).join(''):'<p><i>Nessuna uscita programmata.</i></p>'}`}
function dayList(){const here=outings().filter(a=>a.o.day===oday);
 $('#olist').innerHTML=here.map(a=>`<div class="orow">${outRow(a,false)}${siteBtn(a.o)}<button type="button" data-orem="${a.o.id}">Togli</button></div>`).join('')||'<p><i>Niente in programma.</i></p>'}
// ricerca dell'esperienza: accenti e maiuscole non contano, le parole possono essere in qualsiasi ordine
const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function found(){const words=plain($('#ofind').value).split(/\s+/).filter(Boolean),l=D.filter(x=>x.status!=='Accantonata'&&words.every(w=>plain(x.name).includes(w))).sort((a,b)=>a.name.localeCompare(b.name));
 $('#ores').hidden=false;$('#ores').innerHTML=l.map(x=>`<button type="button" data-pickx="${x.id}">${esc(x.name)}${x.zone==='—'?'':` <small>${esc(x.zone)}</small>`}</button>`).join('')||'<p><i>Nessuna esperienza con questo nome.</i></p>'}
function choose(x){$('#osel').value=x?x.id:'';$('#ofind').value=x?x.name:'';$('#oerr').textContent='';if(x)$('#ores').hidden=true;else found()}
$('#ofind').oninput=()=>{$('#osel').value='';$('#oerr').textContent='';found()};
$('#ofind').onfocus=e=>e.target.select();
$('#ofind').onkeydown=e=>{if(e.key!=='Enter'||$('#osel').value)return;e.preventDefault();const b=$('#ores').querySelector('[data-pickx]');if(b)b.click()};
$('#ores').onclick=e=>{const b=e.target.closest('[data-pickx]');if(b)choose(D.find(x=>x.id===b.dataset.pickx))};
function openDay(day){oday=day;$('#ohead').textContent=dayName(day);$('#oform').reset();
 choose(null);dayList();$('#odlg').showModal()}
function addOuting(x,day,note){if(x.outings.some(o=>o.day===day))return false;x.outings.push({id:crypto.randomUUID(),day,note});persist(x);return true}
function removeOuting(id,after){const a=outings().find(a=>a.o.id===id);if(a)ask(`Togliere "${a.x.name}" dal ${dayName(a.o.day)}?${site?.has(id)?' Sparirà anche dal sito.':''}`,'Togli l’uscita',()=>{a.x.outings=a.x.outings.filter(o=>o.id!==id);persist(a.x);after()})}
$('#oclose').onclick=()=>$('#odlg').close();
$('#oform').onsubmit=e=>{e.preventDefault();const x=D.find(x=>x.id===$('#osel').value);if(!x){$('#oerr').textContent='Scegli un’esperienza dall’elenco.';return}if(!addOuting(x,oday,$('#onote').value.trim()))return ask('Questa esperienza è già in programma quel giorno.','Va bene',()=>{});const o=x.outings.at(-1),web=$('#osite').checked;$('#oform').reset();choose(null);dayList();calendar();if(web)openSite(o.id)};
$('#olist').addEventListener('click',e=>{const r=e.target.closest('[data-orem]'),w=e.target.closest('[data-osite]'),c=e.target.closest('[data-x]');
 if(w)openSite(w.dataset.osite);else if(r)removeOuting(r.dataset.orem,()=>{dayList();calendar()});else if(c){$('#odlg').close();openCard(+c.dataset.x)}});
// ---------- uscite sul sito ----------
// site: uscite pubblicate, per id dell'uscita; null finché il database non è pronto (sql/uscite-sito.sql)
let site=null,wid=null;
const W={name:'#wname',description:'#wtext',start_time:'#wtime',duration:'#wduration',level:'#wlevel',price:'#wprice',spots:'#wspots',photo:'#wphoto'};
// “Mostra” spento = campo vuoto nella tabella pubblica, quindi il valore nascosto non esce mai dall'app
const shows=k=>$(`[data-show="${k}"]`),setShow=(k,on)=>{const c=shows(k);if(c){c.checked=on;c.closest('.wf').classList.toggle('off',!on)}};
$('#wform').addEventListener('change',e=>{const k=e.target.dataset.show;if(k)setShow(k,e.target.checked)});
// scrivere in un campo spento lo accende
$('#wform').addEventListener('input',e=>{const k=Object.keys(W).find(k=>W[k]==='#'+e.target.id);if(k)setShow(k,!!e.target.value)});
// il punto d'incontro non deve mai finire online: né a parole, né come coordinate o link a una mappa
const MEETING=/ritrovo|punto d.\s?incontro|ci (vediamo|incontriamo|troviamo) (a|al|alla|all.|allo|in|davanti|presso)\b|maps\.|goo\.gl|\d{1,2}[.,]\d{4,}/i;
// foto rimpicciolita e riscritta: così si perdono anche i dati nascosti dello scatto, come la posizione GPS
async function shrink(file){const img=await createImageBitmap(file),k=Math.min(1,1400/Math.max(img.width,img.height)),c=document.createElement('canvas');
 c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
 return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('foto non leggibile')),'image/jpeg',.82))}
const setPhoto=url=>{$('#wphoto').value=url;$('#wshow').hidden=!url;if(url)$('#wimg').src=url;else $('#wimg').removeAttribute('src')};
$('#wnophoto').onclick=()=>{$('#wfile').value='';setPhoto('');setShow('photo',false)};
$('#wfile').onchange=async e=>{const f=e.target.files[0],id=wid;if(!f)return;$('#werr').textContent='Carico la foto…';$('#wok').disabled=true;
 let msg='',url;try{url=await db.uploadPhoto(await shrink(f))}catch{msg='Non riesco a caricare questa foto: prova con un’altra, o controlla la connessione.'}
 if(wid!==id||!$('#wdlg').open)return;if(url){setPhoto(url);setShow('photo',true)}$('#wfile').value='';$('#werr').textContent=msg;$('#wok').disabled=false};
// testi dell'ultima volta che lo stesso itinerario è andato sul sito (posti esclusi)
const lastTime=x=>{const l=x.outings.filter(o=>site.has(o.id)).sort((a,b)=>b.day.localeCompare(a.day))[0];return l&&{...site.get(l.id),spots:null}};
const redraw=()=>{if($('#odlg').open)dayList();if(open_!==null)render();else if(V==='C')calendar()};
function openSite(id){const a=outings().find(a=>a.o.id===id);if(!a)return;
 if(!site)return ask('Il collegamento con il sito non è ancora attivo: va eseguito una volta il file sql/uscite-sito.sql su Supabase.','Va bene',()=>{});
 const{x,o}=a,old=site.get(id),own={name:x.name,duration:x.hours==='—'?'':String(x.hours).replace('.',',')+(x.hours===1?' ora':' ore'),level:LV[x.level]},e=old||lastTime(x)||own,has=v=>v!==null&&v!==undefined&&v!=='';
 wid=id;$('#wform').reset();for(const k in W){$(W[k]).value=has(e[k])?e[k]:own[k]??'';setShow(k,has(e[k]))}setPhoto(e.photo||'');$('#wok').disabled=false;
 $('#whead').textContent=`Sul sito: ${dayName(o.day)}`;$('#wok').textContent=old?'Aggiorna il sito':'Pubblica sul sito';$('#wdel').hidden=!old;$('#werr').textContent='';$('#wdlg').showModal()}
$('#wcancel').onclick=()=>$('#wdlg').close();
$('#wform').onsubmit=e=>{e.preventDefault();const err=m=>$('#werr').textContent=m,a=outings().find(a=>a.o.id===wid);if(!a)return $('#wdlg').close();
 const v={outing_id:wid,day:a.o.day};for(const k in W)v[k]=shows(k)?.checked===false?'':$(W[k]).value.trim();
 if(!v.name)return err('Scrivi il titolo.');
 if([v.name,v.description,v.duration].some(s=>MEETING.test(s)))return err('Sembra esserci il punto d’incontro (ritrovo, coordinate o link a una mappa): toglilo, sul sito non va mostrato.');
 v.price=v.price===''?null:+v.price;v.spots=v.spots===''?null:+v.spots;
 site.set(wid,v);run(()=>db.publish(v));$('#wdlg').close();redraw()};
$('#wdel').onclick=()=>ask('Togliere questa uscita dal sito? In calendario resta.','Togli dal sito',()=>{const id=wid;site.delete(id);run(()=>db.unpublish(id));$('#wdlg').close();redraw()});
// sulla scheda: date già programmate e aggiunta di una nuova
const planBox=x=>`<div class="plan"><b>In calendario</b>${[...x.outings].sort((a,b)=>a.day.localeCompare(b.day)).map(o=>`<span class="tag">${dayName(o.day)}${o.note?' · '+esc(o.note):''} ${siteBtn(o)} <button data-orem="${o.id}" aria-label="Togli l’uscita">✕</button></span>`).join('')}<span><input type="date" id="pday" aria-label="Data dell’uscita"> <button data-plan>Programma</button></span></div>`;
const bookLink=x=>/^https:\/\//.test(x.notebook||'')?`<a class="book" href="${esc(x.notebook)}" target="_blank" rel="noopener noreferrer">Apri NotebookLM ↗</a>`:'';
// accetta anche un indirizzo incollato senza https://
const link=s=>{s=s.trim();if(!s)return'';if(!s.includes('://'))s='https://'+s;try{const u=new URL(s);return u.protocol==='https:'&&u.hostname.includes('.')?u.href:null}catch{return null}};
const BADLINK='Il link non è valido: deve iniziare con https://';

function render(){maps.forEach(m=>m.remove());maps=[];document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===V));
 if(open_!==null){$('#fbox').innerHTML='';detail();return}
 if(V==='C'){$('#fbox').innerHTML='';calendar();return}
 if(V==='E'){$('#fbox').innerHTML='';clicks();return}
 $('#fbox').innerHTML=panel();app.innerHTML=`<div class="top"><h1>Esperienze</h1><div><button data-idea>+ Nuova idea</button> <button class="primary" data-new>+ Nuovo itinerario</button></div></div><p class="sub" id="count"></p><div id="active"></div><div id="res"></div>`;
 $('#allf').addEventListener('toggle',e=>{if(innerWidth<=700)shown=e.target.open});$('#moref').addEventListener('toggle',e=>more=e.target.open);results()}
function openCard(i){const was=open_!==null;if(!was)listY=scrollY;open_=i;vi=0;tab='p';history[was?'replaceState':'pushState']({id:D[i].id},'');render();scrollTo(0,0)}
function goList(){if(history.state?.id)history.back();else{open_=null;render()}}
addEventListener('popstate',e=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close(''));const i=D.findIndex(x=>x.id===e.state?.id);open_=i<0?null:i;vi=0;tab='p';render();scrollTo(0,open_===null?listY:0)});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{V=b.dataset.view;if(open_!==null)return goList();history.replaceState(null,'',VIEWS[V]);render()});
$('.shell').addEventListener('input',e=>{const t=e.target;
 if(t.id==='q'){q=t.value;results()}
 else if(t.id==='msort'){sort=[t.value,1];results()}
 else if(t.dataset.r){const f=ALL.find(f=>f.k===t.dataset.r),v=+t.value,off=v>=f.range[1];off?delete F[f.k]:F[f.k]=v;$('#o-'+f.k).textContent=off?'qualsiasi':v+' '+f.range[3];results()}});
$('.shell').addEventListener('click',e=>{const t=s=>e.target.closest(s);let n;
 if(n=t('[data-c]')){const k=n.dataset.c,o=n.dataset.o,a=F[k]||[];F[k]=a.includes(o)?a.filter(v=>v!==o):[...a,o];if(!F[k].length)delete F[k];n.classList.toggle('on');results()}
 else if(n=t('[data-yn]')){const k=n.dataset.yn;F[k]===n.dataset.o?delete F[k]:F[k]=n.dataset.o;n.parentNode.querySelectorAll('.chip').forEach(b=>b.classList.toggle('on',F[k]===b.dataset.o));results()}
 else if(t('[data-reset]')){F={};q='';render()}
 else if(t('[data-back]'))goList()
 else if(n=t('[data-month]')){const k=+n.dataset.month,now=new Date();month=k?new Date(month.getFullYear(),month.getMonth()+k,1):new Date(now.getFullYear(),now.getMonth(),1);calendar()}
 else if(n=t('[data-cg]')){clickPeriod=n.dataset.cg;clicks()}
 else if(n=t('[data-cs]')){clickScreen=n.dataset.cs;clicks()}
 else if(n=t('[data-cv]')){clickVersion=n.dataset.cv;clicks()}
 else if(n=t('[data-day]'))openDay(n.dataset.day)
 else if(t('[data-plan]')){const x=D[open_],day=$('#pday').value;if(day&&addOuting(x,day,''))render()}
 else if(n=t('[data-osite]'))openSite(n.dataset.osite)
 else if(n=t('[data-orem]'))removeOuting(n.dataset.orem,render)
 else if(n=t('[data-tab]'))showTab(n.dataset.tab)
 else if(n=t('[data-off]')){const k=n.dataset.off,o=n.dataset.o;if(k==='q')q='';else if(Array.isArray(F[k])){F[k]=F[k].filter(v=>v!==o);if(!F[k].length)delete F[k]}else delete F[k];render()}
 else if(n=t('[data-v]')){vi=+n.dataset.v;render()}
 else if(n=t('[data-pick]')){pick=n.dataset.pick;$('#hint').textContent='Tocca la mappa per mettere: '+POINTS[pick][1];$('#dmap').classList.add('picking');$('#dmap').scrollIntoView({block:'center'})}
 else if(n=t('[data-del]')){delete D[open_][n.dataset.del];drawPoint(D[open_],n.dataset.del);persist(D[open_])}
 else if(t('[data-stop]'))openStop(-1)
 else if(n=t('[data-edit]'))openStop(+n.dataset.edit)
 else if(n=t('[data-coord]')){const k=n.dataset.coord,p=D[open_][k];editing=k;$('#chead').textContent=POINTS[k][1];$('#cin').value=p?fmt(p):'';$('#cerr').textContent='';$('#cdlg').returnValue='';$('#cdlg').showModal()}
 else if(n=t('[data-s]')){sort=[n.dataset.s,sort[0]===n.dataset.s?-sort[1]:1];results()}
 else if(n=t('[data-x]'))openCard(+n.dataset.x)});
$('#stopics').addEventListener('click',e=>e.target.closest('.chip')?.classList.toggle('on'));
const BAD='Coordinate non riconosciute. Scrivi latitudine e longitudine, per esempio 37.75123, 14.99345';
const guard=(dlg,inp,err,optional)=>dlg.querySelector('[value=ok]').addEventListener('click',e=>{const s=$(inp).value.trim();if((s||!optional)&&!coords(s)){e.preventDefault();$(err).textContent=BAD}});
guard($('#sdlg'),'#scoord','#serr',true);guard($('#cdlg'),'#cin','#cerr',false);
function ask(msg,label,yes){$('#qmsg').textContent=msg;$('#qyes').textContent=label;$('#qyes').onclick=()=>{$('#qdlg').close();yes()};$('#qdlg').showModal()}
$('#qno').onclick=()=>$('#qdlg').close();
const closeStop=()=>sdirty?ask('Chiudere senza salvare la sosta?','Chiudi senza salvare',()=>$('#sdlg').close('no')):$('#sdlg').close('no');
$('#scancel').onclick=closeStop;$('#sdlg').addEventListener('cancel',e=>{e.preventDefault();closeStop()});
$('#sdlg').addEventListener('input',()=>sdirty=true);$('#stopics').addEventListener('click',()=>sdirty=true);
$('#sdel').onclick=()=>ask('Eliminare questa sosta?','Elimina sosta',()=>$('#sdlg').close('del'));
$('#smap').onclick=()=>{showTab('p');$('#sdlg').returnValue='pick';$('#sdlg').close('pick');pick='stop';$('#hint').textContent='Tocca la mappa per mettere il punto della sosta';$('#dmap').classList.add('picking');$('#dmap').scrollIntoView({block:'center'})};
$('#sdlg').onclose=()=>{const r=$('#sdlg').returnValue;if(open_===null||(r!=='ok'&&r!=='del'))return;const x=D[open_];
 if(r==='del')x.stops.splice(editing,1);else{const topics=[...$('#stopics').querySelectorAll('.on')].map(b=>b.textContent),nw=$('#snew').value.trim();if(nw&&!topics.includes(nw))topics.push(nw);
  const s={title:$('#stitle').value.trim()||'senza nome',topics,note:$('#snote').value.trim(),pt:coords($('#scoord').value.trim())};editing<0?x.stops.push(s):x.stops[editing]=s;x.topics=[...new Set([...x.topics,...topics])]}
 stops(x);persist(x)};
$('#cdlg').onclose=()=>{if($('#cdlg').returnValue!=='ok')return;const x=D[open_];x[editing]=coords($('#cin').value.trim());drawPoint(x,editing);persist(x);dm.panTo(x[editing])};
function openIdea(x){target=x;$('#ihead').textContent=x?'Modifica idea':'Nuova idea';$('#idel').hidden=!x;$('#ititle').value=x?x.name:'';$('#ilink').value=x?.notebook||'';$('#dlg').returnValue='';$('#dlg').showModal()}
function remove(x){D.splice(D.indexOf(x),1);run(()=>db.remove(x.id));open_=null;document.querySelectorAll('dialog[open]').forEach(d=>d.close(''));history.state?.id?history.back():render()}
$('#idel').onclick=()=>ask(`Eliminare l’idea "${target.name}"?`,'Elimina idea',()=>remove(target));
let nt=null,nm,npick=null,nmarks={},promote=null;
const kmd=(a,b)=>{const r=Math.PI/180,s=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 12742*Math.asin(Math.sqrt(s))};
function analyse(text){const doc=new DOMParser().parseFromString(text,'text/xml');let e=[...doc.getElementsByTagNameNS('*','trkpt')];if(!e.length)e=[...doc.getElementsByTagNameNS('*','rtept')];
 if(e.length<2)throw new Error('Nel file non c’è una traccia.');
 let k=0,prev,pts=e.map(n=>{const p=[+n.getAttribute('lat'),+n.getAttribute('lon')],h=n.getElementsByTagNameNS('*','ele')[0];if(!isFinite(p[0])||!isFinite(p[1]))throw new Error('Il file ha coordinate non valide.');if(prev)k+=kmd(prev,p);prev=p;return[p[0],p[1],h?+h.textContent:null,k]});
 const hasEle=pts.every(a=>a[2]!==null&&isFinite(a[2]));let up=0,ref=hasEle?pts[0][2]:0,max=-1e9;
 if(hasEle)for(const a of pts){max=Math.max(max,a[2]);if(Math.abs(a[2]-ref)>=10){if(a[2]>ref)up+=a[2]-ref;ref=a[2]}}
 let shape='Traversata';
 if(kmd(pts[0],pts.at(-1))<.2){const d=[];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.floor(kmd(a,b)/.02));for(let j=0;j<n;j++)d.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])}
  const h=Math.floor(d.length/2),first=d.slice(0,h).filter((_,i)=>i%3===0),rest=d.slice(h);shape=first.filter(x=>rest.some(y=>kmd(x,y)<.04)).length/(first.length||1)>.7?'Andata e ritorno':'Anello'}
 const step=Math.max(1,Math.floor(pts.length/300)),small=pts.filter((_,i)=>i%step===0);if(small.at(-1)!==pts.at(-1))small.push(pts.at(-1));
 return{pts:small,km:+k.toFixed(1),up:hasEle?Math.round(up/10)*10:'—',max:hasEle?Math.round(max):'—',shape,hasEle,drive:null}}
async function driveTo(p){try{const r=await fetch(`https://router.project-osrm.org/route/v1/driving/15.0873,37.5027;${p[1].toFixed(5)},${p[0].toFixed(5)}?overview=false`,{signal:AbortSignal.timeout(15000)}),j=await r.json();return[Math.round(j.routes[0].distance/1000),Math.round(j.routes[0].duration/60)]}catch{return null}}
const chips=(el,list)=>$(el).innerHTML=list.map(o=>`<button type="button" class="chip">${esc(o)}</button>`).join('');
const clean=s=>s.replace(/[<>"]/g,'').trim();
function openForm(m,x){mode=m;target=x;nt=null;npick=null;nm?.remove();nm=null;nmarks={};const edit=m==='edit';
 $('#nform').reset();$('#nerr').textContent='';$('#ncalc').textContent='Scegli un file: km, dislivello e distanza si calcolano da soli.';$('#nmap').hidden=$('#npoints').hidden=true;
 $('#nhead').textContent=edit?'Modifica esperienza':'Nuovo itinerario';$('#nflabel').textContent=edit?'Sostituisci il file GPX (facoltativo)':'File GPX';$('#ndel').hidden=!edit;
 $('#nname').value=x?x.name:'';chips('#nseasons',['Primavera','Estate','Autunno','Inverno']);chips('#ntopics',allTopics());
 const opts=(id,list,first)=>{$(id).innerHTML=first+list.map(o=>`<option>${esc(o)}</option>`).join('')+'<option value="__new">+ Aggiungi…</option>';$(id+'2').hidden=true};
 opts('#nzone',uniq(D.filter(y=>!y.empty&&y.zone!=='—').map(y=>y.zone)),'<option value="">Scegli…</option>');
 opts('#nact',uniq(['Escursionismo','Sunset','Acqua trekking',...D.filter(y=>!y.empty).map(y=>y.activity)]),'');$('#nact').value='Escursionismo';
 $('#ndlg').showModal();$('#ndlg').scrollTop=0;dirty=false;if(!edit)return;
 const v=x.variants[vi]||x.variants[0];
 $('#nzone').value=x.zone==='—'?'':x.zone;$('#nact').value=x.activity;$('#ncai').value=x.cai||'';$('#nlevel').value=x.level;$('#nhours').value=x.hours==='—'?'':x.hours;$('#nstatus').value=x.status;$('#nwater').checked=x.water;$('#nkids').checked=x.kids;
 [['#nseasons',x.seasons],['#ntopics',x.topics]].forEach(([el,on])=>$(el).querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',on.includes(c.textContent))));
 $('#nbook').value=x.notebook||'';
 for(const k of['park','meet'])$('#n'+k).value=x[k]?fmt(x[k]):'';
 nt={pts:v.pts,km:v.km,up:v.up,max:v.max,shape:v.shape,hasEle:v.pts.every(a=>a[2]!==null),drive:x.driveKm==='—'?null:[x.driveKm,x.driveMin]};$('#nshape').value=v.shape;showTrack(nt)}
function showTrack(a){const say=d=>$('#ncalc').innerHTML=`<b>${a.km} km</b> · dislivello <b>${a.up} m</b> · quota max <b>${a.max} m</b> · ${a.shape}<br>Da Piazza Duomo: <b>${d}</b>${a.hasEle?'':'<br>Il file non ha le quote: niente altimetria.'}`;
 say(a.drive?a.drive[0]+' km, '+a.drive[1]+' min':'calcolo…');nm?.remove();nmarks={};
 $('#nmap').hidden=$('#npoints').hidden=false;nm=L.map('nmap');L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap, OpenTopoMap'}).addTo(nm);
 const line=L.polyline(a.pts.map(p=>[p[0],p[1]]),{color:'#c4471d',weight:4}).addTo(nm);nm.fitBounds(line.getBounds());nmarker('park');nmarker('meet');
 nm.on('click',ev=>{if(!npick)return;$('#n'+npick).value=fmt([ev.latlng.lat,ev.latlng.lng]);nmarker(npick);npick=null;dirty=true;$('#nmap').classList.remove('picking')});return say}
function nmarker(k){nmarks[k]?.remove();delete nmarks[k];const p=coords($('#n'+k).value.trim()),[s,l,c]=POINTS[k];if(p&&nm)nmarks[k]=L.marker(p,{icon:L.divIcon({className:'pin '+c,html:s,iconSize:[26,26]})}).bindTooltip(l).addTo(nm)}
$('#nfile').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('#nerr').textContent='';
 try{const text=await f.text(),a=analyse(text);a.gpx=text;nt=a;$('#nshape').value=a.shape;if(!$('#nname').value)$('#nname').value=f.name.replace(/\.gpx$/i,'');
  const say=showTrack(a);a.drive=await driveTo(a.pts[0]);if(nt===a)say(a.drive?a.drive[0]+' km, '+a.drive[1]+' min':'non disponibile ora')}
 catch(err){nt=null;nm?.remove();nm=null;$('#ncalc').textContent='';$('#nmap').hidden=$('#npoints').hidden=true;$('#nerr').textContent=err.message}};
['#nzone','#nact'].forEach(id=>$(id).onchange=()=>{const n=$(id+'2');n.hidden=$(id).value!=='__new';n.value='';if(!n.hidden)n.focus()});
const pickv=id=>clean($(id).value==='__new'?$(id+'2').value:$(id).value)||'—';
$('#ncai').onchange=e=>$('#nlevel').value={T:1,E:2,EE:3,EEA:3}[e.target.value];
$('#nform').addEventListener('click',e=>{const c=e.target.closest('.chip');if(c)c.classList.toggle('on');const b=e.target.closest('[data-np]');if(b){npick=b.dataset.np;$('#nmap').classList.add('picking');$('#nmap').scrollIntoView({block:'center'})}});
$('#npark').onchange=()=>nmarker('park');$('#nmeet').onchange=()=>nmarker('meet');
const closeForm=()=>dirty?ask('Chiudere senza salvare? Quello che hai scritto andrà perso.','Chiudi senza salvare',()=>$('#ndlg').close()):$('#ndlg').close();
$('#ncancel').onclick=closeForm;$('#ndlg').addEventListener('cancel',e=>{e.preventDefault();closeForm()});
['input','change'].forEach(k=>$('#nform').addEventListener(k,()=>dirty=true));$('#nform').addEventListener('click',e=>{if(e.target.closest('.chip'))dirty=true});
$('#ndel').onclick=()=>ask(`Eliminare "${target.name}"?`,'Elimina esperienza',()=>remove(target));
$('#nform').onsubmit=e=>{e.preventDefault();const err=m=>{$('#nerr').textContent=m},name=clean($('#nname').value);
 if(!nt)return err('Scegli un file GPX.');if(!name)return err('Scrivi il nome.');
 const notebook=link($('#nbook').value);if(notebook===null)return err(BADLINK);
 const pt={};for(const k of['park','meet']){const s=$('#n'+k).value.trim();if(s){const p=coords(s);if(!p)return err(POINTS[k][1]+': '+BAD);pt[k]=p}}
 const on=el=>[...$(el).querySelectorAll('.on')].map(b=>b.textContent),topics=on('#ntopics'),nw=clean($('#ntopic').value);if(nw&&!topics.includes(nw))topics.push(nw);
 const old=mode==='edit'?target.variants[vi]:null,v={name:old?old.name:'Unica',km:nt.km,up:nt.up,max:nt.max,shape:$('#nshape').value,pts:nt.pts,id:old?old.id:crypto.randomUUID(),gpx:nt.gpx};
 const x={name,notebook,zone:pickv('#nzone'),activity:pickv('#nact'),variants:old?target.variants.map((a,i)=>i===vi?v:a):[v],driveKm:nt.drive?nt.drive[0]:'—',driveMin:nt.drive?nt.drive[1]:'—',cai:$('#ncai').value,level:+$('#nlevel').value,hours:$('#nhours').value?+$('#nhours').value:'—',status:$('#nstatus').value,topics,water:$('#nwater').checked,kids:$('#nkids').checked,seasons:on('#nseasons')};
 const y=target||{id:crypto.randomUUID(),stops:[],outings:[]};Object.assign(y,x);delete y.empty;delete y.park;delete y.meet;Object.assign(y,pt);if(!target)D.push(y);
 persist(y);$('#ndlg').close();if(mode==='edit')render();else{F={};q='';openCard(D.indexOf(y))}};
app.addEventListener('click',e=>{const t=s=>e.target.closest(s);
 if(t('[data-idea]'))openIdea(null);else if(t('[data-new]'))openForm('new',null);else if(t('[data-promote]'))openForm('promote',D[open_]);else if(t('[data-modify]'))D[open_].empty?openIdea(D[open_]):openForm('edit',D[open_])});
$('#dlg').onclose=()=>{const s=clean($('#ititle').value);if($('#dlg').returnValue!=='ok'||!s)return;
 const notebook=link($('#ilink').value)??target?.notebook??'';let o=target;if(o)Object.assign(o,{name:s,notebook});else D.push(o={id:crypto.randomUUID(),empty:true,stops:[],outings:[],notebook,name:s,zone:'—',activity:'—',variants:[{name:'',km:'—',up:'—',shape:'—',pts:[]}],driveMin:'—',hours:'—',level:0,status:'Idea',topics:[],seasons:[]});persist(o);render()};
let rw=innerWidth;addEventListener('resize',()=>{if(innerWidth===rw)return;const was=rw<=700;rw=innerWidth;if(open_!==null)drawProfile();else if(was!==narrow())render()});
history.replaceState(null,'');

// ---------- database ----------
const nul=v=>v==='—'||v===''||v===undefined?null:v,dash=v=>v===null||v===undefined?'—':v;
function toDoc(x){let itinerary=null;
 if(!x.empty){x.itineraryId??=crypto.randomUUID();itinerary={id:x.itineraryId,zone:nul(x.zone),park:x.park??null,meet:x.meet??null,drive_km:nul(x.driveKm),drive_min:nul(x.driveMin),
   variants:x.variants.map((v,i)=>({id:v.id??=crypto.randomUUID(),position:i,name:v.name,km:nul(v.km),up:nul(v.up),max_ele:nul(v.max),shape:v.shape,track:v.pts,...(v.gpx?{gpx:v.gpx}:{})}))}}
 return{id:x.id,name:x.name,activity:nul(x.activity),cai:nul(x.cai),level:x.level||null,hours:nul(x.hours),status:x.status,topics:x.topics,water:!!x.water,kids:!!x.kids,seasons:x.seasons,notebook:x.notebook||null,outings:x.outings.map(o=>({id:o.id,day:o.day,note:o.note||null})),stops:x.stops.map(s=>({title:s.title,note:s.note,topics:s.topics,pt:s.pt??null})),itinerary}}
function fromDoc(d){const i=d.itinerary,x={id:d.id,name:d.name,activity:dash(d.activity),cai:d.cai||'',level:d.level||0,hours:dash(d.hours),status:d.status,topics:d.topics,water:d.water,kids:d.kids,seasons:d.seasons,stops:d.stops,notebook:d.notebook||'',outings:d.outings||[]};
 if(!i)return{...x,empty:true,zone:'—',driveMin:'—',variants:[{name:'',km:'—',up:'—',shape:'—',pts:[]}]};
 Object.assign(x,{itineraryId:i.id,zone:dash(i.zone),driveKm:dash(i.drive_km),driveMin:dash(i.drive_min),variants:i.variants.map(v=>({id:v.id,name:v.name,km:dash(v.km===null?null:+v.km),up:dash(v.up),max:dash(v.max_ele),shape:v.shape,pts:v.track}))});
 if(i.park)x.park=i.park;if(i.meet)x.meet=i.meet;return x}
const say=m=>$('#saved').textContent=m;
// le scritture vanno una dopo l'altra; se una fallisce si ricarica ciò che il database ha davvero
function run(job){say('Salvataggio…');queue=queue.then(job).then(()=>say('Salvato ✓')).catch(async e=>{say('');ask('Salvataggio non riuscito: '+e.message,'Ricarica i dati',()=>location.reload())});return queue}
function persist(x){const doc=toDoc(x);return run(()=>db.save(doc))}

async function reload(){const[docs,pub]=await Promise.all([db.load(false),db.site()]);site=pub&&new Map(pub.map(e=>[e.outing_id,e]));D.length=0;D.push(...docs.map(fromDoc));open_=null;render();emptyHint()}
function emptyHint(){if(D.length||V==='E'||!$('#res'))return;$('#res').innerHTML='<div class="card"><p>Non c’è ancora nessuna esperienza.</p><label class="f">Importa un file di dati (.json)<input type="file" id="import" accept=".json"></label></div>'}
app.addEventListener('change',async e=>{if(e.target.id!=='import')return;const f=e.target.files[0];if(!f)return;
 try{const docs=JSON.parse(await f.text());for(const[i,d]of docs.entries()){say(`Importo ${i+1} di ${docs.length}…`);await db.save(d)}await reload();say('Importazione finita ✓')}
 catch(err){say('');ask('Importazione non riuscita: '+err.message,'Ricarica i dati',()=>location.reload())}});
$('#export').onclick=async()=>{try{say('Preparo il file…');const docs=(await db.load(true)).map(d=>d.itinerary?d:{...d,itinerary:null}),a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(docs)],{type:'application/json'}));a.download=`escursioni-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);say('File scaricato ✓')}catch(e){say('Esportazione non riuscita: '+e.message)}};

function gate(msg,fields){$('.shell').hidden=true;$('#gate').hidden=false;$('#gmsg').textContent=msg;$('#gfields').hidden=!fields}
async function boot(){if(!db)return gate('L’app non è ancora collegata al database.',false);
 try{if(!await db.user())return gate('Inserisci la password.',true);$('#gate').hidden=true;$('.shell').hidden=false;await reload()}
 catch(e){gate('Non riesco a leggere i dati: '+e.message+'. Se il progetto Supabase è in pausa, riattivalo dal suo sito.',false)}}
$('#login').onsubmit=async e=>{e.preventDefault();$('#gmsg').textContent='Accesso in corso…';try{await db.signIn($('#password').value);$('#password').value='';boot()}catch(err){$('#gmsg').textContent='Accesso non riuscito: controlla la password.'}};
$('#logout').onclick=async()=>{await db.signOut();D.length=0;location.reload()};
boot();
