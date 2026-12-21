import { BlueskyFeedPost, SocialAccountAnalytics } from '../types';

export const ATPROTO_DEFAULT_ORIGIN = 'https://briivuapp.com';
export const ATPROTO_CLIENT_METADATA_PATH = '/client-metadata.json';
export const ATPROTO_JWKS_PATH = '/atproto-jwks.json';
export const ATPROTO_REDIRECT_URI = `${ATPROTO_DEFAULT_ORIGIN}/callback`;
export const ATPROTO_SCOPE = 'atproto transition:generic';
const MAX_MEDIA_BYTES = 40 * 1024 * 1024; // 40MB safe cap inside Worker

export interface AtprotoClientKeyRow {
  kid: string;
  publicJwk: JsonWebKey & { kid: string; use: string; alg: string };
  privateJwk: JsonWebKey;
}

export interface AtprotoAuthDiscovery {
  inputIdentifier: string;
  expectedDid?: string;
  handle?: string;
  pdsUrl: string;
  authServerIssuer: string;
  authorizationEndpoint: string;
  parEndpoint: string;
  tokenEndpoint: string;
  revocationEndpoint?: string;
}

export interface AtprotoSecretBundle {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  dpopPrivateJwk: JsonWebKey;
  dpopPublicJwk: JsonWebKey;
  dpopNonce?: string;
  pdsNonce?: string;
  authServerIssuer: string;
  tokenEndpoint: string;
  revocationEndpoint?: string;
  did: string;
  pdsUrl: string;
}

const textEncoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeStr(input: string): string {
  return base64UrlEncode(textEncoder.encode(input));
}

async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return base64UrlEncode(new Uint8Array(digest));
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getAtprotoClientOrigin(appUrl?: string): string {
  const raw = String(appUrl || ATPROTO_DEFAULT_ORIGIN).trim().replace(/\/+$/, '');
  try {
    const u = new URL(raw);
    if (
      u.protocol === 'https:' &&
      (u.hostname === 'briivuapp.com' || u.hostname === 'www.briivuapp.com')
    ) {
      return u.origin;
    }
  } catch {
    // Fallback to registered Briivu AT Protocol domain origin
  }
  return ATPROTO_DEFAULT_ORIGIN;
}

export function getAtprotoClientMetadata(appUrl?: string) {
  const origin = getAtprotoClientOrigin(appUrl);
  return {
    client_id: `${origin}${ATPROTO_CLIENT_METADATA_PATH}`,
    client_name: 'Briivu',
    client_uri: origin,
    redirect_uris: [`${origin}/callback`],
    scope: ATPROTO_SCOPE,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    application_type: 'web',
    token_endpoint_auth_method: 'private_key_jwt',
    token_endpoint_auth_signing_alg: 'ES256',
    jwks_uri: `${origin}${ATPROTO_JWKS_PATH}`,
    dpop_bound_access_tokens: true,
  };
}

export function validateSafeAtprotoHttpsUrl(rawUrl: string): {
  valid: boolean;
  origin?: string;
  normalized?: string;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only secure https:// URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URL credentials are not allowed.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^f[cd][0-9a-f]{2}:/i.test(host) ||
    host.startsWith('fe80:')
  ) {
    return { valid: false, error: 'Internal or loopback URLs are not permitted.' };
  }
  return { valid: true, origin: parsed.origin, normalized: parsed.toString() };
}

export async function ensureAtprotoD1Tables(db: any): Promise<void> {
  if (!db) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS atproto_client_keys (
        kid TEXT PRIMARY KEY,
        public_jwk TEXT NOT NULL,
        private_jwk TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`
    )
    .run()
    .catch(() => {});

  const additiveCols = [
    'dpop_private_jwk TEXT',
    'dpop_public_jwk TEXT',
    'auth_server_issuer TEXT',
    'token_endpoint TEXT',
    'revocation_endpoint TEXT',
    'expected_did TEXT',
    'pds_url TEXT',
    'login_hint TEXT',
  ];
  for (const col of additiveCols) {
    try {
      await db.prepare(`ALTER TABLE oauth_pending_states ADD COLUMN ${col}`).run();
    } catch {
      // Already exists
    }
  }
}

export async function generateEs256KeyPair(): Promise<{
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const fullPub = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  const fullPriv = (await crypto.subtle.exportKey('jwk', keyPair.privateKey)) as JsonWebKey;
  const publicJwk: JsonWebKey = {
    kty: fullPub.kty,
    crv: fullPub.crv,
    x: fullPub.x,
    y: fullPub.y,
  };
  return { publicJwk, privateJwk: fullPriv };
}

export async function getOrCreateAtprotoClientKey(db: any): Promise<AtprotoClientKeyRow> {
  await ensureAtprotoD1Tables(db);
  const existing: any = await db
    .prepare(`SELECT * FROM atproto_client_keys WHERE active = 1 ORDER BY created_at DESC LIMIT 1`)
    .first()
    .catch(() => null);

  if (existing?.kid && existing?.public_jwk && existing?.private_jwk) {
    return {
      kid: String(existing.kid),
      publicJwk: JSON.parse(existing.public_jwk),
      privateJwk: JSON.parse(existing.private_jwk),
    };
  }

  const kid = `briivu-atproto-${Date.now()}`;
  const { publicJwk, privateJwk } = await generateEs256KeyPair();
  const jwksPub = {
    ...publicJwk,
    kid,
    use: 'sig',
    alg: 'ES256',
  };
  await db
    .prepare(
      `INSERT OR IGNORE INTO atproto_client_keys (kid, public_jwk, private_jwk, active, created_at)
       VALUES (?, ?, ?, 1, ?)`
    )
    .bind(kid, JSON.stringify(jwksPub), JSON.stringify(privateJwk), new Date().toISOString())
    .run();

  const finalRow: any = await db
    .prepare(`SELECT * FROM atproto_client_keys WHERE active = 1 ORDER BY created_at DESC LIMIT 1`)
    .first();
  return {
    kid: String(finalRow?.kid || kid),
    publicJwk: finalRow?.public_jwk ? JSON.parse(finalRow.public_jwk) : jwksPub,
    privateJwk: finalRow?.private_jwk ? JSON.parse(finalRow.private_jwk) : privateJwk,
  };
}

export async function handleAtprotoPublicMetadataRoutes(
  url: URL,
  db: any,
  appUrl?: string
): Promise<Response | null> {
  if (url.pathname === ATPROTO_CLIENT_METADATA_PATH || url.pathname === `${ATPROTO_CLIENT_METADATA_PATH}/`) {
    const metadata = getAtprotoClientMetadata(appUrl);
    return new Response(JSON.stringify(metadata, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  if (url.pathname === ATPROTO_JWKS_PATH || url.pathname === `${ATPROTO_JWKS_PATH}/`) {
    if (!db) {
      return new Response(JSON.stringify({ keys: [] }), {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    const keyRow = await getOrCreateAtprotoClientKey(db);
    // Explicitly return ONLY public JWK fields (never expose private key material `d`)
    const safePublicJwk = {
      kty: keyRow.publicJwk.kty,
      crv: keyRow.publicJwk.crv,
      x: keyRow.publicJwk.x,
      y: keyRow.publicJwk.y,
      kid: keyRow.kid,
      use: 'sig',
      alg: 'ES256',
    };
    return new Response(JSON.stringify({ keys: [safePublicJwk] }, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  return null;
}

async function signEs256Jwt(
  header: Record<string, any>,
  payload: Record<string, any>,
  privateJwk: JsonWebKey
): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const headerB64 = base64UrlEncodeStr(JSON.stringify(header));
  const payloadB64 = base64UrlEncodeStr(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    textEncoder.encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sigBuf))}`;
}

function randomToken(bytesLen = 24): string {
  const arr = new Uint8Array(bytesLen);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

async function generatePkcePair(): Promise<{ codeVerifier: string; codeChallenge: string }> {
  const codeVerifier = randomToken(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  return { codeVerifier, codeChallenge };
}

async function buildClientAssertion(
  db: any,
  clientId: string,
  authServerIssuer: string
): Promise<string> {
  const keyRow = await getOrCreateAtprotoClientKey(db);
  const nowSec = Math.floor(Date.now() / 1000);
  return signEs256Jwt(
    { alg: 'ES256', typ: 'JWT', kid: keyRow.kid },
    {
      iss: clientId,
      sub: clientId,
      aud: authServerIssuer,
      jti: randomToken(16),
      iat: nowSec,
      exp: nowSec + 60,
    },
    keyRow.privateJwk
  );
}

async function buildDpopProof(params: {
  method: string;
  url: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  nonce?: string;
  accessToken?: string;
}): Promise<string> {
  const parsed = new URL(params.url);
  const htu = `${parsed.origin}${parsed.pathname}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const barePublicJwk = {
    kty: params.publicJwk.kty,
    crv: params.publicJwk.crv,
    x: params.publicJwk.x,
    y: params.publicJwk.y,
  };
  const payload: Record<string, any> = {
    jti: randomToken(16),
    htm: params.method.toUpperCase(),
    htu,
    iat: nowSec,
  };
  if (params.nonce) payload.nonce = params.nonce;
  if (params.accessToken) payload.ath = await sha256Base64Url(params.accessToken);
  return signEs256Jwt({ typ: 'dpop+jwt', alg: 'ES256', jwk: barePublicJwk }, payload, params.privateJwk);
}

async function dpopFetch(params: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  nonce?: string;
  accessToken?: string;
}): Promise<{ response: Response; nextNonce?: string; parsedJson?: any }> {
  const method = (params.method || 'GET').toUpperCase();
  let currentNonce = params.nonce;

  for (let attempt = 0; attempt < 2; attempt++) {
    const proof = await buildDpopProof({
      method,
      url: params.url,
      publicJwk: params.publicJwk,
      privateJwk: params.privateJwk,
      nonce: currentNonce,
      accessToken: params.accessToken,
    });
    const reqHeaders: Record<string, string> = {
      ...(params.headers || {}),
      DPoP: proof,
    };
    if (params.accessToken && !reqHeaders.Authorization) {
      reqHeaders.Authorization = `DPoP ${params.accessToken}`;
    }

    const res = await fetch(params.url, {
      method,
      headers: reqHeaders,
      body: params.body,
    });
    const freshNonce = res.headers.get('DPoP-Nonce') || res.headers.get('dpop-nonce') || undefined;
    if (freshNonce) currentNonce = freshNonce;

    if ((res.status === 400 || res.status === 401) && attempt === 0) {
      const cloned = res.clone();
      const errJson: any = await cloned.json().catch(() => null);
      if (errJson?.error === 'use_dpop_nonce' && freshNonce) {
        continue;
      }
      return { response: res, nextNonce: currentNonce, parsedJson: errJson ?? undefined };
    }
    return { response: res, nextNonce: currentNonce };
  }

  // Unreachable fallback
  throw new Error('DPoP request failed after nonce retry.');
}

export async function resolveHandleToDid(rawHandle: string): Promise<string> {
  const handle = rawHandle.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(handle)) {
    throw new Error('Enter a valid AT Protocol handle (e.g. alice.bsky.social or you.yourdomain.com).');
  }

  // 1. Try DNS-over-HTTPS TXT record (_atproto.<handle>)
  try {
    const dnsRes = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_atproto.${handle}`)}&type=TXT`,
      { headers: { Accept: 'application/dns-json' } }
    );
    if (dnsRes.ok) {
      const dnsJson: any = await dnsRes.json().catch(() => null);
      const answers = Array.isArray(dnsJson?.Answer) ? dnsJson.Answer : [];
      for (const ans of answers) {
        const cleaned = String(ans?.data || '').replace(/^"|"$/g, '').trim();
        if (cleaned.startsWith('did=')) {
          const candidate = cleaned.slice(4).trim();
          if (/^did:(plc|web):[a-zA-Z0-9._:%-]+$/.test(candidate)) {
            return candidate;
          }
        }
      }
    }
  } catch {
    // Fallback to HTTPS well-known
  }

  // 2. Fallback to HTTPS /.well-known/atproto-did
  try {
    const urlCheck = validateSafeAtprotoHttpsUrl(`https://${handle}/.well-known/atproto-did`);
    if (urlCheck.valid && urlCheck.normalized) {
      const wellKnownRes = await fetch(urlCheck.normalized, { redirect: 'error' });
      if (wellKnownRes.ok) {
        const text = (await wellKnownRes.text()).trim();
        if (/^did:(plc|web):[a-zA-Z0-9._:%-]+$/.test(text)) {
          return text;
        }
      }
    }
  } catch {
    // Fallback to Bluesky public resolver
  }

  // 3. Fallback to Bluesky public XRPC resolveHandle endpoint
  try {
    const bskyRes = await fetch(
      `https://bsky.social/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`
    );
    if (bskyRes.ok) {
      const bskyJson: any = await bskyRes.json().catch(() => null);
      const candidate = String(bskyJson?.did || '').trim();
      if (/^did:(plc|web):[a-zA-Z0-9._:%-]+$/.test(candidate)) {
        return candidate;
      }
    }
  } catch {
    // Ignore and surface clear error below
  }

  throw new Error(`Could not resolve AT Protocol handle "${handle}". Double-check the spelling.`);
}

export async function resolveDidDocument(did: string): Promise<any> {
  const cleanDid = did.trim();
  if (cleanDid.startsWith('did:plc:')) {
    const res = await fetch(`https://plc.directory/${encodeURIComponent(cleanDid)}`);
    if (!res.ok) throw new Error(`Could not resolve DID document from PLC directory (${res.status}).`);
    return res.json();
  }
  if (cleanDid.startsWith('did:web:')) {
    const rest = cleanDid.slice('did:web:'.length);
    const parts = rest.split(':').map((p) => decodeURIComponent(p));
    const host = parts.shift() || '';
    const path = parts.length > 0 ? `/${parts.map(encodeURIComponent).join('/')}/did.json` : '/.well-known/did.json';
    const check = validateSafeAtprotoHttpsUrl(`https://${host}${path}`);
    if (!check.valid || !check.normalized) {
      throw new Error('Invalid or unsafe did:web host.');
    }
    const res = await fetch(check.normalized, { redirect: 'error' });
    if (!res.ok) throw new Error(`Could not resolve did:web document (${res.status}).`);
    return res.json();
  }
  throw new Error(`Unsupported DID method: ${cleanDid}`);
}

function extractPdsFromDidDoc(doc: any): string | null {
  const services = Array.isArray(doc?.service) ? doc.service : [];
  const pdsService = services.find(
    (s: any) =>
      s?.id === '#atproto_pds' ||
      String(s?.id || '').endsWith('#atproto_pds') ||
      s?.type === 'AtprotoPersonalDataServer'
  );
  const endpoint = String(pdsService?.serviceEndpoint || '').trim().replace(/\/+$/, '');
  if (!endpoint) return null;
  const check = validateSafeAtprotoHttpsUrl(endpoint);
  return check.valid ? check.origin || null : null;
}

function extractHandleFromDidDoc(doc: any): string | undefined {
  const aliases = Array.isArray(doc?.alsoKnownAs) ? doc.alsoKnownAs : [];
  const match = aliases.find((a: any) => typeof a === 'string' && a.startsWith('at://'));
  return match ? match.slice('at://'.length) : undefined;
}

export async function discoverAtprotoAuthServer(rawIdentifier: string): Promise<AtprotoAuthDiscovery> {
  const identifier = String(rawIdentifier || '').trim();
  if (!identifier) {
    throw new Error('Enter your Bluesky / AT Protocol handle (e.g. alice.bsky.social), DID, or PDS URL.');
  }

  let expectedDid: string | undefined;
  let handle: string | undefined;
  let pdsUrl = '';

  if (/^https:\/\//i.test(identifier)) {
    const check = validateSafeAtprotoHttpsUrl(identifier);
    if (!check.valid || !check.origin) {
      throw new Error(check.error || 'Enter a valid https:// AT Protocol PDS URL.');
    }
    pdsUrl = check.origin;
  } else if (identifier.startsWith('did:')) {
    expectedDid = identifier;
    const doc = await resolveDidDocument(identifier);
    const extracted = extractPdsFromDidDoc(doc);
    if (!extracted) throw new Error('DID document does not list an AT Protocol PDS endpoint.');
    pdsUrl = extracted;
    handle = extractHandleFromDidDoc(doc);
  } else {
    handle = identifier.replace(/^@/, '').toLowerCase();
    expectedDid = await resolveHandleToDid(handle);
    const doc = await resolveDidDocument(expectedDid);
    // Strict bidirectional verification per AT Protocol spec
    const aliases: string[] = Array.isArray(doc?.alsoKnownAs)
      ? doc.alsoKnownAs.map((a: any) => String(a).toLowerCase())
      : [];
    if (!aliases.includes(`at://${handle}`)) {
      throw new Error(`Handle verification failed: "${expectedDid}" does not claim "${handle}".`);
    }
    const extracted = extractPdsFromDidDoc(doc);
    if (!extracted) throw new Error('Your AT Protocol DID document does not list a PDS server.');
    pdsUrl = extracted;
  }

  // Fetch protected resource metadata from the user's PDS
  const prRes = await fetch(`${pdsUrl}/.well-known/oauth-protected-resource`);
  if (!prRes.ok) {
    throw new Error(`Server at ${pdsUrl} does not expose AT Protocol OAuth protected resource metadata.`);
  }
  const prJson: any = await prRes.json().catch(() => ({}));
  const authServerRaw = Array.isArray(prJson?.authorization_servers)
    ? String(prJson.authorization_servers[0] || '').trim()
    : '';
  const asCheck = validateSafeAtprotoHttpsUrl(authServerRaw);
  if (!asCheck.valid || !asCheck.origin) {
    throw new Error('Could not discover a valid HTTPS Authorization Server for this account.');
  }

  // Fetch Authorization Server metadata
  const asRes = await fetch(`${asCheck.origin}/.well-known/oauth-authorization-server`);
  if (!asRes.ok) {
    throw new Error(`Authorization server ${asCheck.origin} metadata unavailable.`);
  }
  const asMeta: any = await asRes.json().catch(() => ({}));
  const issuer = String(asMeta?.issuer || '').replace(/\/+$/, '');
  if (issuer !== asCheck.origin) {
    throw new Error('Authorization server issuer mismatch.');
  }
  if (
    !asMeta?.pushed_authorization_request_endpoint ||
    !asMeta?.authorization_endpoint ||
    !asMeta?.token_endpoint
  ) {
    throw new Error('Authorization server is missing required AT Protocol OAuth endpoints (PAR/auth/token).');
  }
  const ccMethods = Array.isArray(asMeta.code_challenge_methods_supported)
    ? asMeta.code_challenge_methods_supported
    : [];
  if (!ccMethods.includes('S256')) {
    throw new Error('Authorization server does not support required PKCE S256.');
  }

  return {
    inputIdentifier: identifier,
    expectedDid,
    handle,
    pdsUrl,
    authServerIssuer: issuer,
    authorizationEndpoint: String(asMeta.authorization_endpoint),
    parEndpoint: String(asMeta.pushed_authorization_request_endpoint),
    tokenEndpoint: String(asMeta.token_endpoint),
    revocationEndpoint: asMeta.revocation_endpoint ? String(asMeta.revocation_endpoint) : undefined,
  };
}

export async function startAtprotoOAuth(params: {
  db: any;
  appUrl?: string;
  userEmail: string;
  identifier: string;
  openerOrigin?: string;
  state: string;
  nonceHash: string;
}): Promise<{ ok: boolean; authUrl?: string; redirectUri?: string; error?: string }> {
  await ensureAtprotoD1Tables(params.db);
  const origin = getAtprotoClientOrigin(params.appUrl);
  const clientId = `${origin}${ATPROTO_CLIENT_METADATA_PATH}`;
  const redirectUri = `${origin}/callback`;

  const discovery = await discoverAtprotoAuthServer(params.identifier);
  const { codeVerifier, codeChallenge } = await generatePkcePair();
  const { publicJwk, privateJwk } = await generateEs256KeyPair();
  const clientAssertion = await buildClientAssertion(params.db, clientId, discovery.authServerIssuer);

  const parBody = new URLSearchParams({
    client_id: clientId,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: clientAssertion,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: ATPROTO_SCOPE,
    state: params.state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  if (discovery.handle) {
    parBody.set('login_hint', discovery.handle);
  }

  const { response: parRes } = await dpopFetch({
    url: discovery.parEndpoint,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: parBody.toString(),
    publicJwk,
    privateJwk,
  });

  const parJson: any = await parRes.json().catch(() => ({}));
  if (!parRes.ok || !parJson?.request_uri) {
    return {
      ok: false,
      error: parJson?.error_description || parJson?.error || `AT Protocol PAR request failed (HTTP ${parRes.status}).`,
    };
  }

  const nowMs = Date.now();
  await params.db
    .prepare(
      `INSERT INTO oauth_pending_states
        (state, nonce_hash, user_email, provider, redirect_uri, opener_origin, code_verifier, dpop_private_jwk, dpop_public_jwk, auth_server_issuer, token_endpoint, revocation_endpoint, expected_did, pds_url, login_hint, created_at, expires_at)
       VALUES (?, ?, ?, 'bluesky', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      params.state,
      params.nonceHash,
      params.userEmail,
      redirectUri,
      params.openerOrigin || null,
      codeVerifier,
      JSON.stringify(privateJwk),
      JSON.stringify(publicJwk),
      discovery.authServerIssuer,
      discovery.tokenEndpoint,
      discovery.revocationEndpoint || null,
      discovery.expectedDid || null,
      discovery.pdsUrl,
      discovery.handle || null,
      nowMs,
      nowMs + 10 * 60 * 1000
    )
    .run();

  const authUrlObj = new URL(discovery.authorizationEndpoint);
  authUrlObj.searchParams.set('client_id', clientId);
  authUrlObj.searchParams.set('request_uri', String(parJson.request_uri));

  return { ok: true, authUrl: authUrlObj.toString(), redirectUri };
}

export async function completeAtprotoOAuthCallback(params: {
  db: any;
  appUrl?: string;
  stateRow: any;
  code: string;
  iss?: string;
}): Promise<{
  ok: boolean;
  displayName?: string;
  handle?: string;
  did?: string;
  pdsUrl?: string;
  analytics?: SocialAccountAnalytics;
  error?: string;
}> {
  const { db, appUrl, stateRow, code, iss } = params;
  const origin = getAtprotoClientOrigin(appUrl);
  const clientId = `${origin}${ATPROTO_CLIENT_METADATA_PATH}`;
  const authServerIssuer = String(stateRow.auth_server_issuer || '').trim();
  const tokenEndpoint = String(stateRow.token_endpoint || '').trim();
  const codeVerifier = String(stateRow.code_verifier || '').trim();
  const redirectUri = String(stateRow.redirect_uri || `${origin}/callback`).trim();
  const privateJwk = safeJsonParse<JsonWebKey | null>(stateRow.dpop_private_jwk, null);
  const publicJwk = safeJsonParse<JsonWebKey | null>(stateRow.dpop_public_jwk, null);

  if (!authServerIssuer || !tokenEndpoint || !codeVerifier || !privateJwk || !publicJwk) {
    return { ok: false, error: 'Missing AT Protocol OAuth session parameters. Please restart sign-in.' };
  }

  // RFC 9207 mix-up protection
  if (iss && String(iss).replace(/\/+$/, '') !== authServerIssuer.replace(/\/+$/, '')) {
    return { ok: false, error: 'Authorization server issuer mismatch.' };
  }

  const clientAssertion = await buildClientAssertion(db, clientId, authServerIssuer);
  const tokenForm = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
    client_id: clientId,
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: clientAssertion,
  });

  const { response: tokenRes, nextNonce } = await dpopFetch({
    url: tokenEndpoint,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenForm.toString(),
    publicJwk,
    privateJwk,
  });

  const tokenJson: any = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token || !tokenJson?.sub) {
    return {
      ok: false,
      error: tokenJson?.error_description || tokenJson?.error || `AT Protocol token exchange failed (HTTP ${tokenRes.status}).`,
    };
  }

  const did = String(tokenJson.sub);
  if (stateRow.expected_did && did !== String(stateRow.expected_did)) {
    return { ok: false, error: 'Authenticated account DID does not match the handle you entered.' };
  }

  // Always resolve the user's true shard PDS from their DID document (supports multi-PDS networks)
  let pdsUrl = String(stateRow.pds_url || '').trim();
  let resolvedHandle = stateRow.login_hint ? String(stateRow.login_hint) : '';
  try {
    const doc = await resolveDidDocument(did);
    const extractedPds = extractPdsFromDidDoc(doc);
    if (extractedPds) pdsUrl = extractedPds;
    const docHandle = extractHandleFromDidDoc(doc);
    if (docHandle) resolvedHandle = docHandle;
  } catch {
    // Keep discovered PDS URL
  }

  const secretBundle: AtprotoSecretBundle = {
    accessToken: String(tokenJson.access_token),
    refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined,
    expiresAt: tokenJson.expires_in ? Date.now() + Number(tokenJson.expires_in) * 1000 : Date.now() + 3600 * 1000,
    dpopPrivateJwk: privateJwk,
    dpopPublicJwk: publicJwk,
    dpopNonce: nextNonce,
    authServerIssuer,
    tokenEndpoint,
    revocationEndpoint: stateRow.revocation_endpoint ? String(stateRow.revocation_endpoint) : undefined,
    did,
    pdsUrl,
  };

  const nowIso = new Date().toISOString();
  let displayName = resolvedHandle ? `@${resolvedHandle}` : did;
  let analytics: SocialAccountAnalytics = {
    followers: 0,
    reach: 0,
    impressions: 0,
    engagements: 0,
    clicks: 0,
    postsPublished: 0,
  };

  try {
    const profRes = await fetchProfileInternal(secretBundle);
    if (profRes) {
      displayName = profRes.displayName || displayName;
      resolvedHandle = profRes.handle || resolvedHandle;
      analytics = profRes.analytics;
      if (profRes.nextPdsNonce) secretBundle.pdsNonce = profRes.nextPdsNonce;
    }
  } catch {
    // Non-fatal
  }

  await db
    .prepare(
      `INSERT INTO integrations_connections
        (id, user_email, provider, category, status, display_name, account_handle, account_id, config_json, secret_json, analytics_json, last_synced_at, updated_at)
       VALUES (?, ?, 'bluesky', 'social', 'connected', ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_email, provider) DO UPDATE SET
         status = 'connected',
         display_name = excluded.display_name,
         account_handle = excluded.account_handle,
         account_id = excluded.account_id,
         config_json = excluded.config_json,
         secret_json = excluded.secret_json,
         analytics_json = COALESCE(excluded.analytics_json, analytics_json),
         last_synced_at = excluded.last_synced_at,
         updated_at = excluded.updated_at`
    )
    .bind(
      `int_${stateRow.user_email}_bluesky`,
      stateRow.user_email,
      displayName,
      resolvedHandle ? `@${resolvedHandle.replace(/^@/, '')}` : did,
      did,
      JSON.stringify({ authMethod: 'oauth', instanceUrl: pdsUrl }),
      JSON.stringify(secretBundle),
      JSON.stringify(analytics),
      nowIso,
      nowIso
    )
    .run();

  return {
    ok: true,
    displayName,
    handle: resolvedHandle ? `@${resolvedHandle.replace(/^@/, '')}` : did,
    did,
    pdsUrl,
    analytics,
  };
}

export async function refreshAtprotoTokens(
  db: any,
  row: any,
  appUrl?: string,
  force = false
): Promise<AtprotoSecretBundle | null> {
  const sec = safeJsonParse<AtprotoSecretBundle | null>(row?.secret_json, null);
  if (!sec || !sec.dpopPrivateJwk || !sec.dpopPublicJwk || !sec.tokenEndpoint || !sec.authServerIssuer) {
    return null;
  }
  const expiresAt = Number(sec.expiresAt || 0);
  if (!force && expiresAt > 0 && expiresAt - Date.now() > 2 * 60 * 1000) {
    return sec;
  }
  if (!sec.refreshToken) return sec;

  try {
    const origin = getAtprotoClientOrigin(appUrl);
    const clientId = `${origin}${ATPROTO_CLIENT_METADATA_PATH}`;
    const clientAssertion = await buildClientAssertion(db, clientId, sec.authServerIssuer);
    const form = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: sec.refreshToken,
      client_id: clientId,
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
      client_assertion: clientAssertion,
    });
    const { response, nextNonce } = await dpopFetch({
      url: sec.tokenEndpoint,
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      publicJwk: sec.dpopPublicJwk,
      privateJwk: sec.dpopPrivateJwk,
      nonce: sec.dpopNonce,
    });
    const json: any = await response.json().catch(() => ({}));
    if (response.ok && json?.access_token) {
      const updated: AtprotoSecretBundle = {
        ...sec,
        accessToken: String(json.access_token),
        refreshToken: json.refresh_token ? String(json.refresh_token) : sec.refreshToken,
        expiresAt: json.expires_in ? Date.now() + Number(json.expires_in) * 1000 : Date.now() + 3600 * 1000,
        dpopNonce: nextNonce || sec.dpopNonce,
      };
      await db
        .prepare(`UPDATE integrations_connections SET secret_json = ?, updated_at = ? WHERE id = ?`)
        .bind(JSON.stringify(updated), new Date().toISOString(), row.id)
        .run()
        .catch(() => {});
      return updated;
    }
  } catch (err) {
    console.warn('AT Protocol token refresh failed:', err);
  }
  return sec;
}

export async function revokeAtprotoSession(db: any, row: any, appUrl?: string): Promise<void> {
  const sec = safeJsonParse<AtprotoSecretBundle | null>(row?.secret_json, null);
  if (!sec || !sec.revocationEndpoint || !sec.dpopPrivateJwk || !sec.dpopPublicJwk || !sec.authServerIssuer) {
    return;
  }
  const origin = getAtprotoClientOrigin(appUrl);
  const clientId = `${origin}${ATPROTO_CLIENT_METADATA_PATH}`;
  let nonce = sec.dpopNonce;

  const revokeOne = async (token: string, hint: 'refresh_token' | 'access_token') => {
    try {
      const clientAssertion = await buildClientAssertion(db, clientId, sec.authServerIssuer);
      const form = new URLSearchParams({
        token,
        token_type_hint: hint,
        client_id: clientId,
        client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
        client_assertion: clientAssertion,
      });
      const res = await dpopFetch({
        url: sec.revocationEndpoint!,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        publicJwk: sec.dpopPublicJwk,
        privateJwk: sec.dpopPrivateJwk,
        nonce,
      });
      if (res.nextNonce) nonce = res.nextNonce;
    } catch {
      // Best effort revocation on disconnect
    }
  };

  if (sec.refreshToken) await revokeOne(sec.refreshToken, 'refresh_token');
  if (sec.accessToken) await revokeOne(sec.accessToken, 'access_token');
}

async function atprotoPdsFetch(params: {
  db: any;
  row: any;
  appUrl?: string;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
}): Promise<{ response: Response; sec: AtprotoSecretBundle }> {
  let sec = await refreshAtprotoTokens(params.db, params.row, params.appUrl);
  if (!sec || !sec.pdsUrl || !sec.accessToken) {
    throw new Error('Bluesky OAuth session expired or invalid. Please reconnect your Bluesky account.');
  }
  const pdsCheck = validateSafeAtprotoHttpsUrl(sec.pdsUrl);
  if (!pdsCheck.valid || !pdsCheck.origin) {
    throw new Error('Invalid AT Protocol PDS endpoint.');
  }
  const fullUrl = `${pdsCheck.origin}${params.path}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { response, nextNonce } = await dpopFetch({
      url: fullUrl,
      method: params.method || 'GET',
      headers: params.headers,
      body: params.body,
      publicJwk: sec.dpopPublicJwk,
      privateJwk: sec.dpopPrivateJwk,
      nonce: sec.pdsNonce,
      accessToken: sec.accessToken,
    });
    if (nextNonce && nextNonce !== sec.pdsNonce) {
      sec = { ...sec, pdsNonce: nextNonce };
      await params.db
        .prepare(`UPDATE integrations_connections SET secret_json = ? WHERE id = ?`)
        .bind(JSON.stringify(sec), params.row.id)
        .run()
        .catch(() => {});
    }
    if (response.status === 401 && attempt === 0 && sec.refreshToken) {
      const refreshed = await refreshAtprotoTokens(params.db, { ...params.row, secret_json: JSON.stringify(sec) }, params.appUrl, true);
      if (refreshed && refreshed.accessToken !== sec.accessToken) {
        sec = refreshed;
        continue;
      }
    }
    return { response, sec };
  }

  throw new Error('Bluesky request failed after token refresh.');
}

async function fetchProfileInternal(
  sec: AtprotoSecretBundle
): Promise<{
  displayName: string;
  handle: string;
  analytics: SocialAccountAnalytics;
  nextPdsNonce?: string;
} | null> {
  const actor = sec.did;
  if (!actor) return null;

  let data: any = null;
  let nextPdsNonce = sec.pdsNonce;

  if (sec.pdsUrl && sec.dpopPrivateJwk && sec.dpopPublicJwk) {
    try {
      const { response, nextNonce } = await dpopFetch({
        url: `${sec.pdsUrl}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`,
        method: 'GET',
        publicJwk: sec.dpopPublicJwk,
        privateJwk: sec.dpopPrivateJwk,
        nonce: sec.pdsNonce,
        accessToken: sec.accessToken,
      });
      if (nextNonce) nextPdsNonce = nextNonce;
      if (response.ok) data = await response.json().catch(() => null);
    } catch {
      // Fallback to public AppView
    }
  }

  if (!data?.did) {
    const pubRes = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`
    );
    if (pubRes.ok) data = await pubRes.json().catch(() => null);
  }

  if (!data?.did) return null;
  return {
    displayName: data.displayName || data.handle || 'Bluesky Account',
    handle: data.handle ? String(data.handle) : '',
    nextPdsNonce,
    analytics: {
      followers: Number(data.followersCount || 0) || 0,
      reach: 0,
      impressions: 0,
      engagements: 0,
      clicks: 0,
      postsPublished: Number(data.postsCount || 0) || 0,
    },
  };
}

function buildLinkFacets(text: string): Array<Record<string, any>> {
  const facets: Array<Record<string, any>> = [];
  const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(text)) !== null) {
    const rawUrl = match[0].replace(/[.,;:!?)]+$/, '');
    const byteStart = textEncoder.encode(text.slice(0, match.index)).length;
    const byteEnd = byteStart + textEncoder.encode(rawUrl).length;
    facets.push({
      index: { byteStart, byteEnd },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: rawUrl }],
    });
  }
  return facets;
}

async function resolveMediaBytes(params: {
  mediaUrl?: string;
  mediaDataUrl?: string;
  mediaMimeType?: string;
  mediaBytes?: Uint8Array;
}): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (params.mediaBytes && params.mediaBytes.byteLength > 0) {
    const mimeType = String(params.mediaMimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
      throw new Error('Only image or video files are supported for Bluesky media posts.');
    }
    if (params.mediaBytes.byteLength > MAX_MEDIA_BYTES) {
      throw new Error('Media file exceeds the 40MB upload limit.');
    }
    return { bytes: params.mediaBytes, mimeType };
  }

  if (params.mediaDataUrl && params.mediaDataUrl.startsWith('data:')) {
    const m = /^data:([^;,]+);base64,(.+)$/s.exec(params.mediaDataUrl);
    if (!m) throw new Error('Invalid uploaded media data format.');
    const mimeType = m[1].toLowerCase();
    if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
      throw new Error('Only image or video files are supported for Bluesky media posts.');
    }
    const binStr = atob(m[2]);
    if (binStr.length > MAX_MEDIA_BYTES) {
      throw new Error('Media file exceeds the 40MB upload limit.');
    }
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    return { bytes, mimeType };
  }

  if (params.mediaUrl) {
    const check = validateSafeAtprotoHttpsUrl(params.mediaUrl);
    if (!check.valid || !check.normalized) {
      throw new Error(check.error || 'Media URL must be a valid public https:// link.');
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    let res: Response;
    try {
      res = await fetch(check.normalized, { signal: ac.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`Could not download media URL (HTTP ${res.status}).`);
    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > MAX_MEDIA_BYTES) {
      throw new Error('Media file exceeds the 40MB upload limit.');
    }
    const mimeType = (
      params.mediaMimeType ||
      res.headers.get('content-type') ||
      ''
    )
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
      throw new Error('Media URL must point directly to an image or video file.');
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_MEDIA_BYTES) {
      throw new Error('Media file exceeds the 40MB upload limit.');
    }
    return { bytes: new Uint8Array(buf), mimeType };
  }

  return null;
}

export async function publishAtprotoPost(params: {
  db: any;
  row: any;
  appUrl?: string;
  content: string;
  mediaUrl?: string;
  mediaDataUrl?: string;
  mediaMimeType?: string;
  mediaAlt?: string;
  mediaBytes?: Uint8Array;
}): Promise<{ ok: boolean; externalPostId?: string; error?: string; at: string }> {
  const at = new Date().toISOString();
  const fullText = params.content.trim().slice(0, 300);
  if (!fullText) return { ok: false, error: 'Post text cannot be empty.', at };

  try {
    const sec = await refreshAtprotoTokens(params.db, params.row, params.appUrl);
    if (!sec || !sec.did) {
      return { ok: false, error: 'Bluesky account is not connected via OAuth.', at };
    }

    let embed: Record<string, any> | undefined;
    const media = await resolveMediaBytes({
      mediaUrl: params.mediaUrl,
      mediaDataUrl: params.mediaDataUrl,
      mediaMimeType: params.mediaMimeType,
      mediaBytes: params.mediaBytes,
    });

    if (media) {
      if (media.mimeType.startsWith('image/')) {
        const { response: uploadRes } = await atprotoPdsFetch({
          db: params.db,
          row: params.row,
          appUrl: params.appUrl,
          path: '/xrpc/com.atproto.repo.uploadBlob',
          method: 'POST',
          headers: { 'Content-Type': media.mimeType },
          body: media.bytes as unknown as BodyInit,
        });
        const uploadJson: any = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok || !uploadJson?.blob) {
          return {
            ok: false,
            error: uploadJson?.message || `Bluesky image upload failed (HTTP ${uploadRes.status}).`,
            at,
          };
        }
        embed = {
          $type: 'app.bsky.embed.images',
          images: [
            {
              alt: (params.mediaAlt || fullText.slice(0, 120)).trim(),
              image: uploadJson.blob,
            },
          ],
        };
      } else if (media.mimeType.startsWith('video/')) {
        const exp = Math.floor(Date.now() / 1000) + 1800;
        const { response: svcRes } = await atprotoPdsFetch({
          db: params.db,
          row: params.row,
          appUrl: params.appUrl,
          path: `/xrpc/com.atproto.server.getServiceAuth?aud=${encodeURIComponent('did:web:video.bsky.app')}&lxm=${encodeURIComponent('com.atproto.repo.uploadBlob')}&exp=${exp}`,
          method: 'GET',
        });
        const svcJson: any = await svcRes.json().catch(() => ({}));
        if (!svcRes.ok || !svcJson?.token) {
          return {
            ok: false,
            error:
              svcJson?.message ||
              'This AT Protocol server does not currently support video upload service authorization.',
            at,
          };
        }
        const vidUploadRes = await fetch(
          `https://video.bsky.app/xrpc/app.bsky.video.uploadVideo?did=${encodeURIComponent(sec.did)}&name=briivu_video.mp4`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${svcJson.token}`,
              'Content-Type': media.mimeType,
            },
            body: media.bytes as unknown as BodyInit,
          }
        );
        let jobStatus: any = await vidUploadRes.json().catch(() => ({}));
        let videoBlob = jobStatus?.blob;
        const jobId = jobStatus?.jobId;
        if (!vidUploadRes.ok && !jobId && !videoBlob) {
          return {
            ok: false,
            error: jobStatus?.message || `Bluesky video upload failed (HTTP ${vidUploadRes.status}).`,
            at,
          };
        }

        // Poll processing job briefly (up to ~7 seconds inside Worker)
        for (let i = 0; i < 6 && !videoBlob && jobId; i++) {
          await new Promise((r) => setTimeout(r, 1200));
          const pollRes = await fetch(
            `https://video.bsky.app/xrpc/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(jobId)}`,
            { headers: { Authorization: `Bearer ${svcJson.token}` } }
          );
          const pollJson: any = await pollRes.json().catch(() => ({}));
          jobStatus = pollJson?.jobStatus || pollJson;
          if (jobStatus?.blob) {
            videoBlob = jobStatus.blob;
            break;
          }
          if (jobStatus?.state === 'JOB_STATE_FAILED') {
            return { ok: false, error: jobStatus?.error || 'Bluesky video processing failed.', at };
          }
        }
        if (!videoBlob) {
          return {
            ok: false,
            error: 'Video uploaded and is still processing on Bluesky. Try a shorter clip or retry shortly.',
            at,
          };
        }
        embed = {
          $type: 'app.bsky.embed.video',
          video: videoBlob,
          alt: (params.mediaAlt || fullText.slice(0, 120)).trim(),
        };
      }
    }

    const facets = buildLinkFacets(fullText);
    const record: Record<string, any> = {
      $type: 'app.bsky.feed.post',
      text: fullText,
      createdAt: at,
      ...(facets.length > 0 ? { facets } : {}),
      ...(embed ? { embed } : {}),
    };

    const { response: postRes } = await atprotoPdsFetch({
      db: params.db,
      row: params.row,
      appUrl: params.appUrl,
      path: '/xrpc/com.atproto.repo.createRecord',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: sec.did,
        collection: 'app.bsky.feed.post',
        record,
      }),
    });
    const postJson: any = await postRes.json().catch(() => ({}));
    if (!postRes.ok || !postJson?.uri) {
      return {
        ok: false,
        error: postJson?.message || `Bluesky publish failed (HTTP ${postRes.status}).`,
        at,
      };
    }
    return { ok: true, externalPostId: String(postJson.uri), at };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || 'Bluesky publishing error.'), at };
  }
}

export async function fetchAtprotoAuthorPostsAndMetrics(params: {
  db: any;
  row: any;
  appUrl?: string;
  limit?: number;
}): Promise<{
  ok: boolean;
  posts: BlueskyFeedPost[];
  analytics?: SocialAccountAnalytics;
  displayName?: string;
  handle?: string;
  error?: string;
}> {
  const limit = Math.min(50, Math.max(1, Number(params.limit || 20)));
  const sec = await refreshAtprotoTokens(params.db, params.row, params.appUrl);
  if (!sec || !sec.did) {
    return { ok: false, posts: [], error: 'Bluesky account is not connected via OAuth.' };
  }

  let feedJson: any = null;
  try {
    const { response } = await atprotoPdsFetch({
      db: params.db,
      row: params.row,
      appUrl: params.appUrl,
      path: `/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(sec.did)}&limit=${limit}&filter=posts_no_replies`,
      method: 'GET',
    });
    if (response.ok) {
      feedJson = await response.json().catch(() => null);
    }
  } catch {
    // Fallback to public AppView for read-only feed metrics
  }

  if (!feedJson?.feed) {
    const pubRes = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(sec.did)}&limit=${limit}&filter=posts_no_replies`
    );
    if (pubRes.ok) feedJson = await pubRes.json().catch(() => null);
  }

  const profileRes = await fetchProfileInternal(sec).catch(() => null);
  const rawFeed = Array.isArray(feedJson?.feed) ? feedJson.feed : [];

  let totalLikes = 0;
  let totalReposts = 0;
  let totalReplies = 0;
  let totalQuotes = 0;

  const posts: BlueskyFeedPost[] = rawFeed
    .map((item: any) => {
      const post = item?.post;
      if (!post?.uri) return null;
      const uri = String(post.uri);
      const rkey = uri.split('/').pop() || '';
      const authorHandle = String(post.author?.handle || profileRes?.handle || sec.did);
      const likeCount = Number(post.likeCount || 0) || 0;
      const repostCount = Number(post.repostCount || 0) || 0;
      const replyCount = Number(post.replyCount || 0) || 0;
      const quoteCount = Number(post.quoteCount || 0) || 0;
      totalLikes += likeCount;
      totalReposts += repostCount;
      totalReplies += replyCount;
      totalQuotes += quoteCount;

      const embed = post.embed;
      let mediaType: 'none' | 'image' | 'video' = 'none';
      let thumbnailUrl: string | undefined;
      if (embed?.$type === 'app.bsky.embed.images#view' || Array.isArray(embed?.images)) {
        mediaType = 'image';
        thumbnailUrl = embed?.images?.[0]?.thumb || embed?.images?.[0]?.fullsize;
      } else if (embed?.$type === 'app.bsky.embed.video#view' || embed?.playlist) {
        mediaType = 'video';
        thumbnailUrl = embed?.thumbnail;
      }

      return {
        uri,
        cid: String(post.cid || ''),
        text: String(post.record?.text || ''),
        createdAt: String(post.record?.createdAt || post.indexedAt || ''),
        url: `https://bsky.app/profile/${encodeURIComponent(authorHandle)}/post/${encodeURIComponent(rkey)}`,
        likeCount,
        repostCount,
        replyCount,
        quoteCount,
        mediaType,
        thumbnailUrl,
      } satisfies BlueskyFeedPost;
    })
    .filter(Boolean) as BlueskyFeedPost[];

  const totalEngagements = totalLikes + totalReposts + totalReplies + totalQuotes;
  const analytics: SocialAccountAnalytics = {
    followers: profileRes?.analytics.followers || 0,
    reach: 0,
    impressions: 0,
    engagements: totalEngagements,
    clicks: 0,
    postsPublished: profileRes?.analytics.postsPublished || posts.length,
    likes: totalLikes,
    reposts: totalReposts,
    replies: totalReplies,
    quotes: totalQuotes,
  };

  await params.db
    .prepare(
      `UPDATE integrations_connections SET display_name = COALESCE(?, display_name), account_handle = COALESCE(?, account_handle), analytics_json = ?, last_synced_at = ? WHERE id = ?`
    )
    .bind(
      profileRes?.displayName || null,
      profileRes?.handle ? `@${profileRes.handle.replace(/^@/, '')}` : null,
      JSON.stringify(analytics),
      new Date().toISOString(),
      params.row.id
    )
    .run()
    .catch(() => {});

  return {
    ok: true,
    posts,
    analytics,
    displayName: profileRes?.displayName,
    handle: profileRes?.handle ? `@${profileRes.handle.replace(/^@/, '')}` : undefined,
  };
}
