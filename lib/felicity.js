// ═══════════════════════════════════════════════════════════
// FELICITY — visit counts for the owner's own private site
// ═══════════════════════════════════════════════════════════
//
//   GET /api/data?layer=felicity-visits         now, today, the last 30 days
//   GET /api/data?layer=felicity-visits&now=1   now and today only
//
// The one reader is the production deployment of the Vercel project
// CALLER.project_id. There is no shared secret: that site sends the
// short-lived token Vercel signs for its own functions ("Authorization:
// Bearer …", vercel.com/docs/oidc/reference), checked here against
// Vercel's public keys. Anything in doubt is an empty 401 before the
// database is touched. Tokens are never logged; only counts leave.
//
// api/data.js runs on the Edge runtime, which has no node:crypto, so the
// signature is checked with WebCrypto.
// ═══════════════════════════════════════════════════════════

const TEAM = 'mouhannad-3462s-projects';
const ISSUER = `https://oidc.vercel.com/${TEAM}`;
export const JWKS_URL = `${ISSUER}/.well-known/jwks`;
// The claims the token must carry, each exactly as here. The IDs never
// change; a new team slug would change TEAM.
export const CALLER = {
  iss: ISSUER,
  aud: `https://vercel.com/${TEAM}`,
  owner_id: 'team_oI8UftoK0ROaWpJoFrHFRyL6',
  project_id: 'prj_VQqXQRqCvq1P67rdbflzniW9nj1k',
  environment: 'production',
};

const SKEW = 60; // seconds a token's start may lie ahead of our clock; its end gets no such leeway
const KEYS_KEPT = 10 * 60_000;
const KEYS_PAUSE = 30_000; // the keys are asked for at most this often, so made-up key names can't make us flood Vercel
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

async function fetchVercelKeys() {
  // 'manual', not 'error': edge runtimes refuse 'error'. A redirect is not ok, so it fails all the same.
  const res = await fetch(JWKS_URL, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error('keys');
  const { keys } = await res.json();
  return Array.isArray(keys) ? keys : [];
}

const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// One part of a token as an object; throws when it isn't one.
function part(text) {
  const value = JSON.parse(new TextDecoder().decode(bytes(text)));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('part');
  return value;
}

/** Returns isCaller(authorization): whether that header is a valid token of CALLER. It never throws or says why not. */
export function callerCheck(fetchKeys = fetchVercelKeys) {
  let keys = new Map();
  let fetchedAt = -Infinity;
  let triedAt = -Infinity;
  let fetching = null;

  async function refresh(now) {
    const next = new Map();
    for (const jwk of await fetchKeys()) {
      if (jwk.kty !== 'RSA' || !jwk.kid || (jwk.use && jwk.use !== 'sig') || (jwk.alg && jwk.alg !== 'RS256')) continue;
      next.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, RS256, false, ['verify']));
    }
    keys = next;
    fetchedAt = now;
  }

  async function keyFor(kid, now) {
    const known = () => (now - fetchedAt < KEYS_KEPT ? keys.get(kid) : undefined);
    if (!known()) {
      if (!fetching && now - triedAt >= KEYS_PAUSE) {
        triedAt = now;
        fetching = refresh(now).finally(() => (fetching = null));
      }
      await fetching;
    }
    return known();
  }

  return async function isCaller(authorization, now = Date.now()) {
    try {
      const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(authorization ?? '')?.[1];
      if (!token || token.length > 8192) return false;
      const [head, body, signature] = token.split('.');
      const { alg, kid, crit } = part(head);
      if (alg !== 'RS256' || typeof kid !== 'string' || crit !== undefined) return false;
      const claims = part(body);
      for (const [name, value] of Object.entries(CALLER)) if (claims[name] !== value) return false;
      const seconds = now / 1000;
      const { exp, nbf, iat } = claims;
      if (typeof exp !== 'number' || exp <= seconds) return false;
      if (typeof iat !== 'number' || iat > seconds + SKEW) return false;
      if (nbf !== undefined && (typeof nbf !== 'number' || nbf > seconds + SKEW)) return false;
      const key = await keyFor(kid, now);
      return key !== undefined && await crypto.subtle.verify(RS256, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`));
    } catch {
      return false;
    }
  };
}

const DAYS = 30;

// Since when each kind of tap is counted, in Dubai days: the releases of
// commit 6524149 (WhatsApp) and of the commit that added this line (calls
// and emails).
export const CLICKS_SINCE = { whatsapp: '2026-12-27', call: '2026-12-28', email: '2026-12-28' };

/**
 * One statement that only reads. Visitors are the people who opened the page
 * that day, as on our other sites: distinct visitor ids with a page view. Not
 * those with any event, which readStats (lib/analytics.js) counts: a page or
 * the installed app left open since an earlier day still sends "leave" and
 * "tab" when somebody comes back to it, which made days with a visitor and no
 * page view. "Now" is any event in the last five minutes. The days of
 * readStats are UTC; these are Dubai's.
 */
export function visitsQuery(sql, days = DAYS) {
  return sql`
    WITH d AS (
      SELECT to_char(ts AT TIME ZONE 'Asia/Dubai', 'YYYY-MM-DD') AS day,
             (count(DISTINCT visitor) FILTER (WHERE kind = 'pageview'))::int AS visitors,
             (count(*) FILTER (WHERE kind = 'pageview'))::int AS views,
             (count(*) FILTER (WHERE kind = 'whatsapp'))::int AS whatsapp,
             (count(*) FILTER (WHERE kind = 'call'))::int AS call,
             (count(*) FILTER (WHERE kind = 'email'))::int AS email
      FROM analytics_events
      WHERE ts >= (date_trunc('day', now() AT TIME ZONE 'Asia/Dubai') - make_interval(days => ${days - 1}::int)) AT TIME ZONE 'Asia/Dubai'
      GROUP BY 1
    )
    SELECT to_char(now() AT TIME ZONE 'Asia/Dubai', 'YYYY-MM-DD') AS today,
           (SELECT count(DISTINCT visitor)::int FROM analytics_events WHERE ts >= now() - interval '5 minutes') AS now,
           (SELECT to_char(min(ts) AT TIME ZONE 'Asia/Dubai', 'YYYY-MM-DD') FROM analytics_events) AS since,
           (SELECT coalesce(json_agg(d), '[]'::json) FROM d) AS days`;
}

/** The row of visitsQuery as the answer; a day without events is a zero. */
export function visitsBody(row, onlyNow, at = new Date()) {
  const by = new Map(row.days.map(d => [d.day, d]));
  const on = day => {
    const { visitors = 0, views = 0, whatsapp = 0, call = 0, email = 0 } = by.get(day) ?? {};
    return { visitors, views, whatsapp, call, email };
  };
  const live = { at: at.toISOString(), now: row.now, today: on(row.today) };
  if (onlyNow) return live;
  const days = Array.from({ length: DAYS }, (_, i) => {
    const day = new Date(Date.parse(row.today) - (DAYS - 1 - i) * 86400000).toISOString().slice(0, 10);
    return { day, ...on(day) };
  });
  return { at: live.at, since: row.since, now: live.now, today: live.today, days, clicks: CLICKS_SINCE };
}

// One read-only transaction. It never creates the table: without one this fails like any other unreadable database.
async function readVisits(days) {
  const cs = process.env.DATABASE_URL;
  if (!cs) throw new Error('DATABASE_URL not configured');
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(cs);
  const [, rows] = await sql.transaction(
    [sql`SELECT set_config('statement_timeout', '5000', true)`, visitsQuery(sql, days)],
    { readOnly: true, fetchOptions: { signal: AbortSignal.timeout(10_000) } },
  );
  return rows[0];
}

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const empty = (status, headers) => new Response(null, { status, headers: { ...HEADERS, ...headers } });

/** The endpoint: 401 to anyone but CALLER, 503 when the counts can't be read, both with an empty body. */
export function visitsHandler(read = readVisits, isCaller = callerCheck()) {
  return async function handler(request) {
    if (request.method !== 'GET') return empty(405, { Allow: 'GET' });
    if (!(await isCaller(request.headers.get('authorization')))) return empty(401);
    try {
      const onlyNow = new URL(request.url).searchParams.get('now') === '1';
      const body = JSON.stringify(visitsBody(await read(onlyNow ? 1 : DAYS), onlyNow));
      return new Response(body, { headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
    } catch {
      console.error('[felicity] the visits could not be read');
      return empty(503);
    }
  };
}
