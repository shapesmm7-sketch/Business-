import { EducationalImageItem, lbl, wrapSvg } from './eduLibraryTypes';

export const PACK_GEO_HIST_SOCIAL_RE: EducationalImageItem[] = [
  // --- GEOGRAPHY ---
  {
    id: 'geo-uganda-map',
    name: 'Outline Map of Uganda',
    subject: 'Geography / History & Social Studies',
    topics: ['Uganda & East Africa', 'Maps & Compass'],
    bands: ['primary', 'secondary'],
    diagramType: 'map',
    keywords: ['uganda', 'map', 'east africa', 'lake victoria', 'kampala', 'nile', 'geography'],
    supportsLabels: true,
    caption: 'Fig: Outline Map of Uganda',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M158,42 L254,48 L268,94 L278,136 L262,172 L214,198 L164,218 L124,202 L116,174 L144,124 L152,78 Z" fill="#fef9c3" stroke="#0f172a" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M188,162 Q232,148 258,176 Q226,204 186,192 Z" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.5"/>
        <ellipse cx="144" cy="126" rx="14" ry="8" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.5" transform="rotate(-35 144 126)"/>
        <path d="M214,160 L204,116 L160,118 L178,52" fill="none" stroke="#2563eb" stroke-width="2.5"/>
        <circle cx="204" cy="164" r="5" fill="#dc2626"/>
        ${lbl(mode, 286, 176, 'Lake Victoria', 'A', 240, 176)}
        ${lbl(mode, 92, 126, 'Lake Albert', 'B', 132, 126, 'end')}
        ${lbl(mode, 108, 68, 'River Nile', 'C', 176, 68, 'end')}
        ${lbl(mode, 294, 134, 'Kampala', 'D', 208, 162)}
      `),
  },
  {
    id: 'geo-contour-hill',
    name: 'Contour Lines (Hill / Peak)',
    subject: 'Geography',
    topics: ['Contours & Relief', 'Maps & Compass'],
    bands: ['primary', 'secondary'],
    diagramType: 'map',
    keywords: ['contour', 'hill', 'elevation', 'relief', 'spot height', 'topography', 'map'],
    supportsLabels: true,
    caption: 'Fig: Contour Map of a Conical Hill',
    renderSvg: (mode) =>
      wrapSvg(`
        <ellipse cx="210" cy="130" rx="146" ry="96" fill="none" stroke="#92400e" stroke-width="2"/>
        <ellipse cx="210" cy="130" rx="108" ry="70" fill="none" stroke="#92400e" stroke-width="2"/>
        <ellipse cx="210" cy="130" rx="70" ry="46" fill="none" stroke="#92400e" stroke-width="2"/>
        <ellipse cx="210" cy="130" rx="34" ry="22" fill="none" stroke="#92400e" stroke-width="2"/>
        <text x="210" y="134" text-anchor="middle" font-size="11" font-weight="800">${mode === 'unlabelled' ? '▲' : '▲ 1500m'}</text>
        ${
          mode === 'labelled'
            ? `<text x="210" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f">1100m</text><text x="210" y="74" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f">1200m</text><text x="210" y="96" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f">1300m</text>`
            : mode === 'letter_labelled'
            ? `${lbl(mode, 336, 62, 'Outer contour', 'A', 300, 62)}${lbl(mode, 210, 96, 'Peak', 'B', 210, 120, 'middle')}`
            : ''
        }
      `),
  },
  {
    id: 'geo-river-meander',
    name: 'River Meander & Oxbow Lake',
    subject: 'Geography',
    topics: ['Rivers & Landforms'],
    bands: ['secondary'],
    diagramType: 'map',
    keywords: ['river', 'meander', 'oxbow lake', 'erosion', 'deposition', 'slip-off', 'floodplain'],
    supportsLabels: true,
    caption: 'Fig: River Meander and Oxbow Lake',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="44" y="40" width="332" height="184" rx="8" fill="#dcfce7" stroke="#86efac" stroke-width="2"/>
        <path d="M44,126 Q98,126 118,86 Q142,46 198,86 Q246,126 266,178 Q304,218 334,158 Q348,130 376,126" fill="none" stroke="#2563eb" stroke-width="18" stroke-linecap="round"/>
        <path d="M180,152 C142,158 142,202 184,198 C208,196 206,170 198,162" fill="none" stroke="#3b82f6" stroke-width="12" stroke-linecap="round"/>
        ${lbl(mode, 158, 52, 'Meander loop', 'A', 158, 66, 'middle')}
        ${lbl(mode, 118, 206, 'Oxbow lake', 'B', 158, 192, 'end')}
        ${lbl(mode, 330, 86, 'Floodplain', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'geo-block-mountain',
    name: 'Block Mountain & Rift Valley',
    subject: 'Geography',
    topics: ['Mountains & Volcanoes'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['block mountain', 'horst', 'rift valley', 'graben', 'faulting', 'rwenzori'],
    supportsLabels: true,
    caption: 'Fig: Block Mountains and Rift Valley',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="40,180 40,86 130,86 156,168 264,168 290,86 380,86 380,180" fill="#d6d3d1" stroke="#44403c" stroke-width="2.5"/>
        <rect x="40" y="180" width="340" height="44" fill="#a8a29e" stroke="#44403c" stroke-width="2"/>
        <line x1="130" y1="86" x2="156" y2="168" stroke="#dc2626" stroke-width="3" stroke-dasharray="5 3"/>
        <line x1="290" y1="86" x2="264" y2="168" stroke="#dc2626" stroke-width="3" stroke-dasharray="5 3"/>
        ${lbl(mode, 86, 68, 'Block mountain', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 152, 'Rift valley', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 334, 68, 'Block mountain', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 240, 'Fault lines', 'D', 150, 148, 'middle')}
      `),
  },
  {
    id: 'geo-volcano',
    name: 'Volcanic Mountain (Cross-Section)',
    subject: 'Geography / General Science',
    topics: ['Mountains & Volcanoes'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['volcano', 'magma', 'lava', 'crater', 'vent', 'ash', 'eruption'],
    supportsLabels: true,
    caption: 'Fig: Cross-Section of a Composite Volcano',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M196,74 Q188,36 226,34 Q264,28 286,52 Q232,68 220,76 Z" fill="#94a3b8" opacity="0.8"/>
        <polygon points="64,204 188,78 232,78 356,204" fill="#a8a29e" stroke="#292524" stroke-width="3"/>
        <ellipse cx="210" cy="212" rx="68" ry="26" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>
        <rect x="200" y="78" width="20" height="122" fill="#ef4444"/>
        <path d="M210,78 L256,120 L314,174" fill="none" stroke="#f97316" stroke-width="6"/>
        ${lbl(mode, 294, 48, 'Ash cloud', 'A', 268, 48)}
        ${lbl(mode, 128, 78, 'Crater', 'B', 192, 78, 'end')}
        ${lbl(mode, 336, 154, 'Lava flow', 'C', 292, 154)}
        ${lbl(mode, 108, 224, 'Magma chamber', 'D', 152, 214, 'end')}
      `),
  },
  {
    id: 'geo-relief-rainfall',
    name: 'Relief (Orographic) Rainfall',
    subject: 'Geography',
    topics: ['Rainfall & Winds'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['relief rainfall', 'orographic', 'windward', 'leeward', 'rain shadow', 'mountain'],
    supportsLabels: true,
    caption: 'Fig: Formation of Relief Rainfall',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="30" y="206" width="84" height="30" fill="#60a5fa"/>
        <polygon points="114,206 218,74 334,206" fill="#a8a29e" stroke="#44403c" stroke-width="2.5"/>
        <path d="M44,176 Q104,170 156,104" fill="none" stroke="#0284c7" stroke-width="3" stroke-dasharray="5 3"/>
        <path d="M126,64 Q148,42 178,52 Q204,42 214,72 L126,72 Z" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
        <g stroke="#2563eb" stroke-width="2.5" stroke-linecap="round">
          <line x1="142" y1="78" x2="134" y2="112"/><line x1="166" y1="78" x2="158" y2="112"/><line x1="188" y1="78" x2="180" y2="104"/>
        </g>
        <path d="M242,88 Q298,136 356,174" fill="none" stroke="#ea580c" stroke-width="2.5" stroke-dasharray="4 3"/>
        ${lbl(mode, 72, 160, 'Moist wind', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 168, 34, 'Rain cloud', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 152, 232, 'Windward side', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 314, 232, 'Rain shadow', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'geo-globe-lat-lon',
    name: 'Globe (Latitude & Longitude)',
    subject: 'Geography',
    topics: ['Earth & Eclipses', 'Maps & Compass'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['globe', 'equator', 'latitude', 'longitude', 'prime meridian', 'earth', 'tropic'],
    supportsLabels: true,
    caption: 'Fig: Lines of Latitude and Longitude',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="210" cy="130" r="88" fill="#dbeafe" stroke="#1e3a8a" stroke-width="3"/>
        <line x1="122" y1="130" x2="298" y2="130" stroke="#dc2626" stroke-width="2.5"/>
        <ellipse cx="210" cy="96" rx="80" ry="12" fill="none" stroke="#2563eb" stroke-width="1.5"/>
        <ellipse cx="210" cy="164" rx="80" ry="12" fill="none" stroke="#2563eb" stroke-width="1.5"/>
        <line x1="210" y1="42" x2="210" y2="218" stroke="#0E6A33" stroke-width="2.5"/>
        <ellipse cx="210" cy="130" rx="44" ry="88" fill="none" stroke="#0E6A33" stroke-width="1.5"/>
        ${lbl(mode, 314, 130, 'Equator (0°)', 'A', 298, 130)}
        ${lbl(mode, 210, 26, 'North Pole', 'B', 210, 42, 'middle')}
        ${lbl(mode, 94, 96, 'Latitude', 'C', 132, 96, 'end')}
        ${lbl(mode, 316, 184, 'Prime meridian', 'D', 246, 178)}
      `),
  },
  {
    id: 'geo-solar-eclipse',
    name: 'Solar Eclipse',
    subject: 'Geography / Physics / General Science',
    topics: ['Earth & Eclipses', 'Optics & Lenses'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['solar eclipse', 'sun', 'moon', 'earth', 'umbra', 'penumbra', 'shadow'],
    supportsLabels: true,
    caption: 'Fig: Total Solar Eclipse',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="72" cy="130" r="40" fill="#fde047" stroke="#d97706" stroke-width="3"/>
        <polygon points="72,90 326,126 326,134 72,170" fill="#94a3b8" opacity="0.35"/>
        <circle cx="204" cy="130" r="14" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <circle cx="336" cy="130" r="32" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2.5"/>
        ${lbl(mode, 72, 74, 'Sun', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 204, 102, 'Moon', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 336, 84, 'Earth', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 276, 176, 'Umbra (shadow)', 'D', 268, 136, 'middle')}
      `),
  },
  {
    id: 'geo-rain-gauge',
    name: 'Rain Gauge',
    subject: 'Geography / General Science',
    topics: ['Weather Instruments', 'Weather & Water Cycle'],
    bands: ['primary', 'secondary'],
    diagramType: 'apparatus',
    keywords: ['rain gauge', 'rainfall', 'weather', 'instrument', 'funnel', 'measuring cylinder'],
    supportsLabels: true,
    caption: 'Fig: Standard Rain Gauge',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="64" y="168" width="292" height="54" fill="#d6d3d1"/>
        <line x1="64" y1="168" x2="356" y2="168" stroke="#78350f" stroke-width="2.5"/>
        <rect x="158" y="64" width="104" height="150" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.5"/>
        <polygon points="158,64 262,64 220,118 200,118" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
        <rect x="184" y="118" width="52" height="84" fill="#ffffff" stroke="#334155" stroke-width="2"/>
        <rect x="186" y="154" width="48" height="46" fill="#60a5fa"/>
        ${lbl(mode, 294, 72, 'Funnel', 'A', 252, 72)}
        ${lbl(mode, 294, 132, 'Outer container', 'B', 262, 132)}
        ${lbl(mode, 118, 186, 'Collected water', 'C', 186, 186, 'end')}
      `),
  },
  {
    id: 'geo-wind-vane',
    name: 'Wind Vane',
    subject: 'Geography / General Science',
    topics: ['Weather Instruments'],
    bands: ['primary', 'secondary'],
    diagramType: 'illustration',
    keywords: ['wind vane', 'weather', 'direction', 'compass', 'instrument'],
    supportsLabels: true,
    caption: 'Fig: Wind Vane (Direction Indicator)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="172" y="218" width="76" height="14" rx="3" fill="#475569"/>
        <rect x="204" y="76" width="12" height="144" fill="#64748b"/>
        <line x1="126" y1="84" x2="294" y2="84" stroke="#0f172a" stroke-width="5"/>
        <polygon points="294,72 320,84 294,96" fill="#dc2626"/>
        <polygon points="126,84 96,64 96,104" fill="#0E6A33"/>
        <text x="150" y="138" font-size="14" font-weight="800">W</text>
        <text x="260" y="138" font-size="14" font-weight="800">E</text>
        ${lbl(mode, 326, 62, 'Pointer', 'A', 306, 78)}
        ${lbl(mode, 88, 52, 'Tail fin', 'B', 108, 72, 'end')}
      `),
  },
  {
    id: 'geo-anemometer',
    name: 'Cup Anemometer',
    subject: 'Geography / General Science',
    topics: ['Weather Instruments'],
    bands: ['primary', 'secondary'],
    diagramType: 'illustration',
    keywords: ['anemometer', 'wind speed', 'weather', 'instrument', 'cups'],
    supportsLabels: true,
    caption: 'Fig: Cup Anemometer (Wind Speed)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="168" y="212" width="84" height="16" rx="4" fill="#334155"/>
        <rect x="203" y="88" width="14" height="126" fill="#64748b"/>
        <line x1="106" y1="88" x2="314" y2="88" stroke="#0f172a" stroke-width="5"/>
        <path d="M106,68 A20,20 0 1,0 106,108 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        <path d="M314,68 A20,20 0 1,1 314,108 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/>
        <circle cx="210" cy="88" r="10" fill="#0f172a"/>
        ${lbl(mode, 106, 48, 'Rotating cup', 'A', 106, 68, 'middle')}
        ${lbl(mode, 286, 152, 'Central mast', 'B', 216, 152)}
      `),
  },

  // --- HISTORY, SOCIAL STUDIES, RE & ENGLISH ---
  {
    id: 'hist-timeline',
    name: 'Historical Timeline Template',
    subject: 'History & Social Studies',
    topics: ['Timelines'],
    bands: ['primary', 'secondary'],
    diagramType: 'chart',
    keywords: ['timeline', 'history', 'events', 'years', 'chronology', 'dates'],
    supportsLabels: true,
    caption: 'Fig: Chronological Historical Timeline',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="44" y1="130" x2="366" y2="130" stroke="#0E6A33" stroke-width="5"/>
        <polygon points="364,120 386,130 364,140" fill="#0E6A33"/>
        <g fill="#0f172a">
          <circle cx="88" cy="130" r="7"/><circle cx="168" cy="130" r="7"/><circle cx="248" cy="130" r="7"/><circle cx="328" cy="130" r="7"/>
        </g>
        <g stroke="#64748b" stroke-width="2">
          <line x1="88" y1="124" x2="88" y2="82"/><line x1="168" y1="136" x2="168" y2="178"/><line x1="248" y1="124" x2="248" y2="82"/><line x1="328" y1="136" x2="328" y2="178"/>
        </g>
        ${lbl(mode, 88, 66, 'Event 1', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 168, 198, 'Event 2', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 248, 66, 'Event 3', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 328, 198, 'Event 4', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 're-symbols-chart',
    name: 'World Religious Symbols',
    subject: 'Religious Education',
    topics: ['Religious Symbols'],
    bands: ['primary', 'secondary'],
    diagramType: 'symbol_chart',
    keywords: ['religion', 'cross', 'crescent', 'christianity', 'islam', 'cre', 'ire', 're'],
    supportsLabels: true,
    caption: 'Fig: Major Religious Symbols',
    renderSvg: (mode) =>
      wrapSvg(`
        <g fill="#78350f">
          <rect x="108" y="64" width="16" height="104" rx="2"/>
          <rect x="78" y="92" width="76" height="16" rx="2"/>
        </g>
        <path d="M298,64 A48,48 0 1,0 298,162 A38,38 0 1,1 298,64 Z" fill="#0E6A33"/>
        <polygon points="326,96 332,110 346,110 335,118 339,132 326,124 313,132 317,118 306,110 320,110" fill="#0E6A33"/>
        ${lbl(mode, 116, 206, 'Christianity (Cross)', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 304, 206, 'Islam (Crescent &amp; Star)', 'B', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'eng-story-arc',
    name: 'Story Plot Mountain (Narrative Arc)',
    subject: 'English & Languages',
    topics: ['Story Structure'],
    bands: ['primary', 'secondary'],
    diagramType: 'chart',
    keywords: ['story', 'plot', 'climax', 'resolution', 'exposition', 'english', 'literature'],
    supportsLabels: true,
    caption: 'Fig: Story Plot Structure',
    renderSvg: (mode) =>
      wrapSvg(`
        <polyline points="44,196 112,196 210,58 308,196 376,196" fill="none" stroke="#2563eb" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="76" cy="196" r="5" fill="#0f172a"/><circle cx="158" cy="130" r="5" fill="#0f172a"/>
        <circle cx="210" cy="58" r="6" fill="#dc2626"/><circle cx="262" cy="130" r="5" fill="#0f172a"/><circle cx="344" cy="196" r="5" fill="#0E6A33"/>
        ${lbl(mode, 76, 224, 'Beginning', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 128, 116, 'Rising action', 'B', undefined, undefined, 'end')}
        ${lbl(mode, 210, 38, 'Climax', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 344, 224, 'Resolution', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'eng-formal-letter',
    name: 'Formal Letter Layout Template',
    subject: 'English & Languages',
    topics: ['Letter Writing'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['letter', 'formal', 'address', 'salutation', 'signature', 'english', 'writing'],
    supportsLabels: true,
    caption: 'Fig: Parts of a Formal Letter',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="116" y="20" width="188" height="220" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="220" y="34" width="68" height="28" fill="#dbeafe" stroke="#1d4ed8"/>
        <rect x="130" y="72" width="76" height="26" fill="#fef3c7" stroke="#92400e"/>
        <line x1="130" y1="112" x2="204" y2="112" stroke="#0f172a" stroke-width="3"/>
        <rect x="130" y="126" width="160" height="58" fill="#f1f5f9" stroke="#64748b"/>
        <rect x="130" y="198" width="90" height="26" fill="#dcfce7" stroke="#15803d"/>
        ${lbl(mode, 326, 48, 'Sender address', 'A', 288, 48)}
        ${lbl(mode, 92, 86, 'Receiver address', 'B', 130, 86, 'end')}
        ${lbl(mode, 326, 154, 'Body paragraphs', 'C', 290, 154)}
        ${lbl(mode, 326, 212, 'Sign-off &amp; signature', 'D', 220, 212)}
      `),
  },
];
