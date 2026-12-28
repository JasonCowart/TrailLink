// A pretend ride group for the test server only (loaded behind import.meta.env.DEV, so never in the published app).
// Lets the group features be tried without signing in. Everything stays on this device: the database connection is
// replaced by one that refuses everything, and nothing of the pretend group is saved.
import type { GroupChat, ChatMessage } from './messages.ts';
import type { OnlineCommunity, GroupPlan } from './online.ts';
import type { Plan } from './plan.ts';

interface Here { lat: number; lon: number }
const ME = 'pretend-you', G = { id: 'pretend', name: 'Pretend group', code: 'TEST01' };
const KIM = 'pretend-kim', DEAN = 'pretend-dean', MARIA = 'pretend-maria';

export function startPretendGroup(community: OnlineCommunity, chat: GroupChat, here: () => Here | null, middle: { lat: number; lng: number }, show: (at: Here) => void, changed: () => void) {
  // The private parts are swapped on purpose: this is a stand-in for the server.
  const c = community as unknown as Record<string, unknown>, ch = chat as unknown as Record<string, unknown> & { threads: Record<string, ChatMessage[]>; waiting: ChatMessage[] };
  const refuse: unknown = new Proxy(() => {}, {
    get: (_, k) => k === 'then' ? (ok: (v: unknown) => void) => ok({ data: null, error: { message: 'Pretend group: nothing is sent.', code: 'TEST' } }) : refuse,
    apply: () => refuse,
  });
  c.sb = refuse;
  Object.defineProperty(community, 'session', { get: () => ({ user: { id: ME } }), set() {}, configurable: true });
  c.saveGroup = () => {}; ch.save = () => {};
  // Starts at once in the middle of the map, and moves to where you are with the first GPS fix.
  let from: Here = { lat: middle.lat, lon: middle.lng }, placed = false;
  const start = Date.now(), place = () => { const h = here(); if (h && !placed) { placed = true; from = { lat: h.lat, lon: h.lon }; localStorage.removeItem('traillink.crumbs.pretend'); show(from); } };
  show(from);
  let name = 'You', phone: { phone: string; shared: boolean } | null = null, sharing = true, watching = false, chatAlerts = false, back: { by: string; late: boolean; told: number } | undefined, plans: GroupPlan[] = [];
  /** Each rider follows a loop around you; the clock of a stopped rider stands still. */
  const RIDES: Record<string, { size: number; speed: number; turn: number; gone: number; stopped: boolean }> = {
    [KIM]: { size: 170, speed: 9, turn: 0.6, gone: 0, stopped: false }, [DEAN]: { size: 230, speed: 8, turn: 2.6, gone: 0, stopped: false }, [MARIA]: { size: 110, speed: 7, turn: 4.4, gone: 0, stopped: false },
  };
  let last = Date.now();
  const ride = () => { const now = Date.now(), dt = Math.min(5, (now - last) / 1000); last = now; for (const r of Object.values(RIDES)) if (!r.stopped) r.gone += r.speed * dt; };
  const at = (id: string) => {
    const r = RIDES[id], a = r.turn + r.gone / r.size, x = Math.cos(a) * r.size, y = Math.sin(a) * r.size;
    return { lat: from.lat + y / 111195, lon: from.lon + x / (111195 * Math.cos(from.lat * Math.PI / 180)), speed: r.stopped ? 0 : r.speed, heading: (((-a * 180 / Math.PI) % 360) + 360) % 360, acc: 6, at: new Date().toISOString() };
  };
  const refresh = async () => {
    if (!community.group) return;
    place(); ride();
    const j = new Date(start).toISOString(), deanBy = new Date(start + 30e3).toISOString(); // overdue a minute and a half in
    if (back && Date.now() > Date.parse(back.by) + 60e3) back.late = true; // 1 minute here, 30 in real life
    community.alertReady = [ME, 'pretend-sarah'];
    community.members = [
      { riderId: ME, name, phone: phone?.shared ? phone.phone : undefined, sharing, watching, chatAlerts, back, joinedAt: j },
      { riderId: 'pretend-sarah', name: 'Sarah (test)', phone: '5125550101', sharing: false, watching: true, joinedAt: j },
      { riderId: KIM, name: 'Kim (test)', sharing: true, joinedAt: j, pos: at(KIM) },
      { riderId: MARIA, name: 'Maria (test)', phone: '5125550102', sharing: true, joinedAt: j, pos: at(MARIA) },
      { riderId: DEAN, name: 'Dean (test)', phone: '5125550103', sharing: true, joinedAt: j, pos: at(DEAN), back: { by: deanBy, late: Date.now() > Date.parse(deanBy) + 60e3, told: 1 } },
    ] as typeof community.members;
    community.groupUpdated = new Date().toISOString(); changed();
  };
  Object.assign(c, {
    myPhone: null, saveName: async (n: string) => { community.setName(n); name = n; await refresh(); }, fetchMyPhone: async () => {}, saveMyPhone: async (p: typeof phone) => { phone = p; c.myPhone = p; await refresh(); },
    refreshGroup: refresh, postPosition: async () => true, fetchPlans: async () => {},
    createGroup: async (name: string) => { community.group = { ...G, name }; await refresh(); },
    joinGroup: async () => { community.group = { ...G }; await refresh(); },
    leaveGroup: async () => { community.group = null; community.members = []; changed(); },
    setWatching: async (on: boolean) => { watching = on; if (on) { sharing = false; back = undefined; } await refresh(); },
    setChatAlerts: async (on: boolean) => { chatAlerts = on; await refresh(); },
    setBackBy: async (d: Date) => { back = { by: d.toISOString(), late: false, told: 0 }; await refresh(); },
    imBack: async () => { back = undefined; await refresh(); }, flushBack: async () => {}, postBackSpot: async () => {}, backWaiting: null,
    setSharing: async (on: boolean) => { sharing = on; await refresh(); },
    sharePlan: async (p: Plan) => { plans = [{ id: p.id, groupId: G.id, riderId: ME, by: 'You', plan: p }, ...plans.filter(x => x.id !== p.id)]; changed(); },
    unsharePlan: async (id: string) => { plans = plans.filter(x => x.id !== id); changed(); },
  });
  Object.defineProperty(community, 'groupPlans', { get: () => plans, configurable: true });

  // Notification switches: remembered here only, no real notifications.
  let push = false;
  Object.defineProperty(chat, 'pushSupported', { get: () => true }); Object.defineProperty(chat, 'pushOn', { get: () => push });
  Object.assign(ch, { enablePush: async () => { push = true; changed(); }, disablePush: async () => { push = false; changed(); } });

  const add = (m: ChatMessage) => { ch.threads[G.id] = [...(ch.threads[G.id] ?? []), m]; chat.onChange(); };
  const say = (riderId: string, by: string, body: string, kind: ChatMessage['kind'] = 'quick', where?: Here, replyTo?: string) => {
    if (!community.group) return;
    const now = new Date().toISOString(), m: ChatMessage = { id: `pretend-${crypto.getRandomValues(new Uint32Array(2)).join('')}`, groupId: G.id, riderId, by, kind, body, lat: where?.lat, lon: where?.lon, sentAt: now, createdAt: now, replyTo };
    add(m); chat.onIncoming(m);
  };
  // "Sending": with signal the message arrives at once, and Maria answers a status.
  const ANSWERS: Record<string, string> = { 'Fuel stop': 'OK, we\'ll wait for you', 'Lunch stop': 'Save me a seat!', 'Scenic stop': 'Take a picture for me!', 'Broke down': 'On my way to you', 'Rolling again': '👍' };
  Object.assign(ch, {
    refresh: async () => { await (ch.flush as () => Promise<void>)(); }, refreshLog: async () => {},
    flush: async () => {
      if (!navigator.onLine) return;
      const out = ch.waiting; ch.waiting = [];
      for (const m of out) {
        add({ ...m, pending: false, createdAt: new Date().toISOString() });
        const a = ANSWERS[m.body]; if (a && m.kind === 'quick') setTimeout(() => say(MARIA, 'Maria (test)', a, 'text', undefined, m.id), 4000);
      }
    },
  });
  localStorage.removeItem('traillink.crumbs.pretend');
  ch.waiting = []; ch.threads = { ...ch.threads, [G.id]: [] };
  community.group = { ...G };
  void refresh();
  setInterval(() => void refresh(), 2000);
  // A little story, over and over: Kim stops for fuel, Dean breaks down, and both ride on again.
  const stop = (id: string, by: string, body: string) => { RIDES[id].stopped = true; say(id, by, body, 'quick', body === 'Broke down' ? at(id) : undefined); void refresh(); };
  const go = (id: string, by: string) => { RIDES[id].stopped = false; say(id, by, 'Rolling again'); void refresh(); };
  const story = () => {
    setTimeout(() => stop(KIM, 'Kim (test)', 'Fuel stop'), 15_000);
    setTimeout(() => stop(DEAN, 'Dean (test)', 'Broke down'), 35_000);
    setTimeout(() => go(KIM, 'Kim (test)'), 60_000);
    setTimeout(() => go(DEAN, 'Dean (test)'), 90_000);
  };
  story(); setInterval(story, 180_000);
}
