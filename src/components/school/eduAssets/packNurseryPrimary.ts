import { EducationalImageItem, lbl, wrapSvg } from './eduLibraryTypes';

export const PACK_NURSERY_PRIMARY: EducationalImageItem[] = [
  // --- FRUITS & VEGETABLES ---
  {
    id: 'nur-banana',
    name: 'Banana',
    altNames: ['Matooke', 'Sweet Banana'],
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Fruits & Food', 'Healthy Food'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['banana', 'fruit', 'yellow', 'matooke', 'food', 'plant', 'uganda'],
    supportsLabels: true,
    caption: 'Fig: Banana',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M120,175 Q215,235 305,82 Q315,72 320,86 Q275,212 132,202 Q112,198 120,175 Z" fill="#facc15" stroke="#854d0e" stroke-width="3"/>
        <path d="M120,175 Q205,218 298,86" fill="none" stroke="#eab308" stroke-width="2"/>
        <rect x="298" y="68" width="16" height="18" rx="3" fill="#78350f" transform="rotate(28 306 77)"/>
        <circle cx="122" cy="188" r="5" fill="#451a03"/>
        ${lbl(mode, 326, 56, 'Stalk / stem', 'A', 308, 72)}
        ${lbl(mode, 210, 145, 'Peel / skin', 'B', 228, 174, 'middle')}
        ${lbl(mode, 84, 188, 'Tip', 'C', 118, 188, 'end')}
      `),
  },
  {
    id: 'nur-mango',
    name: 'Mango',
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Fruits & Food'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['mango', 'fruit', 'orange', 'yellow', 'food', 'seed'],
    supportsLabels: true,
    caption: 'Fig: Mango',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M210,64 C265,64 292,108 282,158 C272,206 218,225 182,206 C150,190 135,152 152,116 C168,82 182,64 210,64 Z" fill="#f59e0b" stroke="#92400e" stroke-width="3"/>
        <path d="M180,92 Q212,112 204,174" fill="none" stroke="#fde68a" stroke-width="6" stroke-linecap="round" opacity="0.55"/>
        <path d="M210,66 Q208,42 222,34" fill="none" stroke="#78350f" stroke-width="5" stroke-linecap="round"/>
        <path d="M214,48 Q248,26 268,48 Q240,62 214,48 Z" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        ${lbl(mode, 290, 44, 'Leaf', 'A', 252, 46)}
        ${lbl(mode, 140, 42, 'Stem', 'B', 210, 46, 'end')}
        ${lbl(mode, 314, 154, 'Skin', 'C', 280, 154)}
      `),
  },
  {
    id: 'nur-orange',
    name: 'Orange (Whole & Half)',
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Fruits & Food'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['orange', 'citrus', 'fruit', 'vitamin c', 'food'],
    supportsLabels: true,
    caption: 'Fig: Orange Fruit',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="150" cy="138" r="64" fill="#fb923c" stroke="#9a3412" stroke-width="3"/>
        <path d="M150,74 Q152,58 160,52" fill="none" stroke="#78350f" stroke-width="4"/>
        <path d="M154,64 Q178,46 190,62 Q170,74 154,64 Z" fill="#22c55e" stroke="#14532d" stroke-width="2"/>
        <circle cx="280" cy="138" r="58" fill="#fb923c" stroke="#9a3412" stroke-width="3"/>
        <circle cx="280" cy="138" r="48" fill="#fff7ed"/>
        <g stroke="#fff7ed" stroke-width="3" fill="#f97316">
          <path d="M280,138 L280,92 A46,46 0 0,1 320,115 Z"/>
          <path d="M280,138 L320,115 A46,46 0 0,1 320,161 Z"/>
          <path d="M280,138 L320,161 A46,46 0 0,1 280,184 Z"/>
          <path d="M280,138 L280,184 A46,46 0 0,1 240,161 Z"/>
          <path d="M280,138 L240,161 A46,46 0 0,1 240,115 Z"/>
          <path d="M280,138 L240,115 A46,46 0 0,1 280,92 Z"/>
        </g>
        <circle cx="280" cy="138" r="7" fill="#fff7ed"/>
        ${lbl(mode, 344, 86, 'Rind / peel', 'A', 320, 102)}
        ${lbl(mode, 348, 178, 'Segment', 'B', 308, 162)}
        ${lbl(mode, 92, 66, 'Whole fruit', 'C', 118, 92, 'end')}
      `),
  },
  {
    id: 'nur-carrot',
    name: 'Carrot',
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Plants & Trees'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['carrot', 'vegetable', 'root', 'orange', 'food'],
    supportsLabels: true,
    caption: 'Fig: Carrot (Tap Root)',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M196,86 Q162,40 176,30 Q196,46 208,82" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <path d="M210,84 Q210,28 224,26 Q234,46 218,84" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        <path d="M222,86 Q254,40 246,30 Q228,48 214,84" fill="#4ade80" stroke="#14532d" stroke-width="2.5"/>
        <path d="M174,88 Q210,74 246,88 L216,228 Q210,238 204,228 Z" fill="#f97316" stroke="#9a3412" stroke-width="3"/>
        <line x1="186" y1="116" x2="210" y2="116" stroke="#c2410c" stroke-width="2"/>
        <line x1="208" y1="146" x2="232" y2="146" stroke="#c2410c" stroke-width="2"/>
        <line x1="196" y1="176" x2="216" y2="176" stroke="#c2410c" stroke-width="2"/>
        ${lbl(mode, 290, 52, 'Leaves', 'A', 240, 50)}
        ${lbl(mode, 290, 146, 'Tap root', 'B', 234, 146)}
        ${lbl(mode, 130, 218, 'Root tip', 'C', 206, 224, 'end')}
      `),
  },
  {
    id: 'nur-tomato',
    name: 'Tomato',
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Fruits & Food'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['tomato', 'vegetable', 'fruit', 'red', 'food', 'garden'],
    supportsLabels: true,
    caption: 'Fig: Tomato',
    renderSvg: (mode) =>
      wrapSvg(`
        <ellipse cx="210" cy="144" rx="76" ry="62" fill="#ef4444" stroke="#991b1b" stroke-width="3"/>
        <path d="M162,118 Q152,140 162,162" fill="none" stroke="#fecaca" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
        <path d="M210,82 L182,66 L198,84 L172,94 L204,92 L210,112 L216,92 L248,94 L222,84 L238,66 Z" fill="#16a34a" stroke="#14532d" stroke-width="2"/>
        <path d="M210,82 L210,54" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
        ${lbl(mode, 280, 62, 'Calyx / sepals', 'A', 236, 76)}
        ${lbl(mode, 146, 54, 'Stem', 'B', 208, 56, 'end')}
        ${lbl(mode, 310, 152, 'Fruit wall', 'C', 282, 152)}
      `),
  },
  {
    id: 'nur-pineapple',
    name: 'Pineapple',
    subject: 'General Science / English & Languages',
    topics: ['Fruits & Vegetables', 'Fruits & Food'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['pineapple', 'fruit', 'tropical', 'crown', 'food'],
    supportsLabels: false,
    caption: 'Fig: Pineapple',
    renderSvg: () =>
      wrapSvg(`
        <path d="M210,92 L176,34 L200,72 L198,20 L212,68 L224,22 L222,72 L248,36 Z" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        <ellipse cx="210" cy="158" rx="58" ry="70" fill="#eab308" stroke="#854d0e" stroke-width="3"/>
        <g stroke="#a16207" stroke-width="2">
          <line x1="168" y1="120" x2="252" y2="196"/><line x1="184" y1="98" x2="264" y2="170"/><line x1="156" y1="148" x2="236" y2="218"/>
          <line x1="252" y1="120" x2="168" y2="196"/><line x1="236" y1="98" x2="156" y2="170"/><line x1="264" y1="148" x2="184" y2="218"/>
        </g>
      `),
  },

  // --- ANIMALS, BIRDS & INSECTS ---
  {
    id: 'nur-butterfly',
    name: 'Butterfly',
    subject: 'General Science / Biology',
    topics: ['Insects', 'Animals & Birds'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['butterfly', 'insect', 'wing', 'antenna', 'metamorphosis', 'animal'],
    supportsLabels: true,
    caption: 'Fig: Butterfly',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M204,122 C142,50 86,68 106,128 C118,150 156,144 204,132 Z" fill="#fb923c" stroke="#9a3412" stroke-width="2.5"/>
        <path d="M216,122 C278,50 334,68 314,128 C302,150 264,144 216,132 Z" fill="#fb923c" stroke="#9a3412" stroke-width="2.5"/>
        <path d="M204,138 C146,142 118,188 152,208 C180,220 198,182 204,152 Z" fill="#fde047" stroke="#9a3412" stroke-width="2.5"/>
        <path d="M216,138 C274,142 302,188 268,208 C240,220 222,182 216,152 Z" fill="#fde047" stroke="#9a3412" stroke-width="2.5"/>
        <ellipse cx="210" cy="136" rx="8" ry="42" fill="#1e293b"/>
        <circle cx="210" cy="88" r="10" fill="#1e293b"/>
        <path d="M205,80 Q186,52 172,56 M215,80 Q234,52 248,56" fill="none" stroke="#1e293b" stroke-width="2"/>
        <circle cx="140" cy="108" r="10" fill="#fef08a"/><circle cx="280" cy="108" r="10" fill="#fef08a"/>
        ${lbl(mode, 152, 46, 'Antenna', 'A', 180, 56, 'end')}
        ${lbl(mode, 324, 92, 'Fore wing', 'B', 298, 102)}
        ${lbl(mode, 304, 198, 'Hind wing', 'C', 268, 184)}
        ${lbl(mode, 210, 224, 'Abdomen', 'D', 210, 174, 'middle')}
      `),
  },
  {
    id: 'nur-insect-grasshopper',
    name: 'Grasshopper (Insect Parts)',
    subject: 'General Science / Biology',
    topics: ['Insects', 'Animals & Birds'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['grasshopper', 'insect', 'head', 'thorax', 'abdomen', 'legs', 'wing'],
    supportsLabels: true,
    caption: 'Fig: External Features of a Grasshopper',
    renderSvg: (mode) =>
      wrapSvg(`
        <ellipse cx="118" cy="128" rx="22" ry="20" fill="#84cc16" stroke="#365314" stroke-width="2.5"/>
        <circle cx="110" cy="122" r="5" fill="#0f172a"/>
        <path d="M104,114 Q76,82 54,90 M112,110 Q86,74 68,78" fill="none" stroke="#365314" stroke-width="2"/>
        <ellipse cx="166" cy="130" rx="30" ry="22" fill="#65a30d" stroke="#365314" stroke-width="2.5"/>
        <ellipse cx="256" cy="134" rx="64" ry="18" fill="#a3e635" stroke="#365314" stroke-width="2.5"/>
        <line x1="224" y1="118" x2="224" y2="150" stroke="#365314" stroke-width="1.5"/>
        <line x1="252" y1="116" x2="252" y2="152" stroke="#365314" stroke-width="1.5"/>
        <line x1="280" y1="118" x2="280" y2="150" stroke="#365314" stroke-width="1.5"/>
        <path d="M150,148 L138,184 L126,198 M174,150 L178,188 L190,202" fill="none" stroke="#365314" stroke-width="3" stroke-linecap="round"/>
        <path d="M190,140 L248,88 L296,192 L316,198" fill="none" stroke="#365314" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        ${lbl(mode, 118, 72, 'Head', 'A', 118, 108, 'middle')}
        ${lbl(mode, 166, 62, 'Thorax', 'B', 166, 108, 'middle')}
        ${lbl(mode, 330, 134, 'Abdomen', 'C', 316, 134)}
        ${lbl(mode, 250, 56, 'Hind jumping leg', 'D', 248, 88, 'middle')}
      `),
  },
  {
    id: 'nur-bird',
    name: 'Bird (External Parts)',
    subject: 'General Science / English & Languages',
    topics: ['Animals & Birds'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['bird', 'chicken', 'beak', 'wing', 'tail', 'feather', 'animal'],
    supportsLabels: true,
    caption: 'Fig: Parts of a Bird',
    renderSvg: (mode) =>
      wrapSvg(`
        <ellipse cx="204" cy="138" rx="68" ry="42" fill="#e2e8f0" stroke="#334155" stroke-width="2.5"/>
        <circle cx="132" cy="96" r="28" fill="#e2e8f0" stroke="#334155" stroke-width="2.5"/>
        <polygon points="106,94 74,104 106,110" fill="#f59e0b" stroke="#92400e" stroke-width="2"/>
        <circle cx="122" cy="90" r="4" fill="#0f172a"/>
        <path d="M168,128 Q218,108 258,140 Q218,164 168,144 Z" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
        <polygon points="266,126 330,104 316,144 268,146" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
        <path d="M196,178 L190,214 M190,214 L172,222 M190,214 L204,224 M222,178 L224,214 M224,214 L208,222 M224,214 L240,224" stroke="#d97706" stroke-width="3.5" stroke-linecap="round"/>
        ${lbl(mode, 72, 72, 'Beak', 'A', 84, 98, 'end')}
        ${lbl(mode, 214, 78, 'Wing', 'B', 214, 122, 'middle')}
        ${lbl(mode, 344, 108, 'Tail feathers', 'C', 324, 118)}
        ${lbl(mode, 266, 224, 'Claws / feet', 'D', 236, 218)}
      `),
  },
  {
    id: 'nur-bee',
    name: 'Honey Bee',
    subject: 'General Science / Agriculture',
    topics: ['Insects', 'Animals & Birds'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['bee', 'honey', 'insect', 'pollinator', 'wing', 'agriculture'],
    supportsLabels: false,
    caption: 'Fig: Honey Bee',
    renderSvg: () =>
      wrapSvg(`
        <ellipse cx="192" cy="88" rx="46" ry="22" fill="#e0f2fe" stroke="#64748b" stroke-width="2" transform="rotate(-24 192 88)" opacity="0.85"/>
        <ellipse cx="232" cy="86" rx="40" ry="18" fill="#e0f2fe" stroke="#64748b" stroke-width="2" transform="rotate(18 232 86)" opacity="0.85"/>
        <ellipse cx="242" cy="144" rx="54" ry="30" fill="#facc15" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="218" y="116" width="12" height="56" fill="#0f172a"/>
        <rect x="246" y="115" width="12" height="58" fill="#0f172a"/>
        <rect x="272" y="122" width="10" height="44" fill="#0f172a"/>
        <polygon points="295,144 316,144 295,150" fill="#0f172a"/>
        <circle cx="176" cy="142" r="24" fill="#78350f" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="138" cy="136" r="18" fill="#0f172a"/>
        <circle cx="132" cy="132" r="4" fill="#ffffff"/>
        <path d="M128,122 Q112,96 98,104 M136,120 Q126,90 112,94" fill="none" stroke="#0f172a" stroke-width="2"/>
        <path d="M168,164 L160,194 M186,164 L188,196 M214,166 L224,196" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>
      `),
  },
  {
    id: 'nur-frog',
    name: 'Frog',
    subject: 'General Science / Biology',
    topics: ['Animals & Birds'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['frog', 'amphibian', 'animal', 'jump', 'pond', 'water'],
    supportsLabels: false,
    caption: 'Fig: Frog (Amphibian)',
    renderSvg: () =>
      wrapSvg(`
        <ellipse cx="212" cy="150" rx="68" ry="40" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
        <ellipse cx="212" cy="164" rx="50" ry="20" fill="#dcfce7"/>
        <circle cx="162" cy="112" r="15" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <circle cx="162" cy="112" r="7" fill="#fef08a"/><circle cx="160" cy="112" r="3.5" fill="#0f172a"/>
        <circle cx="192" cy="110" r="14" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <circle cx="192" cy="110" r="6.5" fill="#fef08a"/><circle cx="190" cy="110" r="3" fill="#0f172a"/>
        <path d="M148,142 Q178,154 202,144" fill="none" stroke="#14532d" stroke-width="2.5"/>
        <path d="M262,158 Q304,132 292,188 L266,200 L316,204" fill="none" stroke="#15803d" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M168,176 L154,208 L130,210" fill="none" stroke="#15803d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      `),
  },
  {
    id: 'nur-snail',
    name: 'Garden Snail',
    subject: 'General Science / English & Languages',
    topics: ['Animals & Birds', 'Insects'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['snail', 'shell', 'mollusc', 'garden', 'animal'],
    supportsLabels: true,
    caption: 'Fig: Garden Snail',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M126,184 Q202,188 282,182 Q298,178 292,166 Q268,164 248,156 Q216,136 164,158 Q132,168 126,184 Z" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
        <path d="M276,162 L294,122 M286,164 L310,132" stroke="#92400e" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="294" cy="122" r="4" fill="#0f172a"/><circle cx="310" cy="132" r="4" fill="#0f172a"/>
        <circle cx="192" cy="128" r="46" fill="#d97706" stroke="#78350f" stroke-width="3"/>
        <path d="M192,128 m0,-4 a6,6 0 1,1 -6,6 a14,14 0 1,1 14,14 a24,24 0 1,1 -24,-24 a34,34 0 1,1 34,34" fill="none" stroke="#78350f" stroke-width="2.5"/>
        ${lbl(mode, 134, 86, 'Shell', 'A', 162, 102, 'end')}
        ${lbl(mode, 324, 114, 'Tentacle / eye', 'B', 298, 122)}
        ${lbl(mode, 210, 218, 'Muscular foot', 'C', 210, 186, 'middle')}
      `),
  },
  {
    id: 'nur-cow-face',
    name: 'Cow (Head)',
    subject: 'General Science / English & Languages / Agriculture',
    topics: ['Animals & Birds', 'Family & Community'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['cow', 'cattle', 'farm', 'animal', 'domestic', 'milk', 'agriculture'],
    supportsLabels: false,
    caption: 'Fig: Cow',
    renderSvg: () =>
      wrapSvg(`
        <path d="M158,86 Q128,58 136,42 Q152,66 170,76 Z" fill="#fef3c7" stroke="#78350f" stroke-width="2.5"/>
        <path d="M262,86 Q292,58 284,42 Q268,66 250,76 Z" fill="#fef3c7" stroke="#78350f" stroke-width="2.5"/>
        <ellipse cx="136" cy="108" rx="30" ry="14" fill="#92400e" stroke="#451a03" stroke-width="2.5" transform="rotate(-18 136 108)"/>
        <ellipse cx="284" cy="108" rx="30" ry="14" fill="#92400e" stroke="#451a03" stroke-width="2.5" transform="rotate(18 284 108)"/>
        <path d="M154,84 Q210,64 266,84 L256,174 Q210,206 164,174 Z" fill="#fef9c3" stroke="#78350f" stroke-width="3"/>
        <path d="M158,92 Q188,108 176,142 L162,148 Z" fill="#92400e"/>
        <circle cx="182" cy="126" r="7" fill="#0f172a"/><circle cx="238" cy="126" r="7" fill="#0f172a"/>
        <ellipse cx="210" cy="176" rx="46" ry="26" fill="#fda4af" stroke="#881337" stroke-width="2.5"/>
        <circle cx="192" cy="176" r="6" fill="#881337"/><circle cx="228" cy="176" r="6" fill="#881337"/>
      `),
  },
  {
    id: 'nur-cat',
    name: 'Cat',
    subject: 'General Science / English & Languages',
    topics: ['Animals & Birds'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['cat', 'pet', 'domestic', 'animal', 'whiskers'],
    supportsLabels: false,
    caption: 'Fig: Cat',
    renderSvg: () =>
      wrapSvg(`
        <polygon points="156,104 148,46 192,80" fill="#fb923c" stroke="#9a3412" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="264,104 272,46 228,80" fill="#fb923c" stroke="#9a3412" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="210" cy="138" r="64" fill="#fdba74" stroke="#9a3412" stroke-width="3"/>
        <circle cx="186" cy="126" r="8" fill="#16a34a"/><circle cx="186" cy="126" r="4" fill="#0f172a"/>
        <circle cx="234" cy="126" r="8" fill="#16a34a"/><circle cx="234" cy="126" r="4" fill="#0f172a"/>
        <polygon points="200,148 220,148 210,160" fill="#f43f5e"/>
        <path d="M210,160 Q196,174 186,162 M210,160 Q224,174 234,162" fill="none" stroke="#451a03" stroke-width="2.5"/>
        <g stroke="#451a03" stroke-width="1.8">
          <line x1="176" y1="150" x2="122" y2="142"/><line x1="176" y1="156" x2="122" y2="158"/>
          <line x1="244" y1="150" x2="298" y2="142"/><line x1="244" y1="156" x2="298" y2="158"/>
        </g>
      `),
  },

  // --- PLANTS, TREES & ROOTS ---
  {
    id: 'nur-tree',
    name: 'Parts of a Tree / Plant',
    subject: 'General Science / Agriculture',
    topics: ['Plants & Trees'],
    bands: ['nursery', 'primary'],
    diagramType: 'diagram',
    keywords: ['tree', 'plant', 'roots', 'trunk', 'stem', 'branches', 'leaves', 'soil'],
    supportsLabels: true,
    caption: 'Fig: Parts of a Tree',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="50" y1="184" x2="370" y2="184" stroke="#78350f" stroke-width="2.5" stroke-dasharray="6 4"/>
        <rect x="192" y="108" width="36" height="78" fill="#92400e" stroke="#451a03" stroke-width="2.5"/>
        <path d="M210,186 L210,236 M198,186 L154,226 M222,186 L266,226 M184,202 L134,210 M236,202 L288,212" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
        <circle cx="210" cy="72" r="46" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <circle cx="170" cy="96" r="34" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        <circle cx="250" cy="96" r="34" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        <circle cx="210" cy="96" r="32" fill="#4ade80"/>
        ${lbl(mode, 316, 70, 'Leaves / crown', 'A', 258, 80)}
        ${lbl(mode, 316, 146, 'Trunk / stem', 'B', 228, 146)}
        ${lbl(mode, 316, 212, 'Roots', 'C', 260, 212)}
        ${lbl(mode, 80, 182, 'Soil level', 'D', 120, 184, 'end')}
      `),
  },
  {
    id: 'nur-leaf-parts',
    name: 'Simple Leaf (External Parts)',
    subject: 'General Science / Biology',
    topics: ['Plants & Trees', 'Plant Anatomy'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['leaf', 'blade', 'lamina', 'petiole', 'midrib', 'vein', 'apex', 'plant'],
    supportsLabels: true,
    caption: 'Fig: External Parts of a Leaf',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M98,132 L144,132" stroke="#15803d" stroke-width="6" stroke-linecap="round"/>
        <path d="M142,132 C176,56 268,54 338,132 C268,210 176,208 142,132 Z" fill="#4ade80" stroke="#14532d" stroke-width="3"/>
        <path d="M142,132 L334,132" stroke="#14532d" stroke-width="3"/>
        <g stroke="#14532d" stroke-width="1.8">
          <line x1="184" y1="132" x2="218" y2="90"/><line x1="226" y1="132" x2="262" y2="92"/><line x1="268" y1="132" x2="298" y2="108"/>
          <line x1="184" y1="132" x2="218" y2="174"/><line x1="226" y1="132" x2="262" y2="172"/><line x1="268" y1="132" x2="298" y2="156"/>
        </g>
        ${lbl(mode, 108, 178, 'Petiole (stalk)', 'A', 120, 136, 'middle')}
        ${lbl(mode, 232, 42, 'Lamina (blade)', 'B', 232, 74, 'middle')}
        ${lbl(mode, 362, 132, 'Apex (tip)', 'C', 338, 132)}
        ${lbl(mode, 270, 218, 'Veins / midrib', 'D', 248, 152, 'middle')}
      `),
  },
  {
    id: 'nur-seed-germination',
    name: 'Bean Seed Structure',
    subject: 'General Science / Biology / Agriculture',
    topics: ['Plants & Trees', 'Plant Anatomy'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['bean', 'seed', 'cotyledon', 'embryo', 'radicle', 'plumule', 'testa', 'germination'],
    supportsLabels: true,
    caption: 'Fig: Internal Structure of a Bean Seed',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M132,126 C130,68 232,56 266,94 C294,126 286,192 224,202 C164,210 132,172 132,126 Z" fill="#fef3c7" stroke="#92400e" stroke-width="4"/>
        <path d="M156,118 Q186,98 206,124" fill="none" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>
        <path d="M156,120 Q150,146 168,164" fill="none" stroke="#d97706" stroke-width="6" stroke-linecap="round"/>
        <circle cx="156" cy="120" r="6" fill="#78350f"/>
        ${lbl(mode, 294, 68, 'Testa (seed coat)', 'A', 260, 88)}
        ${lbl(mode, 310, 146, 'Cotyledon', 'B', 246, 146)}
        ${lbl(mode, 118, 66, 'Plumule', 'C', 176, 108, 'end')}
        ${lbl(mode, 110, 184, 'Radicle', 'D', 158, 152, 'end')}
      `),
  },

  // --- HUMAN BODY & SENSES ---
  {
    id: 'nur-hand',
    name: 'Human Hand (5 Fingers)',
    subject: 'General Science / English & Languages / Mathematics',
    topics: ['Human Body & Senses', 'Counting & Numbers'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['hand', 'fingers', 'thumb', 'count', 'body', 'touch', 'five'],
    supportsLabels: true,
    caption: 'Fig: The Human Hand',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M148,184 L126,144 Q120,126 138,128 L160,152 L162,76 Q162,60 176,60 Q188,60 188,76 L190,120 L194,54 Q194,38 208,38 Q222,38 222,54 L222,120 L228,62 Q228,46 242,46 Q254,46 254,62 L250,126 L262,88 Q268,72 280,78 Q290,82 284,98 L266,184 Q264,220 212,220 Q154,220 148,184 Z" fill="#fed7aa" stroke="#9a3412" stroke-width="3" stroke-linejoin="round"/>
        ${lbl(mode, 96, 128, 'Thumb', 'A', 128, 134, 'end')}
        ${lbl(mode, 136, 48, 'Index', 'B', 174, 62, 'end')}
        ${lbl(mode, 210, 24, 'Middle', 'C', 208, 38, 'middle')}
        ${lbl(mode, 304, 78, 'Little finger', 'D', 278, 84)}
      `),
  },
  {
    id: 'nur-tooth-simple',
    name: 'Human Tooth (Section)',
    subject: 'General Science / Biology',
    topics: ['Human Body & Senses', 'Health & Hygiene', 'Digestive System'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['tooth', 'teeth', 'enamel', 'dentine', 'pulp', 'gum', 'root', 'dental'],
    supportsLabels: true,
    caption: 'Fig: Vertical Section of a Tooth',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="116" y="138" width="188" height="44" rx="16" fill="#fda4af" stroke="#be123c" stroke-width="2"/>
        <path d="M164,138 C154,84 166,46 196,52 Q210,58 224,52 C254,46 266,84 256,138 L244,218 Q236,230 226,210 L214,166 L206,166 L194,210 Q184,230 176,218 Z" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <path d="M174,134 C166,92 176,62 198,66 Q210,72 222,66 C244,62 254,92 246,134 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
        <path d="M192,134 Q190,94 210,94 Q230,94 228,134 L222,174 L216,144 L204,144 L198,174 Z" fill="#ef4444" opacity="0.8"/>
        ${lbl(mode, 304, 64, 'Enamel', 'A', 248, 72)}
        ${lbl(mode, 304, 102, 'Dentine', 'B', 242, 102)}
        ${lbl(mode, 304, 134, 'Pulp cavity', 'C', 222, 122)}
        ${lbl(mode, 118, 212, 'Root', 'D', 182, 208, 'end')}
      `),
  },

  // --- EVERYDAY OBJECTS, CLASSROOM, CLOTHING & TRANSPORT ---
  {
    id: 'nur-book',
    name: 'Open Book',
    subject: 'English & Languages',
    topics: ['Objects & Classroom', 'Alphabet & Phonics'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['book', 'read', 'classroom', 'school', 'page', 'object'],
    supportsLabels: false,
    caption: 'Fig: Open Book',
    renderSvg: () =>
      wrapSvg(`
        <path d="M68,66 Q142,52 210,76 L210,206 Q142,182 68,196 Z" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
        <path d="M352,66 Q278,52 210,76 L210,206 Q278,182 352,196 Z" fill="#eff6ff" stroke="#1d4ed8" stroke-width="3"/>
        <g stroke="#64748b" stroke-width="2.5" stroke-linecap="round">
          <line x1="94" y1="98" x2="184" y2="106"/><line x1="94" y1="122" x2="184" y2="130"/><line x1="94" y1="146" x2="184" y2="154"/><line x1="94" y1="170" x2="160" y2="176"/>
          <line x1="236" y1="106" x2="326" y2="98"/><line x1="236" y1="130" x2="326" y2="122"/><line x1="236" y1="154" x2="326" y2="146"/>
        </g>
      `),
  },
  {
    id: 'nur-pencil',
    name: 'Pencil',
    subject: 'English & Languages / Mathematics',
    topics: ['Objects & Classroom', 'Measurement & Scales'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['pencil', 'write', 'classroom', 'school', 'length', 'measure'],
    supportsLabels: true,
    caption: 'Fig: Pencil',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="92" y="110" width="210" height="40" fill="#facc15" stroke="#854d0e" stroke-width="2.5"/>
        <rect x="68" y="110" width="24" height="40" rx="5" fill="#fda4af" stroke="#881337" stroke-width="2.5"/>
        <rect x="90" y="110" width="16" height="40" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
        <polygon points="302,110 356,130 302,150" fill="#fde68a" stroke="#854d0e" stroke-width="2.5"/>
        <polygon points="338,123 356,130 338,137" fill="#0f172a"/>
        <line x1="106" y1="124" x2="302" y2="124" stroke="#ca8a04" stroke-width="1.5"/>
        <line x1="106" y1="136" x2="302" y2="136" stroke="#ca8a04" stroke-width="1.5"/>
        ${lbl(mode, 78, 80, 'Rubber / eraser', 'A', 78, 110, 'middle')}
        ${lbl(mode, 206, 80, 'Body', 'B', 206, 110, 'middle')}
        ${lbl(mode, 348, 80, 'Lead / tip', 'C', 348, 126, 'middle')}
      `),
  },
  {
    id: 'nur-cup',
    name: 'Cup / Mug',
    subject: 'English & Languages / General Science',
    topics: ['Objects & Classroom', 'Health & Hygiene'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['cup', 'mug', 'drink', 'household', 'kitchen', 'object'],
    supportsLabels: false,
    caption: 'Fig: Cup',
    renderSvg: () =>
      wrapSvg(`
        <path d="M266,104 C312,102 316,166 264,168" fill="none" stroke="#2563eb" stroke-width="14" stroke-linecap="round"/>
        <path d="M138,84 L268,84 L256,198 Q203,218 150,198 Z" fill="#3b82f6" stroke="#1e3a8a" stroke-width="3"/>
        <ellipse cx="203" cy="84" rx="65" ry="14" fill="#93c5fd" stroke="#1e3a8a" stroke-width="3"/>
      `),
  },
  {
    id: 'nur-chair',
    name: 'Wooden Chair',
    subject: 'English & Languages',
    topics: ['Objects & Classroom', 'Shelter & Houses'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['chair', 'furniture', 'sit', 'classroom', 'household', 'object'],
    supportsLabels: false,
    caption: 'Fig: Chair',
    renderSvg: () =>
      wrapSvg(`
        <rect x="148" y="42" width="110" height="86" rx="6" fill="#d97706" stroke="#78350f" stroke-width="3"/>
        <rect x="164" y="60" width="78" height="22" rx="4" fill="#fef3c7" stroke="#78350f" stroke-width="2"/>
        <polygon points="148,128 258,128 286,158 134,158" fill="#b45309" stroke="#78350f" stroke-width="3" stroke-linejoin="round"/>
        <rect x="142" y="158" width="14" height="68" fill="#78350f"/>
        <rect x="262" y="158" width="14" height="68" fill="#78350f"/>
        <rect x="172" y="158" width="12" height="52" fill="#92400e"/>
        <rect x="234" y="158" width="12" height="52" fill="#92400e"/>
      `),
  },
  {
    id: 'nur-shirt',
    name: 'T-Shirt (Clothing)',
    subject: 'English & Languages',
    topics: ['Objects & Classroom', 'Family & Community'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['shirt', 't-shirt', 'clothes', 'clothing', 'wear', 'uniform'],
    supportsLabels: false,
    caption: 'Fig: Shirt',
    renderSvg: () =>
      wrapSvg(`
        <path d="M162,48 Q210,74 258,48 L320,88 L294,132 L268,114 L268,218 L152,218 L152,114 L126,132 L100,88 Z" fill="#0ea5e9" stroke="#0c4a6e" stroke-width="3" stroke-linejoin="round"/>
        <path d="M162,48 Q210,88 258,48" fill="none" stroke="#0c4a6e" stroke-width="3"/>
      `),
  },
  {
    id: 'nur-car',
    name: 'Car (Transport)',
    subject: 'History & Social Studies / English & Languages',
    topics: ['Transport', 'Objects & Classroom'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['car', 'vehicle', 'road', 'transport', 'wheel', 'travel'],
    supportsLabels: true,
    caption: 'Fig: Motor Car',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M72,162 L92,118 L142,114 L168,74 L266,74 L302,114 L348,124 L356,162 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="174,84 214,84 214,114 152,114" fill="#bae6fd" stroke="#0f172a" stroke-width="2"/>
        <polygon points="224,84 260,84 288,114 224,114" fill="#bae6fd" stroke="#0f172a" stroke-width="2"/>
        <circle cx="134" cy="170" r="28" fill="#1e293b" stroke="#0f172a" stroke-width="2"/><circle cx="134" cy="170" r="12" fill="#e2e8f0"/>
        <circle cx="290" cy="170" r="28" fill="#1e293b" stroke="#0f172a" stroke-width="2"/><circle cx="290" cy="170" r="12" fill="#e2e8f0"/>
        ${lbl(mode, 214, 48, 'Windscreen / window', 'A', 194, 84, 'middle')}
        ${lbl(mode, 344, 198, 'Wheel / tyre', 'B', 308, 184)}
        ${lbl(mode, 76, 100, 'Bonnet', 'C', 110, 118, 'end')}
      `),
  },
  {
    id: 'nur-bicycle',
    name: 'Bicycle',
    subject: 'History & Social Studies / General Science',
    topics: ['Transport', 'Simple Machines'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['bicycle', 'bike', 'transport', 'wheel', 'pedal', 'machine'],
    supportsLabels: true,
    caption: 'Fig: Bicycle',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="118" cy="172" r="46" fill="none" stroke="#1e293b" stroke-width="5"/>
        <circle cx="302" cy="172" r="46" fill="none" stroke="#1e293b" stroke-width="5"/>
        <line x1="118" y1="172" x2="202" y2="172" stroke="#0E6A33" stroke-width="5"/>
        <line x1="202" y1="172" x2="262" y2="104" stroke="#0E6A33" stroke-width="5"/>
        <line x1="262" y1="104" x2="154" y2="104" stroke="#0E6A33" stroke-width="5"/>
        <line x1="154" y1="104" x2="118" y2="172" stroke="#0E6A33" stroke-width="5"/>
        <line x1="154" y1="104" x2="202" y2="172" stroke="#0E6A33" stroke-width="5"/>
        <line x1="262" y1="104" x2="302" y2="172" stroke="#0E6A33" stroke-width="5"/>
        <line x1="138" y1="88" x2="176" y2="88" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/>
        <line x1="154" y1="104" x2="154" y2="88" stroke="#0f172a" stroke-width="4"/>
        <line x1="262" y1="104" x2="254" y2="74" stroke="#0f172a" stroke-width="4"/>
        <path d="M236,74 L274,74" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
        <circle cx="202" cy="172" r="11" fill="#64748b" stroke="#0f172a" stroke-width="2"/>
        ${lbl(mode, 152, 54, 'Saddle', 'A', 152, 84, 'middle')}
        ${lbl(mode, 290, 56, 'Handlebar', 'B', 268, 72)}
        ${lbl(mode, 210, 224, 'Pedal / crank', 'C', 202, 182, 'middle')}
      `),
  },
  {
    id: 'nur-boat',
    name: 'Sailboat',
    subject: 'History & Social Studies / English & Languages',
    topics: ['Transport'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['boat', 'ship', 'sail', 'water', 'lake', 'transport'],
    supportsLabels: false,
    caption: 'Fig: Sailboat',
    renderSvg: () =>
      wrapSvg(`
        <path d="M40,206 Q80,192 120,206 Q160,220 200,206 Q240,192 280,206 Q320,220 380,206 L380,248 L40,248 Z" fill="#93c5fd"/>
        <line x1="210" y1="42" x2="210" y2="164" stroke="#78350f" stroke-width="6"/>
        <polygon points="214,48 310,152 214,152" fill="#f8fafc" stroke="#334155" stroke-width="2.5"/>
        <polygon points="204,64 134,152 204,152" fill="#fef3c7" stroke="#334155" stroke-width="2.5"/>
        <polygon points="96,162 324,162 292,202 128,202" fill="#b45309" stroke="#451a03" stroke-width="3"/>
      `),
  },
  {
    id: 'nur-aeroplane',
    name: 'Aeroplane',
    subject: 'History & Social Studies / English & Languages',
    topics: ['Transport'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['aeroplane', 'airplane', 'plane', 'air', 'fly', 'transport'],
    supportsLabels: false,
    caption: 'Fig: Aeroplane',
    renderSvg: () =>
      wrapSvg(`
        <polygon points="104,126 78,74 114,74 148,126" fill="#0284c7" stroke="#0c4a6e" stroke-width="2.5"/>
        <ellipse cx="218" cy="134" rx="134" ry="26" fill="#e2e8f0" stroke="#334155" stroke-width="3"/>
        <polygon points="186,134 268,134 234,202 198,202" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2.5"/>
        <polygon points="196,120 242,120 226,86 206,86" fill="#7dd3fc" stroke="#0c4a6e" stroke-width="2"/>
        <g fill="#0284c7">
          <circle cx="290" cy="128" r="6"/><circle cx="268" cy="128" r="5"/><circle cx="246" cy="128" r="5"/>
          <circle cx="174" cy="128" r="5"/><circle cx="152" cy="128" r="5"/>
        </g>
      `),
  },

  // --- SHAPES, COLOURS, FRACTIONS, MONEY & MEASUREMENTS ---
  {
    id: 'nur-shapes-chart',
    name: 'Basic 2D Shapes Set',
    subject: 'Mathematics / Nursery',
    topics: ['Shapes & Colours', 'Geometry & Angles'],
    bands: ['nursery', 'primary'],
    diagramType: 'symbol_chart',
    keywords: ['shape', 'circle', 'square', 'triangle', 'rectangle', 'oval', 'star', 'colour'],
    supportsLabels: true,
    caption: 'Fig: Basic 2D Shapes',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="76" cy="82" r="36" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
        <rect x="172" y="46" width="72" height="72" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2.5"/>
        <polygon points="338,46 378,118 298,118" fill="#22c55e" stroke="#14532d" stroke-width="2.5"/>
        <rect x="34" y="160" width="96" height="52" fill="#f59e0b" stroke="#92400e" stroke-width="2.5"/>
        <ellipse cx="208" cy="186" rx="48" ry="28" fill="#a855f7" stroke="#581c87" stroke-width="2.5"/>
        <polygon points="338,154 368,186 338,218 308,186" fill="#ec4899" stroke="#831843" stroke-width="2.5"/>
        ${lbl(mode, 76, 138, 'Circle', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 208, 138, 'Square', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 338, 138, 'Triangle', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 82, 232, 'Rectangle', 'D', undefined, undefined, 'middle')}
        ${lbl(mode, 208, 232, 'Oval', 'E', undefined, undefined, 'middle')}
        ${lbl(mode, 338, 232, 'Diamond', 'F', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-fraction-bars',
    name: 'Fraction Bars (Whole to Quarters)',
    subject: 'Mathematics',
    topics: ['Fractions', 'Counting & Numbers'],
    bands: ['primary'],
    diagramType: 'chart',
    keywords: ['fraction', 'half', 'third', 'quarter', 'bar', 'equivalent', 'primary'],
    supportsLabels: true,
    caption: 'Fig: Equivalent Fraction Bars',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="60" y="34" width="300" height="36" fill="#dbeafe" stroke="#1e3a8a" stroke-width="2"/>
        ${mode === 'unlabelled' ? '' : `<text x="210" y="57" text-anchor="middle" font-size="13" font-weight="800" fill="#1e3a8a">1 Whole</text>`}
        <rect x="60" y="88" width="150" height="36" fill="#bbf7d0" stroke="#14532d" stroke-width="2"/>
        <rect x="210" y="88" width="150" height="36" fill="#f0fdf4" stroke="#14532d" stroke-width="2"/>
        ${mode === 'unlabelled' ? '' : `<text x="135" y="111" text-anchor="middle" font-size="12" font-weight="800" fill="#14532d">1/2</text><text x="285" y="111" text-anchor="middle" font-size="12" font-weight="800" fill="#14532d">1/2</text>`}
        <rect x="60" y="142" width="100" height="36" fill="#fef08a" stroke="#854d0e" stroke-width="2"/>
        <rect x="160" y="142" width="100" height="36" fill="#fefce8" stroke="#854d0e" stroke-width="2"/>
        <rect x="260" y="142" width="100" height="36" fill="#fefce8" stroke="#854d0e" stroke-width="2"/>
        ${mode === 'unlabelled' ? '' : `<text x="110" y="165" text-anchor="middle" font-size="12" font-weight="800" fill="#854d0e">1/3</text><text x="210" y="165" text-anchor="middle" font-size="12" font-weight="800" fill="#854d0e">1/3</text><text x="310" y="165" text-anchor="middle" font-size="12" font-weight="800" fill="#854d0e">1/3</text>`}
        <rect x="60" y="196" width="75" height="36" fill="#fed7aa" stroke="#9a3412" stroke-width="2"/>
        <rect x="135" y="196" width="75" height="36" fill="#fff7ed" stroke="#9a3412" stroke-width="2"/>
        <rect x="210" y="196" width="75" height="36" fill="#fff7ed" stroke="#9a3412" stroke-width="2"/>
        <rect x="285" y="196" width="75" height="36" fill="#fff7ed" stroke="#9a3412" stroke-width="2"/>
        ${mode === 'unlabelled' ? '' : `<text x="97" y="219" text-anchor="middle" font-size="12" font-weight="800" fill="#9a3412">1/4</text><text x="172" y="219" text-anchor="middle" font-size="12" font-weight="800" fill="#9a3412">1/4</text><text x="247" y="219" text-anchor="middle" font-size="12" font-weight="800" fill="#9a3412">1/4</text><text x="322" y="219" text-anchor="middle" font-size="12" font-weight="800" fill="#9a3412">1/4</text>`}
      `),
  },
  {
    id: 'math-fraction-circle',
    name: 'Fraction Circle (Shaded 3/8)',
    subject: 'Mathematics',
    topics: ['Fractions', 'Circles'],
    bands: ['primary'],
    diagramType: 'chart',
    keywords: ['fraction', 'circle', 'shaded', 'pie', 'sector', 'eighths'],
    supportsLabels: true,
    caption: 'Fig: Shaded Fraction of a Circle',
    renderSvg: (mode) => {
      const cx = 210, cy = 128, r = 86;
      const slices = Array.from({ length: 8 }, (_, i) => {
        const a1 = ((i * 45 - 90) * Math.PI) / 180;
        const a2 = (((i + 1) * 45 - 90) * Math.PI) / 180;
        const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
        const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
        const fill = i < 3 ? '#0E6A33' : '#f8fafc';
        return `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 0,1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${fill}" stroke="#0f172a" stroke-width="2"/>`;
      }).join('');
      return wrapSvg(`
        ${slices}
        ${mode === 'unlabelled' ? '' : `<text x="210" y="242" text-anchor="middle" font-size="13" font-weight="800" fill="#0f172a">${mode === 'letter_labelled' ? 'A = shaded region' : 'Shaded fraction = 3/8'}</text>`}
      `);
    },
  },
  {
    id: 'math-ugx-money',
    name: 'Coins & Banknote (UGX Money)',
    subject: 'Mathematics / History & Social Studies',
    topics: ['Money & Currency', 'Counting & Numbers'],
    bands: ['primary'],
    diagramType: 'illustration',
    keywords: ['money', 'ugx', 'shillings', 'coin', 'note', 'currency', 'shopping', 'uganda'],
    supportsLabels: false,
    caption: 'Fig: Ugandan Currency Examples',
    renderSvg: () =>
      wrapSvg(`
        <rect x="46" y="42" width="196" height="92" rx="6" fill="#dcfce7" stroke="#166534" stroke-width="3"/>
        <rect x="56" y="52" width="176" height="72" rx="4" fill="none" stroke="#166534" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="144" y="88" text-anchor="middle" font-size="20" font-weight="800" fill="#14532d">1,000</text>
        <text x="144" y="108" text-anchor="middle" font-size="10" font-weight="700" fill="#166534">UGANDA SHILLINGS</text>
        <circle cx="310" cy="88" r="40" fill="#cbd5e1" stroke="#334155" stroke-width="3"/>
        <text x="310" y="92" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">500</text>
        <circle cx="136" cy="196" r="36" fill="#fde047" stroke="#854d0e" stroke-width="3"/>
        <text x="136" y="200" text-anchor="middle" font-size="14" font-weight="800" fill="#713f12">200</text>
        <circle cx="246" cy="196" r="32" fill="#e2e8f0" stroke="#475569" stroke-width="3"/>
        <text x="246" y="200" text-anchor="middle" font-size="14" font-weight="800" fill="#0f172a">100</text>
        <circle cx="336" cy="196" r="28" fill="#fdba74" stroke="#9a3412" stroke-width="3"/>
        <text x="336" y="200" text-anchor="middle" font-size="13" font-weight="800" fill="#7c2d12">50</text>
      `),
  },
  {
    id: 'math-ruler',
    name: 'Centimetre Ruler (10 cm)',
    subject: 'Mathematics / Physics',
    topics: ['Measurement & Scales', 'Measurement & Pressure'],
    bands: ['primary', 'secondary'],
    diagramType: 'illustration',
    keywords: ['ruler', 'cm', 'millimetre', 'length', 'measure', 'scale'],
    supportsLabels: true,
    caption: 'Fig: Measuring Length with a Ruler',
    renderSvg: (mode) => {
      const ticks = Array.from({ length: 21 }, (_, i) => {
        const x = 60 + i * 15;
        const h = i % 2 === 0 ? 22 : 12;
        const txt = i % 2 === 0 && mode !== 'unlabelled' ? `<text x="${x}" y="182" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${i / 2}</text>` : '';
        return `<line x1="${x}" y1="138" x2="${x}" y2="${138 + h}" stroke="#0f172a" stroke-width="${i % 2 === 0 ? 2 : 1.2}"/>${txt}`;
      }).join('');
      return wrapSvg(`
        <rect x="60" y="96" width="180" height="30" rx="3" fill="#0E6A33" stroke="#064e3b" stroke-width="2"/>
        <text x="150" y="116" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">${mode === 'labelled' ? '6.0 cm' : mode === 'letter_labelled' ? 'A' : ''}</text>
        <rect x="46" y="138" width="328" height="54" rx="4" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
        ${ticks}
        <text x="364" y="182" text-anchor="end" font-size="9" font-weight="700" fill="#78350f">cm</text>
      `);
    },
  },
  {
    id: 'math-balance-scale',
    name: 'Beam Balance Scale',
    subject: 'Mathematics / General Science / Physics',
    topics: ['Measurement & Scales', 'Simple Machines', 'Forces & Motion'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['balance', 'scale', 'mass', 'weight', 'kilogram', 'gram', 'measure'],
    supportsLabels: true,
    caption: 'Fig: Beam Balance Scale',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="148" y="212" width="124" height="16" rx="4" fill="#334155"/>
        <rect x="202" y="88" width="16" height="126" fill="#64748b"/>
        <polygon points="210,72 198,92 222,92" fill="#0f172a"/>
        <line x1="92" y1="88" x2="328" y2="88" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
        <line x1="92" y1="88" x2="66" y2="152" stroke="#475569" stroke-width="2"/>
        <line x1="92" y1="88" x2="118" y2="152" stroke="#475569" stroke-width="2"/>
        <path d="M54,152 Q92,184 130,152 Z" fill="#cbd5e1" stroke="#334155" stroke-width="2.5"/>
        <rect x="74" y="128" width="36" height="24" rx="2" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        <line x1="328" y1="88" x2="302" y2="152" stroke="#475569" stroke-width="2"/>
        <line x1="328" y1="88" x2="354" y2="152" stroke="#475569" stroke-width="2"/>
        <path d="M290,152 Q328,184 366,152 Z" fill="#cbd5e1" stroke="#334155" stroke-width="2.5"/>
        <rect x="312" y="122" width="32" height="30" rx="2" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2"/>
        <text x="328" y="142" text-anchor="middle" font-size="10" font-weight="800" fill="#ffffff">${mode === 'labelled' ? '1 kg' : ''}</text>
        ${lbl(mode, 210, 52, 'Fulcrum / pivot', 'A', 210, 74, 'middle')}
        ${lbl(mode, 92, 200, 'Scale pan', 'B', 92, 168, 'middle')}
        ${lbl(mode, 328, 200, 'Standard mass', 'C', 328, 138, 'middle')}
      `),
  },
  {
    id: 'sci-thermometer',
    name: 'Clinical / Lab Thermometer',
    subject: 'General Science / Physics / Chemistry',
    topics: ['Measurement & Scales', 'Health & Hygiene', 'Heat & Thermodynamics'],
    bands: ['primary', 'secondary'],
    diagramType: 'apparatus',
    keywords: ['thermometer', 'temperature', 'celsius', 'mercury', 'heat', 'fever'],
    supportsLabels: true,
    caption: 'Fig: Mercury-in-Glass Thermometer',
    renderSvg: (mode) => {
      const marks = Array.from({ length: 11 }, (_, i) => {
        const x = 112 + i * 24;
        return `<line x1="${x}" y1="112" x2="${x}" y2="${i % 2 === 0 ? 124 : 119}" stroke="#0f172a" stroke-width="1.5"/>`;
      }).join('');
      return wrapSvg(`
        <circle cx="88" cy="130" r="24" fill="#dc2626" stroke="#334155" stroke-width="3"/>
        <rect x="104" y="112" width="268" height="36" rx="18" fill="#f8fafc" stroke="#334155" stroke-width="3"/>
        <rect x="102" y="124" width="186" height="12" rx="4" fill="#dc2626"/>
        ${marks}
        ${lbl(mode, 88, 76, 'Bulb', 'A', 88, 108, 'middle')}
        ${lbl(mode, 238, 76, 'Capillary bore', 'B', 238, 124, 'middle')}
        ${lbl(mode, 342, 184, 'Glass stem', 'C', 342, 148, 'middle')}
      `);
    },
  },

  // --- PRIMARY SCIENCE: FOOD CHAIN, SIMPLE MACHINES, WEATHER ---
  {
    id: 'sci-food-chain',
    name: 'Simple Food Chain',
    subject: 'General Science / Biology',
    topics: ['Food Chains', 'Ecology & Cycles'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['food chain', 'producer', 'consumer', 'herbivore', 'carnivore', 'ecology', 'grass'],
    supportsLabels: true,
    caption: 'Fig: A Simple Food Chain',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="28" y="88" width="96" height="72" rx="12" fill="#dcfce7" stroke="#15803d" stroke-width="2.5"/>
        <path d="M56,144 Q52,118 46,104 M76,144 Q76,112 76,100 M96,144 Q100,118 106,104" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
        <text x="76" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="#14532d">Grass</text>
        <path d="M128,124 L158,124" stroke="#0f172a" stroke-width="3"/><polygon points="158,118 170,124 158,130" fill="#0f172a"/>
        <rect x="172" y="88" width="96" height="72" rx="12" fill="#fef9c3" stroke="#a16207" stroke-width="2.5"/>
        <ellipse cx="220" cy="122" rx="24" ry="10" fill="#84cc16" stroke="#365314" stroke-width="2"/>
        <text x="220" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="#713f12">Grasshopper</text>
        <path d="M272,124 L298,124" stroke="#0f172a" stroke-width="3"/><polygon points="298,118 310,124 298,130" fill="#0f172a"/>
        <rect x="312" y="88" width="84" height="72" rx="12" fill="#fee2e2" stroke="#b91c1c" stroke-width="2.5"/>
        <circle cx="354" cy="122" r="14" fill="#22c55e" stroke="#14532d" stroke-width="2"/>
        <text x="354" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="#7f1d1d">Frog</text>
        ${lbl(mode, 76, 68, 'Producer', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 220, 68, 'Primary consumer', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 354, 68, 'Secondary consumer', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'sci-simple-lever',
    name: 'First-Class Lever',
    subject: 'General Science / Physics',
    topics: ['Simple Machines', 'Simple Machines & Pulleys', 'Forces & Motion'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['lever', 'fulcrum', 'pivot', 'load', 'effort', 'simple machine', 'crowbar'],
    supportsLabels: true,
    caption: 'Fig: First-Class Lever',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="40" y1="204" x2="380" y2="204" stroke="#475569" stroke-width="3"/>
        <polygon points="210,148 184,204 236,204" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="64" y="132" width="292" height="16" rx="4" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="76" y="88" width="54" height="44" rx="4" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5"/>
        <line x1="336" y1="74" x2="336" y2="122" stroke="#0E6A33" stroke-width="5"/>
        <polygon points="326,118 346,118 336,132" fill="#0E6A33"/>
        ${lbl(mode, 103, 72, 'Load', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 232, 'Fulcrum / pivot', 'B', 210, 186, 'middle')}
        ${lbl(mode, 336, 56, 'Effort', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'sci-inclined-plane',
    name: 'Inclined Plane (Ramp)',
    subject: 'General Science / Physics',
    topics: ['Simple Machines', 'Simple Machines & Pulleys'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['inclined plane', 'ramp', 'simple machine', 'load', 'effort', 'slope'],
    supportsLabels: true,
    caption: 'Fig: Inclined Plane',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="64,204 356,204 356,88" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
        <g transform="translate(182 146) rotate(-21.7)">
          <rect x="-24" y="-34" width="48" height="34" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2.5"/>
          <line x1="24" y1="-17" x2="72" y2="-17" stroke="#dc2626" stroke-width="3.5"/>
          <polygon points="70,-24 84,-17 70,-10" fill="#dc2626"/>
        </g>
        ${lbl(mode, 370, 146, 'Height (h)', 'A', 356, 146)}
        ${lbl(mode, 210, 232, 'Base length', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 126, 120, 'Load', 'C', 166, 134, 'end')}
      `),
  },
  {
    id: 'sci-wheel-axle',
    name: 'Wheel and Axle',
    subject: 'General Science / Physics',
    topics: ['Simple Machines', 'Simple Machines & Pulleys'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['wheel', 'axle', 'windlass', 'simple machine', 'well'],
    supportsLabels: true,
    caption: 'Fig: Wheel and Axle',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="152" cy="128" r="78" fill="#bfdbfe" stroke="#1e3a8a" stroke-width="3"/>
        <circle cx="152" cy="128" r="24" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="176" y="108" width="128" height="40" fill="#94a3b8" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="252" y1="148" x2="252" y2="210" stroke="#78350f" stroke-width="3"/>
        <rect x="236" y="206" width="32" height="28" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        ${lbl(mode, 152, 34, 'Wheel (R)', 'A', 152, 52, 'middle')}
        ${lbl(mode, 326, 128, 'Axle (r)', 'B', 302, 128)}
        ${lbl(mode, 286, 224, 'Load', 'C', 268, 220)}
      `),
  },
  {
    id: 'sci-weather-symbols',
    name: 'Weather Symbols Chart',
    subject: 'General Science / Geography',
    topics: ['Weather & Water Cycle', 'Weather Instruments'],
    bands: ['nursery', 'primary'],
    diagramType: 'symbol_chart',
    keywords: ['weather', 'sunny', 'cloudy', 'rainy', 'windy', 'storm', 'symbols'],
    supportsLabels: true,
    caption: 'Fig: Common Weather Symbols',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="72" cy="96" r="28" fill="#fde047" stroke="#d97706" stroke-width="3"/>
        <g stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round">
          <line x1="72" y1="50" x2="72" y2="60"/><line x1="72" y1="132" x2="72" y2="142"/>
          <line x1="26" y1="96" x2="36" y2="96"/><line x1="108" y1="96" x2="118" y2="96"/>
        </g>
        <path d="M142,116 Q138,88 164,86 Q172,62 198,74 Q224,68 228,96 Q244,102 232,122 L148,122 Z" fill="#cbd5e1" stroke="#475569" stroke-width="2.5"/>
        <path d="M278,100 Q274,74 300,72 Q308,52 332,62 Q358,56 362,82 Q374,90 364,106 L284,106 Z" fill="#94a3b8" stroke="#334155" stroke-width="2.5"/>
        <g stroke="#2563eb" stroke-width="3" stroke-linecap="round">
          <line x1="296" y1="118" x2="288" y2="140"/><line x1="322" y1="118" x2="314" y2="140"/><line x1="348" y1="118" x2="340" y2="140"/>
        </g>
        ${lbl(mode, 72, 186, 'Sunny', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 188, 186, 'Cloudy', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 322, 186, 'Rainy', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'agr-jembe-hoe',
    name: 'Garden Tools (Hoe & Rake)',
    subject: 'Agriculture / General Science',
    topics: ['Farming Tools', 'Crop Implements'],
    bands: ['primary', 'secondary'],
    diagramType: 'illustration',
    keywords: ['hoe', 'jembe', 'rake', 'farming', 'tool', 'dig', 'garden', 'agriculture'],
    supportsLabels: true,
    caption: 'Fig: Common Garden Tools',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="96" y="42" width="14" height="162" rx="4" fill="#b45309" stroke="#451a03" stroke-width="2" transform="rotate(14 103 123)"/>
        <polygon points="82,190 148,186 154,226 88,232" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="278" y="42" width="14" height="156" rx="4" fill="#b45309" stroke="#451a03" stroke-width="2"/>
        <rect x="232" y="194" width="106" height="12" rx="2" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <g stroke="#0f172a" stroke-width="4" stroke-linecap="round">
          <line x1="242" y1="206" x2="242" y2="230"/><line x1="264" y1="206" x2="264" y2="230"/>
          <line x1="286" y1="206" x2="286" y2="230"/><line x1="308" y1="206" x2="308" y2="230"/>
          <line x1="328" y1="206" x2="328" y2="230"/>
        </g>
        ${lbl(mode, 152, 68, 'Hand hoe (jembe)', 'A', 120, 74)}
        ${lbl(mode, 336, 120, 'Garden rake', 'B', 292, 120)}
      `),
  },
  {
    id: 'agr-watering-can',
    name: 'Watering Can',
    subject: 'Agriculture / General Science',
    topics: ['Farming Tools', 'Sprayers & Irrigation'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['watering can', 'irrigation', 'garden', 'plant', 'water', 'agriculture'],
    supportsLabels: true,
    caption: 'Fig: Watering Can',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M138,118 C92,108 92,190 142,188" fill="none" stroke="#15803d" stroke-width="10" stroke-linecap="round"/>
        <rect x="142" y="112" width="112" height="92" rx="6" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
        <path d="M148,112 Q198,64 248,112" fill="none" stroke="#15803d" stroke-width="10" stroke-linecap="round"/>
        <polygon points="254,180 318,108 326,118 254,198" fill="#16a34a" stroke="#14532d" stroke-width="2.5"/>
        <ellipse cx="328" cy="108" rx="14" ry="22" fill="#94a3b8" stroke="#0f172a" stroke-width="2.5" transform="rotate(-38 328 108)"/>
        ${lbl(mode, 198, 62, 'Handle', 'A', 198, 88, 'middle')}
        ${lbl(mode, 294, 178, 'Spout', 'B', 284, 152)}
        ${lbl(mode, 360, 88, 'Rose', 'C', 338, 102)}
      `),
  },
  {
    id: 'nur-house-hut',
    name: 'Traditional Grass-Thatched Hut',
    subject: 'History & Social Studies / English & Languages',
    topics: ['Shelter & Houses', 'Family & Community'],
    bands: ['nursery', 'primary'],
    diagramType: 'illustration',
    keywords: ['hut', 'shelter', 'house', 'thatch', 'traditional', 'africa', 'home'],
    supportsLabels: true,
    caption: 'Fig: Traditional Hut',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="60" y1="212" x2="360" y2="212" stroke="#15803d" stroke-width="4"/>
        <rect x="132" y="128" width="156" height="84" fill="#fde68a" stroke="#92400e" stroke-width="3"/>
        <polygon points="210,36 96,132 324,132" fill="#d97706" stroke="#78350f" stroke-width="3" stroke-linejoin="round"/>
        <rect x="190" y="158" width="40" height="54" rx="4" fill="#78350f" stroke="#451a03" stroke-width="2.5"/>
        ${lbl(mode, 292, 66, 'Thatch roof', 'A', 252, 80)}
        ${lbl(mode, 318, 172, 'Mud wall', 'B', 288, 172)}
        ${lbl(mode, 118, 188, 'Door', 'C', 190, 188, 'end')}
      `),
  },
  {
    id: 'nur-bucket-hygiene',
    name: 'Handwashing Station (Tippy Tap)',
    subject: 'General Science / Health & Hygiene',
    topics: ['Health & Hygiene'],
    bands: ['primary'],
    diagramType: 'diagram',
    keywords: ['hygiene', 'tippy tap', 'handwashing', 'soap', 'water', 'health', 'sanitation'],
    supportsLabels: true,
    caption: 'Fig: Tippy Tap Handwashing Station',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="112" y1="226" x2="112" y2="74" stroke="#78350f" stroke-width="7"/>
        <line x1="308" y1="226" x2="308" y2="74" stroke="#78350f" stroke-width="7"/>
        <line x1="102" y1="84" x2="318" y2="84" stroke="#78350f" stroke-width="6"/>
        <rect x="174" y="96" width="58" height="72" rx="8" fill="#fef08a" stroke="#854d0e" stroke-width="2.5"/>
        <rect x="176" y="130" width="54" height="36" rx="4" fill="#60a5fa" opacity="0.6"/>
        <line x1="203" y1="84" x2="203" y2="96" stroke="#334155" stroke-width="3"/>
        <line x1="228" y1="168" x2="262" y2="218" stroke="#334155" stroke-width="2"/>
        <line x1="234" y1="220" x2="294" y2="210" stroke="#78350f" stroke-width="5"/>
        <rect x="128" y="134" width="22" height="14" rx="3" fill="#f472b6" stroke="#831843" stroke-width="1.5"/>
        ${lbl(mode, 256, 114, 'Jerrycan', 'A', 232, 122)}
        ${lbl(mode, 96, 140, 'Soap', 'B', 128, 140, 'end')}
        ${lbl(mode, 330, 214, 'Foot pedal', 'C', 292, 212)}
      `),
  },
];
