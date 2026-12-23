/**
 * Offline global mobile carrier & country prefix detector.
 *
 * STRICT PRIVACY: Runs 100% locally in memory with zero network calls or API lookups.
 * Uses official regulator numbering allocations (prefix-assigned mobile networks).
 * Note: Mobile Number Portability (MNP) allows subscribers in some countries to
 * switch carriers while retaining their original prefix.
 */

export type CarrierBadgeStyle =
  | 'mtn'
  | 'airtel'
  | 'safaricom'
  | 'vodacom'
  | 'tigo'
  | 'halotel'
  | 'utel'
  | 'lyca'
  | 'glo'
  | '9mobile'
  | 'telecel'
  | 'orange'
  | 'zain'
  | 'telkom'
  | 'cellc'
  | 'africell'
  | 'intl'
  | 'other';

export interface DetectedCarrier {
  /** Normalized filter key, e.g. "mtn", "airtel", "safaricom", "cc_44", "other" */
  key: string;
  /** Short human-readable label, e.g. "MTN", "Airtel", "Safaricom", "UK" */
  label: string;
  /** Country calling code digits without "+", or "" if unknown */
  countryCode: string;
  /** Country name if recognized */
  countryName: string;
  /** Visual style token for badges and active filter pills */
  style: CarrierBadgeStyle;
}

interface PrefixRule {
  prefixes: string[];
  key: string;
  label: string;
  style: CarrierBadgeStyle;
}

interface CountryCarrierConfig {
  name: string;
  shortName: string;
  rules: PrefixRule[];
}

/**
 * Longest-prefix-first carrier numbering plans for prefix-assigned mobile markets.
 * Local prefixes are stored WITHOUT leading 0 (national significant number prefix).
 */
const COUNTRY_CARRIERS: Record<string, CountryCarrierConfig> = {
  // Uganda (+256)
  '256': {
    name: 'Uganda',
    shortName: 'Uganda',
    rules: [
      { prefixes: ['76', '77', '78', '79', '31', '39'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['70', '74', '75', '20'], key: 'airtel', label: 'Airtel', style: 'airtel' },
      { prefixes: ['71', '41'], key: 'utel', label: 'UTel', style: 'utel' },
      { prefixes: ['72'], key: 'lyca', label: 'Lycamobile', style: 'lyca' },
      { prefixes: ['73'], key: 'other_ug_73', label: 'Uganda 073', style: 'intl' },
    ],
  },
  // Kenya (+254)
  '254': {
    name: 'Kenya',
    shortName: 'Kenya',
    rules: [
      {
        prefixes: [
          '110', '111', '112', '113', '114', '115', '11', '14', '18',
          '70', '71', '72', '740', '741', '742', '743', '745', '746', '748',
          '757', '758', '759', '768', '769', '79',
        ],
        key: 'safaricom',
        label: 'Safaricom',
        style: 'safaricom',
      },
      {
        prefixes: [
          '100', '101', '102', '10',
          '73', '750', '751', '752', '753', '754', '755', '756', '762', '78',
        ],
        key: 'airtel',
        label: 'Airtel',
        style: 'airtel',
      },
      { prefixes: ['77'], key: 'telkom', label: 'Telkom', style: 'telkom' },
      { prefixes: ['763', '764', '765', '766'], key: 'equitel', label: 'Equitel', style: 'intl' },
      { prefixes: ['747'], key: 'faiba', label: 'Faiba', style: 'intl' },
    ],
  },
  // Tanzania (+255)
  '255': {
    name: 'Tanzania',
    shortName: 'Tanzania',
    rules: [
      { prefixes: ['74', '75', '76', '79'], key: 'vodacom', label: 'Vodacom', style: 'vodacom' },
      { prefixes: ['68', '69', '78'], key: 'airtel', label: 'Airtel', style: 'airtel' },
      { prefixes: ['65', '67', '71', '77'], key: 'tigo', label: 'Tigo', style: 'tigo' },
      { prefixes: ['61', '62'], key: 'halotel', label: 'Halotel', style: 'halotel' },
      { prefixes: ['73'], key: 'ttcl', label: 'TTCL', style: 'telkom' },
    ],
  },
  // Rwanda (+250)
  '250': {
    name: 'Rwanda',
    shortName: 'Rwanda',
    rules: [
      { prefixes: ['78', '79'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['72', '73'], key: 'airtel', label: 'Airtel', style: 'airtel' },
    ],
  },
  // Nigeria (+234)
  '234': {
    name: 'Nigeria',
    shortName: 'Nigeria',
    rules: [
      {
        prefixes: [
          '7025', '7026', '703', '704', '706', '707',
          '803', '806', '810', '813', '814', '816',
          '903', '906', '913', '916',
        ],
        key: 'mtn',
        label: 'MTN',
        style: 'mtn',
      },
      {
        prefixes: ['701', '708', '802', '808', '812', '901', '902', '904', '907', '912'],
        key: 'airtel',
        label: 'Airtel',
        style: 'airtel',
      },
      {
        prefixes: ['705', '805', '807', '811', '815', '905', '915'],
        key: 'glo',
        label: 'Glo',
        style: 'glo',
      },
      {
        prefixes: ['809', '817', '818', '908', '909'],
        key: '9mobile',
        label: '9mobile',
        style: '9mobile',
      },
    ],
  },
  // Ghana (+233)
  '233': {
    name: 'Ghana',
    shortName: 'Ghana',
    rules: [
      { prefixes: ['24', '25', '53', '54', '55', '59'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['20', '50'], key: 'telecel', label: 'Telecel', style: 'telecel' },
      { prefixes: ['26', '27', '56', '57'], key: 'airteltigo', label: 'AirtelTigo', style: 'airtel' },
      { prefixes: ['23'], key: 'glo', label: 'Glo', style: 'glo' },
    ],
  },
  // South Africa (+27)
  '27': {
    name: 'South Africa',
    shortName: 'S. Africa',
    rules: [
      {
        prefixes: [
          '72', '82', '76', '79', '818',
          '606', '607', '608', '609', '636', '637',
          '646', '647', '648', '649', '660', '661', '662', '663', '664', '665',
          '673', '674', '675', '711', '712', '713', '714', '715', '716',
        ],
        key: 'vodacom',
        label: 'Vodacom',
        style: 'vodacom',
      },
      {
        prefixes: [
          '83', '73', '78', '810', '69',
          '603', '604', '605', '630', '631', '632', '633', '634', '635',
          '640', '655', '656', '657', '710', '717', '718', '719',
        ],
        key: 'mtn',
        label: 'MTN',
        style: 'mtn',
      },
      {
        prefixes: [
          '84', '74',
          '610', '611', '612', '613', '615', '616', '617', '618', '619',
          '641', '642', '643', '644', '645', '650', '651', '652', '653',
        ],
        key: 'cellc',
        label: 'Cell C',
        style: 'cellc',
      },
      {
        prefixes: [
          '614', '658', '659', '670', '671', '672', '676', '677', '678', '679',
          '680', '681', '682', '683', '684', '685',
          '811', '812', '813', '814', '815', '817',
        ],
        key: 'telkom',
        label: 'Telkom',
        style: 'telkom',
      },
    ],
  },
  // South Sudan (+211)
  '211': {
    name: 'South Sudan',
    shortName: 'S. Sudan',
    rules: [
      { prefixes: ['92'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['91'], key: 'zain', label: 'Zain', style: 'zain' },
      { prefixes: ['98'], key: 'digitel', label: 'Digitel', style: 'intl' },
    ],
  },
  // DR Congo (+243)
  '243': {
    name: 'DR Congo',
    shortName: 'DRC',
    rules: [
      { prefixes: ['81', '82', '83'], key: 'vodacom', label: 'Vodacom', style: 'vodacom' },
      { prefixes: ['84', '85', '89', '91', '92', '93'], key: 'orange', label: 'Orange', style: 'orange' },
      { prefixes: ['97', '98', '99'], key: 'airtel', label: 'Airtel', style: 'airtel' },
      { prefixes: ['90', '95'], key: 'africell', label: 'Africell', style: 'africell' },
    ],
  },
  // Zambia (+260)
  '260': {
    name: 'Zambia',
    shortName: 'Zambia',
    rules: [
      { prefixes: ['96', '76'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['97', '77'], key: 'airtel', label: 'Airtel', style: 'airtel' },
      { prefixes: ['95', '75'], key: 'zamtel', label: 'Zamtel', style: 'telkom' },
    ],
  },
  // Burundi (+257)
  '257': {
    name: 'Burundi',
    shortName: 'Burundi',
    rules: [
      { prefixes: ['61', '62', '65', '67', '68', '69'], key: 'lumitel', label: 'Lumitel', style: 'halotel' },
      { prefixes: ['71', '72', '75', '76', '79'], key: 'econet', label: 'Econet Leo', style: 'intl' },
    ],
  },
  // Zimbabwe (+263)
  '263': {
    name: 'Zimbabwe',
    shortName: 'Zimbabwe',
    rules: [
      { prefixes: ['77', '78'], key: 'econet', label: 'Econet', style: 'tigo' },
      { prefixes: ['71'], key: 'netone', label: 'NetOne', style: 'orange' },
      { prefixes: ['73'], key: 'telecel', label: 'Telecel', style: 'telecel' },
    ],
  },
  // Malawi (+265)
  '265': {
    name: 'Malawi',
    shortName: 'Malawi',
    rules: [
      { prefixes: ['99', '98'], key: 'airtel', label: 'Airtel', style: 'airtel' },
      { prefixes: ['88', '89'], key: 'tnm', label: 'TNM', style: 'telkom' },
    ],
  },
  // Cameroon (+237)
  '237': {
    name: 'Cameroon',
    shortName: 'Cameroon',
    rules: [
      { prefixes: ['67', '68', '650', '651', '652', '653', '654'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['69', '655', '656', '657', '658', '659'], key: 'orange', label: 'Orange', style: 'orange' },
      { prefixes: ['66'], key: 'nexttel', label: 'Nexttel', style: 'intl' },
    ],
  },
  // Côte d'Ivoire (+225)
  '225': {
    name: "Côte d'Ivoire",
    shortName: 'CI',
    rules: [
      { prefixes: ['05'], key: 'mtn', label: 'MTN', style: 'mtn' },
      { prefixes: ['07'], key: 'orange', label: 'Orange', style: 'orange' },
      { prefixes: ['01'], key: 'moov', label: 'Moov', style: 'tigo' },
    ],
  },
};

/**
 * Fallback country calling codes so contacts from anywhere in the world
 * (including countries with full number portability) still get labeled & filterable.
 */
const INTERNATIONAL_COUNTRY_NAMES: Record<string, string> = {
  '1': 'USA/CA',
  '7': 'Russia/KZ',
  '20': 'Egypt',
  '27': 'S. Africa',
  '30': 'Greece',
  '31': 'Netherlands',
  '32': 'Belgium',
  '33': 'France',
  '34': 'Spain',
  '39': 'Italy',
  '41': 'Switzerland',
  '44': 'UK',
  '45': 'Denmark',
  '46': 'Sweden',
  '47': 'Norway',
  '48': 'Poland',
  '49': 'Germany',
  '52': 'Mexico',
  '55': 'Brazil',
  '60': 'Malaysia',
  '61': 'Australia',
  '62': 'Indonesia',
  '63': 'Philippines',
  '64': 'New Zealand',
  '65': 'Singapore',
  '66': 'Thailand',
  '81': 'Japan',
  '82': 'S. Korea',
  '86': 'China',
  '90': 'Turkey',
  '91': 'India',
  '92': 'Pakistan',
  '94': 'Sri Lanka',
  '95': 'Myanmar',
  '211': 'S. Sudan',
  '212': 'Morocco',
  '213': 'Algeria',
  '216': 'Tunisia',
  '218': 'Libya',
  '220': 'Gambia',
  '221': 'Senegal',
  '225': 'CI',
  '229': 'Benin',
  '231': 'Liberia',
  '232': 'Sierra Leone',
  '233': 'Ghana',
  '234': 'Nigeria',
  '237': 'Cameroon',
  '242': 'Congo',
  '243': 'DRC',
  '244': 'Angola',
  '249': 'Sudan',
  '250': 'Rwanda',
  '251': 'Ethiopia',
  '252': 'Somalia',
  '254': 'Kenya',
  '255': 'Tanzania',
  '256': 'Uganda',
  '257': 'Burundi',
  '258': 'Mozambique',
  '260': 'Zambia',
  '263': 'Zimbabwe',
  '264': 'Namibia',
  '265': 'Malawi',
  '267': 'Botswana',
  '351': 'Portugal',
  '353': 'Ireland',
  '358': 'Finland',
  '380': 'Ukraine',
  '880': 'Bangladesh',
  '966': 'Saudi Arabia',
  '971': 'UAE',
  '972': 'Israel',
  '974': 'Qatar',
};

const KNOWN_CODES_SORTED = Array.from(
  new Set([...Object.keys(COUNTRY_CARRIERS), ...Object.keys(INTERNATIONAL_COUNTRY_NAMES)])
).sort((a, b) => b.length - a.length);

const TIMEZONE_TO_COUNTRY_CODE: Record<string, string> = {
  'Africa/Kampala': '256',
  'Africa/Nairobi': '254',
  'Africa/Dar_es_Salaam': '255',
  'Africa/Kigali': '250',
  'Africa/Lagos': '234',
  'Africa/Accra': '233',
  'Africa/Johannesburg': '27',
  'Africa/Juba': '211',
  'Africa/Kinshasa': '243',
  'Africa/Lubumbashi': '243',
  'Africa/Lusaka': '260',
  'Africa/Bujumbura': '257',
  'Africa/Harare': '263',
  'Africa/Blantyre': '265',
  'Africa/Douala': '237',
  'Africa/Abidjan': '225',
  'Europe/London': '44',
  'Asia/Kolkata': '91',
  'Asia/Dubai': '971',
  'America/New_York': '1',
  'America/Chicago': '1',
  'America/Denver': '1',
  'America/Los_Angeles': '1',
  'America/Toronto': '1',
};

function matchCountryCode(digitsNoPlus: string): string {
  for (const code of KNOWN_CODES_SORTED) {
    if (digitsNoPlus.startsWith(code) && digitsNoPlus.length >= code.length + 6) {
      return code;
    }
  }
  return '';
}

function matchCarrierInCountry(countryCode: string, nsn: string): DetectedCarrier | null {
  const cfg = COUNTRY_CARRIERS[countryCode];
  if (!cfg) return null;
  let bestRule: PrefixRule | null = null;
  let bestLen = 0;
  for (const rule of cfg.rules) {
    for (const p of rule.prefixes) {
      if (nsn.startsWith(p) && p.length > bestLen) {
        bestLen = p.length;
        bestRule = rule;
      }
    }
  }
  if (!bestRule) return null;
  return {
    key: bestRule.key,
    label: bestRule.label,
    countryCode,
    countryName: cfg.name,
    style: bestRule.style,
  };
}

/**
 * Infer the most likely local country calling code (100% offline):
 * 1) Majority explicit international prefix across the user's contacts
 * 2) Business profile phone prefix hint
 * 3) Device timezone hint
 * 4) Default fallback ('256' Uganda)
 */
export function inferDefaultCountryCode(
  phones: string[],
  profilePhoneHint = ''
): string {
  const counts = new Map<string, number>();
  for (const raw of phones) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    let intlDigits = '';
    if (trimmed.startsWith('+')) {
      intlDigits = trimmed.replace(/[^\d]/g, '');
    } else if (trimmed.startsWith('00')) {
      intlDigits = trimmed.replace(/[^\d]/g, '').slice(2);
    } else {
      continue;
    }
    const cc = matchCountryCode(intlDigits);
    if (cc) counts.set(cc, (counts.get(cc) || 0) + 1);
  }
  let topCode = '';
  let topCount = 0;
  counts.forEach((cnt, code) => {
    if (cnt > topCount) {
      topCount = cnt;
      topCode = code;
    }
  });
  if (topCode) return topCode;

  const hintTrimmed = String(profilePhoneHint || '').trim();
  if (hintTrimmed) {
    const hintDigits = hintTrimmed.replace(/[^\d]/g, '');
    const hintNoIntl = hintTrimmed.startsWith('00') ? hintDigits.slice(2) : hintDigits;
    const cc = matchCountryCode(hintNoIntl);
    if (cc) return cc;
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY_CODE[tz]) {
      return TIMEZONE_TO_COUNTRY_CODE[tz];
    }
  } catch {}

  return '256';
}

export function detectPhoneCarrier(rawPhone: string, defaultCountryCode = '256'): DetectedCarrier {
  const trimmed = String(rawPhone || '').trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits || digits.length < 6) {
    return { key: 'other', label: 'Other', countryCode: '', countryName: '', style: 'other' };
  }

  let countryCode = '';
  let nsn = '';

  if (trimmed.startsWith('+')) {
    countryCode = matchCountryCode(digits);
    if (countryCode) nsn = digits.slice(countryCode.length);
  } else if (digits.startsWith('00') && digits.length >= 9) {
    const after = digits.slice(2);
    countryCode = matchCountryCode(after);
    if (countryCode) nsn = after.slice(countryCode.length);
  } else if (digits.startsWith('0')) {
    countryCode = defaultCountryCode;
    nsn = digits.slice(1);
  } else {
    // Check if it already begins with a known country code (e.g. 256771234567)
    const maybeCc = matchCountryCode(digits);
    if (maybeCc && digits.length >= maybeCc.length + 8) {
      countryCode = maybeCc;
      nsn = digits.slice(maybeCc.length);
    } else {
      countryCode = defaultCountryCode;
      nsn = digits;
    }
  }

  if (countryCode) {
    const carrier = matchCarrierInCountry(countryCode, nsn);
    if (carrier) return carrier;
    const countryLabel =
      COUNTRY_CARRIERS[countryCode]?.shortName ||
      INTERNATIONAL_COUNTRY_NAMES[countryCode] ||
      `+${countryCode}`;
    return {
      key: `cc_${countryCode}`,
      label: countryLabel,
      countryCode,
      countryName: INTERNATIONAL_COUNTRY_NAMES[countryCode] || countryLabel,
      style: 'intl',
    };
  }

  return { key: 'other', label: 'Other', countryCode: '', countryName: '', style: 'other' };
}

export function getCarrierBadgeClasses(style: CarrierBadgeStyle): string {
  switch (style) {
    case 'mtn':
      return 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300';
    case 'airtel':
    case 'telecel':
      return 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300';
    case 'safaricom':
    case 'glo':
    case '9mobile':
      return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
    case 'vodacom':
      return 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300';
    case 'tigo':
    case 'utel':
    case 'telkom':
      return 'bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300';
    case 'orange':
    case 'halotel':
      return 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300';
    case 'zain':
    case 'africell':
    case 'lyca':
      return 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300';
    case 'cellc':
      return 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200';
    case 'intl':
      return 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
  }
}

export function getCarrierActiveTabClasses(style: CarrierBadgeStyle): string {
  switch (style) {
    case 'mtn':
      return 'bg-amber-400 text-slate-950 border-amber-400 shadow-2xs';
    case 'airtel':
    case 'telecel':
      return 'bg-rose-600 text-white border-rose-600 shadow-2xs';
    case 'safaricom':
    case 'glo':
    case '9mobile':
      return 'bg-emerald-600 text-white border-emerald-600 shadow-2xs';
    case 'vodacom':
      return 'bg-red-600 text-white border-red-600 shadow-2xs';
    case 'tigo':
    case 'utel':
    case 'telkom':
      return 'bg-sky-600 text-white border-sky-600 shadow-2xs';
    case 'orange':
    case 'halotel':
      return 'bg-orange-500 text-white border-orange-500 shadow-2xs';
    case 'zain':
    case 'africell':
    case 'lyca':
      return 'bg-violet-600 text-white border-violet-600 shadow-2xs';
    case 'cellc':
      return 'bg-slate-800 text-white border-slate-800 shadow-2xs';
    default:
      return 'bg-teal-600 text-white border-teal-600 shadow-2xs';
  }
}

export function getCarrierDotClasses(style: CarrierBadgeStyle): string {
  switch (style) {
    case 'mtn':
      return 'bg-amber-400';
    case 'airtel':
    case 'telecel':
      return 'bg-rose-600';
    case 'safaricom':
    case 'glo':
    case '9mobile':
      return 'bg-emerald-500';
    case 'vodacom':
      return 'bg-red-600';
    case 'tigo':
    case 'utel':
    case 'telkom':
      return 'bg-sky-500';
    case 'orange':
    case 'halotel':
      return 'bg-orange-500';
    case 'zain':
    case 'africell':
    case 'lyca':
      return 'bg-violet-500';
    case 'cellc':
      return 'bg-slate-600';
    default:
      return 'bg-teal-500';
  }
}
