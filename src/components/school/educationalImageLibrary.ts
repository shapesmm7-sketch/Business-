import {
  CoverageReport,
  DiagramType,
  EDUCATION_CATALOGUE,
  EducationBand,
  EducationalImageItem,
  InstitutionTypeTag,
  defaultClassesForBands,
  defaultInstitutionsForBands,
  inferBandFromClass,
  lbl,
  svgToDataUrl,
  wrapSvg,
} from './eduAssets/eduLibraryTypes';
import { PACK_NURSERY_PRIMARY } from './eduAssets/packNurseryPrimary';
import { PACK_SECONDARY_SCIENCE_MATH } from './eduAssets/packSecondaryScienceMath';
import { PACK_GEO_HIST_SOCIAL_RE } from './eduAssets/packGeoHistSocialRe';
import { PACK_TERTIARY_TECHNICAL } from './eduAssets/packTertiaryTechnical';

export type {
  CoverageReport,
  DiagramType,
  EducationBand,
  EducationalImageItem,
  InstitutionTypeTag,
};
export { EDUCATION_CATALOGUE, inferBandFromClass, svgToDataUrl };

const STARTER_EDUCATIONAL_IMAGES: EducationalImageItem[] = [
  // =========================================================================
  // NURSERY / PRE-PRIMARY & EARLY PRIMARY
  // =========================================================================
  {
    id: 'nur-apple',
    name: 'Apple',
    subject: 'Nursery / English / Science',
    topics: ['Fruits', 'Counting', 'Colours', 'Healthy Food'],
    bands: ['nursery', 'primary'],
    keywords: ['fruit', 'red', 'food', 'plant', 'count', 'object'],
    supportsLabels: true,
    caption: 'Fig: Apple',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M210,80 C165,65 130,105 140,155 C148,195 178,220 210,208 C242,220 272,195 280,155 C290,105 255,65 210,80 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="3"/>
        <path d="M210,82 Q212,52 222,42" fill="none" stroke="#78350f" stroke-width="5" stroke-linecap="round"/>
        <path d="M214,62 Q245,35 262,58 Q238,76 214,62 Z" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <path d="M168,112 Q158,136 164,158" fill="none" stroke="#fecaca" stroke-width="5" stroke-linecap="round" opacity="0.7"/>
        ${lbl(mode, 285, 52, 'Leaf', 'A', 248, 56)}
        ${lbl(mode, 145, 50, 'Stem', 'B', 214, 52, 'end')}
        ${lbl(mode, 305, 150, 'Skin', 'C', 274, 150)}
      `),
  },
  {
    id: 'nur-sun',
    name: 'Sun',
    subject: 'Nursery / Science / Geography',
    topics: ['Weather', 'Day and Night', 'Light', 'Solar'],
    bands: ['nursery', 'primary'],
    keywords: ['weather', 'day', 'light', 'heat', 'sky', 'star'],
    supportsLabels: false,
    caption: 'Fig: The Sun',
    renderSvg: () =>
      wrapSvg(`
        <g stroke="#f59e0b" stroke-width="6" stroke-linecap="round">
          <line x1="210" y1="26" x2="210" y2="58"/><line x1="210" y1="202" x2="210" y2="234"/>
          <line x1="106" y1="130" x2="138" y2="130"/><line x1="282" y1="130" x2="314" y2="130"/>
          <line x1="137" y1="57" x2="159" y2="79"/><line x1="261" y1="181" x2="283" y2="203"/>
          <line x1="283" y1="57" x2="261" y2="79"/><line x1="159" y1="181" x2="137" y2="203"/>
        </g>
        <circle cx="210" cy="130" r="56" fill="#fde047" stroke="#d97706" stroke-width="4"/>
      `),
  },
  {
    id: 'nur-clock',
    name: 'Analogue Clock Face',
    subject: 'Mathematics / Nursery',
    topics: ['Time', 'Telling Time', 'Measurement', 'Numbers'],
    bands: ['nursery', 'primary'],
    keywords: ['clock', 'time', 'hour', 'minute', 'watch', 'numbers'],
    supportsLabels: true,
    caption: 'Fig: Clock Face',
    renderSvg: (mode) => {
      const nums = Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const ang = ((n * 30 - 90) * Math.PI) / 180;
        const x = 210 + Math.cos(ang) * 76;
        const y = 130 + Math.sin(ang) * 76 + 5;
        return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">${n}</text>`;
      }).join('');
      return wrapSvg(`
        <circle cx="210" cy="130" r="96" fill="#f8fafc" stroke="#0f172a" stroke-width="4"/>
        <circle cx="210" cy="130" r="88" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
        ${nums}
        <line x1="210" y1="130" x2="210" y2="72" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
        <line x1="210" y1="130" x2="255" y2="130" stroke="#0E6A33" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="210" cy="130" r="6" fill="#0f172a"/>
        ${lbl(mode, 322, 85, 'Minute hand', 'A', 212, 85)}
        ${lbl(mode, 322, 130, 'Hour hand', 'B', 252, 130)}
      `);
    },
  },
  {
    id: 'nur-house',
    name: 'Simple House',
    subject: 'Nursery / Social Studies',
    topics: ['Shelter', 'Home', 'Shapes', 'Drawing'],
    bands: ['nursery', 'primary'],
    keywords: ['house', 'home', 'building', 'roof', 'door', 'window', 'shelter'],
    supportsLabels: true,
    caption: 'Fig: A House',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="120,120 210,48 300,120" fill="#fca5a5" stroke="#7f1d1d" stroke-width="3"/>
        <rect x="138" y="120" width="144" height="102" fill="#fef3c7" stroke="#78350f" stroke-width="3"/>
        <rect x="192" y="162" width="36" height="60" fill="#92400e" stroke="#451a03" stroke-width="2.5"/>
        <circle cx="220" cy="194" r="3" fill="#fde047"/>
        <rect x="152" y="140" width="28" height="28" fill="#bae6fd" stroke="#0c4a6e" stroke-width="2"/>
        <rect x="240" y="140" width="28" height="28" fill="#bae6fd" stroke="#0c4a6e" stroke-width="2"/>
        <line x1="166" y1="140" x2="166" y2="168" stroke="#0c4a6e" stroke-width="1.5"/>
        <line x1="152" y1="154" x2="180" y2="154" stroke="#0c4a6e" stroke-width="1.5"/>
        <line x1="254" y1="140" x2="254" y2="168" stroke="#0c4a6e" stroke-width="1.5"/>
        <line x1="240" y1="154" x2="268" y2="154" stroke="#0c4a6e" stroke-width="1.5"/>
        ${lbl(mode, 320, 82, 'Roof', 'A', 260, 88)}
        ${lbl(mode, 320, 152, 'Window', 'B', 268, 152)}
        ${lbl(mode, 320, 198, 'Door', 'C', 228, 194)}
      `),
  },
  {
    id: 'nur-fish',
    name: 'Fish (External Parts)',
    subject: 'Biology / Science / Nursery',
    topics: ['Animals', 'Vertebrates', 'Aquatic Life', 'Living Things'],
    bands: ['nursery', 'primary', 'secondary'],
    keywords: ['fish', 'animal', 'fin', 'tail', 'gill', 'water', 'swim'],
    supportsLabels: true,
    caption: 'Fig: External Structure of a Fish',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="108,132 58,92 70,132 58,172" fill="#93c5fd" stroke="#1e3a8a" stroke-width="2.5"/>
        <ellipse cx="212" cy="132" rx="108" ry="52" fill="#bfdbfe" stroke="#1e3a8a" stroke-width="2.5"/>
        <polygon points="180,82 228,46 250,86" fill="#60a5fa" stroke="#1e3a8a" stroke-width="2.2"/>
        <polygon points="175,180 205,210 226,182" fill="#60a5fa" stroke="#1e3a8a" stroke-width="2.2"/>
        <path d="M256,96 Q242,132 256,168" fill="none" stroke="#1e3a8a" stroke-width="2.5"/>
        <circle cx="288" cy="118" r="7" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
        <circle cx="290" cy="118" r="3" fill="#0f172a"/>
        ${lbl(mode, 210, 28, 'Dorsal fin', 'A', 216, 62, 'middle')}
        ${lbl(mode, 58, 60, 'Tail fin', 'B', 74, 108, 'middle')}
        ${lbl(mode, 342, 108, 'Eye', 'C', 294, 118)}
        ${lbl(mode, 342, 152, 'Gill cover', 'D', 252, 144)}
        ${lbl(mode, 238, 232, 'Pelvic fin', 'E', 202, 198)}
      `),
  },

  // =========================================================================
  // MATHEMATICS & GEOMETRY
  // =========================================================================
  {
    id: 'math-right-triangle',
    name: 'Right-Angled Triangle',
    subject: 'Mathematics',
    topics: ['Geometry', 'Pythagoras', 'Trigonometry', 'Area'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['triangle', 'right angle', 'hypotenuse', 'pythagoras', 'sin', 'cos', 'tan', 'shape'],
    supportsLabels: true,
    caption: 'Fig: Right-Angled Triangle',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="110,200 110,60 310,200" fill="#f0fdf4" stroke="#0f172a" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="110" y="182" width="18" height="18" fill="none" stroke="#0f172a" stroke-width="1.8"/>
        <path d="M276,200 A34,34 0 0,1 282,180" fill="none" stroke="#0E6A33" stroke-width="2"/>
        ${lbl(mode, 96, 132, 'Opposite', 'a', undefined, undefined, 'end')}
        ${lbl(mode, 210, 224, 'Adjacent', 'b', undefined, undefined, 'middle')}
        ${lbl(mode, 222, 114, 'Hypotenuse', 'c', undefined, undefined, 'start')}
        ${mode !== 'unlabelled' ? `<text x="262" y="192" font-size="13" font-weight="700" fill="#0E6A33">θ</text>` : ''}
      `),
  },
  {
    id: 'math-circle-parts',
    name: 'Parts of a Circle',
    subject: 'Mathematics',
    topics: ['Geometry', 'Circles', 'Mensuration', 'Area & Circumference'],
    bands: ['primary', 'secondary'],
    keywords: ['circle', 'radius', 'diameter', 'chord', 'arc', 'centre', 'circumference'],
    supportsLabels: true,
    caption: 'Fig: Parts of a Circle',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="210" cy="130" r="88" fill="#f8fafc" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="122" y1="130" x2="298" y2="130" stroke="#0E6A33" stroke-width="2.2"/>
        <line x1="210" y1="130" x2="272" y2="68" stroke="#2563eb" stroke-width="2.2"/>
        <line x1="146" y1="190" x2="274" y2="190" stroke="#b45309" stroke-width="2.2"/>
        <circle cx="210" cy="130" r="4" fill="#0f172a"/>
        ${lbl(mode, 315, 62, 'Radius', 'A', 248, 92)}
        ${lbl(mode, 315, 130, 'Diameter', 'B', 284, 130)}
        ${lbl(mode, 315, 192, 'Chord', 'C', 252, 190)}
        ${lbl(mode, 100, 62, 'Circumference', 'D', 152, 65, 'end')}
        ${lbl(mode, 100, 128, 'Centre (O)', 'O', 207, 130, 'end')}
      `),
  },
  {
    id: 'math-parallel-transversal',
    name: 'Parallel Lines & Transversal',
    subject: 'Mathematics',
    topics: ['Angles', 'Geometry', 'Parallel Lines'],
    bands: ['primary', 'secondary'],
    keywords: ['parallel', 'angles', 'transversal', 'alternate', 'corresponding', 'geometry'],
    supportsLabels: true,
    caption: 'Fig: Parallel Lines Cut by a Transversal',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="60" y1="88" x2="360" y2="88" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="60" y1="176" x2="360" y2="176" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="130" y1="228" x2="290" y2="34" stroke="#0E6A33" stroke-width="2.5"/>
        <polygon points="318,88 308,82 308,94" fill="#0f172a"/>
        <polygon points="318,176 308,170 308,182" fill="#0f172a"/>
        ${lbl(mode, 256, 78, 'a', 'A')}
        ${lbl(mode, 212, 108, 'b', 'B')}
        ${lbl(mode, 184, 166, 'c', 'C')}
        ${lbl(mode, 144, 196, 'd', 'D')}
      `),
  },
  {
    id: 'math-venn-2',
    name: 'Venn Diagram (Two Sets)',
    subject: 'Mathematics',
    topics: ['Sets', 'Probability', 'Logic'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['venn', 'set', 'union', 'intersection', 'complement', 'probability'],
    supportsLabels: true,
    caption: 'Fig: Venn Diagram (Two Sets)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="44" y="34" width="332" height="192" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/>
        <circle cx="170" cy="132" r="68" fill="#dbeafe" fill-opacity="0.55" stroke="#1d4ed8" stroke-width="2.3"/>
        <circle cx="248" cy="132" r="68" fill="#dcfce7" fill-opacity="0.55" stroke="#0E6A33" stroke-width="2.3"/>
        ${lbl(mode, 62, 54, 'ε (Universal)', 'ε')}
        ${lbl(mode, 140, 134, 'Set A', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 209, 134, 'A∩B', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 278, 134, 'Set B', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-coordinate-plane',
    name: 'Cartesian Coordinate Plane',
    subject: 'Mathematics',
    topics: ['Algebra', 'Graphs', 'Coordinates', 'Linear Equations'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['cartesian', 'grid', 'axis', 'graph', 'coordinate', 'origin', 'plot'],
    supportsLabels: true,
    caption: 'Fig: Cartesian Plane',
    renderSvg: (mode) => {
      let grid = '';
      for (let x = 90; x <= 330; x += 24) {
        grid += `<line x1="${x}" y1="30" x2="${x}" y2="230" stroke="#cbd5e1" stroke-width="0.9"/>`;
      }
      for (let y = 30; y <= 230; y += 25) {
        grid += `<line x1="90" y1="${y}" x2="330" y2="${y}" stroke="#cbd5e1" stroke-width="0.9"/>`;
      }
      return wrapSvg(`
        ${grid}
        <line x1="80" y1="130" x2="344" y2="130" stroke="#0f172a" stroke-width="2.2"/>
        <line x1="210" y1="238" x2="210" y2="20" stroke="#0f172a" stroke-width="2.2"/>
        <polygon points="348,130 338,125 338,135" fill="#0f172a"/>
        <polygon points="210,16 205,26 215,26" fill="#0f172a"/>
        ${lbl(mode, 352, 134, 'x', 'X')}
        ${lbl(mode, 218, 24, 'y', 'Y')}
        ${lbl(mode, 198, 146, 'O (0,0)', 'O', undefined, undefined, 'end')}
      `);
    },
  },
  {
    id: 'math-cylinder',
    name: 'Cylinder (3D Solid)',
    subject: 'Mathematics',
    topics: ['Mensuration', 'Volume', 'Surface Area', '3D Shapes'],
    bands: ['primary', 'secondary'],
    keywords: ['cylinder', 'volume', 'solid', '3d', 'radius', 'height', 'shape'],
    supportsLabels: true,
    caption: 'Fig: Right Circular Cylinder',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M140,70 L140,192 A70,22 0 0,0 280,192 L280,70" fill="#f1f5f9" stroke="#0f172a" stroke-width="2.5"/>
        <ellipse cx="210" cy="70" rx="70" ry="22" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M140,192 A70,22 0 0,1 280,192" fill="none" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5 4"/>
        <line x1="210" y1="70" x2="280" y2="70" stroke="#0E6A33" stroke-width="2"/>
        <circle cx="210" cy="70" r="3" fill="#0f172a"/>
        <line x1="302" y1="70" x2="302" y2="192" stroke="#2563eb" stroke-width="1.8"/>
        <line x1="296" y1="70" x2="308" y2="70" stroke="#2563eb" stroke-width="1.8"/>
        <line x1="296" y1="192" x2="308" y2="192" stroke="#2563eb" stroke-width="1.8"/>
        ${lbl(mode, 245, 58, 'Radius (r)', 'r', undefined, undefined, 'middle')}
        ${lbl(mode, 314, 134, 'Height (h)', 'h')}
      `),
  },

  // =========================================================================
  // BIOLOGY
  // =========================================================================
  {
    id: 'bio-plant-cell',
    name: 'Plant Cell',
    subject: 'Biology',
    topics: ['Cell Structure', 'Cells', 'Living Organisms', 'Botany'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['plant', 'cell', 'wall', 'membrane', 'nucleus', 'vacuole', 'chloroplast', 'cytoplasm'],
    supportsLabels: true,
    caption: 'Fig: Structure of a Plant Cell',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="85" y="42" width="210" height="176" rx="18" fill="#bbf7d0" stroke="#14532d" stroke-width="5"/>
        <rect x="97" y="54" width="186" height="152" rx="12" fill="#f0fdf4" stroke="#15803d" stroke-width="2"/>
        <ellipse cx="195" cy="130" rx="52" ry="38" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <circle cx="136" cy="96" r="21" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
        <circle cx="136" cy="96" r="7" fill="#92400e"/>
        <ellipse cx="134" cy="164" rx="16" ry="8" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="250" cy="84" rx="16" ry="8" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
        <ellipse cx="254" cy="176" rx="15" ry="7" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
        ${lbl(mode, 316, 56, 'Cell wall', 'A', 292, 58)}
        ${lbl(mode, 316, 86, 'Chloroplast', 'B', 264, 84)}
        ${lbl(mode, 316, 128, 'Vacuole', 'C', 244, 128)}
        ${lbl(mode, 316, 168, 'Cytoplasm', 'D', 268, 152)}
        ${lbl(mode, 64, 96, 'Nucleus', 'E', 116, 96, 'end')}
        ${lbl(mode, 64, 164, 'Cell membrane', 'F', 98, 164, 'end')}
      `),
  },
  {
    id: 'bio-animal-cell',
    name: 'Animal Cell',
    subject: 'Biology',
    topics: ['Cell Structure', 'Cells', 'Living Organisms'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['animal', 'cell', 'nucleus', 'membrane', 'cytoplasm', 'mitochondrion'],
    supportsLabels: true,
    caption: 'Fig: Structure of an Animal Cell',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M110,126 C108,68 158,42 214,48 C272,54 300,90 296,134 C292,184 246,214 192,208 C142,202 112,172 110,126 Z" fill="#fef3c7" stroke="#92400e" stroke-width="3"/>
        <circle cx="196" cy="128" r="28" fill="#fed7aa" stroke="#c2410c" stroke-width="2"/>
        <circle cx="196" cy="128" r="9" fill="#9a3412"/>
        <ellipse cx="144" cy="96" rx="14" ry="7" fill="#fca5a5" stroke="#991b1b" stroke-width="1.5"/>
        <ellipse cx="246" cy="166" rx="15" ry="7" fill="#fca5a5" stroke="#991b1b" stroke-width="1.5"/>
        <circle cx="244" cy="94" r="6" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
        ${lbl(mode, 322, 76, 'Cell membrane', 'A', 284, 86)}
        ${lbl(mode, 322, 128, 'Nucleus', 'B', 224, 128)}
        ${lbl(mode, 322, 174, 'Mitochondrion', 'C', 260, 166)}
        ${lbl(mode, 80, 146, 'Cytoplasm', 'D', 132, 146, 'end')}
      `),
  },
  {
    id: 'bio-flower',
    name: 'Flower Structure',
    subject: 'Biology / Agriculture',
    topics: ['Reproduction in Plants', 'Flowering Plants', 'Pollination'],
    bands: ['primary', 'secondary'],
    keywords: ['flower', 'petal', 'sepal', 'stamen', 'anther', 'ovary', 'stigma', 'plant'],
    supportsLabels: true,
    caption: 'Fig: Vertical Section of a Flower',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="204" y="182" width="12" height="58" fill="#22c55e" stroke="#14532d" stroke-width="2"/>
        <path d="M168,184 Q142,174 128,150 Q168,156 188,184 Z" fill="#4ade80" stroke="#14532d" stroke-width="2"/>
        <path d="M252,184 Q278,174 292,150 Q252,156 232,184 Z" fill="#4ade80" stroke="#14532d" stroke-width="2"/>
        <path d="M190,178 C132,152 108,90 156,58 C184,78 194,120 198,166" fill="#fbcfe8" stroke="#be185d" stroke-width="2"/>
        <path d="M230,178 C288,152 312,90 264,58 C236,78 226,120 222,166" fill="#fbcfe8" stroke="#be185d" stroke-width="2"/>
        <ellipse cx="210" cy="166" rx="22" ry="26" fill="#fef08a" stroke="#a16207" stroke-width="2"/>
        <rect x="204" y="88" width="12" height="58" fill="#fef08a" stroke="#a16207" stroke-width="1.8"/>
        <ellipse cx="210" cy="84" rx="14" ry="8" fill="#facc15" stroke="#a16207" stroke-width="2"/>
        <line x1="176" y1="154" x2="162" y2="96" stroke="#78350f" stroke-width="2.5"/>
        <ellipse cx="160" cy="94" rx="9" ry="5" fill="#d97706" stroke="#78350f" stroke-width="1.8"/>
        <line x1="244" y1="154" x2="258" y2="96" stroke="#78350f" stroke-width="2.5"/>
        <ellipse cx="260" cy="94" rx="9" ry="5" fill="#d97706" stroke="#78350f" stroke-width="1.8"/>
        ${lbl(mode, 326, 56, 'Petal', 'A', 274, 70)}
        ${lbl(mode, 326, 94, 'Anther', 'B', 268, 94)}
        ${lbl(mode, 326, 152, 'Sepal', 'C', 284, 156)}
        ${lbl(mode, 326, 186, 'Ovary', 'D', 230, 174)}
        ${lbl(mode, 86, 82, 'Stigma', 'E', 198, 84, 'end')}
        ${lbl(mode, 86, 118, 'Style', 'F', 204, 116, 'end')}
      `),
  },
  {
    id: 'bio-human-heart',
    name: 'Human Heart',
    subject: 'Biology',
    topics: ['Circulatory System', 'Blood Circulation', 'Anatomy'],
    bands: ['secondary', 'tertiary'],
    keywords: ['heart', 'aorta', 'ventricle', 'atrium', 'blood', 'circulation', 'organ'],
    supportsLabels: true,
    caption: 'Fig: Longitudinal Section of the Human Heart',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M188,80 L188,36 L220,36 L220,80" fill="#fca5a5" stroke="#7f1d1d" stroke-width="2.5"/>
        <path d="M152,88 L138,44 L164,44 L172,88" fill="#93c5fd" stroke="#1e3a8a" stroke-width="2.5"/>
        <path d="M148,88 C118,112 122,188 210,226 C298,188 302,112 272,88 Z" fill="#fee2e2" stroke="#7f1d1d" stroke-width="3"/>
        <line x1="210" y1="88" x2="210" y2="220" stroke="#7f1d1d" stroke-width="5"/>
        <line x1="134" y1="138" x2="286" y2="138" stroke="#7f1d1d" stroke-width="2.2"/>
        ${lbl(mode, 324, 52, 'Aorta', 'A', 218, 52)}
        ${lbl(mode, 324, 114, 'Left atrium', 'B', 268, 114)}
        ${lbl(mode, 324, 174, 'Left ventricle', 'C', 258, 174)}
        ${lbl(mode, 92, 54, 'Vena cava', 'D', 150, 56, 'end')}
        ${lbl(mode, 92, 114, 'Right atrium', 'E', 148, 114, 'end')}
        ${lbl(mode, 92, 174, 'Right ventricle', 'F', 154, 174, 'end')}
      `),
  },
  {
    id: 'bio-microscope',
    name: 'Light Microscope',
    subject: 'Biology / Laboratory',
    topics: ['Laboratory Apparatus', 'Cells', 'Practical Work'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['microscope', 'lens', 'eyepiece', 'stage', 'objective', 'lab', 'practical'],
    supportsLabels: true,
    caption: 'Fig: Compound Light Microscope',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="130" y="218" width="150" height="16" rx="4" fill="#334155"/>
        <path d="M242,218 C272,180 270,118 228,88" fill="none" stroke="#475569" stroke-width="14" stroke-linecap="round"/>
        <rect x="172" y="56" width="22" height="72" fill="#94a3b8" stroke="#0f172a" stroke-width="2" transform="rotate(-14 183 92)"/>
        <rect x="160" y="34" width="28" height="18" rx="3" fill="#1e293b"/>
        <rect x="180" y="128" width="20" height="22" fill="#475569"/>
        <rect x="148" y="164" width="90" height="9" fill="#0f172a"/>
        <circle cx="192" cy="196" r="14" fill="#e0f2fe" stroke="#0f172a" stroke-width="2"/>
        ${lbl(mode, 286, 44, 'Eyepiece', 'A', 188, 44)}
        ${lbl(mode, 286, 108, 'Arm', 'B', 258, 118)}
        ${lbl(mode, 286, 168, 'Stage', 'C', 238, 168)}
        ${lbl(mode, 106, 138, 'Objective lens', 'D', 180, 140, 'end')}
        ${lbl(mode, 106, 196, 'Mirror / Light', 'E', 178, 196, 'end')}
      `),
  },

  // =========================================================================
  // CHEMISTRY
  // =========================================================================
  {
    id: 'chem-apparatus',
    name: 'Laboratory Beaker & Flask',
    subject: 'Chemistry / Science',
    topics: ['Laboratory Apparatus', 'Solutions', 'Practical Work'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['beaker', 'flask', 'conical', 'chemistry', 'lab', 'liquid', 'glassware'],
    supportsLabels: true,
    caption: 'Fig: Beaker and Conical Flask',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M90,72 L90,206 Q90,214 98,214 L182,214 Q190,214 190,206 L190,72" fill="#f8fafc" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="92" y="142" width="96" height="70" fill="#bae6fd" opacity="0.7"/>
        <line x1="84" y1="72" x2="196" y2="72" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M276,68 L276,108 L236,204 Q234,214 244,214 L336,214 Q346,214 344,204 L304,108 L304,68 Z" fill="#f8fafc" stroke="#0f172a" stroke-width="2.5"/>
        <polygon points="244,186 240,212 340,212 336,186" fill="#bbf7d0" opacity="0.75"/>
        ${lbl(mode, 140, 238, 'Beaker', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 290, 238, 'Conical flask', 'B', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'chem-bunsen',
    name: 'Bunsen Burner',
    subject: 'Chemistry',
    topics: ['Heating', 'Flame', 'Laboratory Apparatus'],
    bands: ['secondary', 'tertiary'],
    keywords: ['bunsen', 'burner', 'flame', 'heat', 'air hole', 'chimney', 'chemistry', 'lab'],
    supportsLabels: true,
    caption: 'Fig: Bunsen Burner',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M196,112 Q210,16 224,112 Z" fill="#60a5fa" opacity="0.55" stroke="#2563eb" stroke-width="1.5"/>
        <path d="M202,112 Q210,58 218,112 Z" fill="#fde047" opacity="0.9"/>
        <rect x="198" y="112" width="24" height="82" fill="#94a3b8" stroke="#0f172a" stroke-width="2.2"/>
        <circle cx="210" cy="182" r="5" fill="#0f172a"/>
        <rect x="164" y="194" width="92" height="22" rx="4" fill="#475569" stroke="#0f172a" stroke-width="2.2"/>
        <line x1="222" y1="176" x2="292" y2="176" stroke="#334155" stroke-width="6"/>
        ${lbl(mode, 292, 68, 'Flame', 'A', 218, 70)}
        ${lbl(mode, 292, 134, 'Barrel / Chimney', 'B', 222, 134)}
        ${lbl(mode, 118, 182, 'Air hole', 'C', 206, 182, 'end')}
        ${lbl(mode, 292, 206, 'Base', 'D', 256, 206)}
      `),
  },
  {
    id: 'chem-atom',
    name: 'Bohr Atom Model',
    subject: 'Chemistry / Physics',
    topics: ['Atomic Structure', 'Electrons', 'Matter'],
    bands: ['secondary', 'tertiary'],
    keywords: ['atom', 'bohr', 'nucleus', 'electron', 'proton', 'shell', 'orbit'],
    supportsLabels: true,
    caption: 'Fig: Atomic Structure (Bohr Model)',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="210" cy="130" r="88" fill="none" stroke="#475569" stroke-width="1.8" stroke-dasharray="4 3"/>
        <circle cx="210" cy="130" r="52" fill="none" stroke="#475569" stroke-width="1.8"/>
        <circle cx="210" cy="130" r="18" fill="#fca5a5" stroke="#7f1d1d" stroke-width="2"/>
        <circle cx="210" cy="78" r="6" fill="#2563eb"/>
        <circle cx="210" cy="182" r="6" fill="#2563eb"/>
        <circle cx="122" cy="130" r="6" fill="#2563eb"/>
        <circle cx="298" cy="130" r="6" fill="#2563eb"/>
        ${lbl(mode, 322, 68, 'Electron shell', 'A', 274, 70)}
        ${lbl(mode, 322, 130, 'Electron', 'B', 302, 130)}
        ${lbl(mode, 84, 178, 'Nucleus', 'C', 194, 138, 'end')}
      `),
  },

  // =========================================================================
  // PHYSICS & ELECTRICAL
  // =========================================================================
  {
    id: 'phy-simple-circuit',
    name: 'Simple Electric Circuit',
    subject: 'Physics / Technical Drawing',
    topics: ['Electricity', 'Current Electricity', 'Circuits'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['circuit', 'battery', 'cell', 'bulb', 'switch', 'electricity', 'wire', 'electrical'],
    supportsLabels: true,
    caption: 'Fig: Simple Electric Circuit',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="86" y="64" width="248" height="132" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <!-- Cell -->
        <rect x="190" y="182" width="40" height="28" fill="#ffffff"/>
        <line x1="202" y1="176" x2="202" y2="216" stroke="#0f172a" stroke-width="2.8"/>
        <line x1="216" y1="186" x2="216" y2="206" stroke="#0f172a" stroke-width="4.5"/>
        <!-- Bulb -->
        <circle cx="210" cy="64" r="22" fill="#fef9c3" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="195" y1="49" x2="225" y2="79" stroke="#0f172a" stroke-width="2"/>
        <line x1="225" y1="49" x2="195" y2="79" stroke="#0f172a" stroke-width="2"/>
        <!-- Switch -->
        <rect x="320" y="110" width="28" height="42" fill="#ffffff"/>
        <circle cx="334" cy="112" r="4" fill="#0f172a"/>
        <circle cx="334" cy="150" r="4" fill="#0f172a"/>
        <line x1="334" y1="150" x2="352" y2="120" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 210, 30, 'Bulb / Lamp', 'A', 210, 42, 'middle')}
        ${lbl(mode, 360, 134, 'Switch', 'B', 346, 134)}
        ${lbl(mode, 210, 238, 'Cell / Battery', 'C', 210, 216, 'middle')}
      `),
  },
  {
    id: 'phy-convex-lens',
    name: 'Convex Lens Ray Diagram',
    subject: 'Physics',
    topics: ['Optics', 'Light', 'Lenses', 'Refraction'],
    bands: ['secondary', 'tertiary'],
    keywords: ['lens', 'convex', 'ray', 'focus', 'light', 'optics', 'refraction'],
    supportsLabels: true,
    caption: 'Fig: Convex Lens Ray Diagram',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="36" y1="130" x2="384" y2="130" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5 4"/>
        <path d="M210,40 Q232,130 210,220 Q188,130 210,40 Z" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.5"/>
        <line x1="94" y1="130" x2="94" y2="82" stroke="#0f172a" stroke-width="3"/>
        <polygon points="94,76 89,86 99,86" fill="#0f172a"/>
        <line x1="94" y1="82" x2="210" y2="82" stroke="#dc2626" stroke-width="2"/>
        <line x1="210" y1="82" x2="342" y2="164" stroke="#dc2626" stroke-width="2"/>
        <line x1="94" y1="82" x2="342" y2="178" stroke="#0E6A33" stroke-width="2"/>
        <circle cx="288" cy="130" r="3.5" fill="#0f172a"/>
        ${lbl(mode, 94, 152, 'Object', 'O', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 240, 'Convex lens', 'L', undefined, undefined, 'middle')}
        ${lbl(mode, 288, 150, 'Focus (F)', 'F', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'phy-pulley',
    name: 'Pulley System',
    subject: 'Physics / Mechanical / Technical',
    topics: ['Machines', 'Forces', 'Mechanical Advantage', 'Work & Energy'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['pulley', 'machine', 'load', 'effort', 'rope', 'force', 'mechanical'],
    supportsLabels: true,
    caption: 'Fig: Fixed Pulley System',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="130" y="24" width="160" height="12" fill="#475569"/>
        <line x1="210" y1="36" x2="210" y2="82" stroke="#0f172a" stroke-width="3.5"/>
        <circle cx="210" cy="82" r="28" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
        <circle cx="210" cy="82" r="6" fill="#0f172a"/>
        <line x1="182" y1="82" x2="182" y2="176" stroke="#92400e" stroke-width="3"/>
        <line x1="238" y1="82" x2="238" y2="186" stroke="#92400e" stroke-width="3"/>
        <polygon points="238,194 232,182 244,182" fill="#0E6A33"/>
        <rect x="158" y="176" width="48" height="38" fill="#fca5a5" stroke="#7f1d1d" stroke-width="2.5"/>
        <text x="182" y="200" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">Load</text>
        ${lbl(mode, 290, 82, 'Pulley wheel', 'A', 238, 82)}
        ${lbl(mode, 272, 186, 'Effort', 'E')}
      `),
  },
  {
    id: 'phy-wave',
    name: 'Transverse Wave',
    subject: 'Physics',
    topics: ['Waves', 'Sound', 'Oscillations', 'Light'],
    bands: ['secondary', 'tertiary'],
    keywords: ['wave', 'crest', 'trough', 'amplitude', 'wavelength', 'frequency'],
    supportsLabels: true,
    caption: 'Fig: Transverse Wave Profile',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="40" y1="130" x2="380" y2="130" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3"/>
        <path d="M48,130 Q90,42 132,130 T216,130 T300,130 T372,130" fill="none" stroke="#2563eb" stroke-width="3"/>
        <line x1="90" y1="86" x2="90" y2="130" stroke="#dc2626" stroke-width="2"/>
        <line x1="90" y1="62" x2="258" y2="62" stroke="#0E6A33" stroke-width="2"/>
        ${lbl(mode, 90, 44, 'Crest', 'A', 90, 84, 'middle')}
        ${lbl(mode, 174, 212, 'Trough', 'B', 174, 174, 'middle')}
        ${lbl(mode, 174, 54, 'Wavelength (λ)', 'λ', undefined, undefined, 'middle')}
        ${lbl(mode, 54, 112, 'Amplitude', 'a')}
      `),
  },

  // =========================================================================
  // GEOGRAPHY & AGRICULTURE
  // =========================================================================
  {
    id: 'geo-compass',
    name: '8-Point Compass Rose',
    subject: 'Geography / Social Studies',
    topics: ['Map Reading', 'Direction', 'Bearings'],
    bands: ['primary', 'secondary'],
    keywords: ['compass', 'north', 'south', 'east', 'west', 'direction', 'map', 'bearing'],
    supportsLabels: true,
    caption: 'Fig: Compass Rose',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="210" cy="130" r="76" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
        <polygon points="210,36 222,120 210,130 198,120" fill="#0E6A33"/>
        <polygon points="210,224 222,140 210,130 198,140" fill="#475569"/>
        <polygon points="304,130 220,118 210,130 220,142" fill="#94a3b8"/>
        <polygon points="116,130 200,118 210,130 200,142" fill="#94a3b8"/>
        <line x1="156" y1="76" x2="264" y2="184" stroke="#64748b" stroke-width="2"/>
        <line x1="264" y1="76" x2="156" y2="184" stroke="#64748b" stroke-width="2"/>
        <circle cx="210" cy="130" r="6" fill="#0f172a"/>
        ${lbl(mode, 210, 26, 'N', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 246, 'S', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 322, 134, 'E', 'C')}
        ${lbl(mode, 96, 134, 'W', 'D', undefined, undefined, 'end')}
      `),
  },
  {
    id: 'geo-water-cycle',
    name: 'Water Cycle',
    subject: 'Geography / Science',
    topics: ['Water', 'Climate', 'Rainfall', 'Weather'],
    bands: ['primary', 'secondary'],
    keywords: ['water', 'cycle', 'evaporation', 'condensation', 'rain', 'precipitation', 'cloud'],
    supportsLabels: true,
    caption: 'Fig: The Water Cycle',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="66" cy="54" r="24" fill="#fde047" stroke="#d97706" stroke-width="2"/>
        <ellipse cx="290" cy="58" rx="46" ry="20" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
        <ellipse cx="270" cy="48" rx="28" ry="16" fill="#e2e8f0"/>
        <path d="M220,210 L300,122 L380,210 Z" fill="#86efac" stroke="#14532d" stroke-width="2"/>
        <rect x="40" y="196" width="184" height="36" fill="#60a5fa" stroke="#1d4ed8" stroke-width="2"/>
        <path d="M126,188 Q126,130 220,76" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="5 3"/>
        <line x1="274" y1="84" x2="266" y2="118" stroke="#1d4ed8" stroke-width="2"/>
        <line x1="296" y1="84" x2="288" y2="118" stroke="#1d4ed8" stroke-width="2"/>
        ${lbl(mode, 118, 128, 'Evaporation', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 290, 28, 'Condensation', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 336, 112, 'Precipitation', 'C', 298, 108)}
        ${lbl(mode, 120, 220, 'Lake / Sea', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'agr-soil-profile',
    name: 'Soil Profile',
    subject: 'Agriculture / Geography / Science',
    topics: ['Soil', 'Crop Production', 'Layers of Soil'],
    bands: ['primary', 'secondary', 'tertiary'],
    keywords: ['soil', 'profile', 'topsoil', 'subsoil', 'bedrock', 'humus', 'agriculture'],
    supportsLabels: true,
    caption: 'Fig: Vertical Soil Profile',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="110" y="42" width="160" height="36" fill="#451a03" stroke="#0f172a" stroke-width="2"/>
        <rect x="110" y="78" width="160" height="58" fill="#92400e" stroke="#0f172a" stroke-width="2"/>
        <rect x="110" y="136" width="160" height="46" fill="#d97706" stroke="#0f172a" stroke-width="2"/>
        <rect x="110" y="182" width="160" height="44" fill="#64748b" stroke="#0f172a" stroke-width="2"/>
        <line x1="126" y1="42" x2="120" y2="28" stroke="#16a34a" stroke-width="2.5"/>
        <line x1="150" y1="42" x2="152" y2="26" stroke="#16a34a" stroke-width="2.5"/>
        <line x1="210" y1="42" x2="216" y2="25" stroke="#16a34a" stroke-width="2.5"/>
        ${lbl(mode, 290, 60, 'Topsoil (O/A)', 'A', 270, 60)}
        ${lbl(mode, 290, 108, 'Subsoil (B)', 'B', 270, 108)}
        ${lbl(mode, 290, 160, 'Parent rock (C)', 'C', 270, 160)}
        ${lbl(mode, 290, 204, 'Bedrock (R)', 'D', 270, 204)}
      `),
  },

  // =========================================================================
  // TECHNICAL, VOCATIONAL, ENGINEERING & ICT
  // =========================================================================
  {
    id: 'tech-isometric-block',
    name: 'Isometric Engineering Block',
    subject: 'Technical Drawing / Engineering',
    topics: ['Isometric Projection', 'Orthographic', 'CAD', 'Construction'],
    bands: ['secondary', 'tertiary'],
    keywords: ['isometric', 'technical', 'drawing', 'engineering', 'block', 'orthographic', 'workshop'],
    supportsLabels: true,
    caption: 'Fig: Isometric Block View',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="210,48 310,104 210,158 110,104" fill="#f1f5f9" stroke="#0f172a" stroke-width="2.4"/>
        <polygon points="110,104 210,158 210,222 110,168" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.4"/>
        <polygon points="310,104 210,158 210,222 310,168" fill="#94a3b8" stroke="#0f172a" stroke-width="2.4"/>
        ${lbl(mode, 210, 34, 'Plan / Top view', 'A', 210, 76, 'middle')}
        ${lbl(mode, 84, 152, 'Front elevation', 'B', 132, 152, 'end')}
        ${lbl(mode, 326, 152, 'Side elevation', 'C', 286, 152)}
      `),
  },
  {
    id: 'tech-brick-bond',
    name: 'Brick Wall Stretcher Bond',
    subject: 'Technical / Construction / Vocational',
    topics: ['Masonry', 'Building Construction', 'Bricklaying'],
    bands: ['secondary', 'tertiary'],
    keywords: ['brick', 'wall', 'bond', 'construction', 'masonry', 'building', 'stretcher'],
    supportsLabels: true,
    caption: 'Fig: Stretcher Bond Brickwork',
    renderSvg: (mode) => {
      let bricks = '';
      for (let row = 0; row < 4; row++) {
        const y = 58 + row * 40;
        const offset = row % 2 === 1 ? 38 : 0;
        for (let x = 70 - offset; x < 340; x += 76) {
          const rx = Math.max(70, x);
          const rw = Math.min(350, x + 76) - rx;
          if (rw > 4) {
            bricks += `<rect x="${rx}" y="${y}" width="${rw}" height="38" fill="#fca5a5" stroke="#7f1d1d" stroke-width="2"/>`;
          }
        }
      }
      return wrapSvg(`
        ${bricks}
        ${lbl(mode, 210, 40, 'Stretcher course', 'A', 180, 68, 'middle')}
        ${lbl(mode, 210, 238, 'Mortar joint', 'B', 222, 178, 'middle')}
      `);
    },
  },
  {
    id: 'tech-network-star',
    name: 'Star Network Topology',
    subject: 'ICT / Computer Studies / Engineering',
    topics: ['Networking', 'Topologies', 'Hardware', 'Systems'],
    bands: ['secondary', 'tertiary'],
    keywords: ['network', 'star', 'topology', 'switch', 'router', 'computer', 'ict', 'lan'],
    supportsLabels: true,
    caption: 'Fig: Star Network Topology',
    renderSvg: (mode) => {
      const nodes = [
        [210, 46],
        [330, 130],
        [210, 214],
        [90, 130],
      ];
      const lines = nodes
        .map(([x, y]) => `<line x1="210" y1="130" x2="${x}" y2="${y}" stroke="#0E6A33" stroke-width="2.5"/>`)
        .join('');
      const pcs = nodes
        .map(
          ([x, y], i) =>
            `<rect x="${x - 24}" y="${y - 16}" width="48" height="32" rx="4" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">PC ${i + 1}</text>`
        )
        .join('');
      return wrapSvg(`
        ${lines}
        ${pcs}
        <rect x="174" y="108" width="72" height="44" rx="8" fill="#dcfce7" stroke="#0E6A33" stroke-width="2.8"/>
        <text x="210" y="134" text-anchor="middle" font-size="11" font-weight="800" fill="#14532d">${mode === 'unlabelled' ? '' : 'Switch'}</text>
        ${lbl(mode, 286, 62, 'Central switch / hub', 'A', 240, 112)}
      `);
    },
  },
  {
    id: 'tech-gears',
    name: 'Meshing Spur Gears',
    subject: 'Mechanical Engineering / Technical',
    topics: ['Gears', 'Mechanisms', 'Motion', 'Workshop'],
    bands: ['secondary', 'tertiary'],
    keywords: ['gear', 'mechanical', 'teeth', 'drive', 'motor', 'workshop', 'machine'],
    supportsLabels: true,
    caption: 'Fig: Meshing Gear Pair',
    renderSvg: (mode) => {
      const makeGear = (cx: number, cy: number, r: number, teeth: number, fill: string) => {
        let pts = '';
        for (let i = 0; i < teeth * 2; i++) {
          const ang = (i * Math.PI) / teeth;
          const rad = i % 2 === 0 ? r + 9 : r;
          pts += `${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)} `;
        }
        return `<polygon points="${pts}" fill="${fill}" stroke="#0f172a" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.35)}" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>`;
      };
      return wrapSvg(`
        ${makeGear(160, 130, 52, 12, '#cbd5e1')}
        ${makeGear(268, 130, 36, 9, '#93c5fd')}
        ${lbl(mode, 160, 52, 'Driver gear', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 268, 66, 'Driven gear', 'B', undefined, undefined, 'middle')}
      `);
    },
  },
];

function normalizeEduItem(item: EducationalImageItem): EducationalImageItem {
  return {
    ...item,
    classes: item.classes && item.classes.length > 0 ? item.classes : defaultClassesForBands(item.bands),
    institutionTypes:
      item.institutionTypes && item.institutionTypes.length > 0
        ? item.institutionTypes
        : defaultInstitutionsForBands(item.bands),
    diagramType: item.diagramType || 'diagram',
    source: item.source || 'builtin',
  };
}

// Deduplicate strictly by ID so no duplicate records ever inflate counts
const combinedMap = new Map<string, EducationalImageItem>();
for (const raw of [
  ...STARTER_EDUCATIONAL_IMAGES,
  ...PACK_NURSERY_PRIMARY,
  ...PACK_SECONDARY_SCIENCE_MATH,
  ...PACK_GEO_HIST_SOCIAL_RE,
  ...PACK_TERTIARY_TECHNICAL,
]) {
  if (!combinedMap.has(raw.id)) {
    combinedMap.set(raw.id, normalizeEduItem(raw));
  }
}

export const EDUCATIONAL_IMAGE_LIBRARY: EducationalImageItem[] = Array.from(combinedMap.values());

export interface EduSearchParams {
  query?: string;
  className?: string;
  subject?: string;
  browseAll?: boolean;
  page?: number;
  pageSize?: number;
  extraItems?: EducationalImageItem[];
}

export interface EduSearchPageResult {
  items: EducationalImageItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasMore: boolean;
}

function matchesSubjectLoose(itemSubject: string, targetSubject: string): boolean {
  const is = itemSubject.toLowerCase();
  const ts = targetSubject.toLowerCase();
  if (is.includes(ts) || ts.includes(is)) return true;
  const words = ts.split(/[\s/,&-]+/).filter((w) => w.length > 2);
  if (words.length === 0) return false;
  // Map common abbreviations used in Ugandan/international schools
  const expanded = words.flatMap((w) => {
    if (w === 'math' || w === 'maths' || w === 'mtc') return ['math', 'mathematics'];
    if (w === 'eng') return ['english'];
    if (w === 'sci') return ['science'];
    if (w === 'sst') return ['social', 'geography', 'history'];
    if (w === 'bio') return ['biology'];
    if (w === 'chem') return ['chemistry'];
    if (w === 'phy') return ['physics'];
    if (w === 'geo' || w === 'geog') return ['geography'];
    if (w === 'hist') return ['history'];
    if (w === 'agr' || w === 'agric') return ['agriculture'];
    if (w === 'cre' || w === 'ire') return ['religious'];
    if (w === 'ict' || w === 'comp') return ['computer', 'ict'];
    if (w === 'td') return ['technical', 'drawing'];
    return [w];
  });
  return expanded.some((w) => is.includes(w));
}

/**
 * Paginated search over the full educational image library (+ optional remote D1/R2 items).
 * - Automatically recommends based on exam's already-selected className and subject.
 * - Strictly caps each page at <= 20 results while allowing full browsing across pages.
 */
export function searchEducationalImagesPage(params: EduSearchParams): EduSearchPageResult {
  const pageSize = Math.min(20, Math.max(1, params.pageSize ?? 20));
  const page = Math.max(1, params.page ?? 1);
  const q = String(params.query || '').trim().toLowerCase();
  const band = inferBandFromClass(params.className);
  const subj = String(params.subject || '').trim().toLowerCase();

  const pool =
    params.extraItems && params.extraItems.length > 0
      ? [
          ...params.extraItems.map(normalizeEduItem),
          ...EDUCATIONAL_IMAGE_LIBRARY.filter((b) => !params.extraItems!.some((e) => e.id === b.id)),
        ]
      : EDUCATIONAL_IMAGE_LIBRARY;

  const scoreItem = (item: EducationalImageItem): number => {
    const haystack = [
      item.name,
      ...(item.altNames || []),
      item.subject,
      ...item.topics,
      item.subtopic || '',
      ...(item.classes || []),
      ...item.bands,
      ...(item.institutionTypes || []),
      ...item.keywords,
    ]
      .join(' ')
      .toLowerCase();

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      const matchesAll = tokens.every((tk) => haystack.includes(tk));
      if (!matchesAll) return -1;
    }

    let score = item.source === 'r2_remote' ? 2 : 1;
    if (q) {
      if (item.name.toLowerCase().includes(q)) score += 8;
      if ((item.altNames || []).some((a) => a.toLowerCase().includes(q))) score += 6;
      if (item.topics.some((t) => t.toLowerCase().includes(q))) score += 4;
    }
    if (subj) {
      if (matchesSubjectLoose(item.subject, subj)) score += 6;
      else if (!params.browseAll && !q) return -1;
    }
    if (band) {
      if (item.bands.includes(band)) score += 4;
      else if (!params.browseAll && !q && subj) score -= 1;
      else if (!params.browseAll && !q && !subj) return -1;
    }
    return score;
  };

  const ranked = pool
    .map((item) => ({ item, score: scoreItem(item) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .map((entry) => entry.item);

  const total = ranked.length;
  const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0;
  const safePage = totalPages > 0 ? Math.min(page, totalPages) : 1;
  const start = (safePage - 1) * pageSize;

  return {
    items: ranked.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
    hasMore: safePage < totalPages,
  };
}

/** Compatibility wrapper returning the first page (max 20 items). */
export function searchEducationalImages(params: {
  query?: string;
  className?: string;
  subject?: string;
  browseAll?: boolean;
  limit?: number;
}): EducationalImageItem[] {
  return searchEducationalImagesPage({
    query: params.query,
    className: params.className,
    subject: params.subject,
    browseAll: params.browseAll,
    page: 1,
    pageSize: Math.min(20, Math.max(1, params.limit ?? 20)),
  }).items;
}

/**
 * Generates an honest coverage report comparing the actual library against
 * EDUCATION_CATALOGUE so teachers and Brivu admins see exact gaps.
 */
export function getEducationalCoverageReport(extraItems: EducationalImageItem[] = []): CoverageReport {
  const seen = new Set<string>();
  const all: EducationalImageItem[] = [];
  for (const item of [...EDUCATIONAL_IMAGE_LIBRARY, ...extraItems]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      all.push(normalizeEduItem(item));
    }
  }

  const byBand: Record<EducationBand, number> = {
    nursery: 0,
    primary: 0,
    secondary: 0,
    tertiary: 0,
  };
  const byInstitution: Record<InstitutionTypeTag, number> = {
    nursery_kg: 0,
    primary_school: 0,
    secondary_school: 0,
    university: 0,
    technical_college: 0,
    vocational_institute: 0,
    professional_training: 0,
  };
  const byDiagramType: Record<string, number> = {};

  let labelSupportedCount = 0;
  let remoteCount = 0;

  for (const item of all) {
    if (item.supportsLabels) labelSupportedCount++;
    if (item.source === 'r2_remote') remoteCount++;
    for (const b of item.bands) byBand[b]++;
    for (const inst of item.institutionTypes || []) byInstitution[inst]++;
    const dt = item.diagramType || 'diagram';
    byDiagramType[dt] = (byDiagramType[dt] || 0) + 1;
  }

  const gaps: CoverageReport['gaps'] = [];
  const bySubject: CoverageReport['bySubject'] = [];
  let totalExpectedTopics = 0;
  let coveredTopicCount = 0;
  let missingCount = 0;
  let partialCount = 0;

  for (const def of EDUCATION_CATALOGUE) {
    const subjLower = def.subject.toLowerCase();
    const subjWords = subjLower.split(/[\s/,&-]+/).filter((w) => w.length > 3);
    const subjItems = all.filter((it) => {
      const s = it.subject.toLowerCase();
      return s.includes(subjLower) || subjWords.some((w) => s.includes(w));
    });
    let subjCovered = 0;
    for (const topic of def.expectedTopics) {
      totalExpectedTopics++;
      const tLower = topic.toLowerCase();
      const tWords = tLower.split(/[\s/,&-]+/).filter((w) => w.length > 3);
      const matchingCount = all.filter((it) => {
        const hay = [...it.topics, it.subtopic || '', it.name, ...it.keywords].join(' ').toLowerCase();
        return hay.includes(tLower) || (tWords.length > 0 && tWords.every((w) => hay.includes(w)));
      }).length;
      const status = matchingCount >= 2 ? 'covered' : matchingCount === 1 ? 'partial' : 'missing';
      if (status === 'covered') {
        coveredTopicCount++;
        subjCovered++;
      } else if (status === 'partial') {
        partialCount++;
      } else {
        missingCount++;
      }
      gaps.push({
        subject: def.subject,
        topic,
        bands: def.bands,
        count: matchingCount,
        status,
      });
    }
    bySubject.push({
      subject: def.subject,
      count: subjItems.length,
      expectedTopics: def.expectedTopics.length,
      coveredTopics: subjCovered,
    });
  }

  return {
    totalIllustrations: all.length,
    builtinCount: all.length - remoteCount,
    remoteCount,
    labelSupportedCount,
    byBand,
    byInstitution,
    bySubject,
    byDiagramType,
    gaps,
    missingCount,
    partialCount,
    coveredTopicCount,
    totalExpectedTopics,
  };
}

