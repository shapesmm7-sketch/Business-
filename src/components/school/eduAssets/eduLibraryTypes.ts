import { DiagramLabelMode } from '../schoolExamTypes';

export type EducationBand = 'nursery' | 'primary' | 'secondary' | 'tertiary';

export type InstitutionTypeTag =
  | 'nursery_kg'
  | 'primary_school'
  | 'secondary_school'
  | 'university'
  | 'technical_college'
  | 'vocational_institute'
  | 'professional_training';

export type DiagramType =
  | 'illustration'
  | 'diagram'
  | 'chart'
  | 'graph'
  | 'map'
  | 'schematic'
  | 'technical_drawing'
  | 'geometry'
  | 'apparatus'
  | 'symbol_chart';

export interface EducationalImageItem {
  id: string;
  name: string;
  altNames?: string[];
  subject: string;
  topics: string[];
  subtopic?: string;
  bands: EducationBand[];
  classes?: string[];
  institutionTypes?: InstitutionTypeTag[];
  diagramType?: DiagramType;
  keywords: string[];
  supportsLabels: boolean;
  caption: string;
  /** 'builtin' SVG renderer or 'r2_remote' asset served via Cloudflare R2 + D1 */
  source?: 'builtin' | 'r2_remote';
  remoteUrls?: {
    unlabelled: string;
    labelled?: string | null;
    letter?: string | null;
  };
  renderSvg: (mode: DiagramLabelMode) => string;
}

export interface CatalogueSubjectDef {
  subject: string;
  bands: EducationBand[];
  institutionTypes: InstitutionTypeTag[];
  expectedTopics: string[];
}

export interface CoverageGapItem {
  subject: string;
  topic: string;
  bands: EducationBand[];
  count: number;
  status: 'covered' | 'partial' | 'missing';
}

export interface CoverageReport {
  totalIllustrations: number;
  builtinCount: number;
  remoteCount: number;
  labelSupportedCount: number;
  byBand: Record<EducationBand, number>;
  byInstitution: Record<InstitutionTypeTag, number>;
  bySubject: Array<{ subject: string; count: number; expectedTopics: number; coveredTopics: number }>;
  byDiagramType: Record<string, number>;
  gaps: CoverageGapItem[];
  missingCount: number;
  partialCount: number;
  coveredTopicCount: number;
  totalExpectedTopics: number;
}

export interface EduAssetRecord {
  id: string;
  name: string;
  altNames: string[];
  subject: string;
  topic: string;
  subtopic: string;
  educationalLevels: string[];
  classes: string[];
  institutionTypes: string[];
  keywords: string[];
  diagramType: string;
  supportsLabels: boolean;
  caption: string;
  urlUnlabelled: string | null;
  urlLabelled: string | null;
  urlLetter: string | null;
  mimeType: string;
  sourceType: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
}

export interface MissingIllustrationRequest {
  id: string;
  requestedName: string;
  subject: string;
  className: string;
  institutionType: string;
  topic: string;
  notes: string;
  status: 'open' | 'fulfilled' | 'dismissed';
  requestedByEmail: string | null;
  requestedByName: string | null;
  fulfilledAssetId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const wrapSvg = (body: string, w = 420, h = 260) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Arial, sans-serif"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`;

export function lbl(
  mode: DiagramLabelMode,
  x: number,
  y: number,
  text: string,
  letter: string,
  px?: number,
  py?: number,
  anchor: 'start' | 'middle' | 'end' = 'start'
): string {
  if (mode === 'unlabelled') {
    if (px !== undefined && py !== undefined) {
      return `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="#64748b" stroke-width="1.2" stroke-dasharray="3 2"/><circle cx="${px}" cy="${py}" r="2.5" fill="#334155"/>`;
    }
    return '';
  }
  const shown = mode === 'letter_labelled' ? letter : text;
  const line =
    px !== undefined && py !== undefined
      ? `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="#334155" stroke-width="1.3"/><circle cx="${px}" cy="${py}" r="2.5" fill="#0f172a"/>`
      : '';
  const tx = anchor === 'start' ? x + 5 : anchor === 'end' ? x - 5 : x;
  const ty = anchor === 'middle' ? y - 5 : y + 4;
  return `${line}<text x="${tx}" y="${ty}" font-size="${mode === 'letter_labelled' ? 14 : 11}" font-weight="${mode === 'letter_labelled' ? 800 : 700}" fill="#0f172a" text-anchor="${anchor}">${shown}</text>`;
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function inferBandFromClass(className?: string): EducationBand | null {
  const s = String(className || '').toLowerCase();
  if (!s.trim()) return null;
  if (/\b(nursery|baby|middle|top|kg|kindergarten|pre[\s-]*primary|pp\s*\d|daycare|ecde|reception)\b/.test(s)) {
    return 'nursery';
  }
  if (/\b(p\.?\s*[1-7]|primary\s*[1-7]|grade\s*[1-6]|std\s*[1-6]|standard\s*[1-6])\b/.test(s)) {
    return 'primary';
  }
  if (/\b(s\.?\s*[1-6]|senior\s*[1-6]|form\s*[1-6]|secondary|o[\s-]*level|a[\s-]*level|grade\s*(7|8|9|10|11|12))\b/.test(s)) {
    return 'secondary';
  }
  if (/\b(year\s*[1-5]|uni|university|college|diploma|degree|certificate|vocational|technical|ncc|nd|b\.?\s*sc|b\.?\s*eng|hnd)\b/.test(s)) {
    return 'tertiary';
  }
  return null;
}

export function defaultClassesForBands(bands: EducationBand[]): string[] {
  const out: string[] = [];
  if (bands.includes('nursery')) out.push('Baby', 'Middle', 'Top', 'Kindergarten');
  if (bands.includes('primary')) out.push('P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7');
  if (bands.includes('secondary')) out.push('S1', 'S2', 'S3', 'S4', 'S5', 'S6');
  if (bands.includes('tertiary')) out.push('Year 1', 'Year 2', 'Year 3', 'Diploma', 'Certificate');
  return out;
}

export function defaultInstitutionsForBands(bands: EducationBand[]): InstitutionTypeTag[] {
  const set = new Set<InstitutionTypeTag>();
  if (bands.includes('nursery')) set.add('nursery_kg');
  if (bands.includes('primary')) set.add('primary_school');
  if (bands.includes('secondary')) set.add('secondary_school');
  if (bands.includes('tertiary')) {
    set.add('university');
    set.add('technical_college');
    set.add('vocational_institute');
    set.add('professional_training');
  }
  return Array.from(set);
}

/**
 * Comprehensive curriculum taxonomy across Nursery, P1–P7, S1–S6,
 * Universities, Technical Colleges, Vocational & Professional Institutions.
 * Used to measure honest coverage and surface missing/incomplete topics.
 */
export const EDUCATION_CATALOGUE: CatalogueSubjectDef[] = [
  {
    subject: 'English & Languages',
    bands: ['nursery', 'primary', 'secondary'],
    institutionTypes: ['nursery_kg', 'primary_school', 'secondary_school'],
    expectedTopics: ['Alphabet & Phonics', 'Fruits & Food', 'Objects & Classroom', 'Family & People', 'Grammar & Parts of Speech', 'Punctuation', 'Story Structure', 'Letter Writing', 'Local Languages'],
  },
  {
    subject: 'Mathematics',
    bands: ['nursery', 'primary', 'secondary', 'tertiary'],
    institutionTypes: ['nursery_kg', 'primary_school', 'secondary_school', 'university'],
    expectedTopics: ['Shapes & Colours', 'Counting & Numbers', 'Time & Clocks', 'Fractions', 'Money & Currency', 'Measurement & Scales', 'Geometry & Angles', 'Triangles & Polygons', 'Circles', 'Sets & Venn Diagrams', 'Graphs & Coordinates', 'Statistics & Probability', 'Trigonometry', '3D Solids', 'Bearings', 'Calculus Curves'],
  },
  {
    subject: 'General Science',
    bands: ['nursery', 'primary'],
    institutionTypes: ['nursery_kg', 'primary_school'],
    expectedTopics: ['Animals & Birds', 'Insects', 'Plants & Trees', 'Fruits & Vegetables', 'Human Body & Senses', 'Food Chains', 'Weather & Water Cycle', 'Simple Machines', 'Health & Hygiene', 'Soil & Environment'],
  },
  {
    subject: 'Biology',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university', 'professional_training'],
    expectedTopics: ['Cell Structure', 'Microorganisms', 'Plant Anatomy', 'Flowers & Reproduction', 'Human Heart & Circulation', 'Respiratory System', 'Digestive System', 'Excretion & Kidney', 'Eye & Ear', 'Nervous System', 'Skin & Homeostasis', 'Genetics & DNA', 'Cell Division', 'Ecology & Cycles', 'Microscopy'],
  },
  {
    subject: 'Chemistry',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university'],
    expectedTopics: ['Laboratory Apparatus', 'Separation Techniques', 'Titration', 'Atomic Structure', 'Periodic Table', 'Acids Bases & pH', 'Electrolysis', 'Gas Preparation', 'Energy Profiles', 'Organic Structures'],
  },
  {
    subject: 'Physics',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university', 'technical_college'],
    expectedTopics: ['Electric Circuits', 'Circuit Symbols', 'Optics & Lenses', 'Mirrors & Dispersion', 'Waves & Sound', 'Forces & Motion', 'Simple Machines & Pulleys', 'Magnetism', 'Measurement & Pressure', 'Heat & Thermodynamics', 'Nuclear Physics'],
  },
  {
    subject: 'Geography',
    bands: ['primary', 'secondary', 'tertiary'],
    institutionTypes: ['primary_school', 'secondary_school', 'university'],
    expectedTopics: ['Maps & Compass', 'Uganda & East Africa', 'Contours & Relief', 'Rivers & Landforms', 'Mountains & Volcanoes', 'Weather Instruments', 'Rainfall & Winds', 'Earth & Eclipses', 'Settlement Patterns', 'World Continents'],
  },
  {
    subject: 'History & Social Studies',
    bands: ['primary', 'secondary'],
    institutionTypes: ['primary_school', 'secondary_school'],
    expectedTopics: ['Timelines', 'Transport', 'Shelter & Houses', 'Traditional Tools', 'Family & Community', 'Civic Symbols', 'Historical Maps'],
  },
  {
    subject: 'Religious Education',
    bands: ['primary', 'secondary'],
    institutionTypes: ['primary_school', 'secondary_school'],
    expectedTopics: ['Religious Symbols', 'Places of Worship', 'Moral Values & Community'],
  },
  {
    subject: 'Agriculture',
    bands: ['primary', 'secondary', 'tertiary'],
    institutionTypes: ['primary_school', 'secondary_school', 'technical_college', 'vocational_institute'],
    expectedTopics: ['Soil Profile', 'Farming Tools', 'Crop Implements', 'Sprayers & Irrigation', 'Livestock Housing', 'Dairy & Post-Harvest'],
  },
  {
    subject: 'Computer Studies & ICT',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university', 'technical_college', 'vocational_institute'],
    expectedTopics: ['Computer Hardware', 'CPU Architecture', 'Network Topologies', 'OSI Model', 'Database & ER Diagrams', 'Flowcharts & Algorithms', 'Client-Server Systems'],
  },
  {
    subject: 'Technical Drawing & Engineering',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university', 'technical_college', 'vocational_institute'],
    expectedTopics: ['Isometric Drawing', 'Orthographic Projection', 'Gears & Mechanisms', 'Screw Threads', 'Bearings', 'Beams & Loads', 'Hydraulics', 'Welding Joints'],
  },
  {
    subject: 'Construction & Architecture',
    bands: ['tertiary'],
    institutionTypes: ['university', 'technical_college', 'vocational_institute'],
    expectedTopics: ['Brick Bonds', 'Foundations', 'Roof Trusses', 'Walls & Cavity', 'Staircases', 'Floor Plans', 'Plumbing & Drainage', 'Septic Tank'],
  },
  {
    subject: 'Electrical Installation & Electronics',
    bands: ['tertiary'],
    institutionTypes: ['university', 'technical_college', 'vocational_institute'],
    expectedTopics: ['Domestic Wiring', 'Lighting Switches', 'Transformers', 'Motors & Generators', 'Diodes & LEDs', 'Rectifiers', 'Transistors', 'Resistors & Colour Code', 'Logic Gates', 'Wheatstone Bridge'],
  },
  {
    subject: 'Automotive Engineering',
    bands: ['tertiary'],
    institutionTypes: ['technical_college', 'vocational_institute'],
    expectedTopics: ['Four-Stroke Engine', 'Braking System', 'Gearbox & Transmission', 'Cooling System', 'Ignition System', 'Suspension System'],
  },
  {
    subject: 'Hospitality & Tourism',
    bands: ['tertiary'],
    institutionTypes: ['technical_college', 'vocational_institute', 'professional_training'],
    expectedTopics: ['Table Setting', 'Kitchen Layout', 'Culinary Tools', 'Housekeeping & Room Plan'],
  },
  {
    subject: 'Business, Economics & Accounting',
    bands: ['secondary', 'tertiary'],
    institutionTypes: ['secondary_school', 'university', 'professional_training'],
    expectedTopics: ['Supply & Demand Curve', 'Org Chart', 'Financial Charts'],
  },
];

export const BAND_LABELS: Record<EducationBand, string> = {
  nursery: 'Nursery / Kindergarten',
  primary: 'Primary (P1–P7)',
  secondary: 'Secondary (S1–S6)',
  tertiary: 'University / Technical / Vocational',
};

export const INSTITUTION_LABELS: Record<InstitutionTypeTag, string> = {
  nursery_kg: 'Nursery & Kindergarten',
  primary_school: 'Primary School (P1–P7)',
  secondary_school: 'Secondary School (S1–S6)',
  university: 'University',
  technical_college: 'Technical College',
  vocational_institute: 'Vocational Institute',
  professional_training: 'Professional Training',
};
