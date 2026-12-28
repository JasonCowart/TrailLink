// Looks (Me › Settings › Look): the same buttons doing the same jobs, drawn four ways. "Original" is the layout published
// 2026-12-27 and always stays a choice (Jason). The styling is in looks.css; Original has none there, so it can't drift.
// Each phone keeps its own look: a mounted iPad and a phone in a pocket may want different ones.
export type Look = 'simple' | 'full' | 'big' | 'orig';
export const LOOKS: { key: Look; name: string; about: string }[] = [
  { key: 'simple', name: 'Simple', about: 'A clean map with just the buttons.' },
  { key: 'full', name: 'Full', about: 'Adds the compass, radar, group line, climb chart and weather.' },
  { key: 'big', name: 'Big', about: 'Large buttons and text, for gloves and bright sun.' },
  { key: 'orig', name: 'Original', about: 'The first layout: compass across the top, weather at the bottom.' },
];
/** What each look shows on the map until the rider changes it. */
export const MAP_EXTRAS = ['compass', 'radar', 'groupLine', 'elevLine'] as const;
export type Extras = Record<(typeof MAP_EXTRAS)[number], boolean>;
export const extrasFor = (k: Look): Extras => { const on = k === 'full' || k === 'orig'; return { compass: on, radar: on, groupLine: on, elevLine: on }; };

/** The look for this phone. A new rider starts with Simple; a phone that already used TrailLink keeps what it had. */
export function startLook(ls: Pick<Storage, 'getItem' | 'setItem'>): Look {
  try {
    const saved = JSON.parse(ls.getItem('traillink.look') ?? 'null') as Look | null;
    if (LOOKS.some(l => l.key === saved)) return saved!;
    const look: Look = ['view', 'tracks', 'group'].some(k => ls.getItem(`traillink.${k}`) != null) ? 'orig' : 'simple';
    ls.setItem('traillink.look', JSON.stringify(look));
    if (look === 'simple') ls.setItem('traillink.welcome', '"todo"'); // new here: the first-time welcome follows the sign-in
    if (look === 'simple') for (const [k, v] of Object.entries(extrasFor(look))) ls.setItem(`traillink.${k}`, JSON.stringify(v));
    return look;
  } catch { return 'simple'; }
}

/** A tiny picture of a look, for the choice in Settings. */
export function lookPic(k: Look): string {
  const b = k === 'big', s = b ? 1.5 : 1, c = b ? '#000' : '#2A322D', y = b ? 106 : 112;
  const extra = k === 'orig' ? '<rect x="4" y="4" width="82" height="8" rx="2" fill="#2A322D"/><circle cx="16" cy="40" r="11" fill="#17414F"/><rect x="4" y="78" width="82" height="11" rx="3" fill="#2A322D"/>'
    : k === 'full' ? '<rect x="4" y="15" width="64" height="9" rx="2" fill="#2A322D"/><circle cx="16" cy="39" r="11" fill="#17414F"/><rect x="4" y="80" width="82" height="13" rx="3" fill="#2A322D"/>' : '';
  const top = k === 'orig' ? 15 : 5;
  return `<svg viewBox="0 0 90 130" aria-hidden="true"><rect width="90" height="130" fill="#DDE3D2"/><path d="M20 130C30 90 50 80 46 50S70 20 80 0" fill="none" stroke="#E8501A" stroke-width="${b ? 5 : 3}"/>
    ${[0, 1, 2].map(i => `<rect x="${86 - 13 * s}" y="${top + i * 15 * s}" width="${13 * s}" height="${13 * s}" rx="3" fill="${c}"/>`).join('')}<rect x="4" y="${top}" width="${22 * s}" height="${7 * s}" rx="4" fill="${c}"/>${extra}
    <circle cx="${4 + 7 * s}" cy="${y - 7 * s}" r="${7 * s}" fill="#C81E1E"/><circle cx="${86 - 7 * s}" cy="${y - 7 * s}" r="${7 * s}" fill="#F59E0B"/><rect y="${b ? 109 : 115}" width="90" height="21" fill="#111"/></svg>`;
}
