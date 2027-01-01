export const BRIIVU_ROOT_DOMAIN = 'briivu.com';

export const SUBDOMAIN_MIN_LENGTH = 3;
export const SUBDOMAIN_MAX_LENGTH = 48;

const RESERVED_INFRA_SUBDOMAINS = new Set<string>([
  'www',
  'app',
  'api',
  'admin',
  'admins',
  'administrator',
  'auth',
  'oauth',
  'login',
  'signin',
  'signup',
  'register',
  'account',
  'accounts',
  'billing',
  'checkout',
  'pay',
  'payment',
  'payments',
  'mail',
  'email',
  'webmail',
  'smtp',
  'imap',
  'pop',
  'pop3',
  'mx',
  'ns1',
  'ns2',
  'ns3',
  'dns',
  'ssl',
  'tls',
  'ftp',
  'sftp',
  'ssh',
  'cdn',
  'static',
  'assets',
  'media',
  'files',
  'file',
  'img',
  'images',
  'r2',
  'd1',
  'worker',
  'workers',
  'status',
  'health',
  'docs',
  'help',
  'support',
  'contact',
  'about',
  'privacy',
  'privacypolicy',
  'terms',
  'termsofuse',
  'legal',
  'security',
  'abuse',
  'dmca',
  'blog',
  'news',
  'shop',
  'store',
  'orders',
  'stock',
  'events',
  'websites',
  'socials',
  'rooms',
  'menu',
  'qr',
  'briivu',
  'brivu',
  'briivuapp',
  'brivuapp',
  'official',
  'verify',
  'verification',
  'callback',
  'webhook',
  'webhooks',
  'ws',
  'wss',
  'dev',
  'staging',
  'stage',
  'test',
  'testing',
  'sandbox',
  'preview',
  'demo',
  'localhost',
  'root',
  'system',
  'sysadmin',
  'postmaster',
  'hostmaster',
  'noc',
]);

const PROTECTED_BRAND_IMPERSONATION_WORDS = new Set<string>([
  'google',
  'gmail',
  'youtube',
  'apple',
  'icloud',
  'microsoft',
  'outlook',
  'office365',
  'amazon',
  'aws',
  'meta',
  'facebook',
  'instagram',
  'whatsapp',
  'tiktok',
  'twitter',
  'paypal',
  'stripe',
  'pesapal',
  'visa',
  'mastercard',
  'mtn',
  'mtnmomo',
  'momo',
  'airtel',
  'airtelmoney',
  'safaricom',
  'mpesa',
  'stanbic',
  'centenary',
  'absa',
  'equity',
  'kcb',
  'dfcu',
  'barclays',
  'hsbc',
  'chase',
  'bankofamerica',
  'wellsfargo',
  'ura',
  'kra',
  'irs',
  'gov',
  'police',
  'interpol',
]);

const BLOCKED_PREFIXES = [
  'briivu-',
  'brivu-',
  'google-',
  'gmail-',
  'paypal-',
  'pesapal-',
  'mtn-momo',
  'airtel-money',
  'stanbic-',
  'login-',
  'signin-',
  'verify-',
  'oauth-',
  'admin-',
];

const GENERIC_BUSINESS_NAMES = new Set<string>([
  'my business',
  'briivu business',
  'brivu business',
  'business',
  'my shop',
  'shop',
  'store',
  'default',
]);

/**
 * Sanitizes arbitrary business text into a DNS-safe lowercase ASCII slug.
 */
export function sanitizeSubdomainSlug(raw: unknown): string {
  const str = String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  return str.slice(0, SUBDOMAIN_MAX_LENGTH).replace(/-+$/g, '');
}

/**
 * Checks whether a raw business name is meaningful enough to auto-provision a subdomain.
 */
export function isMeaningfulBusinessNameForSubdomain(name: unknown): boolean {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean || clean.length < 2) return false;
  if (GENERIC_BUSINESS_NAMES.has(clean)) return false;
  const slug = sanitizeSubdomainSlug(clean);
  return slug.length >= SUBDOMAIN_MIN_LENGTH && /[a-z]/.test(slug);
}

/**
 * Validates a subdomain candidate for DNS compliance and anti-impersonation / reserved safeguards.
 */
export function validateSubdomainCandidate(raw: unknown): {
  valid: boolean;
  slug: string;
  error?: string;
} {
  const slug = sanitizeSubdomainSlug(raw);
  if (!slug) {
    return { valid: false, slug: '', error: 'Enter a subdomain name using letters and numbers.' };
  }
  if (slug.length < SUBDOMAIN_MIN_LENGTH) {
    return {
      valid: false,
      slug,
      error: `Subdomain must be at least ${SUBDOMAIN_MIN_LENGTH} characters long.`,
    };
  }
  if (slug.length > SUBDOMAIN_MAX_LENGTH) {
    return {
      valid: false,
      slug,
      error: `Subdomain must be ${SUBDOMAIN_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug)) {
    return {
      valid: false,
      slug,
      error: 'Only lowercase letters, numbers, and hyphens between words are allowed.',
    };
  }
  if (!/[a-z]/.test(slug)) {
    return {
      valid: false,
      slug,
      error: 'Subdomain must include at least one letter.',
    };
  }
  if (slug.startsWith('xn--')) {
    return {
      valid: false,
      slug,
      error: 'That subdomain prefix is reserved.',
    };
  }
  if (RESERVED_INFRA_SUBDOMAINS.has(slug)) {
    return {
      valid: false,
      slug,
      error: `"${slug}" is a reserved Briivu system address. Choose another name.`,
    };
  }
  if (PROTECTED_BRAND_IMPERSONATION_WORDS.has(slug)) {
    return {
      valid: false,
      slug,
      error: `"${slug}" is a protected brand name and cannot be used.`,
    };
  }
  if (BLOCKED_PREFIXES.some((prefix) => slug.startsWith(prefix))) {
    return {
      valid: false,
      slug,
      error: 'That subdomain prefix is protected. Please use your own business name.',
    };
  }
  return { valid: true, slug };
}

/**
 * Generates an ordered list of candidate subdomains from a business name for initial auto-assignment.
 */
export function buildSubdomainCandidatesFromName(businessName: unknown, maxNumericVariants = 20): string[] {
  let base = sanitizeSubdomainSlug(businessName);
  if (!base || base.length < SUBDOMAIN_MIN_LENGTH || !/[a-z]/.test(base)) {
    return [];
  }
  const checkBase = validateSubdomainCandidate(base);
  if (!checkBase.valid) {
    // If the exact base is a reserved word (e.g. "Shop"), append "-store" / "-biz" safely
    const alt = sanitizeSubdomainSlug(`${base}-biz`);
    if (!validateSubdomainCandidate(alt).valid) {
      return [];
    }
    base = alt;
  }

  const candidates: string[] = [base];
  const trimmedPrefix = base.slice(0, SUBDOMAIN_MAX_LENGTH - 5).replace(/-+$/g, '');
  for (let i = 2; i <= maxNumericVariants; i++) {
    const candidate = `${trimmedPrefix}-${i}`;
    if (validateSubdomainCandidate(candidate).valid) {
      candidates.push(candidate);
    }
  }
  return candidates;
}

/**
 * Suggests a safe client-side subdomain draft from a business name.
 */
export function suggestSubdomainFromBusinessName(businessName: unknown): string {
  const candidates = buildSubdomainCandidatesFromName(businessName, 2);
  return candidates[0] || '';
}

/**
 * Extracts a single-level Briivu business subdomain from a hostname (e.g., "kafe.briivu.com" -> "kafe").
 * Returns null for "briivu.com", "www.briivu.com", localhost, workers.dev, or multi-level hosts.
 */
export function extractBusinessSubdomainFromHostname(hostname: unknown): string | null {
  const host = String(hostname || '')
    .toLowerCase()
    .trim()
    .split(':')[0];
  if (!host) return null;
  const suffix = `.${BRIIVU_ROOT_DOMAIN}`;
  if (host === BRIIVU_ROOT_DOMAIN || !host.endsWith(suffix)) {
    return null;
  }
  const label = host.slice(0, -suffix.length);
  if (!label || label.includes('.') || label === 'www') {
    return null;
  }
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
    return null;
  }
  return label;
}

/**
 * Returns the canonical HTTPS origin for a Briivu business subdomain.
 */
export function buildSubdomainOrigin(subdomain: string): string {
  const clean = sanitizeSubdomainSlug(subdomain);
  return clean ? `https://${clean}.${BRIIVU_ROOT_DOMAIN}` : `https://${BRIIVU_ROOT_DOMAIN}`;
}
