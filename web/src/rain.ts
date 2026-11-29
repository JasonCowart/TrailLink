// Rain radar from RainViewer (free; smoothed composite of the national radars, the last 2 hours in 10-minute frames).
// The free tiles go up to zoom 7, so the map stretches them with smooth blending at closer zooms: soft-edged rain
// like Windy instead of blocky squares. Each frame is its own map layer (only one visible), so playing the last
// 2 hours is instant once the frames have loaded.
import type maplibregl from 'maplibre-gl';

export interface Frame { time: number; path: string }
const API = 'https://api.rainviewer.com/public/weather-maps.json';
const OPACITY = 0.7;

export class RainRadar {
  private host = '';
  frames: Frame[] = [];
  /** Index of the frame showing. */
  at = -1;
  private timer = 0;
  private loadedAt = 0;
  onChange: () => void = () => {};
  constructor(private map: maplibregl.Map, private beforeId: () => string | undefined) {}

  get playing() { return !!this.timer; }
  get time() { return this.frames[this.at]?.time ?? 0; }

  /** Fetch the frame list (at most every 4 minutes unless forced) and keep one map layer per frame. */
  async refresh(force = false) {
    if (!navigator.onLine || (!force && Date.now() - this.loadedAt < 240000 && this.frames.length)) return;
    const m = await fetch(API).then(r => r.json()).catch(() => null);
    if (!m?.radar?.past?.length) return;
    this.loadedAt = Date.now();
    this.host = m.host;
    const keep = new Set((m.radar.past as Frame[]).map(f => f.path));
    for (const f of this.frames) if (!keep.has(f.path)) this.drop(f);
    const wasLatest = this.at === this.frames.length - 1;
    this.frames = m.radar.past as Frame[];
    this.install();
    if (wasLatest || this.at < 0 || this.at >= this.frames.length) this.show(this.frames.length - 1);
    this.onChange();
  }
  private id = (f: Frame) => `rv-${f.time}`;
  /** (Re)add layers after the map style changed, too. */
  install() {
    const map = this.map;
    for (const f of this.frames) {
      const id = this.id(f);
      if (!map.getSource(id)) map.addSource(id, { type: 'raster', tiles: [`${this.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`], tileSize: 256, maxzoom: 7, attribution: '<a href="https://www.rainviewer.com/">RainViewer</a>' });
      if (!map.getLayer(id)) map.addLayer({ id, type: 'raster', source: id,
        paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, this.beforeId());
    }
    this.show(this.at);
  }
  private drop(f: Frame) {
    const id = this.id(f);
    if (this.map.getLayer(id)) this.map.removeLayer(id);
    if (this.map.getSource(id)) this.map.removeSource(id);
  }
  show(i: number) {
    this.at = Math.max(-1, Math.min(i, this.frames.length - 1));
    this.frames.forEach((f, k) => { if (this.map.getLayer(this.id(f))) this.map.setPaintProperty(this.id(f), 'raster-opacity', k === this.at ? OPACITY : 0); });
    this.onChange();
  }
  /** Play the last 2 hours: a frame every 0.45 s, holding a moment on the latest. */
  play() {
    if (this.timer || this.frames.length < 2) return;
    let i = 0, hold = 0;
    this.show(0);
    this.timer = window.setInterval(() => {
      if (this.at === this.frames.length - 1) { if (++hold < 4) return; hold = 0; i = 0; } else i = this.at + 1;
      this.show(i);
    }, 450);
    this.onChange();
  }
  stop() { clearInterval(this.timer); this.timer = 0; this.show(this.frames.length - 1); }
  /** Off: hide (and stop) everything; layers stay loaded for a quick return. */
  hide() { clearInterval(this.timer); this.timer = 0; this.frames.forEach(f => { if (this.map.getLayer(this.id(f))) this.map.setPaintProperty(this.id(f), 'raster-opacity', 0); }); this.onChange(); }
}
