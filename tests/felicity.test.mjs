// Visit counts for the owner's private site: who may read them, and what
// they say. Tokens are signed here with a throwaway key that stands in for
// Vercel's. No database here: the rows are handed in.
import { generateKeyPairSync, sign } from 'node:crypto';
import { CALLER, callerCheck, JWKS_URL, visitsBody, visitsHandler, visitsQuery } from '../lib/felicity.js';

const fails = [];
const check = (cond, msg) => { if (!cond) fails.push(msg); };

const vercel = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWKS = [{ ...vercel.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }];
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
const sec = () => Math.floor(Date.now() / 1000);
function token(claims = {}, { key = vercel.privateKey, head = {} } = {}) {
  const now = sec();
  const text = `${b64({ typ: 'JWT', alg: 'RS256', kid: 'k1', ...head })}.${b64({ ...CALLER, iat: now, nbf: now, exp: now + 7200, ...claims })}`;
  return `${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
}

const ROW = { today: '2026-03-01', now: 2, since: '2025-12-31', days: [{ day: '2026-03-01', visitors: 3, views: 5, whatsapp: 2, call: 1, email: 0 }, { day: '2026-02-27', visitors: 1, views: 1, whatsapp: 0, call: 0, email: 1 }] };
async function ask(authorization, { read = async () => ROW, fetchKeys = async () => JWKS, method = 'GET', query = '' } = {}) {
  const reads = [];
  const handler = visitsHandler(days => { reads.push(days); return read(); }, callerCheck(fetchKeys));
  const r = await handler(new Request(`http://localhost/api/data?layer=felicity-visits${query}`, { method, headers: authorization ? { authorization } : {} }));
  return { status: r.status, text: await r.text(), headers: r.headers, reads };
}

// Who is refused: an empty 401, and the database is not touched
const refused = {
  'no token': undefined,
  'not a token': 'Bearer x',
  'another scheme': `Basic ${token()}`,
  'something after the token': `Bearer ${token()} x`,
  'another project': `Bearer ${token({ project_id: 'prj_other' })}`,
  'another team': `Bearer ${token({ owner_id: 'team_other' })}`,
  'a preview deployment': `Bearer ${token({ environment: 'preview' })}`,
  'another issuer': `Bearer ${token({ iss: 'https://oidc.vercel.com' })}`,
  'another audience': `Bearer ${token({ aud: 'https://vercel.com/other' })}`,
  'a list of audiences': `Bearer ${token({ aud: [CALLER.aud] })}`,
  'an expired token': `Bearer ${token({ exp: sec() - 1 })}`,
  'a token without an end': `Bearer ${token({ exp: undefined })}`,
  'a token from the future': `Bearer ${token({ nbf: sec() + 3600 })}`,
  'a stranger\'s signature': `Bearer ${token({}, { key: stranger.privateKey })}`,
  'claims swapped under a good signature': `Bearer ${[token().split('.')[0], token({ iat: 1 }).split('.')[1], token().split('.')[2]].join('.')}`,
  'no algorithm': `Bearer ${token({}, { head: { alg: 'none' } })}`,
  'another algorithm': `Bearer ${token({}, { head: { alg: 'HS256' } })}`,
  'an unknown key': `Bearer ${token({}, { head: { kid: 'unknown' } })}`,
};
for (const [name, authorization] of Object.entries(refused)) {
  const r = await ask(authorization);
  check(r.status === 401 && r.text === '' && r.reads.length === 0 && r.headers.get('cache-control') === 'private, no-store', `refused: ${name} (${r.status})`);
}
check((await ask(`Bearer ${token()}`, { fetchKeys: async () => { throw new Error('down'); } })).status === 401, "refused when Vercel's keys can't be fetched");
const post = await ask(`Bearer ${token()}`, { method: 'POST' });
check(post.status === 405 && post.text === '' && post.headers.get('allow') === 'GET' && post.reads.length === 0, 'only GET is answered');

// The keys are kept, and made-up key names don't fetch them again and again
let fetches = 0;
const isCaller = callerCheck(async () => { fetches++; return JWKS; });
check((await Promise.all([isCaller(`Bearer ${token()}`), isCaller(`Bearer ${token()}`)])).every(Boolean), 'two requests at once share one fetch');
for (let i = 0; i < 5; i++) await isCaller(refused['an unknown key']);
check(fetches === 1, `keys fetched once (${fetches})`);
check(await isCaller(`Bearer ${token()}`, Date.now() + 11 * 60_000) && fetches === 2, 'keys fetched again after ten minutes');

// What the private site gets
const full = await ask(`Bearer ${token()}`);
const f = JSON.parse(full.text);
check(full.status === 200 && full.headers.get('cache-control') === 'private, no-store' && /noindex/.test(full.headers.get('x-robots-tag')), 'the right token is answered, never cached or indexed');
check(full.reads[0] === 30 && Object.keys(f).join() === 'at,since,now,today,days,clicks', `the full answer (${Object.keys(f)})`);
check(f.since === '2025-12-31' && f.now === 2 && f.today.visitors === 3 && f.today.views === 5, 'since, now and today');
check(f.today.whatsapp === 2 && f.today.call === 1 && f.today.email === 0 && f.days[27].email === 1 && f.days[28].whatsapp === 0, 'taps per day, a quiet day is a zero');
check(JSON.stringify(f.clicks) === JSON.stringify({ whatsapp: '2026-12-27', call: '2026-12-28', email: '2026-12-28' }), 'since when each kind of tap is counted');
check(f.days.length === 30 && f.days[0].day === '2026-01-31' && f.days[29].day === '2026-03-01' && f.days[29].views === 5, 'thirty days, oldest first, today last');
check(f.days[28].day === '2026-02-28' && f.days[28].visitors === 0 && f.days[28].views === 0 && f.days[27].visitors === 1, 'a quiet day is a zero');
const now = await ask(`Bearer ${token()}`, { query: '&now=1' });
check(now.reads[0] === 1 && Object.keys(JSON.parse(now.text)).join() === 'at,now,today', 'now=1 reads and says only now and today');
check(visitsBody({ today: '2026-03-01', now: 0, since: null, days: [] }, false).since === null, 'no events yet: since is null');

// A failing database: an empty 503, and the reason is not logged
const error = console.error; const logged = [];
console.error = (...a) => logged.push(a.join(' '));
const down = await ask(`Bearer ${token()}`, { read: async () => { throw new Error('postgres://user:secret@host'); } });
console.error = error;
check(down.status === 503 && down.text === '' && !logged.join().includes('secret'), 'a failing database is an empty 503');

// The query reads and nothing else, and hands out no ids
const text = visitsQuery((parts) => parts.join('$'));
check(/count\(DISTINCT visitor\) FILTER \(WHERE kind = 'pageview'\)\)::int AS visitors/.test(text), 'a visitor is somebody who opened the page that day, not one whose open page only sent "leave"');
check(!/insert|update|delete|create|alter|session|country|city/i.test(text), 'the query only reads, and only counts');

// The route: Vercel's keys come from its own address; without a database, or a token, nothing is answered
delete process.env.DATABASE_URL;
const realFetch = globalThis.fetch;
globalThis.fetch = async url => { if (String(url) !== JWKS_URL) throw new Error('no network in tests'); return Response.json({ keys: JWKS }); };
const { default: data } = await import('../api/data.js');
const route = authorization => data(new Request('http://localhost/api/data?layer=felicity-visits', { headers: authorization ? { authorization } : {} }));
check((await route()).status === 401 && (await route(refused['another project'])).status === 401, 'the route refuses strangers');
console.error = () => {};
const none = await route(`Bearer ${token()}`);
console.error = error;
globalThis.fetch = realFetch;
check(none.status === 503 && (await none.text()) === '', 'the route lets the private site in, and without a database says 503');

if (fails.length) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('felicity: only the private site\'s production token reads the visit counts, in Dubai days, read-only — all checks passed');
