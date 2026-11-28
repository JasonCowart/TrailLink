// Prints the BLM Surface Management Agency map's legend (layer name → colour) and zoom levels.
import { inflateSync } from 'node:zlib';
const base = 'https://gis.blm.gov/arcgis/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer';
const info = await fetch(`${base}?f=json`).then(r => r.json());
console.log('zoom levels:', info.tileInfo?.lods?.map(l => l.level).join(','), 'format:', info.tileInfo?.format);
const lg = await fetch(`${base}/legend?f=json`).then(r => r.json());
// Colour of the middle pixel of each legend swatch (PNG, 8-bit RGB/RGBA or palette).
function mid(b64) {
  const buf = Buffer.from(b64, 'base64');
  let i = 8, w = 0, h = 0, ct = 0, bd = 0, idat = [], pal = null, trns = null;
  while (i < buf.length) {
    const len = buf.readUInt32BE(i), type = buf.toString('ascii', i + 4, i + 8), d = buf.subarray(i + 8, i + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; }
    if (type === 'PLTE') pal = d; if (type === 'tRNS') trns = d; if (type === 'IDAT') idat.push(d);
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 3 ? 1 : ct === 4 ? 2 : 1;
  if (bd !== 8) return `bitdepth ${bd}`;
  const stride = w * bpp + 1, y = Math.floor(h / 2), x = Math.floor(w / 2);
  // undo filters row by row up to y
  const rows = []; let prev = Buffer.alloc(w * bpp);
  for (let r = 0; r <= y; r++) {
    const f = raw[r * stride], line = Buffer.from(raw.subarray(r * stride + 1, (r + 1) * stride));
    for (let k = 0; k < line.length; k++) {
      const a = k >= bpp ? line[k - bpp] : 0, b = prev[k], c = k >= bpp ? prev[k - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[k] = (line[k] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0)) & 255;
    }
    rows.push(line); prev = line;
  }
  const px = rows[y].subarray(x * bpp, x * bpp + bpp);
  const rgb = ct === 3 ? [pal[px[0] * 3], pal[px[0] * 3 + 1], pal[px[0] * 3 + 2]] : [px[0], px[1], px[2]];
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase() + (ct === 6 ? ` a${px[3]}` : '');
}
for (const l of lg.layers ?? []) for (const it of l.legend ?? []) console.log(`${l.layerName}${it.label ? ' / ' + it.label : ''}: ${mid(it.imageData)}`);
