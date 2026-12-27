import MiniSearch from 'minisearch';
import { COUNTIES, isLake, midas, type Index } from './data';

/* names anglers use for the same fish */
const ALSO: Record<string, string> = {
  'Lake trout': 'togue laker', 'Brook trout': 'squaretail brookie', 'Landlocked salmon': 'ouananiche',
  'Chain pickerel': 'pickerel', Cusk: 'burbot', 'Arctic charr': 'char blueback', Muskellunge: 'muskie musky',
  'Black crappie': 'crappie', 'Rainbow smelt': 'smelts', 'Brown bullhead': 'hornpout',
};

const countyName = new RegExp(`\\b(${COUNTIES.join('|')})\\s+county\\b`, 'i');

export function buildSearch({ lakes, rivers, species }: Index) {
  const fish = species.map(s => s + ' ' + (ALSO[s] ?? ''));
  const size = new Map<string, number>();
  const waters = [...lakes, ...rivers];
  const byId = new Map(waters.map(w => [w.id, w]));
  const mini = new MiniSearch<{ id: string; name: string; number: string; county: string; fish: string }>({
    fields: ['name', 'number', 'county', 'fish'],
    searchOptions: {
      combineWith: 'AND', prefix: true, boost: { name: 6, number: 6 },
      boostDocument: id => 1 + Math.log10(1 + (size.get(id) ?? 0)) / 4, /* of two Long Ponds, the bigger first */
    },
  });
  waters.forEach(w => size.set(w.id, w.size ?? 0));
  let added = 0;
  const step = () => {
    mini.addAll(waters.slice(added, added += 400).map(w => ({
      id: w.id, name: [w.name, ...(isLake(w) ? w.aka ?? [] : [])].join(' '),
      number: isLake(w) ? `${w.id} ${midas(w.id)}` : w.id, county: w.cty.join(' '), fish: w.sp.map(i => fish[i]).join(' '),
    })));
  };
  const boost = (id: string) => 1 + Math.log10(1 + (size.get(id) ?? 0)) / 4;

  /* the species a query names, by their own name or another; "bass" takes in every bass */
  const named = (q: string) => {
    const own = species.flatMap((s, i) => s.toLowerCase() === q || ALSO[s]?.split(' ').includes(q) ? [i] : []);
    if (own.length && !q.includes(' ')) species.forEach((s, i) => { if (!own.includes(i) && s.toLowerCase().split(/\W+/).includes(q)) own.push(i); });
    return own;
  };
  const text = (q: string) => {
    while (added < waters.length) step(); /* asked for before it was ready */
    let found = mini.search(q);
    if (!found.length) found = mini.search(q, { fuzzy: 0.25 });
    return new Map(found.map(r => [r.id as string, r.score]));
  };

  /* null means no search. Misspellings are only forgiven when nothing matches as typed. */
  const search = (query: string): Map<string, number> | null => {
    let q = query.trim();
    if (!q) return null;
    /* an ID means that water and no other, or nothing */
    const id = /^(midas\s*[#:]?\s*)?(\d+)$/i.exec(q), ms = /^ms\s*(\d+)$/i.exec(q);
    if (id || ms) {
      const key = id ? String(Number(id[2])) : 'MS' + ms![1].padStart(4, '0');
      const out = new Map<string, number>(byId.has(key) ? [[key, 1000]] : []);
      /* a bare number can also be part of a name */
      if (id && !id[1]) waters.forEach(w => { if (w.id !== key && w.name.split(/\W+/).includes(q)) out.set(w.id, boost(w.id)); });
      return out;
    }
    let county = '';
    q = q.replace(countyName, (_, c: string) => { county = COUNTIES.find(x => x.toLowerCase() === c.toLowerCase())!; return ' '; }).trim();
    /* "County" and "MIDAS": the labels are not part of what is indexed */
    q = q.replace(/\b(county|midas)\b/gi, ' ').trim().replace(/\s+/g, ' ') || (county ? '' : query.trim());
    const is = named(q.toLowerCase());
    let out: Map<string, number>;
    if (is.length || !q) out = new Map(waters.filter(w => !q || w.sp.some(i => is.includes(i))).map(w => [w.id, boost(w.id)]));
    else out = text(q);
    if (county) out.forEach((_, k) => { if (!byId.get(k)!.cty.includes(county)) out.delete(k); });
    return out;
  };
  /* one step of the index at a time, leaving the page free in between */
  search.warm = () => { if (added >= waters.length) return; step(); setTimeout(search.warm, 0); };
  return search;
}
