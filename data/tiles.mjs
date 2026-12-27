// Cuts a GeoJSON sequence of lines into map tiles ({z}/{x}/{y}.pbf, Mapbox Vector Tile v2, not compressed): the job
// the old Linux tool (tippecanoe) did. Plain Node, no packages: runs on Windows.
//   node data/tiles.mjs <in.geojsonseq> <outdir> --layer trails --minzoom 5 --maxzoom 12 [--no-limit]
// Like the old settings: 4096 units per tile, lines simplified to within 4 units, 80-unit edge buffer, and tiles
// kept under 500 KB by dropping the shortest lines first where a tile is too crowded (unless --no-limit).
import { closeSync, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const EXTENT = 4096, BUFFER = 80, TOLERANCE = 4, MAX_BYTES = 500_000, MAX_FEATURES = 200_000;

// ------------------------------------------------------------------ reading + projecting (Web Mercator, 0..1)
function project(lon, lat) {
  const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}
/** Lines of a (possibly very large) text file, read in 16 MB pieces. */
function* textLines(path) {
  const fd = openSync(path, 'r'); const chunk = Buffer.alloc(1 << 24); let rest = Buffer.alloc(0), n;
  try {
    while ((n = readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      const buf = rest.length ? Buffer.concat([rest, chunk.subarray(0, n)]) : chunk.subarray(0, n);
      let start = 0, nl;
      while ((nl = buf.indexOf(10, start)) >= 0) { yield buf.toString('utf8', start, nl); start = nl + 1; }
      rest = Buffer.from(buf.subarray(start));
    }
    if (rest.length) yield rest.toString('utf8');
  } finally { closeSync(fd); }
}
function load(path) {
  const feats = [];
  for (const raw of textLines(path)) {
    const line = raw.replace(/^\x1e/, '').trim();
    if (!line) continue;
    const f = JSON.parse(line); const g = f.geometry;
    const lines = g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : [];
    const parts = [];
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    for (const l of lines) {
      if (l.length < 2) continue;
      const a = new Float64Array(l.length * 2);
      for (let i = 0; i < l.length; i++) {
        const [x, y] = project(l[i][0], l[i][1]); a[2 * i] = x; a[2 * i + 1] = y;
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      parts.push(a);
    }
    if (parts.length) feats.push({ parts, props: f.properties ?? {}, box: [minX, minY, maxX, maxY] });
  }
  return feats;
}

// ------------------------------------------------------------------ geometry
/** Douglas-Peucker on a flat [x,y,...] array (already in tile units); returns the simplified flat array. */
function simplify(a, tol) {
  const n = a.length / 2; if (n <= 2) return a;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [0, n - 1]; const t2 = tol * tol;
  while (stack.length) {
    const last = stack.pop(), first = stack.pop();
    const ax = a[2 * first], ay = a[2 * first + 1], bx = a[2 * last], by = a[2 * last + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = first + 1; i < last; i++) {
      const px = a[2 * i] - ax, py = a[2 * i + 1] - ay;
      let d;
      if (len2 === 0) d = px * px + py * py;
      else { let t = (px * dx + py * dy) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = px - t * dx, qy = py - t * dy; d = qx * qx + qy * qy; }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > t2) { keep[idx] = 1; stack.push(first, idx, idx, last); }
  }
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(a[2 * i], a[2 * i + 1]);
  return out;
}

/** Clips a polyline (flat array) to a rectangle; returns the pieces inside (flat arrays). Liang-Barsky per segment. */
function clip(a, x0, y0, x1, y1) {
  const pieces = []; let cur = null;
  for (let i = 0; i + 3 < a.length; i += 2) {
    const ax = a[i], ay = a[i + 1], bx = a[i + 2], by = a[i + 3];
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay; let ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } }
      else { const r = q / p; if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; } }
    }
    if (!ok) { if (cur) { pieces.push(cur); cur = null; } continue; }
    const sx = ax + t0 * dx, sy = ay + t0 * dy, ex = ax + t1 * dx, ey = ay + t1 * dy;
    if (!cur) cur = [sx, sy];
    cur.push(ex, ey);
    if (t1 < 1) { pieces.push(cur); cur = null; }
  }
  if (cur) pieces.push(cur);
  return pieces;
}

// ------------------------------------------------------------------ vector tile encoding
class PbW {
  constructor(size = 64) { this.buf = Buffer.allocUnsafe(size); this.p = 0; }
  need(n) { if (this.p + n > this.buf.length) { const b = Buffer.alloc(Math.max(this.buf.length * 2, this.p + n)); this.buf.copy(b, 0, 0, this.p); this.buf = b; } }
  varint(v) { this.need(10); while (v >= 128) { this.buf[this.p++] = (v % 128) | 128; v = Math.floor(v / 128); } this.buf[this.p++] = v; }
  tag(f, w) { this.varint(f * 8 + w); }
  bytes(f, b) { this.tag(f, 2); this.varint(b.length); this.need(b.length); b.copy(this.buf, this.p); this.p += b.length; }
  string(f, s) { this.bytes(f, Buffer.from(s, 'utf8')); }
  uint(f, v) { this.tag(f, 0); this.varint(v); }
  double(f, v) { this.tag(f, 1); this.need(8); this.buf.writeDoubleLE(v, this.p); this.p += 8; }
  packed(f, arr) { const w = new PbW(arr.length * 2 + 8); for (const v of arr) w.varint(v); this.bytes(f, w.done()); }
  done() { return this.buf.subarray(0, this.p); }
}
const zz = v => (v < 0 ? -2 * v - 1 : 2 * v);

function encodeValue(v) {
  const w = new PbW();
  if (typeof v === 'boolean') w.uint(7, v ? 1 : 0);
  else if (typeof v === 'number' && Number.isInteger(v)) { if (v >= 0) w.uint(5, v); else w.uint(6, zz(v)); }
  else if (typeof v === 'number') w.double(3, v);
  else w.string(1, typeof v === 'string' ? v : JSON.stringify(v));
  return w.done();
}

/** feats: [{ props, lines: [[x,y,x,y,...] in tile units, integers] }] */
function encodeTile(layer, feats) {
  const keys = new Map(), vals = new Map(), valBufs = [];
  const L = new PbW(1 << 20);
  L.uint(15, 2); L.string(1, layer);
  for (const f of feats) {
    const tags = [];
    for (const [k, v] of Object.entries(f.props)) {
      if (v === null || v === undefined) continue;
      let ki = keys.get(k); if (ki === undefined) keys.set(k, ki = keys.size);
      const vk = `${typeof v}:${typeof v === 'object' ? JSON.stringify(v) : v}`;
      let vi = vals.get(vk); if (vi === undefined) { vals.set(vk, vi = vals.size); valBufs.push(encodeValue(v)); }
      tags.push(ki, vi);
    }
    const geom = []; let cx = 0, cy = 0;
    for (const l of f.lines) {
      const n = l.length / 2;
      geom.push(1 | (1 << 3), zz(l[0] - cx), zz(l[1] - cy)); cx = l[0]; cy = l[1];
      geom.push(2 | ((n - 1) << 3));
      for (let i = 1; i < n; i++) { geom.push(zz(l[2 * i] - cx), zz(l[2 * i + 1] - cy)); cx = l[2 * i]; cy = l[2 * i + 1]; }
    }
    const F = new PbW();
    if (tags.length) F.packed(2, tags);
    F.uint(3, 2); // LINESTRING
    F.packed(4, geom);
    L.bytes(2, F.done());
  }
  for (const k of keys.keys()) L.string(3, k);
  for (const v of valBufs) L.bytes(4, v);
  L.uint(5, EXTENT);
  const T = new PbW(L.p + 16); T.bytes(3, L.done());
  return T.done();
}

// ------------------------------------------------------------------ tiling
export function makeTiles(input, outDir, { layer, minzoom, maxzoom, limit = true }) {
  const t0 = Date.now();
  const feats = load(input);
  console.log(`  ${layer}: ${feats.length.toLocaleString()} lines read (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  let total = 0, bytes = 0, crowded = 0;
  for (let z = minzoom; z <= maxzoom; z++) {
    const scale = 2 ** z * EXTENT, n = 2 ** z;
    // Work in vertical bands of tile columns so the biggest zooms don't need every tile in memory at once.
    let minTx = n, maxTx = -1;
    for (const f of feats) { minTx = Math.min(minTx, Math.floor(f.box[0] * n)); maxTx = Math.max(maxTx, Math.floor(f.box[2] * n)); }
    const BAND = 32;
    let zTiles = 0;
    for (let bx = minTx; bx <= maxTx; bx += BAND) {
      const bx1 = bx + BAND - 1;
      const buckets = new Map();
      for (const f of feats) {
        const fx0 = Math.floor((f.box[0] * scale - BUFFER) / EXTENT), fx1 = Math.floor((f.box[2] * scale + BUFFER) / EXTENT);
        if (fx1 < bx || fx0 > bx1) continue;
        for (const part of f.parts) {
          const pts = new Float64Array(part.length);
          for (let i = 0; i < part.length; i++) pts[i] = part[i] * scale;
          const s = simplify(pts, TOLERANCE);
          let px0 = Infinity, py0 = Infinity, px1 = -Infinity, py1 = -Infinity;
          for (let i = 0; i < s.length; i += 2) { if (s[i] < px0) px0 = s[i]; if (s[i] > px1) px1 = s[i]; if (s[i + 1] < py0) py0 = s[i + 1]; if (s[i + 1] > py1) py1 = s[i + 1]; }
          const tx0 = Math.max(bx, Math.floor((px0 - BUFFER) / EXTENT)), tx1 = Math.min(bx1, Math.floor((px1 + BUFFER) / EXTENT));
          const ty0 = Math.max(0, Math.floor((py0 - BUFFER) / EXTENT)), ty1 = Math.min(n - 1, Math.floor((py1 + BUFFER) / EXTENT));
          for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
            const ox = tx * EXTENT, oy = ty * EXTENT;
            const inTile = (px0 >= ox - BUFFER && px1 <= ox + EXTENT + BUFFER && py0 >= oy - BUFFER && py1 <= oy + EXTENT + BUFFER) ? [s] : clip(s, ox - BUFFER, oy - BUFFER, ox + EXTENT + BUFFER, oy + EXTENT + BUFFER);
            for (const piece of inTile) {
              const q = []; let len = 0;
              for (let i = 0; i < piece.length; i += 2) {
                const x = Math.round(piece[i] - ox), y = Math.round(piece[i + 1] - oy);
                const lx = q[q.length - 2], ly = q[q.length - 1];
                if (q.length && x === lx && y === ly) continue;
                if (q.length) len += Math.hypot(x - lx, y - ly);
                q.push(x, y);
              }
              if (q.length < 4) continue;
              const key = tx * n + ty;
              let tile = buckets.get(key); if (!tile) buckets.set(key, tile = new Map());
              let tf = tile.get(f); if (!tf) tile.set(f, tf = { props: f.props, lines: [], len: 0 });
              tf.lines.push(q); tf.len += len;
            }
          }
        }
      }
      for (const [key, tile] of buckets) {
        const tx = Math.floor(key / n), ty = key % n;
        let list = [...tile.values()];
        let buf = encodeTile(layer, list.length > MAX_FEATURES && limit ? list.slice(0, MAX_FEATURES) : list);
        if (limit && (buf.length > MAX_BYTES || list.length > MAX_FEATURES)) {
          // Too crowded: keep the longest lines (short ones are hard to see at this zoom anyway).
          crowded++;
          list.sort((a, b) => b.len - a.len);
          let keep = Math.min(list.length, MAX_FEATURES);
          while (keep > 1) { keep = Math.floor(keep * Math.min(0.9, MAX_BYTES / buf.length)); buf = encodeTile(layer, list.slice(0, keep)); if (buf.length <= MAX_BYTES) break; }
        }
        mkdirSync(`${outDir}/${z}/${tx}`, { recursive: true });
        writeFileSync(`${outDir}/${z}/${tx}/${ty}.pbf`, buf);
        zTiles++; bytes += buf.length;
      }
    }
    total += zTiles;
    console.log(`  ${layer} z${z}: ${zTiles.toLocaleString()} tiles (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  console.log(`  ${layer}: ${total.toLocaleString()} tiles, ${(bytes / 1e6).toFixed(0)} MB${crowded ? `, ${crowded} crowded tiles thinned` : ''}`);
  return { tiles: total, bytes };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const opt = (name, d) => { const i = a.indexOf(`--${name}`); return i >= 0 ? a[i + 1] : d; };
  if (a.length < 2) { console.error('usage: node data/tiles.mjs <in.geojsonseq> <outdir> --layer trails --minzoom 5 --maxzoom 12 [--no-limit]'); process.exit(1); }
  makeTiles(a[0], a[1], { layer: opt('layer', 'trails'), minzoom: +opt('minzoom', 5), maxzoom: +opt('maxzoom', 12), limit: !a.includes('--no-limit') });
}
