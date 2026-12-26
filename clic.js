// Vista "Clic del sito": cosa fanno le persone sul sito Anna e Andre. I dati li raccoglie il sito, in forma anonima
// (sql/clic-sito.sql e, nel repo sito-sicilia, src/segna.ts).
let clickPeriod='30g',clickScreen='',clickAsk=0;
// I periodi in giorni li riassume il database (riassunto_clic conta solo giorni interi), quelli brevi summary() qui sotto.
const hoursAgo=h=>()=>new Date(Date.now()-h*36e5);
const PERIODS={'1h':{label:'Ultima ora',from:hoursAgo(1)},'6h':{label:'6 ore',from:hoursAgo(6)},oggi:{label:'Oggi',from:()=>new Date(new Date().setHours(0,0,0,0))},'24h':{label:'24 ore',from:hoursAgo(24)},
 '7g':{label:'7 giorni',days:7},'30g':{label:'30 giorni',days:30},'3m':{label:'3 mesi',days:90},'1a':{label:'1 anno',days:365}};
const pct=(n,tot)=>tot?Math.round(n/tot*100):0;
const visits=n=>n===1?'1 visita':n+' visite';
// barre: righe di {nome, visite, nota}, larghe in proporzione alla più lunga
function bars(rows,empty){if(!rows?.length)return `<p class="calc">${empty}</p>`;const max=Math.max(...rows.map(r=>r.visite));
 return `<div class="bars">${rows.map(r=>`<div><span>${esc(r.nome)}</span><b>${r.nota??visits(r.visite)}</b><i style="width:${r.visite/max*100}%"></i></div>`).join('')}</div>`}
const often=rows=>rows?.map(r=>({...r,nota:visits(r.visite)+(r.volte>r.visite?`, ${r.volte} volte`:'')}));
const names=o=>Object.entries(o).map(([nome,visite])=>({nome,visite})).sort((a,b)=>b.visite-a.visite);

// Lo stesso riassunto di riassunto_clic (sql/clic-sito.sql), fatto dai segni grezzi: se cambia uno, va cambiato anche l'altro.
function summary(rows){const TOUCH=['clic','contatto','trascina'],byVisit=new Map(),marks={},stay={};
 const median=a=>{if(!a.length)return null;a.sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
 const byName=(a,b)=>b.visite-a.visite||(b.volte??0)-(a.volte??0)||a.nome.localeCompare(b.nome);
 for(const r of rows){if(!byVisit.has(r.visita))byVisit.set(r.visita,[]);byVisit.get(r.visita).push(r);
  if(r.tipo==='tempo'){const s=stay[r.nome]??=new Map();s.set(r.visita,(s.get(r.visita)??0)+Number(r.valore))}
  else if(r.tipo!=='visita'){const m=(marks[r.tipo]??=new Map());if(!m.has(r.nome))m.set(r.nome,{volte:0,chi:new Set()});const x=m.get(r.nome);x.volte++;x.chi.add(r.visita)}}
 const all=[...byVisit.values()],having=f=>all.filter(v=>v.some(f)).length;
 const count=k=>{const o={};for(const [r] of all)o[r[k]]=(o[r[k]]??0)+1;return o};
 const top=(k,n)=>Object.entries(count(k)).map(([nome,visite])=>({nome,visite})).sort(byName).slice(0,n);
 return {visite:all.length,tocca:having(r=>TOUCH.includes(r.tipo)),scheda:having(r=>r.nome.startsWith('Scheda del tour')),
  modulo:having(r=>r.tipo==='modulo'&&r.nome==='aperto'),inviato:having(r=>r.tipo==='contatto'&&r.nome.startsWith('Modulo')),contatto:having(r=>r.tipo==='contatto'),
  primo:median(all.map(v=>v.filter(r=>TOUCH.includes(r.tipo)).map(r=>r.dopo)).filter(d=>d.length).map(d=>Math.min(...d))),
  schermi:count('schermo'),lingue:count('lingua'),da:top('da',8),pagine:top('pagina',10),
  sezioni:Object.entries(stay).map(([nome,s])=>({nome,visite:s.size,secondi:Math.round(median([...s.values()]))})).sort(byName),
  segni:Object.fromEntries(Object.entries(marks).map(([t,m])=>[t,[...m].map(([nome,x])=>({nome,volte:x.volte,visite:x.chi.size})).sort(byName).slice(0,25)]))}}
async function loadClicks(){const p=PERIODS[clickPeriod];if(p.days)return db.clicks(p.days,clickScreen);
 const rows=await db.clicksSince(p.from(),clickScreen);return rows&&summary(rows)}

// Cosa dicono i numeri, in parole. Sotto le 30 visite sarebbe solo caso.
function reading(r){if(r.visite<30)return [PERIODS[clickPeriod].days?`Per ora ${r.visite===1?'c’è 1 visita':`ci sono ${r.visite} visite`}: aspettate di averne almeno 30 prima di trarre conclusioni.`
  :`${r.visite===1?'C’è 1 visita':`Ci sono ${r.visite} visite`} in questo periodo: poche per trarre conclusioni, guardate anche un periodo più lungo.`];
 const out=[],still=pct(r.visite-r.tocca,r.visite),empty=r.segni.vuoto?.[0],again=r.segni.insiste?.[0];
 if(still>=50)out.push(`${still} visite su 100 non toccano niente: l’inizio della pagina forse non fa capire cosa fare.`);
 if(r.primo>=20)out.push(`Di solito il primo tocco arriva dopo ${Math.round(r.primo)} secondi: è tanto, forse c’è troppo da capire.`);
 if(empty&&pct(empty.visite,r.visite)>=10)out.push(`Molti toccano “${esc(empty.nome)}”, che non è un pulsante: forse dovrebbe esserlo.`);
 if(again&&pct(again.visite,r.visite)>=5)out.push(`Alcuni insistono su “${esc(again.nome)}”: lì qualcosa non risponde come si aspettano.`);
 if(r.modulo>=10&&pct(r.inviato,r.modulo)<30)out.push(`Solo ${pct(r.inviato,r.modulo)} moduli aperti su 100 arrivano al messaggio: guardate sotto dove si fermano.`);
 return out.length?out:['Nessun segnale di difficoltà evidente.']}

async function clicks(){const mine=++clickAsk;
 const chip=(on,attr,label)=>`<button class="chip ${on?'on':''}" ${attr} aria-pressed="${on}">${label}</button>`;
 const head=`<div class="top"><h1>Clic del sito</h1></div><p class="sub">Dati anonimi. Una visita è una pagina aperta.</p>
 <div class="group">${Object.entries(PERIODS).map(([k,p])=>chip(clickPeriod===k,`data-cg="${k}"`,p.label)).join('')}</div>
 <div class="group">${[['','Tutti'],['telefono','Telefono'],['tablet','Tablet'],['computer','Computer']].map(([s,l])=>chip(clickScreen===s,`data-cs="${s}"`,l)).join('')}</div>`;
 app.innerHTML=head+'<p role="status">Carico i dati…</p>';
 let r,err;try{r=await loadClicks()}catch(e){err=e.message}
 if(mine!==clickAsk||V!=='E'||open_!==null)return;
 if(err)return void(app.innerHTML=head+`<p class="err">Non riesco a leggere i dati: ${esc(err)}</p>`);
 if(!r)return void(app.innerHTML=head+'<p class="calc">Manca la tabella dei clic: va eseguito una volta il file sql/clic-sito.sql in Supabase, SQL Editor.</p>');
 if(!r.visite)return void(app.innerHTML=head+'<p class="calc">Nessuna visita in questo periodo.</p>');
 const g=r.segni,steps=[['Hanno aperto il sito',r.visite],['Hanno toccato qualcosa',r.tocca],['Hanno aperto una scheda',r.scheda],['Hanno aperto il modulo',r.modulo],['Hanno preparato il messaggio dal modulo',r.inviato]];
 const form=k=>often(g.modulo?.filter(m=>m.nome.startsWith(k)).map(m=>({...m,nome:m.nome.slice(k.length).trim()})));
 app.innerHTML=head+`<div class="card"><b>In breve</b>${reading(r).map(t=>`<p>${t}</p>`).join('')}</div>
 <h3>Dal sito al messaggio</h3>${bars(steps.map(([nome,n])=>({nome,visite:n,nota:`${n} (${pct(n,r.visite)}%)`})),'')}
 <p class="sub">In tutto ${visits(r.contatto)} con un tocco su WhatsApp o email, anche fuori dal modulo.</p>
 <h3>Dove toccano di più</h3>${bars(often(g.clic),'Ancora nessun clic.')}
 <h3>Tocchi a vuoto</h3><p class="sub">Punti che sembrano pulsanti ma non lo sono.</p>${bars(often(g.vuoto),'Nessuno.')}
 <h3>Dove insistono</h3><p class="sub">Tre tocchi di fila nello stesso punto: di solito è confusione.</p>${bars(often(g.insiste),'Nessuno.')}
 <h3>Quanto si fermano</h3><p class="sub">Secondi tipici su ogni parte della pagina, e quante visite ci arrivano.</p>${bars(r.sezioni.map(s=>({...s,nota:`${visits(s.visite)}, ${s.secondi} s`})),'Ancora niente.')}
 <h3>Contatti</h3>${bars(often(g.contatto),'Ancora nessuno.')}
 <h3>Modulo lasciato a metà, dopo quale campo</h3>${bars(form('lasciato dopo:'),'Nessuno.')}
 <h3>Errori nel modulo</h3>${bars(form('errore:'),'Nessuno.')}
 <h3>Gesti col dito</h3>${bars(often(g.trascina),'Ancora nessuno.')}
 <h3>Chi visita</h3><div class="two"><div><p class="sub">Schermo</p>${bars(names(r.schermi),'')}</div><div><p class="sub">Lingua</p>${bars(names(r.lingue),'')}</div><div><p class="sub">Da dove arrivano</p>${bars(r.da,'')}</div><div><p class="sub">Pagine</p>${bars(r.pagine,'')}</div></div>`}
