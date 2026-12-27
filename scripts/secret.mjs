// Asks for a key or password in the terminal without showing what is typed. It stays in memory only:
// never printed, never written to a file. An environment variable of the same name is used instead when set.
// The terminal is switched to raw mode BEFORE the question is shown, so even a fast paste is never echoed:
// each character (typed or pasted) shows as one *.

export async function askSecret(name, question) {
  if (process.env[name]) return process.env[name].trim();
  const stdin = process.stdin;
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') throw new Error(`${name} is needed: run this in a terminal so you can type it`);
  stdin.setRawMode(true); // from here on the terminal does not echo anything; only this code writes to the screen
  stdin.setEncoding('utf8');
  process.stdout.write(question);
  const value = await new Promise((resolve, reject) => {
    let v = '';
    const onData = chunk => {
      // Arrow keys, bracketed-paste markers and other escape sequences: not part of the key.
      chunk = chunk.replace(/\x1b\[[0-9;?]*[A-Za-z~]/g, '');
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { done(); resolve(v); return; }
        if (ch === '\u0003') { done(); process.stdout.write('\n'); reject(new Error('stopped (Ctrl-C)')); return; }
        if (ch === '\u007f' || ch === '\b') { if (v.length) { v = v.slice(0, -1); process.stdout.write('\b \b'); } continue; }
        if (ch < ' ' || ch === '\x1b') continue; // other control keys and escape sequences: ignore
        v += ch; process.stdout.write('*');
      }
    };
    const done = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); process.stdout.write('\n'); };
    stdin.on('data', onData);
    stdin.resume();
  });
  const v = value.trim();
  if (!v) throw new Error(`nothing typed for ${name}`);
  process.env[name] = v; // so later steps in this same run can use it too (memory only)
  return v;
}

/** The Supabase project in use, read from the app's public config. */
export async function project() {
  const { readFileSync } = await import('node:fs');
  const cfg = readFileSync(new URL('../web/src/config.ts', import.meta.url), 'utf8');
  const url = cfg.match(/https:\/\/([a-z0-9]+)\.supabase\.co/);
  return { url: url[0], ref: url[1], key: cfg.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0], site: cfg.match(/SITE_URL = '([^']+)'/)?.[1] };
}
