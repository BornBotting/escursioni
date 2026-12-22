// Vista "Clic del sito": cosa fanno le persone sul sito Anna e Andre. I dati li raccoglie il sito, in forma anonima
// (sql/clic-sito.sql e, nel repo sito-sicilia, src/segna.ts).
let clickDays=30,clickScreen='',clickAsk=0;
const pct=(n,tot)=>tot?Math.round(n/tot*100):0;
const visits=n=>n===1?'1 visita':n+' visite';
// barre: righe di {nome, visite, nota}, larghe in proporzione alla più lunga
function bars(rows,empty){if(!rows?.length)return `<p class="calc">${empty}</p>`;const max=Math.max(...rows.map(r=>r.visite));
 return `<div class="bars">${rows.map(r=>`<div><span>${esc(r.nome)}</span><b>${r.nota??visits(r.visite)}</b><i style="width:${r.visite/max*100}%"></i></div>`).join('')}</div>`}
const often=rows=>rows?.map(r=>({...r,nota:visits(r.visite)+(r.volte>r.visite?`, ${r.volte} volte`:'')}));
const names=o=>Object.entries(o).map(([nome,visite])=>({nome,visite})).sort((a,b)=>b.visite-a.visite);

// Cosa dicono i numeri, in parole. Sotto le 30 visite sarebbe solo caso.
function reading(r){if(r.visite<30)return [`Per ora ${r.visite===1?'c’è 1 visita':`ci sono ${r.visite} visite`}: aspettate di averne almeno 30 prima di trarre conclusioni.`];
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
 <div class="group">${[[7,'7 giorni'],[30,'30 giorni'],[90,'3 mesi'],[365,'1 anno']].map(([d,l])=>chip(clickDays===d,`data-cg="${d}"`,l)).join('')}</div>
 <div class="group">${[['','Tutti'],['telefono','Telefono'],['tablet','Tablet'],['computer','Computer']].map(([s,l])=>chip(clickScreen===s,`data-cs="${s}"`,l)).join('')}</div>`;
 app.innerHTML=head+'<p role="status">Carico i dati…</p>';
 let r,err;try{r=await db.clicks(clickDays,clickScreen)}catch(e){err=e.message}
 if(mine!==clickAsk||V!=='E'||open_!==null)return;
 if(err)return void(app.innerHTML=head+`<p class="err">Non riesco a leggere i dati: ${esc(err)}</p>`);
 if(!r)return void(app.innerHTML=head+'<p class="calc">Manca la tabella dei clic: va eseguito una volta il file sql/clic-sito.sql in Supabase, SQL Editor.</p>');
 if(!r.visite)return void(app.innerHTML=head+'<p class="calc">Ancora nessuna visita in questo periodo.</p>');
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
