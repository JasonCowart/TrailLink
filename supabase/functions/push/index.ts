// TrailLink "push" function (Supabase Edge Function): sends a phone notification to the other riders in a group
// when a message arrives, and for "back by" times (027-back-by.sql): a reminder to the rider, and the overdue alert to
// whoever follows from home. Called by the database with a shared secret.
// GET returns the public key phones need to sign up for notifications.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const SECRET = Deno.env.get('PUSH_HOOK_SECRET') ?? '';
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://jasoncowart.github.io/TrailLink/', PUBLIC, PRIVATE);
// The project's secret key (new-style keys first; the legacy service-role key as a fallback).
const SECRET_KEY = (() => { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); return (k.default ?? Object.values(k)[0]) as string | undefined; } catch { return undefined; } })()
  ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, SECRET_KEY, { auth: { persistSession: false } });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method === 'GET') return Response.json({ publicKey: PUBLIC }, { headers: cors });
  if (!SECRET || req.headers.get('x-push-secret') !== SECRET) return new Response('forbidden', { status: 403 });

  const { message_id, back_by } = await req.json().catch(() => ({}));
  if (back_by) return Response.json(await backBy(back_by));
  const { data: m } = await db.from('group_messages').select('id,group_id,rider_id,kind,body,reply_to').eq('id', message_id).maybeSingle();
  if (!m) return Response.json({ sent: 0, why: 'no message' });
  if (m.kind === 'spotclear') return Response.json({ sent: 0, why: 'quiet' }); // taking a spot off the map isn't news
  const [{ data: who }, { data: group }, { data: members }] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', m.rider_id).maybeSingle(),
    db.from('groups').select('name').eq('id', m.group_id).maybeSingle(),
    db.from('group_members').select('rider_id,chat_alerts').eq('group_id', m.group_id).neq('rider_id', m.rider_id),
  ]);
  // Chat notifications are each member's choice. A call for help or a breakdown (and its all-clear) reaches everyone.
  const broke = m.kind === 'quick' && m.body === 'Broke down';
  let fixed = false;
  if (m.kind === 'quick' && m.body === 'Rolling again') {
    const { data: before } = await db.from('group_messages').select('id,body').eq('group_id', m.group_id).eq('rider_id', m.rider_id).eq('kind', 'quick')
      .in('body', ['Broke down', 'Fuel stop', 'Lunch stop', 'Scenic stop', 'Rolling again']).neq('id', m.id).order('created_at', { ascending: false }).limit(1);
    fixed = before?.[0]?.body === 'Broke down';
  }
  const everyone = m.kind === 'help' || m.kind === 'helpclear' || broke || fixed;
  const riders = (members ?? []).filter(x => everyone || x.chat_alerts !== false).map(x => x.rider_id);
  if (!riders.length) return Response.json({ sent: 0 });
  // A reply: its author's name, and for the rider being answered, "replied to you" with their message quoted.
  const { data: orig } = m.reply_to ? await db.from('group_messages').select('rider_id,kind,body').eq('id', m.reply_to).maybeSingle() : { data: null };
  const name = who?.display_name ?? 'A rider', gname = group?.name ?? 'Ride group';
  const text = m.kind === 'location' ? `Shared their location${m.body ? `: ${m.body}` : ''}` : m.body;
  const quote = orig ? (orig.kind === 'location' ? 'your location' : `"${String(orig.body).slice(0, 40)}"`) : '';
  void gname; // one group at a time, so titles carry just the rider's name
  const payloadFor = (riderId: string) => JSON.stringify(
    m.kind === 'help' ? { title: /SOS/.test(m.body ?? '') ? `🆘 EMERGENCY: ${name} pressed SOS` : `🆘 ${name} needs help`, body: 'Tap to see where they are.', tag: `help-${m.id}`, url: './#group', urgent: true }
    : broke ? { title: `${name} broke down`, body: 'Tap to see where they are.', tag: `broke-${m.rider_id}`, url: './#group', urgent: true }
    : fixed ? { title: `${name} is rolling again`, body: 'They were broken down.', tag: `broke-${m.rider_id}`, url: './#group' }
    : m.kind === 'helpclear' ? { title: `${name} is OK now`, body: 'Their help alert is cleared.', tag: `help-${m.reply_to ?? m.id}`, url: './#group' }
    : {
      title: orig && orig.rider_id === riderId ? `${name} replied to you` : name,
      body: orig && orig.rider_id === riderId ? `${text}  ↩ ${quote}` : text,
      tag: `group-${m.group_id}`,
      url: './#group',
    });
  return Response.json({ sent: await send(riders, payloadFor) });
});

/** Every phone these riders signed up. Returns how many it reached. */
async function send(riders: string[], payloadFor: (riderId: string) => string, ttl = 3600): Promise<number> {
  const { data: subs } = await db.from('push_subscriptions').select('rider_id,endpoint,p256dh,auth').in('rider_id', riders);
  let sent = 0;
  await Promise.all((subs ?? []).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payloadFor(s.rider_id), { TTL: ttl, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); // phone unsubscribed
    }
  }));
  return sent;
}

/** "Back by" times: remind = ask the rider; late = the overdue alert; later / back = the all-clear after an alert. */
async function backBy(q: { group_id: string; rider_id: string; what: 'remind' | 'late' | 'later' | 'back' }) {
  const [{ data: who }, { data: group }, { data: members }, { data: row }] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', q.rider_id).maybeSingle(),
    db.from('groups').select('name').eq('id', q.group_id).maybeSingle(),
    db.from('group_members').select('rider_id,watching').eq('group_id', q.group_id).neq('rider_id', q.rider_id),
    db.from('group_back_by').select('back_by,seen_at,late_at').eq('group_id', q.group_id).eq('rider_id', q.rider_id).maybeSingle(),
  ]);
  const name = who?.display_name ?? 'A rider', tag = `backby-${q.rider_id}`, url = './#group';
  const pay = (p: Record<string, unknown>) => () => JSON.stringify({ tag, url, ...p });
  if (q.what === 'remind') {
    if (!row) return { sent: 0, why: 'already back' };
    return { sent: await send([q.rider_id], pay({ title: 'Are you back?', body: 'It\'s your back-by time. Tap "I\'m back", or pick a later time. If you don\'t answer in 30 minutes, your people get an alert.', urgent: true })) };
  }
  // People at home. With nobody following, the other riders.
  const home = (members ?? []).filter(m => m.watching), to = (home.length ? home : members ?? []).map(m => m.rider_id);
  if (q.what === 'late') {
    if (!row || row.late_at) return { sent: 0, why: row ? 'already sent' : 'already back' };
    const min = row.seen_at ? Math.round((Date.now() - Date.parse(row.seen_at)) / 60000) : null;
    const seen = min == null ? 'No location yet.' : `Last location ${min < 2 ? 'just now' : min < 90 ? `${min} min ago` : `${Math.round(min / 60)} hours ago`}.`;
    const sent = to.length ? await send(to, pay({ title: `${name} is overdue`, body: `${name} hasn't checked in from ${group?.name ?? 'the ride'}. They may just be out of signal. ${seen} Tap to see the map.`, urgent: true }), 86400) : 0;
    // Phones exist but none could be reached: leave it open, the database asks again in 2 minutes.
    const { count } = to.length ? await db.from('push_subscriptions').select('endpoint', { count: 'exact', head: true }).in('rider_id', to) : { count: 0 };
    if (sent || !count) await db.from('group_back_by').update({ late_at: new Date().toISOString(), told: sent }).eq('group_id', q.group_id).eq('rider_id', q.rider_id).is('late_at', null);
    return { sent };
  }
  if (!to.length) return { sent: 0 };
  return { sent: await send(to, pay(q.what === 'back' ? { title: `${name} is back`, body: 'They checked in. All is well.' } : { title: `${name} checked in`, body: 'They\'re OK but need more time. Tap to see the new time.' }), 86400) };
}
