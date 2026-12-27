import MiniSearch from 'minisearch';
import { isLake, midas, type Index } from './data';

/* names anglers use for the same fish */
const ALSO: Record<string, string> = {
  'Lake trout': 'togue laker', 'Brook trout': 'squaretail brookie', 'Landlocked salmon': 'ouananiche',
  'Chain pickerel': 'pickerel', Cusk: 'burbot', 'Arctic charr': 'char blueback', Muskellunge: 'muskie musky',
  'Black crappie': 'crappie', 'Rainbow smelt': 'smelts', 'Brown bullhead': 'hornpout',
};

export function buildSearch({ lakes, rivers, species }: Index) {
  const fish = species.map(s => s + ' ' + (ALSO[s] ?? ''));
  const size = new Map<string, number>();
  const mini = new MiniSearch<{ id: string; name: string; number: string; county: string; fish: string }>({
    fields: ['name', 'number', 'county', 'fish'],
    searchOptions: {
      combineWith: 'AND', prefix: true, boost: { name: 6, number: 6 },
      boostDocument: id => 1 + Math.log10(1 + (size.get(id) ?? 0)) / 4, /* of two Long Ponds, the bigger first */
    },
  });
  mini.addAll([...lakes, ...rivers].map(w => {
    size.set(w.id, w.size ?? 0);
    return {
      id: w.id, name: [w.name, ...(isLake(w) ? w.aka ?? [] : [])].join(' '),
      number: isLake(w) ? `${w.id} ${midas(w.id)}` : w.id, county: w.cty.join(' '), fish: w.sp.map(i => fish[i]).join(' '),
    };
  }));
  /* null means no search. Misspellings are only forgiven when nothing matches as typed. */
  return (query: string): Map<string, number> | null => {
    let q = query.trim();
    if (!q) return null;
    /* "York County" and "MIDAS 390": the labels are not part of what is indexed */
    q = q.replace(/\b(county|midas)\b/gi, ' ').trim() || q;
    let found = mini.search(q);
    if (!found.length) found = mini.search(q, { fuzzy: 0.25 });
    return new Map(found.map(r => [r.id as string, r.score]));
  };
}
