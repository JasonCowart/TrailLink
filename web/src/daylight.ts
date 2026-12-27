// Daylight warning: when to turn back to be out before dark, from how far it is back, how fast the group really
// moves, and today's sunset.
export interface Daylight { sunset: number; /** Meters to ride back. */ back: number; /** How long that takes, ms. */ takes: number; /** Turn back by this time. */ turnBy: number }
export type DayStage = 'fine' | 'near' | 'soon' | 'late';

const SPARE = 1.15;          // the way back is rarely as quick as you hope
const MARGIN = 20 * 60e3;    // be back this long before sunset
export const DEFAULT_PACE = 4.5; // m/s, ~10 mph, until there's a real pace to go by
const SLOWEST = 1.3;         // ~3 mph

export function daylight(sunset: number, back: number, pace: number | null): Daylight {
  const takes = back / Math.max(SLOWEST, pace ?? DEFAULT_PACE) * SPARE * 1000;
  return { sunset, back, takes, turnBy: sunset - MARGIN - takes };
}
/** near = worth showing (45 min left), soon = say it (15 min left), late = you'd be back after sunset. */
export function dayStage(d: Daylight, now: number): DayStage {
  if (now + d.takes > d.sunset) return 'late';
  const left = d.turnBy - now;
  return left <= 15 * 60e3 ? 'soon' : left <= 45 * 60e3 ? 'near' : 'fine';
}
/** Moving pace (m/s) over the last part of a path with times; stops don't count. Null until there's 10 minutes of riding. */
export function movingPace(path: { lat: number; lon: number; t?: number }[], since: number, dist: (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => number): number | null {
  let m = 0, s = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (a.t == null || b.t == null || a.t < since) continue;
    const dt = (b.t - a.t) / 1000, d = dist(a, b);
    if (dt > 0 && dt < 120 && d / dt > 0.7) { m += d; s += dt; }
  }
  return s >= 600 ? m / s : null;
}
