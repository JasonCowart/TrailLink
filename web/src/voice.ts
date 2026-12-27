// Push-to-talk voice clips: record while the button is held (up to 30 s), keep the clip on the phone until it's
// uploaded (works with no signal), and play clips back (cached on the phone after the first play).
const DB = 'traillink-voice', STORE = 'clips';
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req ? req.result : undefined); t.onerror = () => rej(t.error);
  });
}
export const saveClip = (id: string, b: Blob) => tx('readwrite', s => { s.put(b, id); });
export const getClip = (id: string) => tx<Blob | undefined>('readonly', s => s.get(id) as IDBRequest<Blob | undefined>).catch(() => undefined);

export const MAX_SECS = 30;
/** The audio format this phone records in (iPhone: AAC in MP4; Android/desktop: Opus in WebM). */
function pickType() {
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'])
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t)) return t;
  return '';
}
export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export class Recorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private t0 = 0;
  private timer = 0;
  onTick: (secs: number) => void = () => {};
  /** Ran out of time, or the phone took the microphone away (a call, another app): stop on its own. */
  onLimit: () => void = () => {};
  get recording() { return !!this.rec; }
  /** Start recording. Turning the microphone on can take a while (the phone may ask for permission first), so once
   *  it's on, check that the button is still held; if not, turn it straight off again. True = recording. */
  async start(stillHeld: () => boolean): Promise<boolean> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (this.rec || !stillHeld()) { stream.getTracks().forEach(t => t.stop()); return false; }
    this.stream = stream;
    const type = pickType();
    this.rec = new MediaRecorder(this.stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.onstop = () => this.onLimit();
    try { this.rec.start(250); } catch (err) { this.cleanup(); throw err; }
    this.t0 = performance.now();
    this.timer = window.setInterval(() => {
      const s = (performance.now() - this.t0) / 1000;
      this.onTick(s);
      if (s >= MAX_SECS) this.onLimit();
    }, 200);
    return true;
  }
  /** Stop and return the clip (null if it was too short to be meant). */
  async stop(): Promise<{ blob: Blob; secs: number } | null> {
    const rec = this.rec; if (!rec) return null;
    const secs = (performance.now() - this.t0) / 1000;
    // The last piece of sound arrives just before "stop". If it already stopped by itself, there's nothing to wait for.
    if (rec.state !== 'inactive') await new Promise<void>(r => { rec.onstop = () => r(); setTimeout(r, 2000); try { rec.stop(); } catch { r(); } });
    this.cleanup();
    if (secs < 0.7 || !this.chunks.length) return null;
    const type = (rec.mimeType || this.chunks[0].type || 'audio/mp4').split(';')[0];
    return { blob: new Blob(this.chunks, { type }), secs: Math.min(MAX_SECS, Math.round(secs)) };
  }
  cancel() { if (this.rec) this.rec.onstop = null; try { this.rec?.stop(); } catch { /* */ } this.cleanup(); }
  private cleanup() {
    clearInterval(this.timer); if (this.rec) this.rec.onstop = null; this.rec = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
  }
}

/** One clip plays at a time. */
let playing: HTMLAudioElement | null = null;
let playingId = '';
export const playingNow = () => playingId;
export async function playClip(id: string, blob: Blob, onEnd: () => void) {
  stopClip();
  const a = new Audio(URL.createObjectURL(blob));
  playing = a; playingId = id;
  a.onended = a.onerror = () => { if (playing === a) { playing = null; playingId = ''; } URL.revokeObjectURL(a.src); onEnd(); };
  await a.play();
}
export function stopClip() { if (playing) { playing.pause(); playing.onended?.(new Event('ended')); } }
