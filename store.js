// Tutto ciò che parla con Supabase sta qui.
const SELECT = variantCols => `*, stops(position,title,note,topics,pt), outings(id,day,note), itinerary:itineraries(id,zone,park,meet,drive_km,drive_min, variants(${variantCols}))`;
const VCOLS = 'id,position,name,km,up,max_ele,shape,track';
const byPosition = (a, b) => a.position - b.position;

function makeDb(config) {
  if (!config.url || !config.key || !window.supabase) return null;
  const sb = window.supabase.createClient(config.url, config.key);
  const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    async user() { return (await sb.auth.getSession()).data.session?.user ?? null; },
    async signIn(password) { check(await sb.auth.signInWithPassword({ email: config.email, password })); },
    async signOut() { await sb.auth.signOut(); },
    async load(withGpx) {
      const rows = check(await sb.from('experiences').select(SELECT(withGpx ? VCOLS + ',gpx' : VCOLS)).order('created_at'));
      return rows.map(({ itinerary_id, created_at, ...r }) => {
        r.stops.sort(byPosition);
        r.itinerary?.variants.sort(byPosition);
        return r;
      });
    },
    async save(doc) { check(await sb.rpc('save_experience', { doc })); },
    // uscite pubblicate sul sito; null se la tabella non c'è ancora (vedi sql/uscite-sito.sql)
    async site() {
      const { data, error } = await sb.from('site_events').select('*');
      if (['PGRST205', '42P01'].includes(error?.code)) return null;
      return check({ data, error });
    },
    async publish(event) { check(await sb.from('site_events').upsert(event)); },
    async uploadPhoto(blob) {
      const bucket = sb.storage.from('site-photos'), path = crypto.randomUUID() + '.jpg';
      check(await bucket.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
      return bucket.getPublicUrl(path).data.publicUrl;
    },
    async unpublish(outingId) { check(await sb.from('site_events').delete().eq('outing_id', outingId)); },
    // riassunto dei clic sul sito; null se la tabella non c'è ancora (vedi sql/clic-sito.sql)
    async clicks(giorni, schermo) {
      const { data, error } = await sb.rpc('riassunto_clic', { giorni, schermo_scelto: schermo });
      if (['PGRST202', '42883'].includes(error?.code)) return null;
      return check({ data, error });
    },
    // segni grezzi dei clic da un momento in poi, a pagine di 1000 (il massimo per richiesta); null come sopra
    async clicksSince(from, schermo, versione) {
      const rows = [];
      for (let page; !page || page.length === 1000;) {
        let q = sb.from('site_clicks').select('id,visita,pagina,lingua,schermo,da,tipo,nome,valore,dopo')
          .gt('quando', from.toISOString()).gt('id', rows.at(-1)?.id ?? 0).order('id').limit(1000);
        if (schermo) q = q.eq('schermo', schermo);
        // le pagine di prova si firmano con la loro cartella davanti ("prova-b/index.html"), il sito vero no
        if (versione) q = versione === 'sito' ? q.not('pagina', 'like', '%/%') : q.like('pagina', versione + '/%');
        const { data, error } = await q;
        if (['PGRST205', '42P01'].includes(error?.code)) return null;
        page = check({ data, error });
        rows.push(...page);
      }
      return rows;
    },
    async remove(id) { check(await sb.rpc('delete_experience', { exp: id })); },
  };
}
