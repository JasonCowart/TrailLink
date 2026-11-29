// How much of a few radar tiles (whole US at zoom 4) is painted, with and without our cache-busting parameter.
import { inflateSync } from 'node:zlib';
function painted(buf) {
  let i = 8, w = 0, h = 0, ct = 0, bd = 0, idat = [], trns = null;
  while (i < buf.length) {
    const len = buf.readUInt32BE(i), type = buf.toString('ascii', i + 4, i + 8), d = buf.subarray(i + 8, i + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; }
    if (type === 'tRNS') trns = d; if (type === 'IDAT') idat.push(d); i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)); const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 1;
  if (bd !== 8) return `bitdepth ${bd} ct ${ct}`;
  const stride = w * bpp + 1; let prev = Buffer.alloc(w * bpp), n = 0;
  for (let r = 0; r < h; r++) {
    const f = raw[r * stride], line = Buffer.from(raw.subarray(r * stride + 1, (r + 1) * stride));
    for (let k = 0; k < line.length; k++) { const a = k >= bpp ? line[k - bpp] : 0, b = prev[k], c = k >= bpp ? prev[k - bpp] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[k] = (line[k] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0)) & 255; }
    for (let x = 0; x < w; x++) { const px = line.subarray(x * bpp, x * bpp + bpp);
      const opaque = ct === 6 ? px[3] > 0 : ct === 3 ? (trns ? (trns[px[0]] ?? 255) > 0 : true) : true; if (opaque) n++; }
    prev = line;
  }
  return `${(100 * n / (w * h)).toFixed(1)}% painted (${w}x${h}, colour type ${ct})`;
}
const base = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913';
for (const [z, x, y] of [[4, 3, 6], [4, 4, 6], [4, 3, 5], [4, 4, 5], [4, 2, 6], [7, 29, 53]]) {
  for (const q of ['', `?t=${Math.floor(Date.now() / 300000)}`]) {
    const r = await fetch(`${base}/${z}/${x}/${y}.png${q}`);
    const b = Buffer.from(await r.arrayBuffer());
    console.log(`${z}/${x}/${y}${q ? ' +t' : ''}: HTTP ${r.status} ${r.headers.get('content-type')} ${b.length} bytes, ${r.headers.get('content-type')?.includes('png') ? painted(b) : b.toString().slice(0, 120)}`);
  }
}
