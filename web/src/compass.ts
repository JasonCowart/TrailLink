// Heading: which way the rider is going (GPS course when moving) or facing (phone compass when stopped), and the
// Halo-style compass bar along the top of the map with the group's riders and regroup points on it.

export type HeadingSource = 'gps' | 'compass' | 'map';

/** Phone compass (needs a tap to allow on iPhone). Calls back with degrees clockwise from true north. */
export class PhoneCompass {
  heading: number | null = null;
  private at = 0;
  started = false;
  onChange: () => void = () => {};
  /** A phone that asks before it gives the compass (iPhone, newer Chrome). Not laptops: they have none. */
  get asks() {
    const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    return !!D?.requestPermission && navigator.maxTouchPoints > 0;
  }
  get needsPermission() { return this.asks && !this.started; }
  get available() { return 'DeviceOrientationEvent' in window; }
  /** Why the last start didn't work: the rider (or the phone) said no, or it didn't count as a tap. */
  problem: '' | 'denied' | 'notap' = '';
  private asking: Promise<boolean> | null = null;
  /** Call from a tap on iPhone; elsewhere it can start right away. Two calls at once share one question. */
  start(): Promise<boolean> { return this.asking ??= this.ask().finally(() => { this.asking = null; }); }
  /** After it's on: does a direction really come in? (Not when Compass Calibration is off in the iPhone's settings.) */
  async working(ms = 2500): Promise<boolean> { for (const end = performance.now() + ms; this.heading == null && performance.now() < end;) await new Promise(r => setTimeout(r, 100)); return this.heading != null; }
  private async ask(): Promise<boolean> {
    if (this.started) return true;
    this.problem = '';
    const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (!D) return false;
    if (D.requestPermission) { try { if ((await D.requestPermission()) !== 'granted') { this.problem = 'denied'; return false; } } catch { this.problem = 'notap'; return false; } }
    const screenAngle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0);
    const ios = (e: DeviceOrientationEvent) => {
      const { webkitCompassHeading: h, webkitCompassAccuracy: acc } = e as DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
      if (h != null && h >= 0 && !(acc != null && acc < 0)) this.set(h + screenAngle()); // accuracy -1: it doesn't know yet, and says 0 (seen on Jason's iPhone)
    };
    const abs = (e: DeviceOrientationEvent) => { if (e.absolute && e.alpha != null) this.set(360 - e.alpha + screenAngle()); };
    window.addEventListener('deviceorientation', ios);
    window.addEventListener('deviceorientationabsolute' as 'deviceorientation', abs);
    this.started = true;
    return true;
  }
  private set(h: number) {
    const v = ((h % 360) + 360) % 360;
    // Raw sensor value (lightly filtered); the app eases the display toward it every frame.
    if (this.heading == null) this.heading = v;
    else { const d = ((v - this.heading + 540) % 360) - 180; if (Math.abs(d) < 0.3) return; this.heading = (this.heading + d * 0.5 + 360) % 360; }
    this.at = performance.now();
    this.onChange();
  }
  /** True if a reading came in recently. */
  get live() { return this.heading != null && this.started; }
}

/** Short distance: feet under a tenth of a mile, then miles. */
export function fmtDist(m: number): string {
  const mi = m / 1609.344;
  return mi < 0.1 ? `${Math.round(m * 3.28084 / 10) * 10} ft` : mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`;
}
const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const cardinal = (deg: number) => NAMES[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

export interface CompassMark { bearing: number; label: string; kind: 'rider' | 'regroup' | 'hazard' | 'dest' | 'camp'; color?: string; title?: string; /** Distance in meters, shown above the mark. */ meters?: number }

/** The compass bar: 120° of view, ticks every 5°, letters every 45°, numbers every 15°, marks for riders and regroup points. */
export function compassHtml(heading: number, source: HeadingSource, marks: CompassMark[], width: number, headingUp: boolean): string {
  const span = 120, ppd = width / span, half = width / 2;
  let ticks = '';
  const start = Math.ceil((heading - span / 2) / 5) * 5;
  for (let a = start; a <= heading + span / 2; a += 5) {
    const x = (a - heading) * ppd + half, n = ((a % 360) + 360) % 360;
    // No letter or number right over the heading readout (it already says the heading): keep the tick only.
    const clear = Math.abs(x - half) > (n % 45 === 0 ? 40 : 34);
    if (n % 45 === 0) ticks += `<i class="ct major" style="left:${x.toFixed(1)}px"></i>${clear ? `<b class="cl${n % 90 === 0 ? ' card' : ''}" style="left:${x.toFixed(1)}px">${NAMES[n / 45]}</b>` : ''}`;
    else if (n % 15 === 0) ticks += `<i class="ct mid" style="left:${x.toFixed(1)}px"></i>${clear ? `<span class="cn" style="left:${x.toFixed(1)}px">${n}</span>` : ''}`;
    else ticks += `<i class="ct" style="left:${x.toFixed(1)}px"></i>`;
  }
  // Place every mark, then give distance labels to the most important ones first and drop a label that would
  // overlap one already placed (SOS, then riders, then destination, campsites and regroup points; nearer first).
  const lo = width * 0.14, hi = width * 0.86; // inside the faded edges
  const placed = marks.map(m => {
    const d = ((m.bearing - heading + 540) % 360) - 180, off = Math.abs(d) > span / 2;
    return { m, d, off, x: Math.min(hi, Math.max(lo, off ? (d < 0 ? 0 : width) : d * ppd + half)) };
  });
  const rank = { hazard: 0, rider: 1, dest: 2, camp: 3, regroup: 4 } as Record<string, number>;
  const labelled = new Set<typeof placed[number]>(), taken: number[] = [];
  for (const p of [...placed].filter(p => p.m.meters != null).sort((a, b) => (rank[a.m.kind] - rank[b.m.kind]) || (a.m.meters! - b.m.meters!))) {
    const w = fmtDist(p.m.meters!).length * 5.4 + 6;
    if (taken.some(t => Math.abs(t - p.x) < w)) continue;
    taken.push(p.x); labelled.add(p);
  }
  const pins = placed.map(p => {
    const { m, d, off, x } = p;
    const dist = labelled.has(p) ? `<span class="cdist ${m.kind}" style="left:${x.toFixed(1)}px">${fmtDist(m.meters!)}</span>` : '';
    // The bar redraws many times a second: the strobe keeps time with the clock so redraws don't restart it.
    const sync = m.kind === 'hazard' ? `;--sd:-${Date.now() % 1600}ms` : '';
    return `${dist}<span class="cm ${m.kind}${off ? ' edge' : ''}" style="left:${x.toFixed(1)}px${m.color ? `;--c:${m.color}` : ''}${sync}" title="${m.title ?? ''}">${off ? (d < 0 ? '◂' : '▸') : ''}${m.label}</span>`;
  }).join('');
  const deg = Math.round(((heading % 360) + 360) % 360) % 360;
  return `<div class="ctape">${ticks}${pins}</div><div class="cneedle"></div>
    <div class="creadout${source === 'map' ? ' dim' : ''}${headingUp ? ' up' : ''}">${String(deg).padStart(3, '0')}<small>${cardinal(heading)}</small></div>`;
}
