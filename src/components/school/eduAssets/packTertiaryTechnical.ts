import { EducationalImageItem, lbl, wrapSvg } from './eduLibraryTypes';

export const PACK_TERTIARY_TECHNICAL: EducationalImageItem[] = [
  // --- ELECTRICAL & ELECTRONICS ---
  {
    id: 'elec-transformer',
    name: 'Single-Phase Transformer',
    subject: 'Electrical Installation & Electronics / Physics',
    topics: ['Transformers', 'Electric Circuits'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'schematic',
    keywords: ['transformer', 'primary', 'secondary', 'coil', 'iron core', 'voltage', 'electrical'],
    supportsLabels: true,
    caption: 'Fig: Step-Up / Step-Down Transformer',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="138" y="64" width="144" height="132" fill="none" stroke="#475569" stroke-width="24"/>
        <rect x="138" y="64" width="144" height="132" fill="none" stroke="#0f172a" stroke-width="2"/>
        <path d="M90,94 L126,94 C150,94 150,112 126,112 C150,112 150,130 126,130 C150,130 150,148 126,148 C150,148 150,166 126,166 L90,166" fill="none" stroke="#dc2626" stroke-width="4"/>
        <path d="M330,86 L294,86 C270,86 270,100 294,100 C270,100 270,114 294,114 C270,114 270,128 294,128 C270,128 270,142 294,142 C270,142 270,156 294,156 C270,156 270,170 294,170 L330,170" fill="none" stroke="#2563eb" stroke-width="4"/>
        ${lbl(mode, 78, 130, 'Primary coil', 'A', 112, 130, 'end')}
        ${lbl(mode, 210, 42, 'Laminated core', 'B', 210, 62, 'middle')}
        ${lbl(mode, 342, 130, 'Secondary coil', 'C', 306, 130)}
      `),
  },
  {
    id: 'elec-logic-gates',
    name: 'Digital Logic Gates (AND, OR, NOT, NAND)',
    subject: 'Electrical Installation & Electronics / Computer Studies & ICT',
    topics: ['Logic Gates'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'symbol_chart',
    keywords: ['logic gate', 'and', 'or', 'not', 'nand', 'boolean', 'electronics', 'ict'],
    supportsLabels: true,
    caption: 'Fig: Standard Digital Logic Gate Symbols',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M76,54 L106,54 A24,24 0 0,1 106,102 L76,102 Z" fill="#dbeafe" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="50" y1="68" x2="76" y2="68" stroke="#0f172a" stroke-width="2"/><line x1="50" y1="88" x2="76" y2="88" stroke="#0f172a" stroke-width="2"/><line x1="130" y1="78" x2="156" y2="78" stroke="#0f172a" stroke-width="2"/>
        <path d="M254,54 Q298,54 326,78 Q298,102 254,102 Q272,78 254,54 Z" fill="#dcfce7" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="234" y1="68" x2="260" y2="68" stroke="#0f172a" stroke-width="2"/><line x1="234" y1="88" x2="260" y2="88" stroke="#0f172a" stroke-width="2"/><line x1="326" y1="78" x2="352" y2="78" stroke="#0f172a" stroke-width="2"/>
        <polygon points="78,158 124,182 78,206" fill="#fef3c7" stroke="#0f172a" stroke-width="2.5"/><circle cx="130" cy="182" r="6" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
        <line x1="50" y1="182" x2="78" y2="182" stroke="#0f172a" stroke-width="2"/><line x1="136" y1="182" x2="158" y2="182" stroke="#0f172a" stroke-width="2"/>
        <path d="M256,158 L286,158 A24,24 0 0,1 286,206 L256,206 Z" fill="#fee2e2" stroke="#0f172a" stroke-width="2.5"/><circle cx="316" cy="182" r="6" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
        <line x1="234" y1="172" x2="256" y2="172" stroke="#0f172a" stroke-width="2"/><line x1="234" y1="192" x2="256" y2="192" stroke="#0f172a" stroke-width="2"/><line x1="322" y1="182" x2="352" y2="182" stroke="#0f172a" stroke-width="2"/>
        ${lbl(mode, 102, 128, 'AND', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 290, 128, 'OR', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 102, 232, 'NOT', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 290, 232, 'NAND', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'elec-diode-led',
    name: 'PN Junction Diode & LED Symbols',
    subject: 'Electrical Installation & Electronics / Physics',
    topics: ['Diodes & LEDs'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'symbol_chart',
    keywords: ['diode', 'led', 'anode', 'cathode', 'semiconductor', 'pn junction', 'electronics'],
    supportsLabels: true,
    caption: 'Fig: Diode and LED Schematic Symbols',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="60" y1="96" x2="128" y2="96" stroke="#0f172a" stroke-width="3"/>
        <polygon points="128,74 174,96 128,118" fill="#0f172a"/>
        <line x1="176" y1="74" x2="176" y2="118" stroke="#0f172a" stroke-width="5"/>
        <line x1="176" y1="96" x2="244" y2="96" stroke="#0f172a" stroke-width="3"/>
        <line x1="60" y1="188" x2="128" y2="188" stroke="#0f172a" stroke-width="3"/>
        <polygon points="128,166 174,188 128,210" fill="#dc2626"/>
        <line x1="176" y1="166" x2="176" y2="210" stroke="#0f172a" stroke-width="5"/>
        <line x1="176" y1="188" x2="244" y2="188" stroke="#0f172a" stroke-width="3"/>
        <path d="M168,158 L194,136 M184,166 L210,144" stroke="#f59e0b" stroke-width="3"/>
        ${lbl(mode, 276, 96, 'PN Diode', 'A', undefined, undefined, 'start')}
        ${lbl(mode, 276, 188, 'LED (Light Emitting)', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 82, 68, 'Anode (+)', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 214, 68, 'Cathode (−)', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'elec-bridge-rectifier',
    name: 'Full-Wave Bridge Rectifier',
    subject: 'Electrical Installation & Electronics',
    topics: ['Rectifiers', 'Diodes & LEDs'],
    bands: ['tertiary'],
    diagramType: 'schematic',
    keywords: ['rectifier', 'bridge', 'ac to dc', 'diodes', 'power supply', 'electronics'],
    supportsLabels: true,
    caption: 'Fig: Full-Wave Bridge Rectifier Circuit',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="210,44 304,130 210,216 116,130" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="164" cy="88" r="14" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <circle cx="256" cy="88" r="14" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <circle cx="164" cy="172" r="14" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <circle cx="256" cy="172" r="14" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <line x1="48" y1="130" x2="116" y2="130" stroke="#dc2626" stroke-width="3"/>
        <line x1="304" y1="130" x2="372" y2="130" stroke="#0E6A33" stroke-width="3"/>
        ${lbl(mode, 64, 114, 'AC In', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 352, 114, 'DC Out (+)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 30, 'Diode bridge (D₁–D₄)', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'elec-npn-transistor',
    name: 'NPN Bipolar Transistor',
    subject: 'Electrical Installation & Electronics',
    topics: ['Transistors'],
    bands: ['tertiary'],
    diagramType: 'schematic',
    keywords: ['transistor', 'npn', 'base', 'collector', 'emitter', 'bjt', 'amplifier'],
    supportsLabels: true,
    caption: 'Fig: NPN Transistor Symbol',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="210" cy="130" r="64" fill="#f8fafc" stroke="#0f172a" stroke-width="3"/>
        <line x1="184" y1="88" x2="184" y2="172" stroke="#0f172a" stroke-width="6"/>
        <line x1="94" y1="130" x2="184" y2="130" stroke="#0f172a" stroke-width="3"/>
        <line x1="184" y1="112" x2="246" y2="68" stroke="#0f172a" stroke-width="3"/><line x1="246" y1="68" x2="246" y2="34" stroke="#0f172a" stroke-width="3"/>
        <line x1="184" y1="148" x2="246" y2="192" stroke="#0f172a" stroke-width="3"/><line x1="246" y1="192" x2="246" y2="226" stroke="#0f172a" stroke-width="3"/>
        <polygon points="234,183 220,180 226,170" fill="#dc2626"/>
        ${lbl(mode, 84, 130, 'Base (B)', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 260, 48, 'Collector (C)', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 260, 212, 'Emitter (E)', 'C', undefined, undefined, 'start')}
      `),
  },
  {
    id: 'elec-two-way-switch',
    name: 'Two-Way Lighting Switch Circuit',
    subject: 'Electrical Installation & Electronics',
    topics: ['Lighting Switches', 'Domestic Wiring'],
    bands: ['tertiary'],
    diagramType: 'schematic',
    keywords: ['two-way switch', 'wiring', 'staircase', 'strappers', 'lighting', 'installation'],
    supportsLabels: true,
    caption: 'Fig: Two-Way Domestic Lighting Circuit',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="56" y1="144" x2="112" y2="144" stroke="#dc2626" stroke-width="3"/>
        <line x1="112" y1="144" x2="148" y2="116" stroke="#0f172a" stroke-width="3"/>
        <line x1="152" y1="112" x2="262" y2="112" stroke="#d97706" stroke-width="3"/>
        <line x1="152" y1="176" x2="262" y2="176" stroke="#ca8a04" stroke-width="3"/>
        <line x1="266" y1="112" x2="302" y2="144" stroke="#0f172a" stroke-width="3"/>
        <circle cx="342" cy="144" r="18" fill="#fef08a" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="302" y1="144" x2="324" y2="144" stroke="#dc2626" stroke-width="3"/>
        <line x1="360" y1="144" x2="386" y2="144" stroke="#2563eb" stroke-width="3"/>
        ${lbl(mode, 130, 82, 'Switch 1', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 208, 202, 'Strappers (L1/L2)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 284, 82, 'Switch 2', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 342, 186, 'Lamp', 'D', undefined, undefined, 'middle')}
      `),
  },

  // --- AUTOMOTIVE ---
  {
    id: 'auto-4stroke-engine',
    name: 'Four-Stroke Engine Cylinder',
    subject: 'Automotive Engineering / Technical Drawing & Engineering',
    topics: ['Four-Stroke Engine'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['engine', 'four stroke', 'piston', 'cylinder', 'spark plug', 'valve', 'crankshaft'],
    supportsLabels: true,
    caption: 'Fig: Single-Cylinder Four-Stroke Engine',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="148" y="64" width="124" height="148" fill="#f1f5f9" stroke="#0f172a" stroke-width="6"/>
        <rect x="198" y="34" width="24" height="44" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
        <line x1="168" y1="40" x2="168" y2="74" stroke="#2563eb" stroke-width="4"/>
        <line x1="252" y1="40" x2="252" y2="74" stroke="#dc2626" stroke-width="4"/>
        <rect x="156" y="116" width="108" height="46" fill="#94a3b8" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="162" x2="210" y2="214" stroke="#475569" stroke-width="10"/>
        <circle cx="210" cy="218" r="24" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
        ${lbl(mode, 118, 48, 'Intake valve', 'A', 166, 62, 'end')}
        ${lbl(mode, 304, 48, 'Exhaust valve', 'B', 254, 62)}
        ${lbl(mode, 314, 136, 'Piston', 'C', 264, 136)}
        ${lbl(mode, 308, 218, 'Crankshaft', 'D', 234, 218)}
      `),
  },
  {
    id: 'auto-disc-brake',
    name: 'Disc Brake Assembly',
    subject: 'Automotive Engineering',
    topics: ['Braking System'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['brake', 'disc', 'caliper', 'rotor', 'pad', 'automotive', 'hydraulic'],
    supportsLabels: true,
    caption: 'Fig: Automotive Disc Brake Assembly',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="196" cy="130" r="88" fill="#cbd5e1" stroke="#334155" stroke-width="3"/>
        <circle cx="196" cy="130" r="34" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M242,74 L304,74 Q326,130 304,186 L242,186 Q256,130 242,74 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="3"/>
        <rect x="234" y="106" width="16" height="48" fill="#1e293b"/>
        ${lbl(mode, 94, 82, 'Brake rotor / disc', 'A', 142, 92, 'end')}
        ${lbl(mode, 336, 112, 'Caliper', 'B', 310, 112)}
        ${lbl(mode, 332, 168, 'Brake pad', 'C', 250, 146)}
      `),
  },

  // --- CONSTRUCTION & ARCHITECTURE ---
  {
    id: 'con-strip-foundation',
    name: 'Strip Foundation (Cross-Section)',
    subject: 'Construction & Architecture',
    topics: ['Foundations', 'Walls & Cavity'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['foundation', 'strip', 'concrete', 'footing', 'dpc', 'brick', 'construction'],
    supportsLabels: true,
    caption: 'Fig: Concrete Strip Foundation Section',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="40" y1="108" x2="380" y2="108" stroke="#15803d" stroke-width="3"/>
        <rect x="184" y="34" width="52" height="148" fill="#fed7aa" stroke="#9a3412" stroke-width="2.5"/>
        <line x1="184" y1="98" x2="236" y2="98" stroke="#0f172a" stroke-width="4"/>
        <rect x="134" y="182" width="152" height="46" fill="#94a3b8" stroke="#334155" stroke-width="3"/>
        <rect x="114" y="228" width="192" height="14" fill="#d6d3d1" stroke="#57534e" stroke-width="1.5"/>
        ${lbl(mode, 286, 66, 'Brick / block wall', 'A', 236, 66)}
        ${lbl(mode, 102, 96, 'DPC layer', 'B', 184, 98, 'end')}
        ${lbl(mode, 314, 206, 'Concrete footing', 'C', 286, 206)}
      `),
  },
  {
    id: 'con-roof-truss',
    name: 'King-Post Roof Truss',
    subject: 'Construction & Architecture / Technical Drawing & Engineering',
    topics: ['Roof Trusses'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['roof truss', 'king post', 'rafter', 'tie beam', 'strut', 'carpentry'],
    supportsLabels: true,
    caption: 'Fig: Timber King-Post Roof Truss',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="54" y1="188" x2="366" y2="188" stroke="#92400e" stroke-width="10"/>
        <line x1="54" y1="188" x2="210" y2="56" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
        <line x1="366" y1="188" x2="210" y2="56" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
        <line x1="210" y1="56" x2="210" y2="188" stroke="#78350f" stroke-width="9"/>
        <line x1="210" y1="188" x2="132" y2="122" stroke="#d97706" stroke-width="7"/>
        <line x1="210" y1="188" x2="288" y2="122" stroke="#d97706" stroke-width="7"/>
        ${lbl(mode, 210, 34, 'Ridge / apex', 'A', 210, 52, 'middle')}
        ${lbl(mode, 108, 96, 'Principal rafter', 'B', 136, 114, 'end')}
        ${lbl(mode, 250, 128, 'King post', 'C', 214, 128)}
        ${lbl(mode, 210, 224, 'Tie beam', 'D', 210, 192, 'middle')}
      `),
  },
  {
    id: 'con-floor-plan',
    name: 'Simple 2-Room Floor Plan',
    subject: 'Construction & Architecture',
    topics: ['Floor Plans'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['floor plan', 'architecture', 'room', 'door swing', 'window', 'blueprint'],
    supportsLabels: true,
    caption: 'Fig: Architectural Floor Plan (2 Rooms)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="64" y="54" width="292" height="156" fill="#ffffff" stroke="#0f172a" stroke-width="7"/>
        <line x1="216" y1="54" x2="216" y2="210" stroke="#0f172a" stroke-width="5"/>
        <rect x="118" y="48" width="52" height="12" fill="#38bdf8"/>
        <rect x="256" y="48" width="52" height="12" fill="#38bdf8"/>
        <rect x="112" y="204" width="38" height="12" fill="#ffffff"/>
        <path d="M112,208 L112,172 A36,36 0 0,1 148,208" fill="none" stroke="#64748b" stroke-width="2"/>
        <rect x="210" y="124" width="12" height="34" fill="#ffffff"/>
        <path d="M214,124 L246,124 A32,32 0 0,1 214,156" fill="none" stroke="#64748b" stroke-width="2"/>
        ${lbl(mode, 140, 132, 'Living Room', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 288, 132, 'Bedroom', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 144, 34, 'Window', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 130, 238, 'Entrance door', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'con-staircase',
    name: 'Staircase Section (Rise & Tread)',
    subject: 'Construction & Architecture',
    topics: ['Staircases'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['staircase', 'riser', 'tread', 'going', 'flight', 'architecture', 'construction'],
    supportsLabels: true,
    caption: 'Fig: Staircase Rise and Going Details',
    renderSvg: (mode) =>
      wrapSvg(`
        <polyline points="72,216 72,176 132,176 132,136 192,136 192,96 252,96 252,56 328,56" fill="none" stroke="#0f172a" stroke-width="4"/>
        <line x1="72" y1="216" x2="328" y2="96" stroke="#64748b" stroke-width="3"/>
        <line x1="328" y1="56" x2="328" y2="96" stroke="#64748b" stroke-width="3"/>
        ${lbl(mode, 162, 124, 'Tread / going', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 120, 156, 'Riser', 'B', undefined, undefined, 'end')}
        ${lbl(mode, 240, 174, 'Waist slab', 'C', 220, 148)}
      `),
  },

  // --- ENGINEERING & TECHNICAL DRAWING ---
  {
    id: 'eng-projection-symbols',
    name: 'First & Third Angle Projection Symbols',
    subject: 'Technical Drawing & Engineering',
    topics: ['Orthographic Projection'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['first angle', 'third angle', 'orthographic', 'projection', 'engineering', 'drawing'],
    supportsLabels: true,
    caption: 'Fig: Orthographic Projection Symbols (ISO)',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="54,84 114,64 114,124 54,104" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="164" cy="94" r="30" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="164" cy="94" r="14" fill="none" stroke="#0f172a" stroke-width="2"/>
        <circle cx="256" cy="94" r="30" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="256" cy="94" r="14" fill="none" stroke="#0f172a" stroke-width="2"/>
        <polygon points="306,84 366,64 366,124 306,104" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 120, 168, 'First-angle projection', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 304, 168, 'Third-angle projection', 'B', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'eng-hydraulic-press',
    name: 'Hydraulic Press (Pascal’s Law)',
    subject: 'Technical Drawing & Engineering / Physics',
    topics: ['Hydraulics', 'Measurement & Pressure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['hydraulic', 'pascal', 'pressure', 'piston', 'force', 'press', 'engineering'],
    supportsLabels: true,
    caption: 'Fig: Hydraulic Press Principle',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M98,88 L98,208 L318,208 L318,88 L228,88 L228,162 L144,162 L144,88 Z" fill="#93c5fd" stroke="#0f172a" stroke-width="3"/>
        <rect x="98" y="88" width="46" height="22" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <rect x="228" y="88" width="90" height="26" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <line x1="121" y1="42" x2="121" y2="78" stroke="#dc2626" stroke-width="4"/><polygon points="114,74 128,74 121,86" fill="#dc2626"/>
        <line x1="273" y1="84" x2="273" y2="42" stroke="#0E6A33" stroke-width="5"/><polygon points="264,46 282,46 273,32" fill="#0E6A33"/>
        ${lbl(mode, 121, 28, 'Effort (F₁)', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 273, 24, 'Load (F₂)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 238, 'Incompressible fluid', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'eng-ball-bearing',
    name: 'Ball Bearing (Front View)',
    subject: 'Technical Drawing & Engineering',
    topics: ['Bearings', 'Gears & Mechanisms'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['bearing', 'ball', 'inner race', 'outer race', 'shaft', 'mechanical'],
    supportsLabels: true,
    caption: 'Fig: Deep-Groove Ball Bearing',
    renderSvg: (mode) => {
      const balls = Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        const cx = 210 + Math.cos(a) * 58;
        const cy = 130 + Math.sin(a) * 58;
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="14" fill="#e2e8f0" stroke="#0f172a" stroke-width="2"/>`;
      }).join('');
      return wrapSvg(`
        <circle cx="210" cy="130" r="88" fill="#cbd5e1" stroke="#0f172a" stroke-width="3"/>
        <circle cx="210" cy="130" r="72" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
        ${balls}
        <circle cx="210" cy="130" r="44" fill="#94a3b8" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="210" cy="130" r="24" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 326, 72, 'Outer race', 'A', 274, 72)}
        ${lbl(mode, 326, 130, 'Steel ball', 'B', 282, 130)}
        ${lbl(mode, 326, 186, 'Inner race', 'C', 246, 152)}
      `);
    },
  },
  {
    id: 'eng-simply-supported-beam',
    name: 'Simply Supported Beam with Point Load',
    subject: 'Technical Drawing & Engineering / Physics',
    topics: ['Beams & Loads', 'Forces & Motion'],
    bands: ['tertiary'],
    diagramType: 'technical_drawing',
    keywords: ['beam', 'load', 'support', 'reaction', 'bending', 'shear', 'civil', 'structural'],
    supportsLabels: true,
    caption: 'Fig: Simply Supported Beam Under Point Load',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="64" y="128" width="292" height="22" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
        <polygon points="88,150 68,186 108,186" fill="#64748b" stroke="#0f172a" stroke-width="2"/>
        <polygon points="332,150 312,186 352,186" fill="#64748b" stroke="#0f172a" stroke-width="2"/>
        <line x1="210" y1="54" x2="210" y2="118" stroke="#dc2626" stroke-width="5"/><polygon points="200,114 220,114 210,128" fill="#dc2626"/>
        <line x1="88" y1="224" x2="88" y2="192" stroke="#0E6A33" stroke-width="3"/>
        <line x1="332" y1="224" x2="332" y2="192" stroke="#0E6A33" stroke-width="3"/>
        ${lbl(mode, 210, 38, 'Point load (W)', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 88, 240, 'Reaction R₁', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 332, 240, 'Reaction R₂', 'C', undefined, undefined, 'middle')}
      `),
  },

  // --- ICT & COMPUTER STUDIES ---
  {
    id: 'ict-cpu-architecture',
    name: 'CPU Block Diagram (Von Neumann)',
    subject: 'Computer Studies & ICT',
    topics: ['CPU Architecture', 'Computer Hardware'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'schematic',
    keywords: ['cpu', 'alu', 'control unit', 'registers', 'memory', 'von neumann', 'computer'],
    supportsLabels: true,
    caption: 'Fig: Basic CPU & Memory Architecture',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="28" y="96" width="74" height="68" rx="8" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <text x="65" y="134" text-anchor="middle" font-size="11" font-weight="800">Input</text>
        <rect x="128" y="42" width="164" height="114" rx="10" fill="#dcfce7" stroke="#0E6A33" stroke-width="2.5"/>
        <rect x="142" y="64" width="62" height="44" rx="6" fill="#ffffff" stroke="#15803d" stroke-width="2"/>
        <rect x="216" y="64" width="62" height="44" rx="6" fill="#ffffff" stroke="#15803d" stroke-width="2"/>
        <rect x="166" y="182" width="88" height="48" rx="8" fill="#fef3c7" stroke="#92400e" stroke-width="2"/>
        <text x="210" y="210" text-anchor="middle" font-size="11" font-weight="800">Memory</text>
        <rect x="318" y="96" width="74" height="68" rx="8" fill="#fee2e2" stroke="#b91c1c" stroke-width="2"/>
        <text x="355" y="134" text-anchor="middle" font-size="11" font-weight="800">Output</text>
        <line x1="102" y1="126" x2="128" y2="126" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="292" y1="126" x2="318" y2="126" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="156" x2="210" y2="182" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 173, 90, 'CU', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 247, 90, 'ALU', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 28, 'Central Processing Unit', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'ict-osi-model',
    name: 'OSI 7-Layer Network Model',
    subject: 'Computer Studies & ICT',
    topics: ['OSI Model', 'Network Topologies'],
    bands: ['tertiary'],
    diagramType: 'chart',
    keywords: ['osi', 'layer', 'network', 'tcp', 'physical', 'application', 'transport', 'ict'],
    supportsLabels: true,
    caption: 'Fig: The 7 Layers of the OSI Model',
    renderSvg: (mode) => {
      const layers = ['7. Application', '6. Presentation', '5. Session', '4. Transport', '3. Network', '2. Data Link', '1. Physical'];
      const fills = ['#fee2e2', '#ffedd5', '#fef9c3', '#dcfce7', '#cffafe', '#dbeafe', '#ede9fe'];
      return wrapSvg(
        layers
          .map((l, i) => {
            const y = 26 + i * 30;
            const label = mode === 'unlabelled' ? '' : mode === 'letter_labelled' ? `Layer ${7 - i}` : l;
            return `<rect x="110" y="${y}" width="200" height="26" rx="4" fill="${fills[i]}" stroke="#334155" stroke-width="1.5"/><text x="210" y="${y + 17}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">${label}</text>`;
          })
          .join('')
      );
    },
  },
  {
    id: 'ict-topologies-bus-ring',
    name: 'Bus & Ring Network Topologies',
    subject: 'Computer Studies & ICT',
    topics: ['Network Topologies'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'schematic',
    keywords: ['bus', 'ring', 'topology', 'network', 'backbone', 'ict', 'lan'],
    supportsLabels: true,
    caption: 'Fig: Bus and Ring Network Topologies',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="36" y1="92" x2="184" y2="92" stroke="#0E6A33" stroke-width="4"/>
        <g fill="#dbeafe" stroke="#1d4ed8" stroke-width="2">
          <rect x="44" y="42" width="32" height="24" rx="3"/><rect x="94" y="42" width="32" height="24" rx="3"/><rect x="144" y="42" width="32" height="24" rx="3"/>
          <rect x="68" y="118" width="32" height="24" rx="3"/><rect x="122" y="118" width="32" height="24" rx="3"/>
        </g>
        <g stroke="#0f172a" stroke-width="2">
          <line x1="60" y1="66" x2="60" y2="92"/><line x1="110" y1="66" x2="110" y2="92"/><line x1="160" y1="66" x2="160" y2="92"/>
          <line x1="84" y1="92" x2="84" y2="118"/><line x1="138" y1="92" x2="138" y2="118"/>
        </g>
        <circle cx="308" cy="112" r="56" fill="none" stroke="#0E6A33" stroke-width="4"/>
        <g fill="#fef3c7" stroke="#92400e" stroke-width="2">
          <rect x="292" y="42" width="32" height="24" rx="3"/><rect x="348" y="100" width="32" height="24" rx="3"/>
          <rect x="292" y="158" width="32" height="24" rx="3"/><rect x="236" y="100" width="32" height="24" rx="3"/>
        </g>
        ${lbl(mode, 110, 212, 'Bus topology', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 308, 212, 'Ring topology', 'B', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'ict-flowchart',
    name: 'Basic Program Flowchart Symbols',
    subject: 'Computer Studies & ICT',
    topics: ['Flowcharts & Algorithms'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['flowchart', 'algorithm', 'decision', 'process', 'start', 'end', 'programming'],
    supportsLabels: true,
    caption: 'Fig: Basic Flowchart Structure',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="150" y="24" width="120" height="32" rx="16" fill="#dcfce7" stroke="#15803d" stroke-width="2"/>
        <polygon points="210,74 274,106 210,138 146,106" fill="#fef08a" stroke="#a16207" stroke-width="2"/>
        <rect x="150" y="158" width="120" height="34" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <rect x="150" y="210" width="120" height="32" rx="16" fill="#fee2e2" stroke="#b91c1c" stroke-width="2"/>
        <g stroke="#0f172a" stroke-width="2">
          <line x1="210" y1="56" x2="210" y2="74"/><line x1="210" y1="138" x2="210" y2="158"/><line x1="210" y1="192" x2="210" y2="210"/>
        </g>
        ${lbl(mode, 210, 44, 'Start', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 110, 'Decision?', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 179, 'Process', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 230, 'End', 'D', undefined, undefined, 'middle')}
      `),
  },

  // --- AGRICULTURE & HOSPITALITY ---
  {
    id: 'agr-drip-irrigation',
    name: 'Drip Irrigation System Layout',
    subject: 'Agriculture',
    topics: ['Sprayers & Irrigation', 'Crop Implements'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['drip', 'irrigation', 'tank', 'filter', 'emitter', 'pipe', 'farming', 'agriculture'],
    supportsLabels: true,
    caption: 'Fig: Gravity-Fed Drip Irrigation System',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="38" y="42" width="64" height="82" rx="6" fill="#60a5fa" stroke="#1e3a8a" stroke-width="2.5"/>
        <rect x="34" y="124" width="72" height="86" fill="none" stroke="#475569" stroke-width="4"/>
        <line x1="102" y1="112" x2="366" y2="112" stroke="#0f172a" stroke-width="5"/>
        <rect x="132" y="102" width="30" height="20" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
        <line x1="194" y1="112" x2="194" y2="206" stroke="#2563eb" stroke-width="3"/>
        <line x1="264" y1="112" x2="264" y2="206" stroke="#2563eb" stroke-width="3"/>
        <line x1="334" y1="112" x2="334" y2="206" stroke="#2563eb" stroke-width="3"/>
        <g fill="#22c55e">
          <circle cx="194" cy="212" r="8"/><circle cx="264" cy="212" r="8"/><circle cx="334" cy="212" r="8"/>
        </g>
        ${lbl(mode, 70, 30, 'Raised tank', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 147, 82, 'Filter', 'B', 147, 102, 'middle')}
        ${lbl(mode, 264, 92, 'Main pipe', 'C', 264, 112, 'middle')}
        ${lbl(mode, 264, 240, 'Drip lines / emitters', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'hosp-table-setting',
    name: 'Formal Dining Table Setting',
    subject: 'Hospitality & Tourism',
    topics: ['Table Setting'],
    bands: ['tertiary'],
    diagramType: 'diagram',
    keywords: ['table setting', 'cutlery', 'fork', 'knife', 'spoon', 'plate', 'hospitality', 'catering'],
    supportsLabels: true,
    caption: 'Fig: Formal Place Setting (Cover)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="44" y="42" width="332" height="176" rx="10" fill="#fefce8" stroke="#ca8a04" stroke-width="2.5"/>
        <circle cx="210" cy="144" r="54" fill="#ffffff" stroke="#334155" stroke-width="3"/>
        <circle cx="210" cy="144" r="38" fill="none" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="116" y="104" width="8" height="84" rx="2" fill="#94a3b8"/>
        <rect x="134" y="114" width="8" height="74" rx="2" fill="#94a3b8"/>
        <rect x="278" y="104" width="8" height="84" rx="2" fill="#94a3b8"/>
        <ellipse cx="304" cy="126" rx="9" ry="16" fill="#94a3b8"/><rect x="301" y="140" width="6" height="48" fill="#94a3b8"/>
        <circle cx="294" cy="76" r="18" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/>
        <circle cx="106" cy="78" r="22" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
        ${lbl(mode, 210, 148, 'Dinner plate', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 96, 152, 'Forks', 'B', 116, 152, 'end')}
        ${lbl(mode, 332, 152, 'Knife &amp; spoon', 'C', 306, 152)}
        ${lbl(mode, 324, 76, 'Water glass', 'D', 310, 76)}
      `),
  },
];
