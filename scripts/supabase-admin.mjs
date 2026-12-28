// TrailLink: manage the Supabase project through the Management API, run on Jason's laptop.
// Asks for a Supabase access token in the terminal (hidden, kept in memory only) unless SUPABASE_ACCESS_TOKEN is set.
// Prints only counts, yes/no settings and error codes: never riders' emails, names or any secret.
// The project is the one in web/src/config.ts.
//   node scripts/supabase-admin.mjs connect https://<ref>.supabase.co   (point the app at a project: URL + public key)
//   node scripts/supabase-admin.mjs setup       (all migrations in order, sign-in settings, admin's invite)
//   node scripts/supabase-admin.mjs status
//   node scripts/supabase-admin.mjs sql supabase/004-admin.sql
//   node scripts/supabase-admin.mjs auth        (invite check hook, sign-in URLs, optional Gmail SMTP)
//   node scripts/supabase-admin.mjs push-setup  (phone notifications: keys, database hook, Edge Functions)
//   node scripts/supabase-admin.mjs back-by     (overdue alerts: tables, clock and notification code; before the app)
//   node scripts/supabase-admin.mjs admin       (after the admin's first sign-in: make that account the admin)
//   node scripts/supabase-admin.mjs email       (sign-in emails from Gmail with the 6-digit code; asks for the Gmail
//                                                address and a Gmail app password, hidden, never saved here)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { askSecret, project } from './secret.mjs';

let [cmd, arg] = process.argv.slice(2);
// Why a request was refused, in words (Supabase names any permission the token is missing). Never includes the token.
const why = async res => { const t = await res.text(); try { const j = JSON.parse(t); return j.missing_permissions ? `token is missing permission: ${j.missing_permissions.join(', ')}` : (j.message ?? t).slice(0, 200); } catch { return t.slice(0, 200); } };
if (cmd === 'connect') {
  // Only the public parts go in the file: the project address and its publishable key.
  let m = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(arg ?? '');
  const token = await askSecret('SUPABASE_ACCESS_TOKEN', 'Supabase access token (hidden): ');
  if (!m) {
    // No URL given: use the account's only project (names and project ids are not secret).
    const res = await fetch('https://api.supabase.com/v1/projects', { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) { console.error(`Could not list projects: HTTP ${res.status}, ${await why(res)}. (Or run again with the project URL: node scripts/supabase-admin.mjs connect https://<id>.supabase.co --then-setup)`); process.exit(1); }
    const list = (await res.json()).filter(p => p.status !== 'INACTIVE' && p.status !== 'REMOVED');
    if (list.length !== 1) { console.error(`Found ${list.length} projects: ${list.map(p => `${p.name} (https://${p.id}.supabase.co)`).join(', ')}. Run again with the right URL.`); process.exit(1); }
    m = [null, list[0].id];
    console.log(`Using project "${list[0].name}" (${list[0].id}), status ${list[0].status}.`);
  }
  const res = await fetch(`https://api.supabase.com/v1/projects/${m[1]}/api-keys`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) { console.error(`Could not read the project's keys: HTTP ${res.status}, ${await why(res)}`); process.exit(1); }
  const pub = (await res.json()).find(k => k.type === 'publishable')?.api_key;
  if (!pub?.startsWith('sb_publishable_')) { console.error('The project has no publishable key yet (Supabase > Project Settings > API Keys).'); process.exit(1); }
  const p = new URL('../web/src/config.ts', import.meta.url);
  writeFileSync(p, readFileSync(p, 'utf8').replace(/https:\/\/[a-z0-9]+\.supabase\.co/, `https://${m[1]}.supabase.co`).replace(/sb_publishable_[A-Za-z0-9_-]+/, pub));
  console.log(`App now points at project ${m[1]} (address and public key saved in web/src/config.ts).`);
  if (process.argv.includes('--then-setup')) cmd = 'setup'; else process.exit(0);
}

const { ref: REF, url: PROJECT_URL, site: SITE_URL } = await project();
const API = `https://api.supabase.com/v1/projects/${REF}`;
const TOKEN = await askSecret('SUPABASE_ACCESS_TOKEN', 'Supabase access token (hidden): ');

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  if (!res.ok) {
    // Error bodies describe the problem (e.g. missing_permissions), not rider data.
    const why = json?.missing_permissions ? `missing permissions: ${json.missing_permissions.join(', ')}` : (json?.message ?? text).slice(0, 300);
    throw new Error(`${method} ${path} -> HTTP ${res.status}: ${why}`);
  }
  return json;
}
const sql = q => call('POST', '/database/query', { query: q });

const AUTH_KEYS = ['disable_signup', 'external_email_enabled', 'hook_before_user_created_enabled', 'mailer_otp_length', 'rate_limit_email_sent'];
async function showAuth() {
  const a = await call('GET', '/config/auth');
  for (const k of AUTH_KEYS) console.log(`  ${k}: ${a[k]}`);
  console.log(`  custom email (SMTP) set up: ${!!a.smtp_host}`);
  console.log(`  sign-in email includes 6-digit code: ${/\.Token\b/.test(a.mailer_templates_magic_link_content ?? '')}`);
  return a;
}

async function run(cmd) {
  if (cmd === 'status') {
    const [row] = await sql(`select
      (select count(*) from auth.users)::int as accounts,
      (select count(*) from public.profiles)::int as profiles,
      (select count(*) from public.ratings)::int as ratings,
      has_table_privilege('anon', 'public.ratings', 'select') as signed_out_can_read,
      to_regclass('public.invites') is not null as invite_list_exists,
      (select count(*) from pg_proc where proname = 'before_user_created')::int as invite_check_functions`);
    console.log('Database:'); for (const [k, v] of Object.entries(row)) console.log(`  ${k}: ${v}`);
    if (row.invite_list_exists) {
      const [r] = await sql(`select count(*)::int as invited, count(*) filter (where exists (select 1 from auth.users u where lower(u.email) = i.email))::int as joined,
        (select count(*) from public.profiles where is_admin)::int as admins from public.invites i`);
      for (const [k, v] of Object.entries(r)) console.log(`  ${k}: ${v}`);
    }
    console.log('Sign-in settings:'); await showAuth();
  } else if (cmd === 'sql') {
    await sql(readFileSync(arg, 'utf8'));
    console.log(`Applied ${arg}`);
  } else if (cmd === 'auth') {
    const cur = await call('GET', '/config/auth');
    const patch = {
      // Where sign-in may send riders back to: the published app (and the laptop's test server).
      ...(SITE_URL ? { site_url: SITE_URL, uri_allow_list: `${SITE_URL}**,http://localhost:5173/**,https://localhost:5173/**` } : {}),
      // Riders create their account the first time they sign in, but the database refuses any email
      // that isn't on the admin's invite list (public.before_user_created).
      hook_before_user_created_enabled: true,
      hook_before_user_created_uri: 'pg-functions://postgres/public/before_user_created',
      disable_signup: false,
      mailer_otp_length: 6,
    };
    const SMTP_USER = process.env.SMTP_USER?.trim(), SMTP_PASS = process.env.SMTP_PASS?.replace(/\s/g, '');
    if (SMTP_USER && SMTP_PASS) {
      Object.assign(patch, {
        smtp_host: 'smtp.gmail.com', smtp_port: '465', smtp_user: SMTP_USER, smtp_pass: SMTP_PASS,
        smtp_admin_email: SMTP_USER, smtp_sender_name: 'TrailLink', smtp_max_frequency: 30, rate_limit_email_sent: 100,
      });
    } else console.log('No SMTP_USER/SMTP_PASS secrets: keeping Supabase\'s built-in email (a few emails per hour).');
    if (SMTP_USER && SMTP_PASS || cur.smtp_host) {
      // Email templates can only be changed with custom email set up.
      Object.assign(patch, {
        // Code only, no link: a link opens the phone's default browser (not the TrailLink the rider is using).
        mailer_subjects_magic_link: 'Your TrailLink sign-in code: {{ .Token }}',
        mailer_templates_magic_link_content: `<h2>Sign in to TrailLink</h2>
<p>Type this code into TrailLink:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>It works once and expires in an hour. If you didn't ask for it, you can ignore this email.</p>`,
        mailer_subjects_confirmation: 'Your TrailLink sign-in code: {{ .Token }}',
        mailer_templates_confirmation_content: `<h2>Welcome to TrailLink</h2>
<p>Type this code into TrailLink to finish signing in:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>It works once and expires in an hour.</p>`,
      });
    }
    // Safety: only open sign-ups once the invite check exists in the database.
    const [{ n }] = await sql(`select count(*)::int as n from pg_proc where proname = 'before_user_created' and pronamespace = 'public'::regnamespace`);
    if (!n) throw new Error('invite check function is missing; apply supabase/004-admin.sql first');
    await call('PATCH', '/config/auth', patch);
    console.log('Sign-in settings updated:'); await showAuth();
  } else if (cmd === 'setup') {
    // A new, empty project: every migration in order (schema.sql is migration 001), then sign-in settings.
    // schema.sql can only run once (the numbered files can run again safely), so skip it when it's already in.
    const [{ fresh }] = await sql(`select to_regclass('public.profiles') is null as fresh`);
    const files = [...(fresh ? ['schema.sql'] : []), ...readdirSync('supabase').filter(f => /^\d{3}-.*\.sql$/.test(f)).sort()];
    for (const f of files) { await sql(readFileSync(`supabase/${f}`, 'utf8')); console.log(`Applied ${f}`); }
    const [{ invited }] = await sql(`select count(*)::int as invited from public.invites`);
    if (!invited) {
      // The invite list starts empty, so nobody could sign up. Put the admin's own email on it (typed, never printed).
      const email = (await askSecret('ADMIN_EMAIL', 'Your email for signing in to TrailLink (hidden): ')).toLowerCase();
      if (!/^[^@\s']+@[^@\s']+\.[^@\s']+$/.test(email)) throw new Error('that does not look like an email address');
      await sql(`insert into public.invites (email) values ('${email}') on conflict do nothing`);
      console.log('Your email is on the invite list.');
    }
    await run('auth');
    await run('push-setup');
    await run('status');
  } else if (cmd === 'email') {
    // Gmail sends the sign-in codes. Supabase keeps the address and app password (its own secret store); this
    // script only passes them along from what Jason types.
    const user = await askSecret('SMTP_USER', 'Gmail address that sends the sign-in emails (hidden): ');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user)) throw new Error('that does not look like an email address');
    const pass = (await askSecret('SMTP_PASS', 'Gmail app password, 16 letters (hidden): ')).replace(/\s/g, '');
    if (!/^[a-z]{16}$/i.test(pass)) throw new Error(`a Gmail app password is 16 letters; that was ${pass.length} characters. Make one at myaccount.google.com/apppasswords`);
    process.env.SMTP_PASS = pass;
    await run('auth');
  } else if (cmd === 'first-admin') {
    // One run, one token: put the admin's email on the invite list, wait while they sign in, then make that
    // account the admin. The email is typed hidden and never printed.
    const email = (await askSecret('ADMIN_EMAIL', 'Your email for signing in to TrailLink (hidden): ')).toLowerCase();
    if (!/^[^@\s']+@[^@\s']+\.[^@\s']+$/.test(email)) throw new Error('that does not look like an email address');
    const [{ had }] = await sql(`select exists (select 1 from public.invites where email = '${email}') as had`);
    if (!had) await sql(`insert into public.invites (email) values ('${email}')`);
    const [{ n }] = await sql(`select count(*)::int as n from public.invites`);
    console.log(had ? 'That email was already on the invite list.' : `Added to the invite list (the list now has ${n} ${n === 1 ? 'email' : 'emails'}).`);
    console.log('Now sign in on the app with that email (code from your inbox). Then come back here and press Enter.');
    for (;;) {
      await askSecret(`WAIT_${Date.now()}`, 'Press Enter once you are signed in... ').catch(e => { if (/Ctrl-C/.test(e.message)) process.exit(1); });
      const r = await sql(`update public.profiles p set is_admin = true from auth.users u
        where u.id = p.id and lower(u.email) = '${email}' returning true as done`);
      if (r[0]?.done) { console.log('Done: you are the admin. Reopen the app to see the admin tools.'); break; }
      const [{ acct }] = await sql(`select exists (select 1 from auth.users where lower(email) = '${email}') as acct`);
      console.log(acct ? 'Your account exists but has no profile yet: finish signing in (enter your name), then press Enter.'
        : 'No sign-in with that email yet. Sign in on the app, then press Enter. (Ctrl-C to stop.)');
    }
  } else if (cmd === 'admin') {
    // The first real account (not a test rider) becomes the admin. Run once after the admin's first sign-in.
    const r = await sql(`update public.profiles set is_admin = true
      where id = (select id from auth.users where coalesce(email, '') not like '%@test-riders.traillink.invalid'
                   and coalesce(email, '') not like 'traillink-%-test-%' order by created_at limit 1) returning true as done`);
    console.log(r[0]?.done ? 'The first account is now the admin.' : 'No account yet: sign in to the app once, then run this again.');
  } else if (cmd === 'test-email') {
    // Sends the admin a real sign-in email to prove the email setup works. The address is never printed.
    const [admin] = await sql(`select u.email from auth.users u join public.profiles p on p.id = u.id where p.is_admin order by u.created_at limit 1`);
    if (!admin?.email) throw new Error('no admin account found');
    const cfg = readFileSync('web/src/config.ts', 'utf8');
    const url = cfg.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0], key = cfg.match(/sb_publishable_[A-Za-z0-9_-]+/)[0];
    const res = await fetch(`${url}/auth/v1/otp`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ email: admin.email, create_user: false }) });
    const body = (await res.text()).replaceAll(admin.email, '<admin>').slice(0, 300);
    if (!res.ok) throw new Error(`sign-in email failed: HTTP ${res.status} ${body}`);
    console.log('Test sign-in email sent to the admin.');
  } else if (cmd === 'back-by') {
    // Following from home and overdue alerts: the tables and the every-minute clock, then the new notification code.
    await sql(readFileSync('supabase/027-back-by.sql', 'utf8')); console.log('Applied 027-back-by.sql');
    const [{ clock }] = await sql(`select (to_regclass('cron.job') is not null) as clock`);
    const n = clock ? (await sql(`select count(*)::int as n from cron.job where jobname = 'traillink-back-by' and active`))[0].n : 0;
    console.log(`  clock running: ${n === 1}`);
    if (n !== 1) throw new Error('the clock did not start: turn on the pg_cron extension in Supabase (Database > Extensions), then run this again');
    await run('push-setup');
  } else if (cmd === 'push-setup') {
    // Phone notifications for group messages: keys for Web Push (kept as Edge Function secrets, never printed),
    // pg_net for the database to call the function, and the function's address + shared secret in private.push_config.
    const { randomBytes } = await import('node:crypto');
    const existing = (await call('GET', '/secrets')).map(x => x.name);
    const [{ configured }] = await sql(`select (to_regclass('private.push_config') is not null and exists (select 1 from private.push_config)) as configured`);
    if (!existing.includes('VAPID_PRIVATE_KEY') || !existing.includes('PUSH_HOOK_SECRET') || !configured) {
      const { createRequire } = await import('node:module'); const wp = createRequire(new URL('../web/package.json', import.meta.url))('web-push'); const webpush = wp.default?.generateVAPIDKeys ? wp.default : wp;
      const keys = existing.includes('VAPID_PRIVATE_KEY') ? null : webpush.generateVAPIDKeys();
      const hook = randomBytes(24).toString('hex');
      const secrets = [{ name: 'PUSH_HOOK_SECRET', value: hook }, { name: 'VAPID_SUBJECT', value: SITE_URL }];
      if (keys) secrets.push({ name: 'VAPID_PUBLIC_KEY', value: keys.publicKey }, { name: 'VAPID_PRIVATE_KEY', value: keys.privateKey });
      await call('POST', '/secrets', secrets);
      await sql(`create extension if not exists pg_net`);
      await sql(`insert into private.push_config (id, url, secret) values (1, 'https://${REF}.supabase.co/functions/v1/push', '${hook}')
        on conflict (id) do update set url = excluded.url, secret = excluded.secret`);
      console.log(`Notification keys ${keys ? 'created' : 'kept'}; database hook set up.`);
    } else console.log('Notifications already set up.');
    const [{ pgnet }] = await sql(`select exists (select 1 from pg_extension where extname = 'pg_net') as pgnet`);
    console.log(`  pg_net installed: ${pgnet}`);
    // The two Edge Functions, sent straight to the Management API (no Supabase CLI or Docker needed).
    for (const [fn, verifyJwt] of [['push', false], ['demo', true]]) {
      const form = new FormData();
      form.append('metadata', JSON.stringify({ name: fn, entrypoint_path: 'index.ts', verify_jwt: verifyJwt }));
      form.append('file', new Blob([readFileSync(`supabase/functions/${fn}/index.ts`)], { type: 'application/typescript' }), 'index.ts');
      const res = await fetch(`${API}/functions/deploy?slug=${fn}`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
      console.log(`  function ${fn} deployed: ${res.ok}${res.ok ? '' : ` (HTTP ${res.status} ${(await res.text()).slice(0, 200)})`}`);
    }
    const ping = await fetch(`${PROJECT_URL}/functions/v1/push`).then(r => r.ok).catch(() => false);
    console.log(`  push function answers: ${ping}`);
  } else throw new Error(`unknown command ${cmd}`);
}
try {
  await run(cmd);
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
