// Community data shared through the TrailLink database (PostgreSQL on Supabase).
// Works offline first: every change is saved on the phone (LocalCommunity) and queued; the queue uploads
// whenever the rider is signed in and has signal. Shared ratings and rider trails are cached for offline use.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { LocalCommunity, type Community, type CommunityScore, type RiderTrail } from './community.ts';
import { SUPABASE_KEY, SUPABASE_URL } from './config.ts';
import { effectiveSlope, rigScore, type Vehicle } from './garage.ts';
import type { BadgeTrail } from './badges.ts';
import { localPhoto, setSharedPhotos } from './photos.ts';
import type { Plan } from './plan.ts';

type Op =
  | { k: 'rate'; tid: string; n: number; v?: string | null; s?: number | null }
  | { k: 'vehicle'; v: Vehicle }
  | { k: 'delvehicle'; id: string }
  | { k: 'unrate'; tid: string }
  | { k: 'trail'; t: RiderTrail }
  | { k: 'deltrail'; id: string }
  | { k: 'confirm'; id: string }
  | { k: 'pin'; p: PinUpload }
  | { k: 'unpin'; id: string }
  | { k: 'vote'; id: string; v: 'there' | 'cleared' }
  | { k: 'award'; badge: string; at: string; detail?: Record<string, unknown> }
  | { k: 'speeds'; ride: string; at: string; rows: { tid: string; fwd: boolean; m: number; s: number }[] }
  | { k: 'delspeeds'; ride: string };

/** Pooled typical speed on a trail (meters per second), from 3+ rides by 2+ riders. */
export interface SpeedStat { mps: number; fwd: number | null; rev: number | null; rides: number; riders: number }

interface RemoteTrailRow {
  id: string; name: string; difficulty: number; vehicles: RiderTrail['vehicles']; notes: string | null;
  created_at: string; confirmations: number; verified: boolean; created_by: string; created_by_id: string;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
}

const read = <T>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };

export interface AdminRider {
  email: string; rider_id: string | null; display_name: string | null; invited_at: string | null; joined_at: string | null;
  last_seen: string | null; is_reviewer: boolean; is_admin: boolean; ratings: number; trails: number;
}

export interface Group { id: string; name: string; code: string }
/** A pin as uploaded: hazard reports go to all riders; other pins only to the rider's group, if they choose. */
export interface PinUpload { id: string; audience: 'all' | 'group'; groupId: string | null; kind: string; report?: string; note?: string; lat: number; lon: number; createdAt: string; photos?: string[] }
export interface SharedPin extends PinUpload {
  riderId: string; by: string; status: 'active' | 'cleared'; clearedBy: string | null; clearedAt: string | null; lastConfirmed: string; confirmations: number;
}
export interface GroupMember {
  riderId: string; name: string; sharing: boolean; joinedAt: string;
  /** Their number, when they let the group call them. */
  phone?: string;
  /** Follows the group from home: not riding. */
  watching?: boolean;
  /** Wants chat notifications (SOS, breakdowns and overdue alerts come anyway). */
  chatAlerts?: boolean;
  /** When they expect to be back. late = the overdue alert went out (to this many phones). spot = last known place. */
  back?: { by: string; late: boolean; told: number; spot?: { lat: number; lon: number; at: string } };
  pos?: { lat: number; lon: number; acc: number | null; speed: number | null; heading: number | null; at: string };
}

/** A ride plan someone shared with the group. */
export interface GroupPlan { id: string; groupId: string; riderId: string; by: string; plan: Plan }
/** What another rider's phone sent must look like a plan before it's drawn. */
const isPlan = (p: unknown): p is Plan => {
  const x = p as Plan; const pt = (c: unknown) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite);
  return !!x && typeof x.name === 'string' && Array.isArray(x.pts) && x.pts.every(pt) && Array.isArray(x.legs) && x.legs.length > 0 && x.legs.every(l => Array.isArray(l?.c) && l.c.length > 1 && l.c.every(pt)) && (x.el == null || (Array.isArray(x.el) && x.el.every(pt)));
};

export type SyncState = 'offline' | 'syncing' | 'up-to-date' | 'error';

export class OnlineCommunity implements Community {
  mode: 'local' | 'online' = 'local';
  private local = new LocalCommunity();
  private sb: SupabaseClient;
  session: Session | null = null;
  private profileName: string | null = read('traillink.profileName', null);
  private outbox: Op[] = read('traillink.outbox', []);
  /** Rider trails that a data update found in the official trail data (rider trail id → official trail). */
  matches: Record<string, { tid: string; name: string | null; overlap: number }> = read('traillink.trailMatches', {});
  /** The rider trail first mapped where this official trail runs, if any. */
  firstMapped(tid: string) { const id = Object.keys(this.matches).find(k => this.matches[k].tid === tid); return id ? this.trails().find(t => t.id === id) ?? null : null; }
  speedStats = new Map<string, SpeedStat>(Object.entries(read<Record<string, SpeedStat>>('traillink.speedStats', {})));
  /** Upload a ride's trail speeds (replacing the ride's earlier ones); an empty list just clears them. */
  putSpeeds(ride: string, at: number, rows: { tid: string; fwd: boolean; m: number; s: number }[]) {
    this.outbox = this.outbox.filter(o => !((o.k === 'speeds' || o.k === 'delspeeds') && o.ride === ride));
    this.queue({ k: 'speeds', ride, at: new Date(at).toISOString(), rows });
  }
  deleteSpeeds(ride: string) {
    this.outbox = this.outbox.filter(o => !((o.k === 'speeds' || o.k === 'delspeeds') && o.ride === ride));
    this.queue({ k: 'delspeeds', ride });
  }
  private cachedScores = new Map<string, CommunityScore>(Object.entries(read<Record<string, CommunityScore>>('traillink.scores', {})));
  private remote: RiderTrail[] = read('traillink.remoteTrails', []);
  private confirmed = new Set<string>(read<string[]>('traillink.confirmed', []));
  private vehicles: Vehicle[] = read('traillink.garage', []);
  private activeId: string | null = read('traillink.activeVehicle', null);
  private rigModel: { pairs: number; slope: number | null } | null = read('traillink.rigModel', null);
  isAdmin: boolean = read('traillink.isAdmin', false);
  isReviewer: boolean = read('traillink.isReviewer', false);
  syncState: SyncState = 'offline';
  lastSynced: string | null = read('traillink.lastSynced', null);
  onChange: () => void = () => {};

  constructor() {
    setSharedPhotos(async path => {
      if (!this.session || !navigator.onLine) return null;
      const { data, error } = await this.sb.storage.from('pin-photos').download(`${path}.jpg`);
      return error || !data ? null : data;
    });
    this.sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'traillink.auth' },
    });
  }

  async init() {
    const { data } = await this.sb.auth.getSession();
    this.session = data.session;
    this.sb.auth.onAuthStateChange((event, s) => {
      this.session = s;
      if (event === 'SIGNED_IN') { write('traillink.everSignedIn', true); void this.afterSignIn(); }
      this.onChange();
    });
    if (this.session) { write('traillink.everSignedIn', true); await this.afterSignIn(); } else this.onChange();
  }

  /** The database connection and this rider's id, for the personal backup (backup.ts). */
  get client() { return this.sb; }
  get uid() { return this.session?.user.id ?? null; }

  // ---------------------------------------------------------------- sign-in (emailed 6-digit code or link; no passwords)
  get signedIn() { return !!this.session; }
  get email() { return this.session?.user.email ?? null; }
  async sendCode(email: string, name: string) {
    if (name.trim()) this.setName(name);
    const redirect = `${location.origin}${location.pathname}`;
    // Invite-only: a rider's account is created on first sign-in, but the database refuses emails that aren't on the admin's invite list.
    const { error } = await this.sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect, shouldCreateUser: true } });
    if (error) {
      const m = `${error.message} ${error.code ?? ''}`;
      throw new Error(/rate limit|over_email_send_rate/i.test(m) ? 'TrailLink has sent too many sign-in emails this hour. Try again in a little while.'
        : /invited|signup|not allowed|not found|otp_disabled/i.test(m) ? "That email hasn't been invited to TrailLink. Ask your ride leader for an invite."
        : error.message);
    }
  }
  async verifyCode(email: string, code: string) {
    const { error } = await this.sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (error) throw new Error(error.message);
  }
  async signOut() { await this.sb.auth.signOut(); this.session = null; this.group = null; this.members = []; this.saveGroup(); this.keepPhone(null); this.isAdmin = false; write('traillink.isAdmin', false); write('traillink.everSignedIn', false); this.onChange(); }
  /** True once this phone has signed in, so the app keeps opening on the trail even if the session can't refresh offline. */
  get trusted() { return this.signedIn || read('traillink.everSignedIn', false); }

  private async afterSignIn() {
    if (!this.session) return;
    const name = this.profileName || this.local.me()?.name;
    const { data } = await this.sb.from('profiles').select('display_name,is_admin,is_reviewer').eq('id', this.session.user.id).maybeSingle();
    if (data?.display_name && !name) this.setName(data.display_name);
    this.isAdmin = !!data?.is_admin; write('traillink.isAdmin', this.isAdmin);
    this.isReviewer = !!data?.is_reviewer || this.isAdmin; write('traillink.isReviewer', this.isReviewer); this.onChange();
    const display = (data?.display_name as string | undefined) ?? name ?? this.session.user.email?.split('@')[0] ?? 'Rider';
    if (!data) await this.sb.from('profiles').insert({ id: this.session.user.id, display_name: display.slice(0, 40) });
    else if (name && name !== data.display_name) await this.sb.from('profiles').update({ display_name: name.slice(0, 40) }).eq('id', this.session.user.id);
    // Restore this rider's ratings from the database (e.g. on a new phone), then upload anything queued.
    const mine = await this.sb.from('ratings').select('tid,difficulty').eq('rider_id', this.session.user.id);
    if (!mine.error) {
      const pending = new Set(this.outbox.filter(o => o.k === 'rate' || o.k === 'unrate').map(o => (o as { tid: string }).tid));
      for (const r of mine.data as { tid: string; difficulty: number }[]) if (!pending.has(r.tid)) await this.local.rate(r.tid, r.difficulty);
    }
    await this.sync();
  }

  // ---------------------------------------------------------------- Community interface
  me() {
    const name = this.profileName ?? this.local.me()?.name ?? null;
    if (!name) return null;
    return { id: this.session?.user.id ?? this.local.me()?.id ?? 'local', name };
  }
  /** Change my name everywhere: the group sees it with its next update. With no signal it goes up at the next start. */
  async saveName(name: string) {
    this.setName(name.trim().slice(0, 40)); this.onChange();
    if (!navigator.onLine || !this.uid) return;
    const { error } = await this.sb.from('profiles').update({ display_name: this.profileName }).eq('id', this.uid);
    if (!error) await this.refreshGroup();
  }
  setName(name: string) { this.profileName = name.trim(); write('traillink.profileName', this.profileName); this.local.setName(name); }
  myRatings() { return this.local.myRatings(); }
  async rate(tid: string, n: number) {
    await this.local.rate(tid, n);
    // Record the rig the rider rode it in, so ratings can be adjusted for other setups.
    const v = this.activeVehicle();
    this.queue({ k: 'rate', tid, n, v: v?.id ?? null, s: v ? rigScore(v) : null });
  }

  // ---------------------------------------------------------------- garage (saved on the phone, shared when signed in)
  garage() { return [...this.vehicles]; }
  activeVehicle(): Vehicle | null { return this.vehicles.find(v => v.id === this.activeId) ?? this.vehicles[0] ?? null; }
  setActive(id: string) { this.activeId = id; write('traillink.activeVehicle', id); this.onChange(); }
  /** Difficulty levels per rig-score point: measured from riders' ratings once there are enough, otherwise a starting estimate. */
  rigSlope() { return effectiveSlope(this.rigModel); }
  saveVehicle(v: Omit<Vehicle, 'id' | 'updatedAt'> & { id?: string }) {
    const full: Vehicle = { ...v, id: v.id ?? (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`), updatedAt: new Date().toISOString() };
    const i = this.vehicles.findIndex(x => x.id === full.id);
    if (i >= 0) this.vehicles[i] = full; else this.vehicles.push(full);
    write('traillink.garage', this.vehicles);
    if (i < 0 || !this.activeId) this.setActive(full.id);
    this.queue({ k: 'vehicle', v: full });
    return full;
  }
  deleteVehicle(id: string) {
    this.vehicles = this.vehicles.filter(v => v.id !== id); write('traillink.garage', this.vehicles);
    if (this.activeId === id) { this.activeId = this.vehicles[0]?.id ?? null; write('traillink.activeVehicle', this.activeId); }
    this.queue({ k: 'delvehicle', id });
  }
  async clearRating(tid: string) { await this.local.clearRating(tid); this.queue({ k: 'unrate', tid }); }
  scores() {
    const m = new Map(this.cachedScores);
    // Until the database has counted it, a fresh local vote stands in for the community score.
    for (const [tid, n] of this.local.myRatings()) if (!m.has(tid)) m.set(tid, { avg: n, count: 1 });
    for (const t of this.trails()) if (!m.has(`RIDER:${t.id}`)) m.set(`RIDER:${t.id}`, { avg: t.difficulty, count: 1 });
    // A rider trail now in the official data: its ratings count toward the official trail too.
    for (const [id, mt] of Object.entries(this.matches)) {
      const r = m.get(`RIDER:${id}`); if (!r) continue;
      const o = m.get(mt.tid);
      m.set(mt.tid, o ? { avg: (o.avg * o.count + r.avg * r.count) / (o.count + r.count), count: o.count + r.count, rig: o.rig ?? r.rig } : { ...r });
    }
    return m;
  }
  trails() {
    const mine = this.local.trails();
    const ids = new Set(mine.map(t => t.id));
    return [...mine, ...this.remote.filter(t => !ids.has(t.id))];
  }
  isMine(t: RiderTrail) { return this.local.trails().some(x => x.id === t.id) || (!!this.session && t.createdById === this.session.user.id); }
  async addTrail(t: Omit<RiderTrail, 'id' | 'createdBy' | 'createdById' | 'createdAt'>) {
    const full = await this.local.addTrail(t);
    this.queue({ k: 'trail', t: full });
    return full;
  }
  async deleteTrail(id: string) {
    await this.local.deleteTrail(id);
    this.remote = this.remote.filter(t => t.id !== id); write('traillink.remoteTrails', this.remote);
    this.queue({ k: 'deltrail', id });
  }
  hasConfirmed(id: string) { return this.confirmed.has(id); }
  async confirmTrail(id: string) { this.confirmed.add(id); write('traillink.confirmed', [...this.confirmed]); this.queue({ k: 'confirm', id }); }
  pendingCount() { return this.outbox.length; }

  // ---------------------------------------------------------------- ride groups (need signal to start, join or update; the last
  // known list and positions stay on the phone for when there's no signal)
  group: Group | null = read('traillink.group', null);
  members: GroupMember[] = read('traillink.groupMembers', []);
  groupUpdated: string | null = read('traillink.groupUpdated', null);
  get sharing() { const me = this.session?.user.id; return !!this.group && this.members.some(m => m.riderId === me && m.sharing); }
  private saveGroup() { write('traillink.group', this.group); write('traillink.groupMembers', this.members); write('traillink.groupUpdated', this.groupUpdated); }
  private needSignal() { if (!navigator.onLine) throw new Error('No signal. Try again when you have service.'); if (!this.session) throw new Error('Sign in first (Me › Account).'); }

  async createGroup(name: string) {
    this.needSignal();
    const { data, error } = await this.sb.rpc('create_group', { p_name: name });
    if (error) throw new Error(error.message);
    this.group = { id: data.id, name: data.name, code: data.code }; this.members = []; await this.refreshGroup();
  }
  async joinGroup(code: string) {
    this.needSignal();
    const { data, error } = await this.sb.rpc('join_group', { p_code: code });
    if (error) throw new Error(error.message);
    if (this.group && this.group.id !== data.id) await this.sb.rpc('leave_group', { p_group: this.group.id });
    this.group = { id: data.id, name: data.name, code: data.code }; this.members = []; await this.refreshGroup();
  }
  async leaveGroup() {
    this.needSignal();
    if (this.myBack) await this.imBack(); // leaving must not cancel a time silently after people were alerted
    if (this.group) { const { error } = await this.sb.rpc('leave_group', { p_group: this.group.id }); if (error) throw new Error(error.message); }
    this.group = null; this.members = []; this.saveGroup(); this.onChange();
  }
  async setSharing(on: boolean) {
    this.needSignal();
    if (!this.group) return;
    const { error } = await this.sb.from('group_members').update({ sharing: on }).eq('group_id', this.group.id).eq('rider_id', this.session!.user.id);
    if (error) throw new Error(error.message);
    await this.refreshGroup();
  }
  /** Latest members and positions. Quietly does nothing without signal. */
  async refreshGroup() {
    if (!navigator.onLine || !this.session) return;
    if (!this.group) {
      // Pick up a group joined on another phone.
      const { data } = await this.sb.from('groups').select('id,name,code').limit(1);
      if (data?.length) this.group = data[0] as Group; else return;
    }
    const gid = this.group.id;
    await this.flushBack();
    const list = (cols: string) => this.sb.from('group_members').select(cols).eq('group_id', gid);
    let [mem, pos, back, ready, phones] = await Promise.all([
      list('rider_id,sharing,watching,chat_alerts,joined_at,profiles(display_name)'),
      this.sb.from('group_positions').select('rider_id,lat,lon,acc,speed,heading,at').eq('group_id', gid),
      this.sb.rpc('back_by_list', { p_group: gid }), this.sb.rpc('alert_ready', { p_group: gid }), this.sb.rpc('group_phones', { p_group: gid }),
    ]);
    if (mem.error?.code === '42703') mem = await list('rider_id,sharing,joined_at,profiles(display_name)'); // database without 027-back-by.sql
    if (!ready.error) this.alertReady = ready.data as unknown as string[];
    if (mem.error || pos.error) return;
    if (!(mem.data as unknown as { rider_id: string }[]).some(m => m.rider_id === this.session!.user.id)) { this.group = null; this.members = []; this.saveGroup(); this.onChange(); return; } // removed or group deleted
    const at = new Map((pos.data as { rider_id: string }[]).map(p => [p.rider_id, p]));
    const backs = back.error ? null : new Map((back.data as { rider_id: string; back_by: string; late: boolean; told: number; seen_at: string | null; lat: number | null; lon: number | null }[]).map(b => [b.rider_id, b]));
    const known = new Map(this.members.map(m => [m.riderId, m.back])); // times stay on screen if only they failed to load
    // Numbers stay on the phone for a call without data; a database without 029-call-riders.sql has none.
    const numbers = new Map(phones.error ? this.members.map(m => [m.riderId, m.phone]) : (phones.data as { rider_id: string; phone: string }[]).map(p => [p.rider_id, p.phone]));
    this.members = (mem.data as unknown as { rider_id: string; sharing: boolean; watching: boolean; chat_alerts: boolean; joined_at: string; profiles: { display_name: string } | null }[]).map(m => {
      const p = at.get(m.rider_id) as GroupMember['pos'] & { rider_id: string } | undefined;
      const b = backs?.get(m.rider_id);
      return { riderId: m.rider_id, name: m.profiles?.display_name ?? 'Rider', phone: numbers.get(m.rider_id), sharing: m.sharing, watching: m.watching, chatAlerts: m.chat_alerts, joinedAt: m.joined_at,
        back: b ? { by: b.back_by, late: b.late, told: b.told, spot: b.lat != null && b.lon != null && b.seen_at ? { lat: b.lat, lon: b.lon, at: b.seen_at } : undefined } : backs ? undefined : known.get(m.rider_id),
        pos: p ? { lat: p.lat, lon: p.lon, acc: p.acc, speed: p.speed, heading: p.heading, at: p.at } : undefined };
    });
    this.groupUpdated = new Date().toISOString();
    this.saveGroup(); this.onChange();
  }
  /** Send this phone's position to the group (only while sharing). */
  async postPosition(p: { lat: number; lon: number; acc?: number; speed?: number; heading?: number }) {
    if (!navigator.onLine || !this.session || !this.group || !this.sharing) return false;
    const { error } = await this.sb.from('group_positions').upsert({
      group_id: this.group.id, rider_id: this.session.user.id, lat: p.lat, lon: p.lon, acc: p.acc ?? null,
      speed: p.speed ?? null, heading: Number.isFinite(p.heading) ? p.heading : null, at: new Date().toISOString(),
    }, { onConflict: 'group_id,rider_id' });
    return !error;
  }

  // ---------------------------------------------------------------- my phone number, for the group to call (optional)
  myPhone: { phone: string; shared: boolean } | null = read('traillink.myPhone', null);
  private keepPhone(p: OnlineCommunity['myPhone']) { this.myPhone = p; write('traillink.myPhone', p); this.onChange(); }
  async fetchMyPhone() {
    if (!navigator.onLine || !this.uid) return;
    const { data, error } = await this.sb.from('rider_phones').select('phone,shared').eq('rider_id', this.uid).maybeSingle();
    if (!error && JSON.stringify(data ?? null) !== JSON.stringify(this.myPhone)) this.keepPhone(data ?? null);
  }
  /** Save, change or (null) remove it. The group sees a change with its next update. */
  async saveMyPhone(p: { phone: string; shared: boolean } | null) {
    this.needSignal();
    const t = this.sb.from('rider_phones');
    const { error } = p ? await t.upsert({ rider_id: this.uid!, phone: p.phone, shared: p.shared, updated_at: new Date().toISOString() }) : await t.delete().eq('rider_id', this.uid!);
    if (error) throw new Error(/rider_phones|PGRST205|42P01/i.test(`${error.code} ${error.message}`) ? 'Phone numbers aren\'t switched on yet. Try again later.' : error.message);
    this.keepPhone(p); await this.refreshGroup();
  }

  /** Members whose phone can get notifications. */
  alertReady: string[] = [];
  // ---------------------------------------------------------------- following from home, and "back by" times
  get mySelf() { const me = this.uid; return this.members.find(m => m.riderId === me); }
  /** I follow this group from home. */
  get watching() { return !!this.group && !!this.mySelf?.watching; }
  async setWatching(on: boolean) {
    this.needSignal(); if (!this.group) return;
    if (on && this.myBack) await this.imBack();
    // At home there's no location to share.
    const { error } = await this.sb.from('group_members').update(on ? { watching: true, sharing: false } : { watching: false }).eq('group_id', this.group.id).eq('rider_id', this.uid!);
    if (error) throw new Error(error.message);
    await this.refreshGroup();
  }
  async setChatAlerts(on: boolean) {
    this.needSignal(); if (!this.group) return;
    const { error } = await this.sb.from('group_members').update({ chat_alerts: on }).eq('group_id', this.group.id).eq('rider_id', this.uid!);
    if (error) throw new Error(error.message);
    await this.refreshGroup();
  }
  /** A new time or "I'm back" that hasn't reached the database yet (by null = back). Only the newest counts. */
  backWaiting: { group: string; by: string | null; lat?: number; lon?: number } | null = read('traillink.backWaiting', null);
  private setBackWaiting(w: OnlineCommunity['backWaiting']) { this.backWaiting = w; write('traillink.backWaiting', w); }
  /** My back-by time, counting a change that is still waiting for signal. */
  get myBack(): GroupMember['back'] {
    const w = this.backWaiting;
    if (w && w.group === this.group?.id) return w.by ? { by: w.by, late: false, told: 0 } : undefined;
    return this.group ? this.mySelf?.back : undefined;
  }
  async setBackBy(at: Date, spot?: { lat: number; lon: number } | null) { this.backRefused = ''; await this.changeBack({ group: this.group!.id, by: at.toISOString(), lat: spot?.lat, lon: spot?.lon }); if (this.backRefused) throw new Error(this.backRefused); }
  private backRefused = '';
  async imBack() { if (this.group) await this.changeBack({ group: this.group.id, by: null }); }
  private async changeBack(w: NonNullable<OnlineCommunity['backWaiting']>) { this.setBackWaiting(w); this.onChange(); await this.flushBack(); this.onChange(); }
  private backBusy = false;
  /** Sends it when there's signal. Kept on the phone until the database has it. */
  async flushBack() {
    const w = this.backWaiting; if (!w || this.backBusy || !navigator.onLine || !this.session) return;
    this.backBusy = true;
    try {
      const { error } = w.by && Date.parse(w.by) > Date.now() ? await this.sb.rpc('set_back_by', { p_group: w.group, p_at: w.by, p_lat: w.lat ?? null, p_lon: w.lon ?? null })
        : w.by ? { error: null } /* its time passed while waiting: it never counted */ : await this.sb.rpc('im_back', { p_group: w.group });
      // Refused (not in that group anymore): drop it. No answer: keep it and try again.
      if (error && !/^(42501|22023|23503)$/.test(error.code ?? '')) return;
      if (error) this.backRefused = error.message;
      const m = this.mySelf; if (m && w.group === this.group?.id && !error) m.back = w.by ? { by: w.by, late: false, told: 0 } : undefined;
      if (this.backWaiting === w) this.setBackWaiting(null);
    } finally { this.backBusy = false; }
  }
  /** Where I am, for whoever would have to look for me: only while I have a back-by time. */
  async postBackSpot(p: { lat: number; lon: number }) {
    if (!navigator.onLine || !this.session || !this.group || !this.mySelf?.back || this.backWaiting) return;
    await this.sb.rpc('back_by_spot', { p_group: this.group.id, p_lat: p.lat, p_lon: p.lon });
  }

  // ---------------------------------------------------------------- ride plans shared with the group
  private plans: GroupPlan[] = read('traillink.groupPlans', []);
  get groupPlans() { return this.group ? this.plans.filter(p => p.groupId === this.group!.id) : []; }
  private plansAt = 0;
  /** The group's plans (at most every 30 s unless forced). Kept on the phone for the trail. */
  async fetchPlans(force = false) {
    if (!navigator.onLine || !this.session || !this.group || (!force && Date.now() - this.plansAt < 30000)) return;
    this.plansAt = Date.now(); const gid = this.group.id;
    const { data, error } = await this.sb.from('group_plans').select('id,rider_id,name,data,profiles(display_name)').eq('group_id', gid).order('updated_at', { ascending: false }).limit(30);
    if (error || !data) return;
    this.plans = (data as unknown as { id: string; rider_id: string; name: string; data: unknown; profiles: { display_name: string } | null }[])
      .flatMap(d => isPlan(d.data) ? [{ id: d.id, groupId: gid, riderId: d.rider_id, by: d.profiles?.display_name ?? 'Rider', plan: { ...d.data, id: d.id, name: d.name } }] : []);
    write('traillink.groupPlans', this.plans); this.onChange();
  }
  async sharePlan(p: Plan) {
    this.needSignal();
    if (!this.group) throw new Error('Join a ride group first.');
    const { error } = await this.sb.from('group_plans').upsert({ id: p.id, group_id: this.group.id, name: p.name.slice(0, 60), data: p, updated_at: new Date().toISOString() });
    if (error) throw new Error(/group_plans|schema cache|PGRST205|42P01/i.test(`${error.code} ${error.message}`) ? 'Sharing plans isn\'t switched on in the database yet.' : error.message);
    await this.fetchPlans(true);
  }
  async unsharePlan(id: string) {
    this.needSignal();
    const { error } = await this.sb.from('group_plans').delete().eq('id', id); if (error) throw new Error(error.message);
    this.plans = this.plans.filter(p => p.id !== id); write('traillink.groupPlans', this.plans); this.onChange();
  }

  // ---------------------------------------------------------------- shared pins and hazard reports
  sharedPins: SharedPin[] = read('traillink.sharedPins', []);
  myVotes: Record<string, 'there' | 'cleared'> = read('traillink.pinVotes', {});
  /** Share (or update) a pin. Works offline: it uploads when there's signal. */
  sharePin(p: PinUpload) { this.queue({ k: 'pin', p }); }
  unsharePin(id: string) { this.sharedPins = this.sharedPins.filter(x => x.id !== id); write('traillink.sharedPins', this.sharedPins); this.queue({ k: 'unpin', id }); }
  /** "Still there" or "Cleared". Shown right away; uploads when there's signal. */
  votePin(id: string, v: 'there' | 'cleared') {
    this.myVotes[id] = v; write('traillink.pinVotes', this.myVotes);
    const p = this.sharedPins.find(x => x.id === id);
    if (p) {
      const now = new Date().toISOString();
      if (v === 'cleared') Object.assign(p, { status: 'cleared', clearedBy: this.session?.user.id ?? null, clearedAt: now });
      else Object.assign(p, { status: 'active', clearedBy: null, clearedAt: null, lastConfirmed: now, confirmations: p.confirmations + 1 });
      write('traillink.sharedPins', this.sharedPins);
    }
    this.queue({ k: 'vote', id, v });
  }
  nameOf(riderId: string | null) {
    if (!riderId) return 'a rider';
    if (riderId === this.session?.user.id) return 'you';
    return this.members.find(m => m.riderId === riderId)?.name ?? this.sharedPins.find(p => p.riderId === riderId)?.by ?? 'a rider';
  }
  /** When the shared pins were last downloaded (0 = not this session). */
  sharedFetchedAt = 0;
  /** Shared pin ids with an upload or removal still waiting. */
  pendingPinIds() { return new Set(this.outbox.flatMap(o => (o.k === 'pin' ? [o.p.id] : o.k === 'unpin' ? [o.id] : []))); }
  async fetchSharedPins() {
    if (!navigator.onLine || !this.session) return;
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [pins, votes] = await Promise.all([
      this.sb.from('shared_pins').select('*,profiles!shared_pins_rider_id_fkey(display_name)').or(`status.eq.active,cleared_at.gt.${since}`).limit(3000),
      this.sb.from('hazard_votes').select('pin_id,vote').eq('rider_id', this.session.user.id),
    ]);
    if (pins.error) { console.warn('TrailLink: shared pins', pins.error); return; }
    const pending = new Set(this.outbox.flatMap(o => (o.k === 'vote' ? [o.id] : [])));
    const old = new Map(this.sharedPins.map(p => [p.id, p]));
    this.sharedPins = (pins.data as Record<string, unknown>[]).map(r => {
      const sp: SharedPin = {
        id: String(r.id), audience: r.audience as SharedPin['audience'], groupId: (r.group_id as string) ?? null, kind: String(r.kind),
        report: (r.report as string) ?? undefined, note: (r.note as string) ?? undefined, lat: Number(r.lat), lon: Number(r.lon), createdAt: String(r.created_at),
        riderId: String(r.rider_id), by: (r.profiles as { display_name?: string } | null)?.display_name ?? 'Rider',
        status: r.status as SharedPin['status'], clearedBy: (r.cleared_by as string) ?? null, clearedAt: (r.cleared_at as string) ?? null,
        lastConfirmed: String(r.last_confirmed_at), confirmations: Number(r.confirmations), photos: Array.isArray(r.photos) ? (r.photos as string[]) : [],
      };
      // A vote still waiting to upload keeps showing its effect.
      const o = old.get(sp.id);
      return pending.has(sp.id) && o ? { ...sp, status: o.status, clearedBy: o.clearedBy, clearedAt: o.clearedAt, lastConfirmed: o.lastConfirmed, confirmations: o.confirmations } : sp;
    });
    write('traillink.sharedPins', this.sharedPins);
    this.sharedFetchedAt = Date.now();
    if (!votes.error) { this.myVotes = Object.fromEntries((votes.data as { pin_id: string; vote: 'there' | 'cleared' }[]).map(v => [v.pin_id, v.vote])); write('traillink.pinVotes', this.myVotes); }
  }

  // ---------------------------------------------------------------- badges (badge trails from the admin; awards checked on the phone)
  badgeTrails: BadgeTrail[] = read('traillink.badgeTrails', []);
  awards: Record<string, { at: string; detail?: Record<string, unknown> }> = read('traillink.awards', {});
  hasBadge(key: string) { return !!this.awards[key]; }
  /** Record a badge on this phone now; it uploads when signed in with signal. Returns false if already earned. */
  award(key: string, detail?: Record<string, unknown>) {
    if (this.awards[key]) return false;
    const at = new Date().toISOString();
    this.awards[key] = { at, detail }; write('traillink.awards', this.awards);
    this.queue({ k: 'award', badge: key, at, detail });
    return true;
  }
  async fetchBadges() {
    if (!navigator.onLine || !this.session) return;
    const [trails, mine] = await Promise.all([
      this.sb.from('badge_trails').select('id,name,description,tids,geom,difficulty,color,icon,min_coverage,active').eq('active', true).limit(500),
      this.sb.from('badge_awards').select('badge,earned_at,detail').eq('rider_id', this.session.user.id),
    ]);
    if (!trails.error) {
      this.badgeTrails = (trails.data as Record<string, unknown>[]).map(r => ({
        id: String(r.id), name: String(r.name), description: (r.description as string) ?? undefined, tids: (r.tids as string[]) ?? [],
        geom: r.geom as BadgeTrail['geom'], difficulty: (r.difficulty as number) ?? undefined, color: String(r.color), icon: r.icon as BadgeTrail['icon'],
        minCoverage: Number(r.min_coverage), active: !!r.active,
      }));
      write('traillink.badgeTrails', this.badgeTrails);
    }
    if (!mine.error) {
      // Badges earned on another phone show up here too; ones earned offline on this phone stay until they upload.
      for (const a of mine.data as { badge: string; earned_at: string; detail: Record<string, unknown> | null }[])
        if (!this.awards[a.badge]) this.awards[a.badge] = { at: a.earned_at, detail: a.detail ?? undefined };
      write('traillink.awards', this.awards);
    }
  }
  /** Admin: add or change a badge trail (needs signal). */
  async saveBadgeTrail(t: Omit<BadgeTrail, 'id' | 'active'> & { id?: string }) {
    if (!navigator.onLine) throw new Error('No signal. Adding a badge trail needs a connection.');
    const row = { name: t.name, description: t.description ?? null, tids: t.tids, geom: t.geom, difficulty: t.difficulty ?? null, color: t.color, icon: t.icon, min_coverage: t.minCoverage, active: true };
    const res = t.id ? await this.sb.from('badge_trails').update(row).eq('id', t.id) : await this.sb.from('badge_trails').insert(row);
    if (res.error) throw new Error(res.error.message);
    await this.fetchBadges(); this.onChange();
  }
  async removeBadgeTrail(id: string) {
    if (!navigator.onLine) throw new Error('No signal. Try again when you have service.');
    const res = await this.sb.from('badge_trails').update({ active: false }).eq('id', id);
    if (res.error) throw new Error(res.error.message);
    this.badgeTrails = this.badgeTrails.filter(b => b.id !== id); write('traillink.badgeTrails', this.badgeTrails); this.onChange();
  }

  // ---------------------------------------------------------------- admin tools (need signal; the database checks the rider is an admin)
  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    if (!navigator.onLine) throw new Error('No signal. Managing riders needs a connection.');
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data as T;
  }
  adminRiders() { return this.rpc<AdminRider[]>('admin_riders'); }
  adminInvite(email: string) { return this.rpc<void>('admin_invite', { p_email: email }); }
  adminRemove(email: string) { return this.rpc<void>('admin_remove', { p_email: email }); }
  adminSetRole(riderId: string, reviewer: boolean, admin: boolean) { return this.rpc<void>('admin_set_role', { p_rider: riderId, p_reviewer: reviewer, p_admin: admin }); }

  // ---------------------------------------------------------------- upload queue and download
  private queue(op: Op) {
    // A newer change to the same thing replaces the older one.
    const key = (o: Op) => (o.k === 'rate' || o.k === 'unrate' ? `r:${o.tid}` : o.k === 'trail' ? `t:${o.t.id}` : o.k === 'deltrail' ? `t:${o.id}`
      : o.k === 'vehicle' ? `v:${o.v.id}` : o.k === 'delvehicle' ? `v:${o.id}`
      : o.k === 'award' ? `a:${o.badge}` : o.k === 'pin' ? `p:${o.p.id}` : o.k === 'unpin' ? `p:${o.id}` : o.k === 'vote' ? `pv:${o.id}` : o.k === 'speeds' || o.k === 'delspeeds' ? `s:${o.ride}` : `c:${o.id}`);
    this.outbox = [...this.outbox.filter(o => key(o) !== key(op)), op];
    write('traillink.outbox', this.outbox);
    void this.sync();
  }

  /** New shared pin: insert. Already there (moved or renamed): update only the columns riders may change.
   * (An upsert would also try to overwrite id and created_at, which riders aren't allowed to update, so it was refused.) */
  private async putPin(p: PinUpload) {
    const row = { audience: p.audience, group_id: p.groupId, kind: p.kind, report: p.report ?? null, note: p.note ?? null, lat: p.lat, lon: p.lon, updated_at: new Date().toISOString() };
    let res = await this.sb.from('shared_pins').insert({ id: p.id, created_at: p.createdAt, ...row });
    if (res.error?.code === '23505') res = await this.sb.from('shared_pins').update(row).eq('id', p.id);
    if (res.error || !p.photos) return res;
    // Copy the pin's photos to the shared store (once each), then list the ones that made it.
    const sent = new Set(read<string[]>('traillink.pinPhotosUp', []));
    const listed: string[] = [];
    for (const ph of p.photos.slice(0, 8)) {
      const key = `${p.id}/${ph}`;
      if (!sent.has(key)) {
        const blob = await localPhoto(ph);
        if (!blob) continue; // not on this phone (yet)
        const up = await this.sb.storage.from('pin-photos').upload(`${key}.jpg`, blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error && !/exists|duplicate|409/i.test(`${up.error.message} ${(up.error as { statusCode?: string }).statusCode ?? ''}`)) {
          return { error: { message: `photo upload: ${up.error.message}`, code: /fetch|network/i.test(up.error.message) ? undefined : 'photo' } } as unknown as typeof res;
        }
        sent.add(key); write('traillink.pinPhotosUp', [...sent]);
      }
      listed.push(ph);
    }
    return await this.sb.from('shared_pins').update({ photos: listed }).eq('id', p.id);
  }
  private async run(op: Op): Promise<'done' | 'retry' | 'drop'> {
    const uid = this.session!.user.id;
    const rating = (vehicle: string | null) => this.sb.from('ratings').upsert({ tid: (op as { tid: string }).tid, rider_id: uid, difficulty: (op as { n: number }).n,
      vehicle_id: vehicle, rig_score: (op as { s?: number | null }).s ?? null, rated_at: new Date().toISOString() }, { onConflict: 'tid,rider_id' });
    // A ride's trail speeds replace whatever that ride uploaded before.
    if (op.k === 'speeds' || op.k === 'delspeeds') {
      const del = await this.sb.from('trail_speeds').delete().eq('rider_id', uid).eq('ride_id', op.ride);
      if (del.error) return /fetch|network|timeout|Failed to/i.test(del.error.message) || !del.error.code ? 'retry' : 'drop';
      if (op.k === 'delspeeds' || !op.rows.length) return 'done';
    }
    let res =
      op.k === 'speeds' ? await this.sb.from('trail_speeds').insert(op.rows.map(r => ({ rider_id: uid, ride_id: op.ride, tid: r.tid, fwd: r.fwd, meters: r.m, secs: r.s, rode_at: op.at })))
      : op.k === 'rate' ? await rating(op.v ?? null)
      : op.k === 'vehicle' ? await this.sb.from('vehicles').upsert({
          id: op.v.id, nickname: op.v.nickname, make: op.v.make || null, model: op.v.model || null, year: op.v.year ?? null, width_in: op.v.widthIn,
          tire_in: op.v.tireIn, lift_in: op.v.liftIn, lockers: op.v.lockers, winch: op.v.winch, skids: op.v.skids, sliders: op.v.sliders, color: op.v.color ?? null, updated_at: op.v.updatedAt,
        }, { onConflict: 'id' })
      : op.k === 'delvehicle' ? await this.sb.from('vehicles').delete().eq('id', op.id)
      : op.k === 'unrate' ? await this.sb.from('ratings').delete().eq('tid', op.tid).eq('rider_id', uid)
      : op.k === 'trail' ? await this.sb.from('rider_trails').upsert({
          id: op.t.id, name: op.t.name, difficulty: op.t.difficulty, vehicles: op.t.vehicles, notes: op.t.notes ?? null, created_at: op.t.createdAt,
          geom: `SRID=4326;LINESTRING(${op.t.coords.map(([x, y]) => `${x} ${y}`).join(',')})`,
        }, { onConflict: 'id', ignoreDuplicates: true })
      : op.k === 'deltrail' ? await this.sb.from('rider_trails').delete().eq('id', op.id)
      : op.k === 'pin' ? await this.putPin(op.p)
      : op.k === 'unpin' ? await this.sb.from('shared_pins').delete().eq('id', op.id)
      : op.k === 'award' ? await this.sb.from('badge_awards').upsert({ rider_id: uid, badge: op.badge, earned_at: op.at, detail: op.detail ?? null }, { onConflict: 'rider_id,badge', ignoreDuplicates: true })
      : op.k === 'vote' ? await this.sb.from('hazard_votes').upsert({ pin_id: op.id, rider_id: uid, vote: op.v, voted_at: new Date().toISOString() }, { onConflict: 'pin_id,rider_id' })
      : await this.sb.from('trail_confirmations').insert({ trail_id: op.id });
    // The vehicle was deleted (or never uploaded): keep the rating and its rig score without the link.
    if (op.k === 'rate' && op.v && res.error?.code === '23503') res = await rating(null);
    if (!res.error) return 'done';
    // Network trouble: keep it for later. Anything the database refuses (bad data, not allowed, duplicate): drop it.
    const msg = `${res.error.message} ${res.error.code ?? ''}`;
    if (/fetch|network|timeout|Failed to/i.test(msg) || !res.error.code) return 'retry';
    console.warn('TrailLink: change refused by the database', op, res.error);
    return 'drop';
  }

  /** Vehicles saved on another phone appear here too. Changes waiting to upload win. */
  private mergeVehicles(rows: Record<string, unknown>[]) {
    const pending = new Set(this.outbox.flatMap(o => (o.k === 'vehicle' ? [o.v.id] : o.k === 'delvehicle' ? [o.id] : [])));
    const remote: Vehicle[] = rows.map(r => ({
      id: String(r.id), nickname: String(r.nickname), make: String(r.make ?? ''), model: String(r.model ?? ''), year: r.year == null ? undefined : Number(r.year),
      widthIn: Number(r.width_in) as Vehicle['widthIn'], tireIn: Number(r.tire_in), liftIn: Number(r.lift_in), lockers: r.lockers as Vehicle['lockers'],
      winch: !!r.winch, skids: !!r.skids, sliders: !!r.sliders, color: (r.color as string) ?? undefined, updatedAt: String(r.updated_at),
    }));
    const local = new Map(this.vehicles.map(v => [v.id, v]));
    // The database's list, except vehicles with changes still waiting to upload (the phone's copy wins for those).
    const merged = remote.filter(v => !pending.has(v.id)).map(v => { const l = local.get(v.id); return l && Date.parse(l.updatedAt) > Date.parse(v.updatedAt) ? l : v; });
    for (const v of this.vehicles) if (pending.has(v.id)) merged.push(v);
    this.vehicles = merged;
    write('traillink.garage', this.vehicles);
  }

  private syncing: Promise<void> | null = null;
  private syncAgain = false;
  sync(): Promise<void> {
    // A change queued while a sync is running (e.g. from the refresh it triggers) gets its own run right after,
    // instead of waiting for the next app event.
    if (this.syncing) { this.syncAgain = true; return this.syncing; }
    this.syncing = this.doSync().finally(() => {
      this.syncing = null;
      if (this.syncAgain) { this.syncAgain = false; if (this.outbox.length) void this.sync(); }
    });
    return this.syncing;
  }
  private async doSync() {
    if (!navigator.onLine) { this.syncState = 'offline'; this.onChange(); return; }
    // Invite-only: community data is readable only by signed-in riders.
    if (!this.session) { this.syncState = 'offline'; this.onChange(); return; }
    this.syncState = 'syncing';
    try {
      if (this.session) {
        // Vehicles first, so ratings can point at them.
        this.outbox = [...this.outbox.filter(o => o.k === 'vehicle' || o.k === 'delvehicle'), ...this.outbox.filter(o => o.k !== 'vehicle' && o.k !== 'delvehicle')];
        while (this.outbox.length) {
          const r = await this.run(this.outbox[0]);
          if (r === 'retry') break;
          this.outbox.shift(); write('traillink.outbox', this.outbox);
        }
      }
      const [scores, trails, model, mine] = await Promise.all([
        this.sb.from('trail_scores').select('tid,avg,count,rig_avg').limit(50000),
        this.sb.from('rider_trails_public').select('*').limit(5000),
        this.sb.from('rig_model').select('pairs,slope').maybeSingle(),
        this.sb.from('vehicles').select('*').eq('owner_id', this.session.user.id),
      ]);
      const matches = await this.sb.from('trail_matches').select('rider_trail_id,tid,name,overlap');
      if (!matches.error) { this.matches = Object.fromEntries((matches.data as { rider_trail_id: string; tid: string; name: string | null; overlap: number }[]).map(r => [r.rider_trail_id, { tid: r.tid, name: r.name, overlap: Number(r.overlap) }])); write('traillink.trailMatches', this.matches); }
      if (scores.error || trails.error) throw new Error((scores.error ?? trails.error)!.message);
      this.cachedScores = new Map((scores.data as { tid: string; avg: number; count: number; rig_avg: number | null }[])
        .map(s => [s.tid, { avg: Number(s.avg), count: s.count, rig: s.rig_avg == null ? null : Number(s.rig_avg) }]));
      if (!model.error && model.data) { this.rigModel = { pairs: model.data.pairs, slope: model.data.slope == null ? null : Number(model.data.slope) }; write('traillink.rigModel', this.rigModel); }
      if (!mine.error) this.mergeVehicles(mine.data as Record<string, unknown>[]);
      const sp = await this.sb.from('trail_speed_stats').select('tid,mps,mps_fwd,mps_rev,rides,riders').limit(50000);
      if (!sp.error) {
        this.speedStats = new Map((sp.data as { tid: string; mps: number; mps_fwd: number | null; mps_rev: number | null; rides: number; riders: number }[])
          .map(r => [r.tid, { mps: Number(r.mps), fwd: r.mps_fwd == null ? null : Number(r.mps_fwd), rev: r.mps_rev == null ? null : Number(r.mps_rev), rides: r.rides, riders: r.riders }]));
        write('traillink.speedStats', Object.fromEntries(this.speedStats));
      }
      await this.fetchSharedPins();
      await this.fetchBadges();
      this.remote = (trails.data as RemoteTrailRow[]).map(r => ({
        id: r.id, name: r.name, difficulty: r.difficulty, vehicles: r.vehicles, notes: r.notes ?? undefined,
        createdBy: r.created_by, createdById: r.created_by_id, createdAt: r.created_at, coords: r.geometry.coordinates,
        verified: r.verified, confirmations: r.confirmations,
      }));
      write('traillink.scores', Object.fromEntries(this.cachedScores));
      write('traillink.remoteTrails', this.remote);
      this.lastSynced = new Date().toISOString(); write('traillink.lastSynced', this.lastSynced);
      this.mode = 'online';
      this.syncState = this.outbox.length && this.session ? 'error' : 'up-to-date';
    } catch (e) {
      console.warn('TrailLink: sync failed', e);
      this.syncState = navigator.onLine ? 'error' : 'offline';
    }
    this.onChange();
  }
}
