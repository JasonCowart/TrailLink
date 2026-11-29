// Weather from the National Weather Service (free, official, US only, no key): hourly and daily forecast plus
// active alerts for where you are. Kept on the phone, so the last forecast still shows with no signal (with its
// time). Sunrise and sunset are worked out on the phone (works offline).
export interface Hour { t: number; temp: number; short: string; pop: number; wind: number; dir: string; day: boolean }
export interface Day { name: string; t?: number; temp: number; short: string; pop: number; day: boolean; detail: string }
export interface WxAlert { id: string; event: string; severity: string; urgency: string; headline: string; description: string; instruction: string; ends: number | null; sent: number }
export interface Wx { at: number; lat: number; lon: number; place: string; hours: Hour[]; days: Day[]; alerts: WxAlert[]; alertsAt: number;
  /** NWS hourly grid URL, and the grid itself once loaded (for the charts). */ gridUrl?: string; grid?: import('./wxcharts.ts').Grid }

const API = 'https://api.weather.gov';
const get = async (url: string) => {
  const r = await fetch(url, { headers: { accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`weather ${r.status}`);
  return r.json();
};
const n = (v: unknown) => (typeof v === 'object' && v ? Number((v as { value: number }).value ?? 0) : Number(v ?? 0));

export async function fetchForecast(lat: number, lon: number): Promise<Omit<Wx, 'alerts' | 'alertsAt' | 'grid'>> {
  const pt = await get(`${API}/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
  const p = pt.properties;
  const [hourly, daily] = await Promise.all([get(p.forecastHourly), get(p.forecast)]);
  const rl = p.relativeLocation?.properties;
  const hours: Hour[] = (hourly.properties.periods as Record<string, unknown>[]).slice(0, 48).map(h => ({
    t: Date.parse(String(h.startTime)), temp: Number(h.temperature), short: String(h.shortForecast), pop: n(h.probabilityOfPrecipitation),
    wind: parseInt(String(h.windSpeed), 10) || 0, dir: String(h.windDirection ?? ''), day: Boolean(h.isDaytime),
  }));
  const days: Day[] = (daily.properties.periods as Record<string, unknown>[]).slice(0, 14).map(d => ({
    name: String(d.name), t: Date.parse(String(d.startTime)), temp: Number(d.temperature), short: String(d.shortForecast), pop: n(d.probabilityOfPrecipitation), day: Boolean(d.isDaytime), detail: String(d.detailedForecast ?? ''),
  }));
  return { at: Date.now(), lat, lon, place: rl ? `${rl.city}, ${rl.state}` : '', hours, days, gridUrl: p.forecastGridData };
}

export async function fetchAlerts(lat: number, lon: number): Promise<WxAlert[]> {
  const a = await get(`${API}/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`);
  return (a.features as { properties: Record<string, string> }[]).map(f => {
    const p = f.properties;
    return {
      id: p.id, event: p.event, severity: p.severity, urgency: p.urgency, headline: p.headline ?? p.event,
      description: p.description ?? '', instruction: p.instruction ?? '', ends: Date.parse(p.ends ?? p.expires) || null, sent: Date.parse(p.sent) || 0,
    };
  }).sort((x, y) => rank(y) - rank(x));
}
const SEV: Record<string, number> = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1 };
/** Warnings before watches before advisories; then by severity. */
export const rank = (a: WxAlert) => (/Warning/.test(a.event) ? 30 : /Watch/.test(a.event) ? 20 : 10) + (SEV[a.severity] ?? 0);
/** Red for warnings, amber for watches, yellow for advisories and statements. */
export const alertLevel = (a: WxAlert) => (/Warning|Emergency/.test(a.event) ? 'warn' : /Watch/.test(a.event) ? 'watch' : 'advisory');

/** Which of our weather icons fits a forecast like "Chance Showers And Thunderstorms". */
export function wxKind(short: string, day = true): string {
  const s = short.toLowerCase();
  if (/thunder|t-storm/.test(s)) return 'storm';
  if (/snow|sleet|flurr|ice|freezing/.test(s)) return 'snow';
  if (/rain|shower|drizzle/.test(s)) return 'rain';
  if (/fog|haze|smoke|dust/.test(s)) return 'fog';
  if (/partly|mostly sunny|mostly clear|few clouds/.test(s)) return day ? 'partly' : 'partlyn';
  if (/cloud|overcast/.test(s)) return 'cloud';
  if (/wind|breez/.test(s)) return 'wind';
  return day ? 'sun' : 'moon';
}
/** "Storms likely around 3 PM" when thunderstorms (40%+) show up in the next 6 hours. */
export function stormSoon(hours: Hour[], now = Date.now()): Hour | null {
  return hours.find(h => h.t + 3600000 > now && h.t < now + 6 * 3600000 && /thunder/i.test(h.short) && h.pop >= 40) ?? null;
}
/** The forecast hour we're in now (or the first after the forecast was made). */
export const hourNow = (w: Wx, now = Date.now()) => w.hours.find(h => h.t + 3600000 > now) ?? w.hours[w.hours.length - 1];

/** Sunrise and sunset (ms) for a day at a place: NOAA's solar position formulas, good to about a minute. */
export function sunTimes(lat: number, lon: number, date = new Date()): { rise: number | null; set: number | null } {
  const rad = Math.PI / 180;
  const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const jd = day0 / 86400000 + 2440587.5, t = (jd + 0.5 - 2451545) / 36525; // centuries since J2000 at noon UTC
  const L0 = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360;
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C = Math.sin(M * rad) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * M * rad) * (0.019993 - 0.000101 * t) + Math.sin(3 * M * rad) * 0.000289;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * t) * rad);
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos((125.04 - 1934.136 * t) * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad));
  const y = Math.tan((eps / 2) * rad) ** 2;
  const eqTime = 4 / rad * (y * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad) + 4 * e * y * Math.sin(M * rad) * Math.cos(2 * L0 * rad)
    - 0.5 * y * y * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad)); // minutes
  const cosH = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH > 1 || cosH < -1) return { rise: null, set: null }; // polar day or night
  const H = Math.acos(cosH) / rad;
  const noon = 720 - 4 * lon - eqTime; // minutes after midnight UTC
  return { rise: day0 + (noon - 4 * H) * 60000, set: day0 + (noon + 4 * H) * 60000 };
}
/** The next sunset from now (today's, or tomorrow's after dark) and whether it's dark now. */
export function nextSun(lat: number, lon: number, now = Date.now()) {
  // The UTC date can be a day ahead of the local date in the evening (US), so look at yesterday, today and tomorrow.
  const days = [-1, 0, 1].map(d => sunTimes(lat, lon, new Date(now + d * 86400000)));
  const set = days.map(d => d.set).filter((x): x is number => x != null && x > now).sort((a, b) => a - b)[0] ?? null;
  const rise = days.map(d => d.rise).filter((x): x is number => x != null && x > now).sort((a, b) => a - b)[0] ?? null;
  const dark = rise != null && set != null ? rise < set : false; // next event is sunrise → it's night
  return { set, rise, dark };
}

/** The week at a glance: one entry per day (daytime high, the night's low, the bigger rain chance), starting with
 *  "Tonight" when the forecast starts in the evening. */
export function weekDays(days: Day[]) {
  const out: { label: string; short: string; day: boolean; hi: number | null; lo: number | null; pop: number }[] = [];
  days.forEach((d, i) => {
    if (d.day) {
      const night = days[i + 1] && !days[i + 1].day ? days[i + 1] : undefined;
      const label = i === 0 ? 'Today' : d.t ? new Date(d.t).toLocaleDateString([], { weekday: 'short' }) : d.name.slice(0, 3);
      out.push({ label, short: d.short, day: true, hi: d.temp, lo: night?.temp ?? null, pop: Math.max(d.pop, night?.pop ?? 0) });
    } else if (i === 0) out.push({ label: 'Tonight', short: d.short, day: false, hi: null, lo: d.temp, pop: d.pop });
  });
  return out.slice(0, 7);
}
