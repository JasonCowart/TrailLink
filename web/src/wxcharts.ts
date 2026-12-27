// Hourly weather charts, Weather Underground style: a row of days (high | low, icon, rain), then temperature,
// sky & moisture, rain amount and wind on one shared 7-day time axis, with night shading, a "now" line and colour
// fills. Data: the National Weather Service hourly grid (the same forecast, hour by hour). Swipe to scroll the
// days; tap any chart: one cursor runs through all of them and a readout shows that hour.
export interface Grid {
  at: number; t0: number; n: number;
  temp: number[]; feels: number[]; dew: number[]; rh: number[]; sky: number[]; pop: number[];
  qpf: number[]; snow: number[]; wind: number[]; gust: number[]; dir: number[];
}
export interface DayHead { t: number; hi: number | null; lo: number | null; icon: string; short: string }

const H = 3600000;
// "2026-11-29T02:00:00+00:00/PT3H" → [start ms, hours]
function span(v: string): [number, number] {
  const [a, d] = v.split('/');
  const m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(d ?? '') ?? [];
  return [Date.parse(a), Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0) + Number(m[3] ?? 0) / 60 || 1];
}
type Raw = { uom?: string; values: { validTime: string; value: number | null }[] } | undefined;
/** One value per hour from t0, converted to US units; NaN where the forecast has nothing. Amounts (rain, snow)
 *  covering several hours are spread over them. */
function hourly(raw: Raw, t0: number, n: number, kind: 'temp' | 'pct' | 'speed' | 'amount' | 'deg'): number[] {
  const out = new Array<number>(n).fill(NaN);
  if (!raw) return out;
  const uom = raw.uom ?? '';
  const conv = (v: number) => kind === 'temp' ? (/degF/.test(uom) ? v : v * 9 / 5 + 32)
    : kind === 'speed' ? (/km_h/.test(uom) ? v * 0.621371 : /m_s/.test(uom) ? v * 2.23694 : v)
    : kind === 'amount' ? (/mm/.test(uom) ? v / 25.4 : /m$/.test(uom) ? v * 39.37 : v) : v;
  for (const { validTime, value } of raw.values) {
    if (value == null) continue;
    const [s, hrs] = span(validTime);
    const k0 = Math.round((s - t0) / H);
    for (let k = Math.max(0, k0); k < Math.min(n, k0 + Math.ceil(hrs)); k++) out[k] = kind === 'amount' ? conv(value) / Math.ceil(hrs) : conv(value);
  }
  return out;
}
/** The hourly grid for the next 7 days, starting at midnight today (local). */
export async function fetchGrid(url: string): Promise<Grid> {
  const r = await fetch(url, { headers: { accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`grid ${r.status}`);
  const g = (await r.json()).properties;
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const t0 = d.getTime(), n = 24 * 7;
  return {
    at: Date.now(), t0, n,
    temp: hourly(g.temperature, t0, n, 'temp'), feels: hourly(g.apparentTemperature, t0, n, 'temp'), dew: hourly(g.dewpoint, t0, n, 'temp'),
    rh: hourly(g.relativeHumidity, t0, n, 'pct'), sky: hourly(g.skyCover, t0, n, 'pct'), pop: hourly(g.probabilityOfPrecipitation, t0, n, 'pct'),
    qpf: hourly(g.quantitativePrecipitation, t0, n, 'amount'), snow: hourly(g.snowfallAmount, t0, n, 'amount'),
    wind: hourly(g.windSpeed, t0, n, 'speed'), gust: hourly(g.windGust, t0, n, 'speed'), dir: hourly(g.windDirection, t0, n, 'deg'),
  };
}
/** Hours that actually have data (the grid ends before 7 days in some places). */
export const gridHours = (g: Grid) => { let n = g.n; while (n > 24 && Number.isNaN(g.temp[n - 1])) n--; return n; };

// ---- drawing
export const PX = 4;           // px per hour: 7 days ≈ 670 px, scrolls sideways
const PAD_T = 8, PAD_B = 16;
const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v) : '–');
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function path(vals: number[], y: (v: number) => number): string {
  let d = '', pen = false;
  vals.forEach((v, i) => {
    if (!Number.isFinite(v)) { pen = false; return; }
    const X = (i * PX + PX / 2).toFixed(1), Y = y(v).toFixed(1);
    d += `${pen ? 'L' : 'M'}${X} ${Y}`; pen = true;
  });
  return d;
}
function area(vals: number[], y: (v: number) => number, base: number): string {
  let d = '', start = -1;
  const close = (end: number) => { if (start >= 0) d += `L${(end * PX + PX / 2).toFixed(1)} ${base}L${(start * PX + PX / 2).toFixed(1)} ${base}Z`; start = -1; };
  vals.forEach((v, i) => {
    if (!Number.isFinite(v)) { close(i - 1); return; }
    const X = (i * PX + PX / 2).toFixed(1), Y = y(v).toFixed(1);
    if (start < 0) { start = i; d += `M${X} ${base}L${X} ${Y}`; } else d += `L${X} ${Y}`;
  });
  close(vals.length - 1);
  return d;
}
interface Frame { W: number; h: number; nights: [number, number][]; nowX: number; dayX: number[] }
/** Night bands, day dividers and the "now" line, under the data. */
function backdrop(fr: Frame, h: number, grid: number[], y: (v: number) => number) {
  return `${fr.nights.map(([a, b]) => `<rect x="${a}" y="0" width="${b - a}" height="${h}" fill="#0B0E12" opacity=".55"/>`).join('')}
    ${grid.map(v => `<line x1="0" x2="${fr.W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#fff" stroke-opacity=".08"/>`).join('')}
    ${fr.dayX.map(x => `<line x1="${x}" x2="${x}" y1="0" y2="${h}" stroke="#fff" stroke-opacity=".16"/>`).join('')}`;
}
const nowLine = (fr: Frame, h: number) => fr.nowX >= 0 ? `<line x1="${fr.nowX}" x2="${fr.nowX}" y1="0" y2="${h}" stroke="#fff" stroke-width="1.5" stroke-opacity=".9"/>` : '';
function yLabels(vals: number[], y: (v: number) => number, fmt = (v: number) => String(v)) {
  return `<div class="wxcy">${vals.map(v => `<span style="top:${y(v).toFixed(1)}px">${fmt(v)}</span>`).join('')}</div>`;
}
/** A chart's value→height scale as "y(0),slope", so the tap labels can find each line's height. */
const lin = (y: (v: number) => number) => `${y(0).toFixed(3)},${(y(1) - y(0)).toFixed(5)}`;
const ticks = (lo: number, hi: number, step: number) => { const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(4)); return out; };

/** The whole block: day row + 4 charts in one sideways scroller, legends under it, a readout above it. */
export function wxChartsHtml(g: Grid, days: DayHead[], nightsOf: (t0: number, n: number) => [number, number][], iconSvg: (short: string, day: boolean, size: number) => string, now = Date.now()): string {
  const n = gridHours(g), W = n * PX;
  const nights = nightsOf(g.t0, n).map(([a, b]) => [Math.max(0, (a - g.t0) / H * PX), Math.min(W, (b - g.t0) / H * PX)] as [number, number]).filter(([a, b]) => b > a);
  const dayX: number[] = []; for (let k = 24; k < n; k += 24) dayX.push(k * PX);
  const nowX = now > g.t0 && now < g.t0 + n * H ? (now - g.t0) / H * PX : -1;
  const fr: Frame = { W, h: 0, nights, nowX, dayX };

  // Day row
  const head = `<div class="wxdays" style="width:${W}px">${Array.from({ length: Math.ceil(n / 24) }, (_, i) => {
    const t = g.t0 + i * 24 * H, d = days.find(x => new Date(x.t).toDateString() === new Date(t).toDateString());
    const slice = (a: number[]) => a.slice(i * 24, i * 24 + 24).filter(Number.isFinite);
    const temps = slice(g.temp), rain = slice(g.qpf).reduce((s, v) => s + v, 0), snow = slice(g.snow).reduce((s, v) => s + v, 0);
    const hi = d?.hi ?? (temps.length ? Math.max(...temps) : null), lo = d?.lo ?? (temps.length ? Math.min(...temps) : null);
    return `<div class="wxd" style="width:${24 * PX}px"><b>${new Date(t).toLocaleDateString([], { weekday: 'short' })} ${new Date(t).getMonth() + 1}/${new Date(t).getDate()}</b>
      <span class="wxhl"><i class="hi">${hi != null ? Math.round(hi) : '–'}°</i> | <i class="lo">${lo != null ? Math.round(lo) : '–'}°F</i></span>
      ${d ? iconSvg(d.short, true, 40) : ''}<small>${d ? esc(d.short) : ''}</small>
      <span class="wxrain">${snow >= 0.1 ? `❄ ${snow.toFixed(1)} in` : `<svg viewBox="0 0 12 14" width="10" height="12"><path d="M6 1C6 1 1.5 6.5 1.5 9a4.5 4.5 0 0 0 9 0C10.5 6.5 6 1 6 1z" fill="#BAE6FD"/></svg> ${rain >= 0.005 ? rain.toFixed(2) : '0'} in`}</span></div>`;
  }).join('')}</div>`;

  // 1. Temperature, feels like, dew point
  const T = [...g.temp, ...g.feels, ...g.dew].slice(0).filter(Number.isFinite);
  const tLo = Math.floor((Math.min(...T) - 3) / 10) * 10, tHi = Math.ceil((Math.max(...T) + 3) / 10) * 10, h1 = 150;
  const y1 = (v: number) => PAD_T + (h1 - PAD_T - PAD_B) * (1 - (v - tLo) / (tHi - tLo));
  const freeze = tLo <= 32 && tHi >= 32;
  const c1 = `<div class="wxc">${yLabels(ticks(tLo, tHi, 10), y1)}<svg width="${W}" height="${h1}" viewBox="0 0 ${W} ${h1}" data-y="${lin(y1)}">
    <defs><linearGradient id="gT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EF4444" stop-opacity=".45"/><stop offset="1" stop-color="#EF4444" stop-opacity="0"/></linearGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    ${backdrop(fr, h1, ticks(tLo, tHi, 10), y1)}
    ${freeze ? `<line x1="0" x2="${W}" y1="${y1(32)}" y2="${y1(32)}" stroke="#38BDF8" stroke-dasharray="6 5" stroke-width="1.4"/>` : ''}
    <path d="${area(g.temp.slice(0, n), y1, h1 - PAD_B)}" fill="url(#gT)"/>
    <path d="${path(g.dew.slice(0, n), y1)}" fill="none" stroke="#22C55E" stroke-width="2"/>
    <path d="${path(g.feels.slice(0, n), y1)}" fill="none" stroke="#C084FC" stroke-width="2"/>
    <path d="${path(g.temp.slice(0, n), y1)}" fill="none" stroke="#F43F5E" stroke-width="2.6" filter="url(#glow)"/>
    ${nowLine(fr, h1)}<line class="wxcur" x1="-9" x2="-9" y1="0" y2="${h1}"/><g class="wxtip"></g></svg></div>`;

  // 2. Sky & moisture: cloud cover (grey), chance of rain (blue), humidity (line)
  const h2 = 120, y2 = (v: number) => PAD_T + (h2 - PAD_T - PAD_B) * (1 - v / 100);
  const c2 = `<div class="wxc">${yLabels([0, 20, 40, 60, 80, 100], y2)}<svg width="${W}" height="${h2}" viewBox="0 0 ${W} ${h2}" data-y="${lin(y2)}">
    <defs><linearGradient id="gS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E5E7EB" stop-opacity=".8"/><stop offset="1" stop-color="#9CA3AF" stop-opacity=".45"/></linearGradient>
    <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38BDF8" stop-opacity=".95"/><stop offset="1" stop-color="#0284C7" stop-opacity=".6"/></linearGradient></defs>
    ${backdrop(fr, h2, [0, 20, 40, 60, 80, 100], y2)}
    <path d="${area(g.sky.slice(0, n), y2, h2 - PAD_B)}" fill="url(#gS)"/>
    <path d="${area(g.pop.slice(0, n), y2, h2 - PAD_B)}" fill="url(#gP)"/><path d="${path(g.pop.slice(0, n), y2)}" fill="none" stroke="#7DD3FC" stroke-width="1.5"/>
    <path d="${path(g.rh.slice(0, n), y2)}" fill="none" stroke="#D9D96A" stroke-width="2"/>
    ${nowLine(fr, h2)}<line class="wxcur" x1="-9" x2="-9" y1="0" y2="${h2}"/><g class="wxtip"></g></svg></div>`;

  // 3. Rain amount per hour (bars) and the running total (line)
  const q = g.qpf.slice(0, n), s = g.snow.slice(0, n);
  let run = 0; const total = q.map(v => (run += Number.isFinite(v) ? v : 0));
  // Bars use the left scale (inches per hour); the running total has its own scale, labelled at its end.
  // Snow (inches of snow) shares the bar scale, so it isn't cut off at the top; rain bars are drawn over it.
  const snowAll = s.reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0), hasSnow = s.some(v => v > 0.001);
  const qMax = Math.max(0.04, ...q.filter(Number.isFinite), ...s.filter(Number.isFinite)), qStep = qMax > 0.5 ? 0.2 : qMax > 0.2 ? 0.1 : qMax > 0.08 ? 0.05 : 0.02;
  const qTop = Math.ceil(qMax / qStep) * qStep, h3 = 90, y3 = (v: number) => PAD_T + (h3 - PAD_T - PAD_B) * (1 - v / qTop);
  const tTop = Math.max(0.1, run), yT = (v: number) => PAD_T + 10 + (h3 - PAD_T - 10 - PAD_B) * (1 - v / tTop);
  const c3 = `<div class="wxc">${yLabels(ticks(0, qTop, qStep), y3, v => v.toFixed(2))}<svg width="${W}" height="${h3}" viewBox="0 0 ${W} ${h3}" data-y="${lin(y3)}" data-yt="${lin(yT)}">
    ${backdrop(fr, h3, ticks(0, qTop, qStep), y3)}
    ${s.map((v, i) => Number.isFinite(v) && v > 0.001 ? `<rect x="${i * PX + 0.4}" y="${y3(v).toFixed(1)}" width="${PX - 0.8}" height="${(h3 - PAD_B - y3(v)).toFixed(1)}" fill="#C084FC" opacity=".85" rx="1"/>` : '').join('')}
    ${q.map((v, i) => Number.isFinite(v) && v > 0.001 ? `<rect x="${i * PX + 0.4}" y="${y3(v).toFixed(1)}" width="${PX - 0.8}" height="${(h3 - PAD_B - y3(v)).toFixed(1)}" fill="#3B82F6" rx="1"/>` : '').join('')}
    <path d="${path(total, yT)}" fill="none" stroke="#4ADE80" stroke-width="2"/>
    ${run >= 0.01 || hasSnow ? `<text x="${W - 4}" y="${(Math.max(14, yT(run) - 4)).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="#4ADE80">${run.toFixed(2)} in ${hasSnow ? 'water' : 'total'}${hasSnow ? `<tspan fill="#C084FC"> · ${snowAll.toFixed(1)} in snow</tspan>` : ''}</text>` : `<text x="${(fr.nowX > 0 ? fr.nowX : 0) + 8}" y="${h3 / 2}" font-size="11.5" fill="#94A3B8">No rain in the forecast</text>`}
    ${nowLine(fr, h3)}<line class="wxcur" x1="-9" x2="-9" y1="0" y2="${h3}"/><g class="wxtip"></g></svg></div>`;

  // 4. Wind speed (filled), gusts (dashed), direction arrows every 3 hours
  const wv = [...g.wind, ...g.gust].slice(0).filter(Number.isFinite);
  const wTop = Math.max(10, Math.ceil((Math.max(...wv, 0) + 2) / 5) * 5), h4 = 120, y4 = (v: number) => PAD_T + 6 + (h4 - PAD_T - 6 - PAD_B) * (1 - v / wTop);
  const arrows = g.wind.slice(0, n).map((v, i) => i % 3 === 1 && Number.isFinite(v) && Number.isFinite(g.dir[i])
    ? `<g transform="translate(${i * PX + PX / 2} ${y4(v).toFixed(1)}) rotate(${(g.dir[i] + 180) % 360})"><path d="M0 -6L3.6 4L0 1.8L-3.6 4Z" fill="#93C5FD" stroke="#1E3A8A" stroke-width=".6"/></g>` : '').join('');
  const c4 = `<div class="wxc">${yLabels(ticks(0, wTop, wTop > 20 ? 10 : 5), y4)}<svg width="${W}" height="${h4}" viewBox="0 0 ${W} ${h4}" data-y="${lin(y4)}">
    <defs><linearGradient id="gW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B82F6" stop-opacity=".55"/><stop offset="1" stop-color="#3B82F6" stop-opacity=".05"/></linearGradient></defs>
    ${backdrop(fr, h4, ticks(0, wTop, wTop > 20 ? 10 : 5), y4)}
    <path d="${area(g.wind.slice(0, n), y4, h4 - PAD_B)}" fill="url(#gW)"/>
    <path d="${path(g.gust.slice(0, n), y4)}" fill="none" stroke="#93C5FD" stroke-width="1.4" stroke-dasharray="4 3"/>
    <path d="${path(g.wind.slice(0, n), y4)}" fill="none" stroke="#60A5FA" stroke-width="2.2"/>${arrows}
    ${nowLine(fr, h4)}<line class="wxcur" x1="-9" x2="-9" y1="0" y2="${h4}"/><g class="wxtip"></g></svg></div>`;

  const key = (c: string, t: string, dash = false) => `<span><i style="background:${c}${dash ? ';background:repeating-linear-gradient(90deg,' + c + ' 0 5px,transparent 5px 8px)' : ''}"></i>${t}</span>`;
  return `<div class="wxcharts">
    <div class="wxread" aria-live="polite"></div>
    <div class="wxscroll" data-t0="${g.t0}" data-n="${n}">${head}
      <p class="wxct">Temperature °F</p>${c1}<p class="wxct">Sky and moisture %</p>${c2}<p class="wxct">${hasSnow ? 'Rain and snow' : 'Rain'}, inches</p>${c3}<p class="wxct">Wind, mph</p>${c4}</div>
    <div class="wxkeys">
      <div>${key('#F43F5E', 'Temperature')}${key('#C084FC', 'Feels like')}${key('#22C55E', 'Dew point')}${freeze ? key('#38BDF8', 'Freezing', true) : ''}</div>
      <div>${key('#38BDF8', 'Chance of rain')}${key('#D1D5DB', 'Cloud cover')}${key('#D9D96A', 'Humidity')}</div>
      <div>${key('#3B82F6', 'Rain per hour')}${key('#4ADE80', 'Running total')}${s.some(v => v > 0.001) ? key('#C084FC', 'Snow') : ''}</div>
      <div>${key('#60A5FA', 'Wind')}${key('#93C5FD', 'Gusts', true)}<span>▲ blowing toward</span></div>
    </div>
    <p class="quiet wxsrc">National Weather Service hourly forecast · as of ${new Date(g.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · night shaded · white line = now · tap a chart to see that hour's numbers</p>
  </div>`;
}

/** Make the charts draggable: one cursor through all charts, readout above, starts at "now" scrolled into view. */
export function attachCharts(root: HTMLElement, g: Grid) {
  const sc = root.querySelector<HTMLElement>('.wxscroll'); if (!sc) return;
  const read = root.querySelector<HTMLElement>('.wxread')!, n = Number(sc.dataset.n);
  const compass = (d: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const svgs = [...sc.querySelectorAll<SVGSVGElement>('.wxc svg')];
  const scale = (el: SVGSVGElement, key = 'y') => { const [a, b] = (el.dataset[key] ?? '0,0').split(',').map(Number); return (v: number) => a + b * v; };
  const ok = (v: number) => Number.isFinite(v);
  type Tip = { v: number; c: string; t: string; y?: (v: number) => number };
  /** Values beside their lines at the cursor: a dot on each line and its number right next to it (no looking up at a
   *  readout). Labels go right of the cursor, or left near the visible edge, and are nudged apart so none overlap. */
  const tips = (el: SVGSVGElement, x: number, list: Tip[]) => {
    const layer = el.querySelector('.wxtip'); if (!layer) return;
    const y0 = scale(el), h = el.height.baseVal.value;
    const items = list.filter(i => ok(i.v)).map(i => ({ ...i, dot: (i.y ?? y0)(i.v) })).map(i => ({ ...i, ly: i.dot })).sort((a, b) => a.dot - b.dot);
    for (let i = 1; i < items.length; i++) items[i].ly = Math.max(items[i].ly, items[i - 1].ly + 15);
    const over = items.length ? items[items.length - 1].ly - (h - PAD_B + 2) : 0;
    if (over > 0) items.forEach(i => { i.ly -= over; });
    for (let i = items.length - 2; i >= 0; i--) items[i].ly = Math.min(items[i].ly, items[i + 1].ly - 15);
    items.forEach(i => { i.ly = Math.max(11, i.ly); });
    const visRight = sc.getBoundingClientRect().right - el.getBoundingClientRect().left;
    const right = x + 96 < visRight, tx = right ? x + 8 : x - 8;
    layer.innerHTML = items.map(i => `<circle cx="${x}" cy="${i.dot.toFixed(1)}" r="3.6" fill="${i.c}" stroke="#0B0E12" stroke-width="1.5"/>
      <text x="${tx}" y="${(i.ly + 4).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" fill="${i.c}">${i.t}</text>`).join('');
  };
  let cur = -1;
  const show = (k: number) => {
    k = Math.max(0, Math.min(n - 1, k)); cur = k;
    const x = k * PX + PX / 2;
    for (const l of sc.querySelectorAll<SVGLineElement>('.wxcur')) { l.setAttribute('x1', String(x)); l.setAttribute('x2', String(x)); }
    const t = new Date(g.t0 + k * H);
    read.innerHTML = `<b>${t.toLocaleDateString([], { weekday: 'long' })} ${t.toLocaleTimeString([], { hour: 'numeric' })}</b>`;
    const [s1, s2, s3, s4] = svgs; if (!s4) return;
    const temp = g.temp[k], feels = g.feels[k];
    tips(s1, x, [{ v: temp, c: '#FB7185', t: `${f0(temp)}°` },
      ...(ok(feels) && Math.round(feels) !== Math.round(temp) ? [{ v: feels, c: '#D8B4FE', t: `feels ${f0(feels)}°` }] : []),
      { v: g.dew[k], c: '#4ADE80', t: `dew ${f0(g.dew[k])}°` }]);
    tips(s2, x, [{ v: g.pop[k], c: '#7DD3FC', t: `${f0(g.pop[k])}% rain` }, { v: g.sky[k], c: '#E5E7EB', t: `${f0(g.sky[k])}% clouds` }, { v: g.rh[k], c: '#E8E87A', t: `${f0(g.rh[k])}% humid` }]);
    let so = 0; for (let i = 0; i <= k; i++) so += ok(g.qpf[i]) ? g.qpf[i] : 0;
    const anyRain = g.qpf.slice(0, n).some(v => v > 0.001), rain = g.qpf[k], snow = g.snow[k];
    tips(s3, x, [...(ok(rain) && rain >= 0.005 ? [{ v: rain, c: '#93C5FD', t: `${rain.toFixed(2)} in this hour` }] : []),
      ...(ok(snow) && snow >= 0.005 ? [{ v: snow, c: '#D8B4FE', t: `${snow.toFixed(snow < 0.095 ? 2 : 1)} in snow` }] : []),
      ...(anyRain && so >= 0.005 ? [{ v: so, c: '#4ADE80', t: `${so.toFixed(2)} in so far`, y: scale(s3, 'yt') }] : [])]);
    const wind = g.wind[k], gust = g.gust[k];
    tips(s4, x, [{ v: wind, c: '#93C5FD', t: `${ok(g.dir[k]) ? compass(g.dir[k]) + ' ' : ''}${f0(wind)} mph` },
      ...(ok(gust) && gust > wind + 2 ? [{ v: gust, c: '#BFDBFE', t: `gusts ${f0(gust)}` }] : [])]);
  };
  // After a swipe, flip the labels to whichever side of the cursor is still on screen.
  let raf = 0;
  sc.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (cur >= 0) show(cur); }); }, { passive: true });
  // Measure from the charts' own left edge (the scroller has a left margin for the scale), which already moves
  // with the swipe.
  const at = (e: PointerEvent) => { const r = (sc.querySelector('.wxdays') ?? sc).getBoundingClientRect(); return Math.floor((e.clientX - r.left) / PX); };
  // Swipe scrolls the days; a tap (or hovering with a mouse) puts the cursor on that hour.
  let down: { x: number; y: number } | null = null;
  sc.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  sc.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && (e.target as Element).closest('.wxc, .wxdays')) show(at(e)); down = null; });
  sc.addEventListener('pointercancel', () => { down = null; });
  sc.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') show(at(e)); });
  const nowK = Math.floor((Date.now() - g.t0) / H);
  show(nowK);
  sc.scrollLeft = Math.max(0, nowK * PX - 24);
}
