import {
  URA_CUSTOMS_PACKAGE_UNIT_CODES,
  URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES,
  URA_CUSTOMS_UNIT_CODES,
  URA_DELIVERY_TERM_CODES,
} from '../data/uraCustomsUnits';

export type EfrisEnvironment = 'sandbox' | 'production';
export type EfrisIntegrationMode = 'system_to_system' | 'efris_middleware';

export const DEFAULT_EFRIS_SANDBOX_URL = 'https://efristest.ura.go.ug/efrisws/ws/taapp/getInformation';
export const DEFAULT_EFRIS_PRODUCTION_URL = 'https://efrisws.ura.go.ug/ws/taapp/getInformation';
export const DEFAULT_EFRIS_QR_PREFIX = 'https://efris.ura.go.ug/site_mobile/#/invoiceValidation';

export interface EfrisD1StatementLike {
  bind: (...values: unknown[]) => EfrisD1StatementLike;
  run: () => Promise<unknown>;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
}

export interface EfrisD1DatabaseLike {
  prepare: (sql: string) => EfrisD1StatementLike;
}

export interface EfrisConnectionConfig {
  environment: EfrisEnvironment;
  mode: EfrisIntegrationMode;
  endpointUrl: string;
  tin: string;
  deviceNo: string;
  ninBrn?: string;
  taxpayerId?: string;
  legalName?: string;
  businessName?: string;
  branchId?: string;
  branchName?: string;
  branchCode?: string;
  emailAddress?: string;
  mobilePhone?: string;
  linePhone?: string;
  address?: string;
  placeOfBusiness?: string;
  longitude?: string;
  latitude?: string;
  vatRegistered?: boolean;
  operatorName?: string;
  apiKey?: string;
  rsaPrivateKeyPem?: string;
  qrCodeUrlPrefix?: string;
}

export interface EfrisOuterEnvelope<T = unknown> {
  data: {
    content: string;
    signature: string;
    dataDescription: {
      codeType: string;
      encryptCode: string;
      zipCode: string;
    };
  };
  globalInfo: {
    appId: string;
    version: string;
    dataExchangeId: string;
    interfaceCode: string;
    requestCode: string;
    requestTime: string;
    responseCode: string;
    userName: string;
    deviceMAC: string;
    deviceNo: string;
    tin: string;
    brn: string;
    taxpayerID: string;
    longitude: string;
    latitude: string;
    agentType: string;
    extendField: Record<string, unknown>;
  };
  returnStateInfo: {
    returnCode: string;
    returnMessage: string;
  };
  _decodedContent?: T;
}

export interface EfrisCallResult<T = unknown> {
  ok: boolean;
  httpStatus: number;
  interfaceCode: string;
  returnCode: string;
  returnMessage: string;
  dataExchangeId: string;
  requestTime: string;
  data: T | null;
  rawEnvelope: EfrisOuterEnvelope<T> | null;
  keyRefreshed?: boolean;
}

// Encryption matrix per URA EFRIS Interface Design v24.0.1
const REQ_PLAIN_INTERFACES = new Set([
  'T101', 'T102', 'T103', 'T104', 'T115', 'T123', 'T124', 'T125',
  'T135', 'T136', 'T138', 'T162', 'T168', 'T171', 'T173', 'T176',
  'T177', 'T185',
]);

const RES_PLAIN_INTERFACES = new Set([
  'T101', 'T102', 'T104', 'T105', 'T113', 'T114', 'T120', 'T123',
  'T124', 'T125', 'T132', 'T136', 'T163', 'T164', 'T166', 'T172',
  'T175', 'T176', 'T177', 'T178', 'T181', 'T185', 'T189', 'T190',
]);

const SYMMETRIC_KEY_ERROR_CODES = new Set(['02', '03', '04', '401', '402']);

export function isRequestEncrypted(interfaceCode: string): boolean {
  return !REQ_PLAIN_INTERFACES.has(interfaceCode.toUpperCase());
}

export function isResponseEncrypted(interfaceCode: string): boolean {
  return !RES_PLAIN_INTERFACES.has(interfaceCode.toUpperCase());
}

export function resolveDefaultEfrisUrl(environment: EfrisEnvironment): string {
  return environment === 'production'
    ? DEFAULT_EFRIS_PRODUCTION_URL
    : DEFAULT_EFRIS_SANDBOX_URL;
}

/**
 * Formats date/time in East Africa Time (Africa/Kampala, UTC+3)
 * required by URA EFRIS v24.0.1 (`yyyy-MM-dd HH:mm:ss`).
 */
export function formatEfrisEatTimestamp(date = new Date()): string {
  const eatMs = date.getTime() + 3 * 60 * 60 * 1000;
  const d = new Date(eatMs);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function formatEfrisEatDate(date = new Date()): string {
  return formatEfrisEatTimestamp(date).slice(0, 10);
}

export function generateEfrisExchangeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 32);
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * URA EFRIS rule 1316: multiply qty * unitPrice and keep 2 decimals
 * by TRUNCATING (not rounding up).
 */
export function truncate2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 100;
  // Add tiny epsilon away from float drift like 1.15 * 100 = 114.99999999999999
  const scaled = value >= 0
    ? Math.floor(value * factor + 1e-8)
    : Math.ceil(value * factor - 1e-8);
  return scaled / factor;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export async function gunzipToBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is not available in this runtime to unpack URA gzip response.');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([compressed]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

// ============================================================================
// Pure-TypeScript ASN.1 DER / RSA PKCS#1 & PKCS#8 Parser & BigInt Decryption
// ============================================================================

interface DerElement {
  tag: number;
  headerLen: number;
  length: number;
  contentOffset: number;
  totalLen: number;
}

function readDerElement(buf: Uint8Array, offset: number): DerElement {
  if (offset >= buf.length) {
    throw new Error('Unexpected end of ASN.1 DER structure');
  }
  const tag = buf[offset];
  const lenByte = buf[offset + 1];
  if (lenByte === undefined) {
    throw new Error('Truncated ASN.1 DER length');
  }
  let length = 0;
  let headerLen = 2;
  if ((lenByte & 0x80) === 0) {
    length = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || numOctets > 4 || offset + 2 + numOctets > buf.length) {
      throw new Error('Invalid ASN.1 DER length encoding');
    }
    for (let i = 0; i < numOctets; i += 1) {
      length = (length << 8) | buf[offset + 2 + i];
    }
    headerLen = 2 + numOctets;
  }
  const contentOffset = offset + headerLen;
  const totalLen = headerLen + length;
  if (contentOffset + length > buf.length) {
    throw new Error('ASN.1 DER element exceeds buffer bounds');
  }
  return { tag, headerLen, length, contentOffset, totalLen };
}

function readDerChildren(buf: Uint8Array, seqStart: number, seqEnd: number): DerElement[] {
  const items: DerElement[] = [];
  let cursor = seqStart;
  while (cursor < seqEnd) {
    const el = readDerElement(buf, cursor);
    items.push(el);
    cursor += el.totalLen;
  }
  return items;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = '0x';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex === '0x' ? 0n : BigInt(hex);
}

function bigIntToFixedBytes(value: bigint, size: number): Uint8Array {
  let hex = value.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const raw = new Uint8Array(hex.length / 2);
  for (let i = 0; i < raw.length; i += 1) {
    raw[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  if (raw.length === size) return raw;
  if (raw.length > size) return raw.subarray(raw.length - size);
  const padded = new Uint8Array(size);
  padded.set(raw, size - raw.length);
  return padded;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function encodeDerLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  const bytes: number[] = [];
  let v = len;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function wrapDer(tag: number, content: Uint8Array): Uint8Array {
  const lenBytes = encodeDerLength(content.length);
  const out = new Uint8Array(1 + lenBytes.length + content.length);
  out[0] = tag;
  out.set(lenBytes, 1);
  out.set(content, 1 + lenBytes.length);
  return out;
}

function wrapPkcs1IntoPkcs8(pkcs1Der: Uint8Array): Uint8Array {
  // version = 0
  const version = new Uint8Array([0x02, 0x01, 0x00]);
  // rsaEncryption OID 1.2.840.113549.1.1.1 + NULL
  const algId = new Uint8Array([
    0x30, 0x0d,
    0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01,
    0x05, 0x00,
  ]);
  const privateKeyOctet = wrapDer(0x04, pkcs1Der);
  const inner = new Uint8Array(version.length + algId.length + privateKeyOctet.length);
  inner.set(version, 0);
  inner.set(algId, version.length);
  inner.set(privateKeyOctet, version.length + algId.length);
  return wrapDer(0x30, inner);
}

export interface ParsedRsaPrivateKey {
  format: 'pkcs1' | 'pkcs8';
  keyBits: number;
  modulusBytes: number;
  pkcs8Der: Uint8Array;
  n: bigint;
  e: bigint;
  d: bigint;
  p: bigint;
  q: bigint;
  dP: bigint;
  dQ: bigint;
  qInv: bigint;
}

export function parseRsaPrivateKeyPem(pemInput: string): ParsedRsaPrivateKey {
  const trimmed = (pemInput || '').trim();
  if (!trimmed) {
    throw new Error('RSA Private Key PEM is empty.');
  }

  const pkcs1Match = trimmed.match(/-----BEGIN RSA PRIVATE KEY-----([\s\S]*?)-----END RSA PRIVATE KEY-----/);
  const pkcs8Match = trimmed.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/);

  let format: 'pkcs1' | 'pkcs8';
  let pkcs1Der: Uint8Array;
  let pkcs8Der: Uint8Array;

  if (pkcs8Match) {
    format = 'pkcs8';
    pkcs8Der = base64ToBytes(pkcs8Match[1]);
    const outer = readDerElement(pkcs8Der, 0);
    if (outer.tag !== 0x30) {
      throw new Error('Invalid PKCS#8 PrivateKeyInfo ASN.1 header.');
    }
    const children = readDerChildren(pkcs8Der, outer.contentOffset, outer.contentOffset + outer.length);
    if (children.length < 3 || children[2].tag !== 0x04) {
      throw new Error('PKCS#8 key does not contain an RSA PrivateKey octet string.');
    }
    pkcs1Der = pkcs8Der.subarray(children[2].contentOffset, children[2].contentOffset + children[2].length);
  } else if (pkcs1Match) {
    format = 'pkcs1';
    pkcs1Der = base64ToBytes(pkcs1Match[1]);
    pkcs8Der = wrapPkcs1IntoPkcs8(pkcs1Der);
  } else {
    throw new Error('Unsupported key format. Provide a PEM private key starting with -----BEGIN PRIVATE KEY----- or -----BEGIN RSA PRIVATE KEY-----.');
  }

  const rsaSeq = readDerElement(pkcs1Der, 0);
  if (rsaSeq.tag !== 0x30) {
    throw new Error('Invalid RSA private key ASN.1 sequence.');
  }
  const fields = readDerChildren(pkcs1Der, rsaSeq.contentOffset, rsaSeq.contentOffset + rsaSeq.length);
  if (fields.length < 9) {
    throw new Error('RSA private key is missing required CRT components.');
  }
  const readInt = (el: DerElement) => bytesToBigInt(pkcs1Der.subarray(el.contentOffset, el.contentOffset + el.length));
  const n = readInt(fields[1]);
  const e = readInt(fields[2]);
  const d = readInt(fields[3]);
  const p = readInt(fields[4]);
  const q = readInt(fields[5]);
  const dP = readInt(fields[6]);
  const dQ = readInt(fields[7]);
  const qInv = readInt(fields[8]);

  const keyBits = n.toString(2).length;
  const modulusBytes = Math.ceil(keyBits / 8);

  return {
    format,
    keyBits,
    modulusBytes,
    pkcs8Der,
    n,
    e,
    d,
    p,
    q,
    dP,
    dQ,
    qInv,
  };
}

export function validateRsaPrivateKeyPem(pemInput: string): { valid: boolean; keyBits: number; format?: 'pkcs1' | 'pkcs8'; error?: string } {
  try {
    const parsed = parseRsaPrivateKeyPem(pemInput);
    if (parsed.keyBits < 2048) {
      return {
        valid: false,
        keyBits: parsed.keyBits,
        format: parsed.format,
        error: `URA EFRIS requires a 2048-bit RSA key; detected ${parsed.keyBits}-bit key (code 2179).`,
      };
    }
    return { valid: true, keyBits: parsed.keyBits, format: parsed.format };
  } catch (err) {
    return {
      valid: false,
      keyBits: 0,
      error: err instanceof Error ? err.message : 'Invalid RSA PEM private key',
    };
  }
}

/**
 * Signs data.content string using SHA1withRSA (RSASSA-PKCS1-v1_5 + SHA-1)
 * via WebCrypto SubtleCrypto.
 */
export async function rsaSha1SignBase64(contentString: string, parsedKey: ParsedRsaPrivateKey): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    parsedKey.pkcs8Der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    utf8ToBytes(contentString),
  );
  return bytesToBase64(new Uint8Array(sigBuf));
}

/**
 * Decrypts RSAES-PKCS1-v1_5 ciphertext returned by URA T104 (`passowrdDes`)
 * using CRT modular exponentiation in pure TypeScript BigInt.
 */
export function rsaPkcs1v15Decrypt(cipherBytes: Uint8Array, parsedKey: ParsedRsaPrivateKey): Uint8Array {
  const c = bytesToBigInt(cipherBytes);
  if (c <= 0n || c >= parsedKey.n) {
    throw new Error('RSA ciphertext out of modulus range.');
  }

  let m: bigint;
  if (parsedKey.p > 1n && parsedKey.q > 1n && parsedKey.dP > 0n && parsedKey.dQ > 0n) {
    const m1 = modPow(c, parsedKey.dP, parsedKey.p);
    const m2 = modPow(c, parsedKey.dQ, parsedKey.q);
    const diff = ((m1 - m2) % parsedKey.p + parsedKey.p) % parsedKey.p;
    const h = (parsedKey.qInv * diff) % parsedKey.p;
    m = m2 + h * parsedKey.q;
  } else {
    m = modPow(c, parsedKey.d, parsedKey.n);
  }

  const em = bigIntToFixedBytes(m, parsedKey.modulusBytes);
  if (em[0] !== 0x00 || em[1] !== 0x02) {
    throw new Error('RSA PKCS#1 v1.5 decryption failed: private key does not match URA public key.');
  }
  let sepIndex = -1;
  for (let i = 2; i < em.length; i += 1) {
    if (em[i] === 0x00) {
      sepIndex = i;
      break;
    }
  }
  if (sepIndex < 10) {
    throw new Error('RSA PKCS#1 v1.5 decryption failed: invalid padding separator.');
  }
  return em.subarray(sepIndex + 1);
}

/**
 * Unwraps the decrypted T104 symmetric key bytes into raw AES key bytes (16, 24, or 32 bytes).
 */
export function decodeT104AesKeyBytes(decryptedBytes: Uint8Array): Uint8Array {
  if (decryptedBytes.length === 16 || decryptedBytes.length === 32) {
    // Check if 32-byte ASCII hex or base64 (e.g. Base64 of 24 bytes is 32 chars)
    const asText = bytesToUtf8(decryptedBytes).trim();
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(asText)) {
      try {
        const b64Decoded = base64ToBytes(asText);
        if (b64Decoded.length === 16 || b64Decoded.length === 24 || b64Decoded.length === 32) {
          return b64Decoded;
        }
      } catch {
        // ignore, treat as raw
      }
    }
    return decryptedBytes;
  }

  const asText = bytesToUtf8(decryptedBytes).trim();
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(asText)) {
    const b64Decoded = base64ToBytes(asText);
    if (b64Decoded.length === 16 || b64Decoded.length === 24 || b64Decoded.length === 32) {
      return b64Decoded;
    }
  }

  if (/^[0-9a-fA-F]{32}$/.test(asText) || /^[0-9a-fA-F]{48}$/.test(asText) || /^[0-9a-fA-F]{64}$/.test(asText)) {
    const hexOut = new Uint8Array(asText.length / 2);
    for (let i = 0; i < hexOut.length; i += 1) {
      hexOut[i] = parseInt(asText.slice(i * 2, i * 2 + 2), 16);
    }
    return hexOut;
  }

  if (decryptedBytes.length === 24) {
    return decryptedBytes;
  }

  throw new Error(`Unexpected URA T104 symmetric key length (${decryptedBytes.length} bytes).`);
}

// ============================================================================
// Pure-TypeScript AES-ECB (AES-128 / AES-192 / AES-256) + PKCS#7 Padding
// ============================================================================

const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const AES_INV_SBOX = new Uint8Array(256);
for (let i = 0; i < 256; i += 1) {
  AES_INV_SBOX[AES_SBOX[i]] = i;
}

const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

function gfMul(a: number, b: number): number {
  let res = 0;
  let aa = a;
  let bb = b;
  for (let i = 0; i < 8; i += 1) {
    if (bb & 1) res ^= aa;
    const hi = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (hi) aa ^= 0x1b;
    bb >>= 1;
  }
  return res;
}

function aesExpandKey(key: Uint8Array): { roundKeys: Uint8Array; rounds: number } {
  const nk = key.length / 4;
  if (nk !== 4 && nk !== 6 && nk !== 8) {
    throw new Error(`Invalid AES key size: ${key.length} bytes`);
  }
  const nr = nk + 6;
  const totalWords = 4 * (nr + 1);
  const w = new Uint8Array(totalWords * 4);
  w.set(key, 0);

  for (let i = nk; i < totalWords; i += 1) {
    let t0 = w[(i - 1) * 4];
    let t1 = w[(i - 1) * 4 + 1];
    let t2 = w[(i - 1) * 4 + 2];
    let t3 = w[(i - 1) * 4 + 3];

    if (i % nk === 0) {
      const tmp = t0;
      t0 = AES_SBOX[t1] ^ AES_RCON[i / nk - 1];
      t1 = AES_SBOX[t2];
      t2 = AES_SBOX[t3];
      t3 = AES_SBOX[tmp];
    } else if (nk > 6 && i % nk === 4) {
      t0 = AES_SBOX[t0];
      t1 = AES_SBOX[t1];
      t2 = AES_SBOX[t2];
      t3 = AES_SBOX[t3];
    }

    const prev = (i - nk) * 4;
    w[i * 4] = w[prev] ^ t0;
    w[i * 4 + 1] = w[prev + 1] ^ t1;
    w[i * 4 + 2] = w[prev + 2] ^ t2;
    w[i * 4 + 3] = w[prev + 3] ^ t3;
  }
  return { roundKeys: w, rounds: nr };
}

function addRoundKey(state: Uint8Array, roundKeys: Uint8Array, round: number): void {
  const base = round * 16;
  for (let i = 0; i < 16; i += 1) {
    state[i] ^= roundKeys[base + i];
  }
}

function aesEncryptBlock(block: Uint8Array, roundKeys: Uint8Array, rounds: number): Uint8Array {
  const s = new Uint8Array(block);
  addRoundKey(s, roundKeys, 0);

  for (let r = 1; r <= rounds; r += 1) {
    for (let i = 0; i < 16; i += 1) s[i] = AES_SBOX[s[i]];

    // ShiftRows (column-major layout)
    let tmp = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = tmp;
    tmp = s[2]; s[2] = s[10]; s[10] = tmp;
    tmp = s[6]; s[6] = s[14]; s[14] = tmp;
    tmp = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = tmp;

    if (r < rounds) {
      for (let c = 0; c < 4; c += 1) {
        const idx = c * 4;
        const a0 = s[idx], a1 = s[idx + 1], a2 = s[idx + 2], a3 = s[idx + 3];
        s[idx] = gfMul(a0, 2) ^ gfMul(a1, 3) ^ a2 ^ a3;
        s[idx + 1] = a0 ^ gfMul(a1, 2) ^ gfMul(a2, 3) ^ a3;
        s[idx + 2] = a0 ^ a1 ^ gfMul(a2, 2) ^ gfMul(a3, 3);
        s[idx + 3] = gfMul(a0, 3) ^ a1 ^ a2 ^ gfMul(a3, 2);
      }
    }
    addRoundKey(s, roundKeys, r);
  }
  return s;
}

function aesDecryptBlock(block: Uint8Array, roundKeys: Uint8Array, rounds: number): Uint8Array {
  const s = new Uint8Array(block);
  addRoundKey(s, roundKeys, rounds);

  for (let r = rounds - 1; r >= 0; r -= 1) {
    // InvShiftRows
    let tmp = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = tmp;
    tmp = s[2]; s[2] = s[10]; s[10] = tmp;
    tmp = s[6]; s[6] = s[14]; s[14] = tmp;
    tmp = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = tmp;

    for (let i = 0; i < 16; i += 1) s[i] = AES_INV_SBOX[s[i]];

    addRoundKey(s, roundKeys, r);

    if (r > 0) {
      for (let c = 0; c < 4; c += 1) {
        const idx = c * 4;
        const a0 = s[idx], a1 = s[idx + 1], a2 = s[idx + 2], a3 = s[idx + 3];
        s[idx] = gfMul(a0, 0x0e) ^ gfMul(a1, 0x0b) ^ gfMul(a2, 0x0d) ^ gfMul(a3, 0x09);
        s[idx + 1] = gfMul(a0, 0x09) ^ gfMul(a1, 0x0e) ^ gfMul(a2, 0x0b) ^ gfMul(a3, 0x0d);
        s[idx + 2] = gfMul(a0, 0x0d) ^ gfMul(a1, 0x09) ^ gfMul(a2, 0x0e) ^ gfMul(a3, 0x0b);
        s[idx + 3] = gfMul(a0, 0x0b) ^ gfMul(a1, 0x0d) ^ gfMul(a2, 0x09) ^ gfMul(a3, 0x0e);
      }
    }
  }
  return s;
}

export function aesEcbEncryptPkcs7(plaintext: Uint8Array, key: Uint8Array): Uint8Array {
  const { roundKeys, rounds } = aesExpandKey(key);
  const padLen = 16 - (plaintext.length % 16);
  const padded = new Uint8Array(plaintext.length + padLen);
  padded.set(plaintext, 0);
  padded.fill(padLen, plaintext.length);

  const out = new Uint8Array(padded.length);
  for (let offset = 0; offset < padded.length; offset += 16) {
    out.set(aesEncryptBlock(padded.subarray(offset, offset + 16), roundKeys, rounds), offset);
  }
  return out;
}

export function aesEcbDecryptPkcs7(ciphertext: Uint8Array, key: Uint8Array): Uint8Array {
  if (ciphertext.length === 0 || ciphertext.length % 16 !== 0) {
    throw new Error('AES-ECB ciphertext length must be a non-zero multiple of 16 bytes.');
  }
  const { roundKeys, rounds } = aesExpandKey(key);
  const out = new Uint8Array(ciphertext.length);
  for (let offset = 0; offset < ciphertext.length; offset += 16) {
    out.set(aesDecryptBlock(ciphertext.subarray(offset, offset + 16), roundKeys, rounds), offset);
  }
  const padLen = out[out.length - 1];
  if (padLen < 1 || padLen > 16 || padLen > out.length) {
    throw new Error('AES-ECB PKCS#7 padding check failed (symmetric key may have expired).');
  }
  for (let i = out.length - padLen; i < out.length; i += 1) {
    if (out[i] !== padLen) {
      throw new Error('AES-ECB PKCS#7 padding verification failed (symmetric key mismatch).');
    }
  }
  return out.subarray(0, out.length - padLen);
}

// ============================================================================
// Symmetric Key (T104) Cache in D1 + Protocol Executor
// ============================================================================

async function getCachedAesKey(
  db: EfrisD1DatabaseLike | undefined,
  cacheKey: string,
): Promise<Uint8Array | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare('SELECT payload_json, updated_at, expires_at FROM efris_cache WHERE cache_key = ?')
      .bind(cacheKey)
      .first<{ payload_json?: string; updated_at?: string; expires_at?: string }>();
    if (!row?.payload_json) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
      return null;
    }
    const parsed = JSON.parse(row.payload_json) as { keyBase64?: string };
    return parsed.keyBase64 ? base64ToBytes(parsed.keyBase64) : null;
  } catch {
    return null;
  }
}

async function saveCachedAesKey(
  db: EfrisD1DatabaseLike | undefined,
  cacheKey: string,
  userEmail: string,
  keyBytes: Uint8Array,
): Promise<void> {
  if (!db) return;
  const now = new Date();
  // URA symmetric keys live 24h; refresh slightly early at 23h
  const expiresAt = new Date(now.getTime() + 23 * 60 * 60 * 1000).toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO efris_cache (cache_key, user_email, cache_type, payload_json, updated_at, expires_at)
         VALUES (?, ?, 'symmetric_key', ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at,
           expires_at = excluded.expires_at`,
      )
      .bind(
        cacheKey,
        userEmail,
        JSON.stringify({ keyBase64: bytesToBase64(keyBytes) }),
        now.toISOString(),
        expiresAt,
      )
      .run();
  } catch {
    // Non-fatal if cache write fails
  }
}

async function clearCachedAesKey(
  db: EfrisD1DatabaseLike | undefined,
  cacheKey: string,
): Promise<void> {
  if (!db) return;
  try {
    await db.prepare('DELETE FROM efris_cache WHERE cache_key = ?').bind(cacheKey).run();
  } catch {
    // ignore
  }
}

function buildSymmetricCacheKey(config: EfrisConnectionConfig, userEmail: string): string {
  return `aes:${userEmail.toLowerCase()}:${config.environment}:${config.tin}:${config.deviceNo}`;
}

async function executeRawEfrisPost<T = unknown>(
  config: EfrisConnectionConfig,
  interfaceCode: string,
  requestPayload: unknown,
  aesKeyBytes: Uint8Array | null,
  parsedRsaKey: ParsedRsaPrivateKey | null,
  options?: {
    extendField?: Record<string, unknown>;
    validateUrl?: (url: string, label: string) => void;
    fetchImpl?: typeof fetch;
  },
): Promise<EfrisCallResult<T>> {
  const endpointUrl = (config.endpointUrl || resolveDefaultEfrisUrl(config.environment)).trim();
  if (options?.validateUrl) {
    options.validateUrl(endpointUrl, 'EFRIS endpoint URL');
  }

  const code = interfaceCode.toUpperCase();
  const exchangeId = generateEfrisExchangeId();
  const requestTime = formatEfrisEatTimestamp();
  const isEmptyRequest = requestPayload === null || requestPayload === undefined || requestPayload === '';
  const plaintextJson = isEmptyRequest ? '' : JSON.stringify(requestPayload);

  let content = '';
  let signature = '';
  let codeType = '0';
  let encryptCode = '0';

  if (config.mode === 'system_to_system') {
    if (!parsedRsaKey) {
      throw new Error('RSA Private Key PEM is required for direct EFRIS System-to-System mode.');
    }
    const encryptReq = isRequestEncrypted(code);
    if (!isEmptyRequest) {
      if (encryptReq) {
        if (!aesKeyBytes) {
          throw new Error(`Missing symmetric AES key required to encrypt ${code}.`);
        }
        const encrypted = aesEcbEncryptPkcs7(utf8ToBytes(plaintextJson), aesKeyBytes);
        content = bytesToBase64(encrypted);
        codeType = '1';
        encryptCode = '2';
      } else {
        content = bytesToBase64(utf8ToBytes(plaintextJson));
        codeType = '0';
        encryptCode = '0';
      }
    }
    // Online S2S signs data.content using SHA1withRSA
    signature = await rsaSha1SignBase64(content, parsedRsaKey);
  } else {
    // Offline Mode Enabler / Middleware: Base64 plaintext, empty signature
    if (!isEmptyRequest) {
      content = bytesToBase64(utf8ToBytes(plaintextJson));
    }
    codeType = '0';
    encryptCode = '0';
    signature = '';
  }

  const outerBody = {
    data: {
      content,
      signature,
      dataDescription: {
        codeType,
        encryptCode,
        zipCode: '0',
      },
    },
    globalInfo: {
      appId: 'AP04',
      version: '1.1.20191201',
      dataExchangeId: exchangeId,
      interfaceCode: code,
      requestCode: 'TP',
      requestTime,
      responseCode: 'TA',
      userName: (config.operatorName || 'admin').slice(0, 20),
      deviceMAC: 'FFFFFFFFFFFF',
      deviceNo: config.deviceNo,
      tin: config.tin,
      brn: config.ninBrn || '',
      taxpayerID: config.taxpayerId || '1',
      longitude: config.longitude || '32.582520',
      latitude: config.latitude || '0.347596',
      agentType: '0',
      extendField: {
        responseDateFormat: 'dd/MM/yyyy',
        responseTimeFormat: 'dd/MM/yyyy HH:mm:ss',
        ...(options?.extendField || {}),
      },
    },
    returnStateInfo: {
      returnCode: '',
      returnMessage: '',
    },
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  // Direct URA S2S forbids custom auth headers; only add if merchant uses a third-party middleware URL
  if (config.mode === 'efris_middleware' && config.apiKey) {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
    headers['X-EFRIS-API-Key'] = config.apiKey;
  }

  const fetcher = options?.fetchImpl || fetch;
  const response = await fetcher(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(outerBody),
  });

  const rawText = await response.text();
  let parsedEnvelope: EfrisOuterEnvelope<T> | null = null;
  try {
    parsedEnvelope = JSON.parse(rawText) as EfrisOuterEnvelope<T>;
  } catch {
    return {
      ok: false,
      httpStatus: response.status,
      interfaceCode: code,
      returnCode: String(response.status || '99'),
      returnMessage: rawText.slice(0, 300) || `HTTP ${response.status} non-JSON response from EFRIS`,
      dataExchangeId: exchangeId,
      requestTime,
      data: null,
      rawEnvelope: null,
    };
  }

  const returnCode = String(parsedEnvelope?.returnStateInfo?.returnCode ?? '');
  const returnMessage = String(parsedEnvelope?.returnStateInfo?.returnMessage ?? '');
  const isSuccess = response.ok && (returnCode === '00' || returnCode === '45');

  let decodedData: T | null = null;
  const respContent = parsedEnvelope?.data?.content;
  const respDesc = parsedEnvelope?.data?.dataDescription;

  if (respContent && typeof respContent === 'string' && respContent.trim().length > 0) {
    try {
      let bytes = base64ToBytes(respContent);
      const isCipher = respDesc?.codeType === '1';
      if (isCipher && config.mode === 'system_to_system') {
        if (respDesc?.encryptCode === '2') {
          if (!aesKeyBytes) {
            throw new Error(`Response for ${code} is AES-encrypted, but symmetric key is unavailable.`);
          }
          bytes = aesEcbDecryptPkcs7(bytes, aesKeyBytes);
        }
      }

      const looksGzipped = respDesc?.zipCode === '1' || (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b);
      if (looksGzipped) {
        bytes = await gunzipToBytes(bytes);
      }

      const jsonText = bytesToUtf8(bytes).trim();
      if (jsonText) {
        decodedData = JSON.parse(jsonText) as T;
        if (parsedEnvelope) {
          parsedEnvelope._decodedContent = decodedData;
        }
      }
    } catch (decodeErr) {
      if (isSuccess) {
        return {
          ok: false,
          httpStatus: response.status,
          interfaceCode: code,
          returnCode: 'DECODE_ERR',
          returnMessage: decodeErr instanceof Error ? decodeErr.message : 'Failed to decode EFRIS response payload',
          dataExchangeId: exchangeId,
          requestTime,
          data: null,
          rawEnvelope: parsedEnvelope,
        };
      }
    }
  }

  return {
    ok: response.ok && returnCode === '00',
    httpStatus: response.status,
    interfaceCode: code,
    returnCode,
    returnMessage: returnMessage || (response.ok ? 'OK' : `HTTP ${response.status}`),
    dataExchangeId: exchangeId,
    requestTime,
    data: decodedData,
    rawEnvelope: parsedEnvelope,
  };
}

export async function obtainEfrisSymmetricKey(
  config: EfrisConnectionConfig,
  parsedRsaKey: ParsedRsaPrivateKey,
  options?: {
    db?: EfrisD1DatabaseLike;
    userEmail?: string;
    validateUrl?: (url: string, label: string) => void;
    forceRefresh?: boolean;
  },
): Promise<{ aesKeyBytes: Uint8Array; refreshed: boolean; result?: EfrisCallResult<{ passowrdDes?: string; sign?: string }> }> {
  const userEmail = options?.userEmail || 'default';
  const cacheKey = buildSymmetricCacheKey(config, userEmail);

  if (!options?.forceRefresh) {
    const cached = await getCachedAesKey(options?.db, cacheKey);
    if (cached) {
      return { aesKeyBytes: cached, refreshed: false };
    }
  }

  const t104 = await executeRawEfrisPost<{ passowrdDes?: string; sign?: string }>(
    config,
    'T104',
    null,
    null,
    parsedRsaKey,
    { validateUrl: options?.validateUrl },
  );

  if (!t104.ok || !t104.data?.passowrdDes) {
    throw new Error(
      `T104 Symmetric Key Exchange failed [${t104.returnCode || 'ERR'}]: ${t104.returnMessage || 'No passowrdDes returned by URA'}`,
    );
  }

  const rsaCipher = base64ToBytes(t104.data.passowrdDes);
  const decrypted = rsaPkcs1v15Decrypt(rsaCipher, parsedRsaKey);
  const aesKeyBytes = decodeT104AesKeyBytes(decrypted);
  await saveCachedAesKey(options?.db, cacheKey, userEmail, aesKeyBytes);

  return { aesKeyBytes, refreshed: true, result: t104 };
}

export async function callEfrisInterface<T = unknown>(
  config: EfrisConnectionConfig,
  interfaceCode: string,
  requestPayload: unknown = null,
  options?: {
    db?: EfrisD1DatabaseLike;
    userEmail?: string;
    extendField?: Record<string, unknown>;
    validateUrl?: (url: string, label: string) => void;
    forceKeyRefresh?: boolean;
  },
): Promise<EfrisCallResult<T>> {
  const code = interfaceCode.toUpperCase();
  const userEmail = options?.userEmail || 'default';
  const cacheKey = buildSymmetricCacheKey(config, userEmail);

  if (config.mode === 'efris_middleware') {
    return executeRawEfrisPost<T>(config, code, requestPayload, null, null, {
      extendField: options?.extendField,
      validateUrl: options?.validateUrl,
    });
  }

  const keyCheck = validateRsaPrivateKeyPem(config.rsaPrivateKeyPem || '');
  if (!keyCheck.valid) {
    throw new Error(keyCheck.error || 'Invalid RSA private key');
  }
  const parsedRsaKey = parseRsaPrivateKeyPem(config.rsaPrivateKeyPem || '');

  const needsAes = isRequestEncrypted(code) || isResponseEncrypted(code);
  let aesKeyBytes: Uint8Array | null = null;
  let keyRefreshed = false;

  if (needsAes) {
    const keyRes = await obtainEfrisSymmetricKey(config, parsedRsaKey, {
      db: options?.db,
      userEmail,
      validateUrl: options?.validateUrl,
      forceRefresh: options?.forceKeyRefresh,
    });
    aesKeyBytes = keyRes.aesKeyBytes;
    keyRefreshed = keyRes.refreshed;
  }

  const firstAttempt = await executeRawEfrisPost<T>(
    config,
    code,
    requestPayload,
    aesKeyBytes,
    parsedRsaKey,
    {
      extendField: options?.extendField,
      validateUrl: options?.validateUrl,
    },
  );

  // Retry once with a fresh T104 symmetric key if URA signals key mismatch/expiration or decryption failure
  if (
    needsAes &&
    !firstAttempt.ok &&
    (SYMMETRIC_KEY_ERROR_CODES.has(firstAttempt.returnCode) || firstAttempt.returnCode === 'DECODE_ERR')
  ) {
    await clearCachedAesKey(options?.db, cacheKey);
    const keyRes = await obtainEfrisSymmetricKey(config, parsedRsaKey, {
      db: options?.db,
      userEmail,
      validateUrl: options?.validateUrl,
      forceRefresh: true,
    });
    const retry = await executeRawEfrisPost<T>(
      config,
      code,
      requestPayload,
      keyRes.aesKeyBytes,
      parsedRsaKey,
      {
        extendField: options?.extendField,
        validateUrl: options?.validateUrl,
      },
    );
    return { ...retry, keyRefreshed: true };
  }

  return { ...firstAttempt, keyRefreshed };
}

// ============================================================================
// Official URA EFRIS v24.0.1 Business Payload Builders
// ============================================================================

export interface T130CustomsUnitInput {
  customsMeasureUnit: string;
  customsUnitPrice: number;
  packageScaledValueCustoms: number;
  customsScaledValue: number;
}

export interface T130ProductInput {
  operationType?: '101' | '102';
  goodsName: string;
  goodsCode: string;
  measureUnit: string;
  unitPrice: number;
  currencyCode?: string; // T115 currencyType.value ('101' for UGX)
  commodityCategoryId: string;
  haveExciseTax?: '101' | '102';
  exciseDutyCode?: string;
  description?: string;
  stockPrewarning?: number;
  isService?: boolean;
  havePieceUnit?: '101' | '102';
  pieceMeasureUnit?: string;
  pieceUnitPrice?: number;
  packageScaledValue?: number;
  pieceScaledValue?: number;
  haveCustomsUnit?: '101' | '102';
  customsUnitList?: T130CustomsUnitInput[];
}

/**
 * Validates T130 customsUnitList against URA EFRIS v23.7+ return codes 3341-3364.
 * Returns an error string if invalid, or null if valid.
 */
export function validateT130CustomsUnits(
  haveCustomsUnit: '101' | '102' | undefined,
  customsUnitList: T130CustomsUnitInput[] | undefined,
  allowedLiveCodes?: ReadonlySet<string>
): string | null {
  if (haveCustomsUnit !== '101') return null;
  if (!Array.isArray(customsUnitList) || customsUnitList.length === 0) {
    return 'Add at least one customs unit when customs units are enabled (URA error 3341).';
  }
  const seen = new Set<string>();
  for (const cu of customsUnitList) {
    const code = String(cu.customsMeasureUnit || '').trim().toUpperCase();
    if (!code) {
      return 'Customs measure unit code cannot be empty (URA error 3347).';
    }
    if (code.length > 3 && code !== 'PER') {
      return `Customs measure unit "${code}" cannot exceed 3 characters (URA error 3348).`;
    }
    const validInOfficial =
      URA_CUSTOMS_UNIT_CODES.has(code) ||
      URA_CUSTOMS_PACKAGE_UNIT_CODES.has(code) ||
      URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES.has(code);
    const validInLive = allowedLiveCodes ? allowedLiveCodes.has(code) : false;
    if (!validInOfficial && !validInLive) {
      return `Customs measure unit "${code}" is not in the official URA customs units list (URA error 3342).`;
    }
    if (seen.has(code)) {
      return `Duplicate customs measure unit "${code}" is not allowed (URA error 3364).`;
    }
    seen.add(code);

    const pkgScale = Number(cu.packageScaledValueCustoms);
    if (!Number.isFinite(pkgScale) || pkgScale <= 0) {
      return `Package scaled value for customs unit "${code}" must be greater than 0 (URA errors 3349-3353).`;
    }
    const customsScale = Number(cu.customsScaledValue);
    if (!Number.isFinite(customsScale) || customsScale <= 0) {
      return `Customs scaled value for customs unit "${code}" must be greater than 0 (URA errors 3354-3358).`;
    }
    const customsPrice = Number(cu.customsUnitPrice);
    if (!Number.isFinite(customsPrice) || customsPrice <= 0) {
      return `Customs unit price for "${code}" must be greater than 0 (URA errors 3360-3363).`;
    }
  }
  return null;
}

export function isValidDeliveryTermsCode(code: string): boolean {
  return URA_DELIVERY_TERM_CODES.has(String(code || '').trim().toUpperCase());
}

/**
 * Validates T109 export goodsDetails.pieceMeasureUnit (URA errors 3171/3173).
 */
export function validateT109ExportPieceUnit(
  code: string,
  livePieceCodes?: ReadonlySet<string>,
  liveRateUnitCodes?: ReadonlySet<string>
): string | null {
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) {
    return 'Piece measure unit is mandatory for export line (URA error 3171).';
  }
  if (norm.length > 3 && norm !== 'PER') {
    return `Piece measure unit "${norm}" cannot exceed 3 characters.`;
  }
  const valid =
    URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES.has(norm) ||
    URA_CUSTOMS_PACKAGE_UNIT_CODES.has(norm) ||
    URA_CUSTOMS_UNIT_CODES.has(norm) ||
    Boolean(livePieceCodes?.has(norm)) ||
    Boolean(liveRateUnitCodes?.has(norm));
  if (!valid) {
    return `Piece measure unit "${norm}" is not accepted by URA customs (URA error 3173).`;
  }
  return null;
}

export function buildT130GoodsPayload(items: T130ProductInput[]): Array<Record<string, unknown>> {
  return items.map((item) => {
    const isService = Boolean(item.isService);
    const haveExciseTax = item.haveExciseTax === '101' && item.exciseDutyCode ? '101' : '102';
    const havePieceUnit = item.havePieceUnit === '101' ? '101' : '102';
    const normalizedCustomsUnits = Array.isArray(item.customsUnitList)
      ? item.customsUnitList
          .filter((cu) => cu && String(cu.customsMeasureUnit || '').trim().length > 0)
          .map((cu) => ({
            customsMeasureUnit: String(cu.customsMeasureUnit).trim().toUpperCase().slice(0, 3),
            customsUnitPrice: String(Number(cu.customsUnitPrice || 0)),
            packageScaledValueCustoms: String(Number(cu.packageScaledValueCustoms || 1)),
            customsScaledValue: String(Number(cu.customsScaledValue || 1)),
          }))
      : [];
    const haveCustomsUnit = !isService && item.haveCustomsUnit === '101' && normalizedCustomsUnits.length > 0 ? '101' : '102';

    const payload: Record<string, unknown> = {
      operationType: item.operationType || '101',
      goodsName: item.goodsName.trim().slice(0, 200),
      goodsCode: item.goodsCode.trim().slice(0, 50),
      measureUnit: item.measureUnit || '101',
      unitPrice: String(Math.max(0, Number(item.unitPrice || 0))),
      currency: item.currencyCode || '101',
      commodityCategoryId: item.commodityCategoryId.trim(),
      haveExciseTax,
      description: (item.description || item.goodsName).slice(0, 1024),
      stockPrewarning: isService ? '' : String(Math.max(0, Number(item.stockPrewarning ?? 0))),
      pieceMeasureUnit: havePieceUnit === '101' ? (item.pieceMeasureUnit || item.measureUnit || '101') : '',
      havePieceUnit,
      pieceUnitPrice: havePieceUnit === '101' ? String(item.pieceUnitPrice ?? item.unitPrice ?? 0) : '',
      packageScaledValue: havePieceUnit === '101' ? String(item.packageScaledValue ?? 1) : '',
      pieceScaledValue: havePieceUnit === '101' ? String(item.pieceScaledValue ?? 1) : '',
      exciseDutyCode: haveExciseTax === '101' ? (item.exciseDutyCode || '') : '',
      haveOtherUnit: '102',
      goodsTypeCode: '101',
      haveCustomsUnit,
    };

    // Per URA v24.0.1 T130 spec (p. 166): commodityGoodsExtendEntity and customsUnitList are mutually exclusive.
    // Always use customsUnitList (supports 1 or more units cleanly) and omit commodityGoodsExtendEntity.
    if (haveCustomsUnit === '101') {
      payload.customsUnitList = normalizedCustomsUnits;
    }

    return payload;
  });
}

export interface T131StockInput {
  operationType: '101' | '102';
  supplierTin?: string;
  supplierName?: string;
  stockInType?: '101' | '102' | '103' | '104'; // required if 101; empty if 102
  adjustType?: string; // required if 102 ('101'..'105'); empty if 101
  productionBatchNo?: string;
  productionDate?: string;
  branchId?: string;
  remarks?: string;
  stockInDate?: string;
  invoiceNo?: string;
  items: Array<{
    commodityGoodsId?: string;
    goodsCode: string;
    measureUnit: string;
    quantity: number;
    unitPrice: number;
    remarks?: string;
  }>;
}

export function buildT131StockPayload(input: T131StockInput): Record<string, unknown> {
  const isIncrease = input.operationType === '101';
  const stockInType = isIncrease ? (input.stockInType || '102') : '';
  const isManufacture = isIncrease && stockInType === '103';

  return {
    goodsStockIn: {
      operationType: input.operationType,
      supplierTin: isIncrease && !isManufacture ? (input.supplierTin || '') : '',
      supplierName: isIncrease && !isManufacture ? (input.supplierName || 'Local Supplier') : '',
      adjustType: isIncrease ? '' : (input.adjustType || '104'),
      remarks: (input.remarks || (isIncrease ? 'Stock in via Brivu' : 'Stock adjustment via Brivu')).slice(0, 1024),
      stockInDate: input.stockInDate || formatEfrisEatDate(),
      stockInType,
      productionBatchNo: isManufacture ? (input.productionBatchNo || '') : '',
      productionDate: isManufacture ? (input.productionDate || formatEfrisEatDate()) : '',
      branchId: input.branchId || '',
      invoiceNo: input.invoiceNo || '',
      isCheckBatchNo: '0',
      rollBackIfError: '0',
      goodsTypeCode: '101',
    },
    goodsStockInItem: input.items.map((item) => ({
      commodityGoodsId: item.commodityGoodsId || '',
      goodsCode: item.goodsCode,
      measureUnit: item.measureUnit || '101',
      quantity: String(Math.abs(Number(item.quantity || 0))),
      unitPrice: String(Math.max(0, Number(item.unitPrice || 0))),
      remarks: (item.remarks || input.remarks || 'Stock update').slice(0, 1024),
    })),
  };
}

export interface T109LineInput {
  item: string;
  itemCode: string;
  qty: number;
  unitOfMeasure: string;
  unitPrice: number; // tax-inclusive selling unit price in currency
  taxCategory: 'STANDARD' | 'ZERO' | 'EXEMPT' | 'DEEMED';
  goodsCategoryId: string;
  goodsCategoryName?: string;
  discountAmount?: number;
  deemedExemptCode?: string;
  vatProjectId?: string;
  vatProjectName?: string;
  exciseFlag?: '1' | '2';
  exciseDutyCode?: string;
  exciseDutyName?: string;
  exciseRate?: string;
  exciseRule?: '1' | '2';
  exciseTax?: number;
  exciseUnit?: string;
  exciseCurrency?: string;
  totalWeight?: number;
  pieceQty?: number;
  pieceMeasureUnit?: string;
  hsCode?: string;
  hsName?: string;
}

export interface T109InvoiceInput {
  config: EfrisConnectionConfig;
  referenceNo: string;
  currency?: string; // 'UGX', 'USD', etc.
  buyerType: '0' | '1' | '2' | '3'; // 0:B2B, 1:B2C, 2:Foreigner, 3:B2G
  buyerTin?: string;
  buyerNinBrn?: string;
  buyerPassportNum?: string;
  buyerLegalName?: string;
  buyerBusinessName?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  buyerMobilePhone?: string;
  buyerCitizenship?: string;
  deliveryTermsCode?: string; // Mandatory for Export ('102'): CFR, CIF, CIP, CPT, DAP, DDP, DPU, EXW, FAS, FCA, FOB
  paymentMode?: string; // '101'..'110'
  remarks?: string;
  operator?: string;
  invoiceIndustryCode?: string;
  issuedDate?: string;
  items: T109LineInput[];
}

function mapTaxCategoryMeta(taxCategory: T109LineInput['taxCategory']): {
  taxCategoryCode: string;
  taxCategory: string;
  taxRateStr: string;
  rateNumeric: number;
  deemedFlag: '1' | '2';
} {
  switch (taxCategory) {
    case 'ZERO':
      return {
        taxCategoryCode: '02',
        taxCategory: 'Zero',
        taxRateStr: '0',
        rateNumeric: 0,
        deemedFlag: '2',
      };
    case 'EXEMPT':
      return {
        taxCategoryCode: '03',
        taxCategory: 'Exempt',
        taxRateStr: '-',
        rateNumeric: 0,
        deemedFlag: '2',
      };
    case 'DEEMED':
      return {
        taxCategoryCode: '04',
        taxCategory: 'Deemed',
        taxRateStr: '0.18',
        rateNumeric: 0.18,
        deemedFlag: '1',
      };
    case 'STANDARD':
    default:
      return {
        taxCategoryCode: '01',
        taxCategory: 'Standard',
        taxRateStr: '0.18',
        rateNumeric: 0.18,
        deemedFlag: '2',
      };
  }
}

export function buildT109InvoicePayload(input: T109InvoiceInput): Record<string, unknown> {
  const { config } = input;
  const currency = input.currency || 'UGX';
  const issuedDate = input.issuedDate || formatEfrisEatTimestamp();
  const invoiceKind = config.vatRegistered === false ? '2' : '1';
  const sellerEmail = (config.emailAddress && config.emailAddress.includes('@'))
    ? config.emailAddress.slice(0, 50)
    : 'billing@brivu.app';

  const goodsDetails: Array<Record<string, unknown>> = [];
  const taxGroups = new Map<string, {
    taxCategoryCode: string;
    taxCategory: string;
    taxRate: string;
    netAmount: number;
    taxAmount: number;
    grossAmount: number;
  }>();

  let orderCounter = 0;
  let itemCount = 0;

  for (const line of input.items) {
    const qty = Math.max(0.0001, Number(line.qty || 1));
    const unitPrice = Math.max(0, Number(line.unitPrice || 0));
    // Rule 1316: truncate2(qty * unitPrice)
    const rawLineTotal = truncate2(qty * unitPrice);
    const meta = mapTaxCategoryMeta(line.taxCategory);

    // If VAT-registered = false (receipt invoiceKind='2'), URA allows 0/exempt only (code 3087)
    const effectiveRateStr = invoiceKind === '2' ? '0' : meta.taxRateStr;
    const effectiveRateNum = invoiceKind === '2' ? 0 : meta.rateNumeric;
    const effectiveTaxCategoryCode = invoiceKind === '2' && meta.taxCategoryCode === '01'
      ? '02'
      : meta.taxCategoryCode;
    const effectiveTaxCategoryName = invoiceKind === '2' && meta.taxCategoryCode === '01'
      ? 'Zero'
      : meta.taxCategory;

    const lineDiscount = line.discountAmount && line.discountAmount > 0
      ? Math.min(truncate2(line.discountAmount), rawLineTotal - 0.01)
      : 0;
    const hasDiscount = lineDiscount > 0;
    const discountFlag = hasDiscount ? '1' : '2';

    const lineTax = effectiveRateNum > 0
      ? round2(rawLineTotal - rawLineTotal / (1 + effectiveRateNum))
      : 0;

    const displayName = meta.deemedFlag === '1'
      ? `${line.item.trim().slice(0, 185)} (Deemed)`
      : line.item.trim().slice(0, 200);

    const isExportInvoice = input.invoiceIndustryCode === '102';
    // Rule 2852: Excise duty is not available in export invoices
    const exciseFlag = !isExportInvoice && line.exciseFlag === '1' && line.exciseDutyCode ? '1' : '2';
    const exciseTaxAmt = exciseFlag === '1' ? round2(Number(line.exciseTax || 0)) : 0;

    const row: Record<string, unknown> = {
      item: displayName,
      itemCode: line.itemCode.trim().slice(0, 50),
      qty: String(qty),
      unitOfMeasure: line.unitOfMeasure || '101',
      unitPrice: String(unitPrice),
      total: String(rawLineTotal),
      taxRate: effectiveRateStr,
      tax: String(lineTax),
      discountTotal: hasDiscount ? String(-lineDiscount) : '',
      discountTaxRate: hasDiscount ? effectiveRateStr : '',
      orderNumber: String(orderCounter++),
      discountFlag,
      deemedFlag: meta.deemedFlag,
      exciseFlag,
      categoryId: exciseFlag === '1' ? (line.exciseDutyCode || '') : '',
      categoryName: exciseFlag === '1' ? (line.exciseDutyName || '') : '',
      goodsCategoryId: line.goodsCategoryId,
      goodsCategoryName: (line.goodsCategoryName || '').slice(0, 200),
      exciseRate: exciseFlag === '1' ? (line.exciseRate || '0') : '',
      exciseRule: exciseFlag === '1' ? (line.exciseRule || '1') : '',
      exciseTax: exciseFlag === '1' ? String(exciseTaxAmt) : '',
      pack: '',
      stick: '',
      exciseUnit: exciseFlag === '1' && line.exciseRule === '2' ? (line.exciseUnit || '101') : '',
      exciseCurrency: exciseFlag === '1' && line.exciseRule === '2' ? (line.exciseCurrency || currency) : '',
      exciseRateName: exciseFlag === '1' ? (line.exciseRate ? `${Number(line.exciseRate) * 100}%` : '') : '',
      vatApplicableFlag: '1',
      deemedExemptCode: meta.deemedFlag === '1' ? (line.deemedExemptCode || '101') : '',
      vatProjectId: meta.deemedFlag === '1' ? (line.vatProjectId || '') : '',
      vatProjectName: meta.deemedFlag === '1' ? (line.vatProjectName || '') : '',
      ...(line.hsCode ? { hsCode: String(line.hsCode).trim().slice(0, 50) } : {}),
      ...(line.hsName ? { hsName: String(line.hsName).trim().slice(0, 1000) } : {}),
      ...(isExportInvoice
        ? {
            totalWeight: String(Number(line.totalWeight || 0)),
            pieceQty: String(Number(line.pieceQty || qty)),
            pieceMeasureUnit: String(line.pieceMeasureUnit || 'PCE').trim().toUpperCase().slice(0, 3),
          }
        : {}),
    };
    goodsDetails.push(row);
    itemCount += 1;

    let netAfterDiscount = rawLineTotal;
    let taxAfterDiscount = lineTax;

    if (hasDiscount) {
      const discountTotalNeg = round2(-lineDiscount);
      const discountTaxNeg = effectiveRateNum > 0
        ? round2(discountTotalNeg - discountTotalNeg / (1 + effectiveRateNum))
        : 0;

      goodsDetails.push({
        item: `${displayName.slice(0, 185)} (Discount)`,
        itemCode: line.itemCode.trim().slice(0, 50),
        qty: '',
        unitOfMeasure: '',
        unitPrice: '',
        total: String(discountTotalNeg),
        taxRate: effectiveRateStr,
        tax: String(discountTaxNeg),
        discountTotal: '',
        discountTaxRate: '',
        orderNumber: String(orderCounter++),
        discountFlag: '0',
        deemedFlag: meta.deemedFlag,
        exciseFlag: '2',
        categoryId: '',
        categoryName: '',
        goodsCategoryId: line.goodsCategoryId,
        goodsCategoryName: (line.goodsCategoryName || '').slice(0, 200),
        exciseRate: '',
        exciseRule: '',
        exciseTax: '',
        pack: '',
        stick: '',
        exciseUnit: '',
        exciseCurrency: '',
        exciseRateName: '',
        vatApplicableFlag: '1',
      });

      netAfterDiscount = round2(rawLineTotal + discountTotalNeg);
      taxAfterDiscount = round2(lineTax + discountTaxNeg);
    }

    const groupKey = `${effectiveTaxCategoryCode}:${effectiveRateStr}`;
    const prev = taxGroups.get(groupKey) || {
      taxCategoryCode: effectiveTaxCategoryCode,
      taxCategory: effectiveTaxCategoryName,
      taxRate: effectiveRateStr,
      netAmount: 0,
      taxAmount: 0,
      grossAmount: 0,
    };

    const grossLine = round2(netAfterDiscount);
    const taxLine = round2(taxAfterDiscount);
    const netLine = round2(grossLine - taxLine);

    prev.grossAmount = round2(prev.grossAmount + grossLine);
    prev.taxAmount = round2(prev.taxAmount + taxLine);
    // Guarantee exact invariant: netAmount + taxAmount === grossAmount (code 1342)
    prev.netAmount = round2(prev.grossAmount - prev.taxAmount);
    taxGroups.set(groupKey, prev);
  }

  const taxDetails = Array.from(taxGroups.values()).map((grp) => ({
    taxCategoryCode: grp.taxCategoryCode,
    taxCategory: grp.taxCategory,
    netAmount: String(round2(grp.netAmount)),
    taxRate: grp.taxRate,
    taxAmount: String(round2(grp.taxAmount)),
    grossAmount: String(round2(grp.grossAmount)),
    exciseUnit: '',
    exciseCurrency: '',
    taxRateName: grp.taxCategory,
  }));

  const summaryGross = round2(taxDetails.reduce((sum, t) => sum + Number(t.grossAmount), 0));
  const summaryTax = round2(taxDetails.reduce((sum, t) => sum + Number(t.taxAmount), 0));
  const summaryNet = round2(summaryGross - summaryTax);

  return {
    sellerDetails: {
      tin: config.tin,
      ninBrn: config.ninBrn || '',
      legalName: config.legalName || config.businessName || 'Taxpayer',
      businessName: config.businessName || config.legalName || 'Taxpayer',
      address: config.address || config.placeOfBusiness || 'Kampala, Uganda',
      mobilePhone: config.mobilePhone || '',
      linePhone: config.linePhone || config.mobilePhone || '',
      emailAddress: sellerEmail,
      placeOfBusiness: config.placeOfBusiness || config.address || 'Kampala, Uganda',
      referenceNo: input.referenceNo.slice(0, 50),
      branchId: config.branchId || '',
      branchName: config.branchName || '',
      branchCode: config.branchCode || '',
      isCheckReferenceNo: '0',
    },
    basicInformation: {
      invoiceNo: '',
      antifakeCode: '',
      deviceNo: config.deviceNo,
      issuedDate,
      operator: (input.operator || config.operatorName || 'Admin').slice(0, 150),
      currency,
      oriInvoiceId: '',
      invoiceType: '1',
      invoiceKind,
      dataSource: '103',
      invoiceIndustryCode: input.invoiceIndustryCode || '101',
      isBatch: '0',
    },
    buyerDetails: {
      buyerType: input.buyerType,
      buyerTin: input.buyerTin || '',
      buyerNinBrn: input.buyerNinBrn || '',
      buyerPassportNum: input.buyerPassportNum || '',
      buyerLegalName: input.buyerLegalName || (input.buyerType === '1' ? 'Walk-in Customer' : ''),
      buyerBusinessName: input.buyerBusinessName || input.buyerLegalName || '',
      buyerAddress: input.buyerAddress || '',
      buyerEmail: input.buyerEmail || '',
      buyerMobilePhone: input.buyerMobilePhone || '',
      buyerLinePhone: '',
      buyerPlaceOfBusi: input.buyerAddress || '',
      buyerCitizenship: input.buyerType === '2' ? (input.buyerCitizenship || '') : '',
      buyerSector: '1',
      buyerReferenceNo: '',
      nonResidentFlag: input.buyerType === '2' ? '1' : '0',
      ...(input.invoiceIndustryCode === '102' && input.deliveryTermsCode
        ? { deliveryTermsCode: String(input.deliveryTermsCode).trim().toUpperCase().slice(0, 3) }
        : {}),
    },
    goodsDetails,
    taxDetails,
    summary: {
      netAmount: String(summaryNet),
      taxAmount: String(summaryTax),
      grossAmount: String(summaryGross),
      itemCount: String(itemCount),
      modeCode: '1',
      remarks: (input.remarks || 'Issued via Brivu').slice(0, 500),
      qrCode: '',
    },
    payWay: [
      {
        paymentMode: input.paymentMode || '102',
        paymentAmount: String(summaryGross),
        orderNumber: 'a',
      },
    ],
  };
}

export interface T110CreditNoteInput {
  config: EfrisConnectionConfig;
  oriInvoiceId: string;
  oriInvoiceNo: string;
  reasonCode: '101' | '102' | '103' | '104' | '105';
  reason?: string;
  currency?: string;
  sellersReferenceNo: string;
  remarks?: string;
  buyerDetails: {
    buyerType: '0' | '1' | '2' | '3';
    buyerTin?: string;
    buyerNinBrn?: string;
    buyerPassportNum?: string;
    buyerLegalName?: string;
    buyerBusinessName?: string;
    buyerAddress?: string;
    buyerEmail?: string;
    buyerMobilePhone?: string;
    buyerCitizenship?: string;
  };
  items: Array<{
    item: string;
    itemCode: string;
    qty: number; // positive quantity being credited, converted to negative inside T110
    unitOfMeasure: string;
    unitPrice: number;
    total: number; // positive amount being credited, converted to negative
    taxRate: string;
    tax: number; // positive tax being credited, converted to negative
    orderNumber: string;
    deemedFlag: '1' | '2';
    exciseFlag: '1' | '2';
    goodsCategoryId: string;
    goodsCategoryName?: string;
    taxCategoryCode: string;
    taxCategory: string;
  }>;
}

export function buildT110CreditNotePayload(input: T110CreditNoteInput): Record<string, unknown> {
  const { config } = input;
  const currency = input.currency || 'UGX';
  const invoiceKind = config.vatRegistered === false ? '2' : '1';
  const sellerEmail = (config.emailAddress && config.emailAddress.includes('@'))
    ? config.emailAddress.slice(0, 50)
    : 'billing@brivu.app';

  const taxGroups = new Map<string, {
    taxCategoryCode: string;
    taxCategory: string;
    taxRate: string;
    netAmount: number;
    taxAmount: number;
    grossAmount: number;
  }>();

  const goodsDetails = input.items.map((line) => {
    const qtyNeg = -Math.abs(Number(line.qty || 1));
    const totalNeg = round2(-Math.abs(Number(line.total || 0)));
    const taxNeg = round2(-Math.abs(Number(line.tax || 0)));

    const key = `${line.taxCategoryCode}:${line.taxRate}`;
    const prev = taxGroups.get(key) || {
      taxCategoryCode: line.taxCategoryCode,
      taxCategory: line.taxCategory,
      taxRate: line.taxRate,
      netAmount: 0,
      taxAmount: 0,
      grossAmount: 0,
    };
    prev.grossAmount = round2(prev.grossAmount + totalNeg);
    prev.taxAmount = round2(prev.taxAmount + taxNeg);
    prev.netAmount = round2(prev.grossAmount - prev.taxAmount);
    taxGroups.set(key, prev);

    return {
      item: line.item,
      itemCode: line.itemCode,
      qty: String(qtyNeg),
      unitOfMeasure: line.unitOfMeasure,
      unitPrice: String(Math.abs(Number(line.unitPrice || 0))),
      total: String(totalNeg),
      taxRate: line.taxRate,
      tax: String(taxNeg),
      orderNumber: line.orderNumber,
      deemedFlag: line.deemedFlag,
      exciseFlag: line.exciseFlag,
      categoryId: '',
      categoryName: '',
      goodsCategoryId: line.goodsCategoryId,
      goodsCategoryName: line.goodsCategoryName || '',
      exciseRate: '',
      exciseRule: '',
      exciseTax: '',
      pack: '',
      stick: '',
      exciseUnit: '',
      exciseCurrency: '',
      exciseRateName: '',
      vatApplicableFlag: '1',
    };
  });

  const taxDetails = Array.from(taxGroups.values()).map((grp) => ({
    taxCategoryCode: grp.taxCategoryCode,
    taxCategory: grp.taxCategory,
    netAmount: String(round2(grp.netAmount)),
    taxRate: grp.taxRate,
    taxAmount: String(round2(grp.taxAmount)),
    grossAmount: String(round2(grp.grossAmount)),
    exciseUnit: '',
    exciseCurrency: '',
    taxRateName: grp.taxCategory,
  }));

  const summaryGross = round2(taxDetails.reduce((s, t) => s + Number(t.grossAmount), 0));
  const summaryTax = round2(taxDetails.reduce((s, t) => s + Number(t.taxAmount), 0));
  const summaryNet = round2(summaryGross - summaryTax);

  return {
    oriInvoiceId: input.oriInvoiceId,
    oriInvoiceNo: input.oriInvoiceNo,
    reasonCode: input.reasonCode,
    reason: (input.reason || (input.reasonCode === '105' ? 'Customer refund' : '')).slice(0, 1024),
    applicationTime: formatEfrisEatTimestamp(),
    invoiceApplyCategoryCode: '101',
    currency,
    contactName: (config.businessName || config.legalName || 'Billing').slice(0, 200),
    contactMobileNum: (config.mobilePhone || '').slice(0, 30),
    contactEmail: sellerEmail,
    source: '103',
    remarks: (input.remarks || 'Credit note application via Brivu').slice(0, 500),
    sellersReferenceNo: input.sellersReferenceNo.slice(0, 50),
    goodsDetails,
    taxDetails,
    summary: {
      netAmount: String(summaryNet),
      taxAmount: String(summaryTax),
      grossAmount: String(summaryGross),
      itemCount: String(goodsDetails.length),
      modeCode: '1',
      qrCode: '',
    },
    payWay: [
      {
        paymentMode: '102',
        paymentAmount: String(Math.abs(summaryGross)),
        orderNumber: 'a',
      },
    ],
    buyerDetails: {
      buyerType: input.buyerDetails.buyerType,
      buyerTin: input.buyerDetails.buyerTin || '',
      buyerNinBrn: input.buyerDetails.buyerNinBrn || '',
      buyerPassportNum: input.buyerDetails.buyerPassportNum || '',
      buyerLegalName: input.buyerDetails.buyerLegalName || '',
      buyerBusinessName: input.buyerDetails.buyerBusinessName || '',
      buyerAddress: input.buyerDetails.buyerAddress || '',
      buyerEmail: input.buyerDetails.buyerEmail || '',
      buyerMobilePhone: input.buyerDetails.buyerMobilePhone || '',
      buyerLinePhone: '',
      buyerPlaceOfBusi: input.buyerDetails.buyerAddress || '',
      buyerCitizenship: input.buyerDetails.buyerCitizenship || '',
      buyerSector: '1',
      buyerReferenceNo: '',
    },
    basicInformation: {
      operator: (config.operatorName || 'Admin').slice(0, 150),
      invoiceKind,
      invoiceIndustryCode: '101',
      branchId: config.branchId || '',
    },
  };
}
