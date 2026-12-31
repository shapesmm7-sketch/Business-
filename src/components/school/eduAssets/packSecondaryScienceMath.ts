import { EducationalImageItem, lbl, wrapSvg } from './eduLibraryTypes';

export const PACK_SECONDARY_SCIENCE_MATH: EducationalImageItem[] = [
  // --- BIOLOGY ---
  {
    id: 'bio-human-eye',
    name: 'Human Eye (Cross-Section)',
    subject: 'Biology',
    topics: ['Eye & Ear', 'Human Body & Senses'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['eye', 'retina', 'cornea', 'lens', 'iris', 'optic nerve', 'pupil', 'vision'],
    supportsLabels: true,
    caption: 'Fig: Horizontal Section of the Human Eye',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="206" cy="130" r="88" fill="#f8fafc" stroke="#0f172a" stroke-width="3"/>
        <path d="M126,90 A52,52 0 0,0 126,170" fill="#bae6fd" stroke="#0284c7" stroke-width="3"/>
        <ellipse cx="146" cy="130" rx="14" ry="30" fill="#e0f2fe" stroke="#0369a1" stroke-width="2.5"/>
        <line x1="128" y1="86" x2="128" y2="112" stroke="#1e293b" stroke-width="5"/>
        <line x1="128" y1="148" x2="128" y2="174" stroke="#1e293b" stroke-width="5"/>
        <path d="M292,118 L346,118 L346,142 L292,142" fill="#fde68a" stroke="#92400e" stroke-width="2"/>
        <path d="M226,46 A86,86 0 0,1 286,118 M286,142 A86,86 0 0,1 226,214" fill="none" stroke="#dc2626" stroke-width="3"/>
        ${lbl(mode, 76, 86, 'Cornea', 'A', 112, 118, 'end')}
        ${lbl(mode, 76, 178, 'Lens', 'B', 140, 146, 'end')}
        ${lbl(mode, 326, 66, 'Retina', 'C', 268, 78)}
        ${lbl(mode, 344, 178, 'Optic nerve', 'D', 322, 142)}
      `),
  },
  {
    id: 'bio-human-ear',
    name: 'Human Ear (Structure)',
    subject: 'Biology',
    topics: ['Eye & Ear', 'Human Body & Senses'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['ear', 'pinna', 'eardrum', 'tympanic', 'cochlea', 'ossicles', 'hearing', 'sound'],
    supportsLabels: true,
    caption: 'Fig: Structure of the Human Ear',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M84,78 C46,72 48,196 92,190 C106,186 106,156 120,152 L172,152 L172,118 L116,118 C102,114 104,82 84,78 Z" fill="#fed7aa" stroke="#9a3412" stroke-width="2.5"/>
        <ellipse cx="174" cy="135" rx="6" ry="22" fill="#f472b6" stroke="#881337" stroke-width="2"/>
        <path d="M180,126 L204,116 L218,128 L232,126" fill="none" stroke="#475569" stroke-width="4" stroke-linecap="round"/>
        <circle cx="268" cy="136" r="32" fill="#dbeafe" stroke="#1e40af" stroke-width="2.5"/>
        <path d="M268,136 m0,-6 a6,6 0 1,1 -6,6 a14,14 0 1,1 14,14 a22,22 0 1,1 -22,-22" fill="none" stroke="#1e40af" stroke-width="2"/>
        <path d="M266,104 Q248,68 272,62 Q290,62 280,104" fill="none" stroke="#2563eb" stroke-width="4"/>
        <path d="M298,130 L348,122 M298,144 L348,150" stroke="#ca8a04" stroke-width="4"/>
        ${lbl(mode, 72, 46, 'Pinna', 'A', 76, 82, 'middle')}
        ${lbl(mode, 174, 62, 'Eardrum', 'B', 174, 114, 'middle')}
        ${lbl(mode, 214, 206, 'Ossicles', 'C', 206, 128, 'middle')}
        ${lbl(mode, 326, 206, 'Cochlea', 'D', 284, 160)}
      `),
  },
  {
    id: 'bio-lungs-alveoli',
    name: 'Human Respiratory System (Lungs)',
    subject: 'Biology',
    topics: ['Respiratory System'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['lungs', 'trachea', 'bronchus', 'bronchioles', 'alveoli', 'diaphragm', 'breathing'],
    supportsLabels: true,
    caption: 'Fig: Human Respiratory System',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="196" y="34" width="28" height="72" rx="4" fill="#e2e8f0" stroke="#334155" stroke-width="2.5"/>
        <g stroke="#64748b" stroke-width="2">
          <line x1="196" y1="48" x2="224" y2="48"/><line x1="196" y1="62" x2="224" y2="62"/><line x1="196" y1="76" x2="224" y2="76"/><line x1="196" y1="90" x2="224" y2="90"/>
        </g>
        <path d="M204,104 L152,138 M216,104 L268,138" stroke="#475569" stroke-width="8" stroke-linecap="round"/>
        <path d="M188,108 C134,92 104,148 118,202 C136,216 184,202 188,176 Z" fill="#fda4af" stroke="#be123c" stroke-width="2.5"/>
        <path d="M232,108 C286,92 316,148 302,202 C284,216 236,202 232,176 Z" fill="#fda4af" stroke="#be123c" stroke-width="2.5"/>
        <path d="M106,226 Q210,192 314,226" fill="none" stroke="#b91c1c" stroke-width="6" stroke-linecap="round"/>
        ${lbl(mode, 290, 56, 'Trachea', 'A', 224, 62)}
        ${lbl(mode, 88, 120, 'Lung', 'B', 132, 134, 'end')}
        ${lbl(mode, 336, 138, 'Bronchus', 'C', 268, 138)}
        ${lbl(mode, 210, 246, 'Diaphragm', 'D', 210, 210, 'middle')}
      `),
  },
  {
    id: 'bio-digestive-system',
    name: 'Human Digestive System',
    subject: 'Biology',
    topics: ['Digestive System'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['digestive', 'stomach', 'liver', 'oesophagus', 'intestine', 'alimentary canal'],
    supportsLabels: true,
    caption: 'Fig: Human Digestive System',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="200" y="28" width="20" height="72" rx="6" fill="#fecaca" stroke="#991b1b" stroke-width="2"/>
        <path d="M138,94 Q178,76 202,98 L192,130 Q152,136 138,94 Z" fill="#b45309" stroke="#78350f" stroke-width="2"/>
        <path d="M214,98 C256,88 282,126 244,150 C222,162 198,144 202,118 Z" fill="#fda4af" stroke="#be123c" stroke-width="2.5"/>
        <rect x="156" y="156" width="108" height="62" rx="14" fill="none" stroke="#a16207" stroke-width="10"/>
        <path d="M174,174 Q210,164 246,178 Q174,194 246,204" fill="none" stroke="#fb923c" stroke-width="8" stroke-linecap="round"/>
        <line x1="210" y1="218" x2="210" y2="244" stroke="#a16207" stroke-width="10"/>
        ${lbl(mode, 294, 52, 'Oesophagus', 'A', 220, 62)}
        ${lbl(mode, 88, 108, 'Liver', 'B', 144, 106, 'end')}
        ${lbl(mode, 306, 118, 'Stomach', 'C', 260, 122)}
        ${lbl(mode, 306, 188, 'Small intestine', 'D', 240, 184)}
      `),
  },
  {
    id: 'bio-kidney',
    name: 'Human Kidney (Longitudinal Section)',
    subject: 'Biology',
    topics: ['Excretion & Kidney'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['kidney', 'cortex', 'medulla', 'pelvis', 'ureter', 'excretion', 'nephron'],
    supportsLabels: true,
    caption: 'Fig: Longitudinal Section of a Kidney',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M210,44 C132,44 108,104 128,162 C142,204 182,222 214,216 C252,208 262,168 238,144 C222,128 228,112 246,98 C264,82 254,44 210,44 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="3"/>
        <path d="M206,62 C148,62 128,110 144,158 C156,192 184,204 208,198 C236,190 238,160 222,144 C208,128 214,104 232,90 C244,78 236,62 206,62 Z" fill="#fca5a5" stroke="#991b1b" stroke-width="2"/>
        <path d="M222,122 L292,188" fill="none" stroke="#fde68a" stroke-width="10" stroke-linecap="round"/>
        <path d="M224,116 L300,116" fill="none" stroke="#2563eb" stroke-width="6"/>
        <path d="M224,132 L300,132" fill="none" stroke="#b91c1c" stroke-width="6"/>
        ${lbl(mode, 100, 68, 'Cortex', 'A', 142, 86, 'end')}
        ${lbl(mode, 84, 152, 'Medulla', 'B', 152, 146, 'end')}
        ${lbl(mode, 316, 104, 'Renal vein / artery', 'C', 284, 122)}
        ${lbl(mode, 312, 206, 'Ureter', 'D', 286, 184)}
      `),
  },
  {
    id: 'bio-neuron',
    name: 'Motor Neuron (Nerve Cell)',
    subject: 'Biology',
    topics: ['Nervous System', 'Cell Structure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['neuron', 'nerve', 'axon', 'dendrite', 'myelin', 'synapse', 'cell body'],
    supportsLabels: true,
    caption: 'Fig: Structure of a Motor Neuron',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="96" cy="130" r="32" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
        <circle cx="96" cy="130" r="11" fill="#7c3aed"/>
        <path d="M68,116 L40,94 M74,102 L60,72 M68,144 L42,168 M76,156 L62,190" stroke="#92400e" stroke-width="3" stroke-linecap="round"/>
        <line x1="128" y1="130" x2="338" y2="130" stroke="#92400e" stroke-width="5"/>
        <rect x="148" y="114" width="44" height="32" rx="10" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
        <rect x="206" y="114" width="44" height="32" rx="10" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
        <rect x="264" y="114" width="44" height="32" rx="10" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
        <path d="M338,130 L372,102 M338,130 L378,130 M338,130 L372,158" stroke="#92400e" stroke-width="3" stroke-linecap="round"/>
        ${lbl(mode, 96, 62, 'Cell body', 'A', 96, 98, 'middle')}
        ${lbl(mode, 170, 82, 'Myelin sheath', 'B', 170, 114, 'middle')}
        ${lbl(mode, 228, 186, 'Axon', 'C', 228, 134, 'middle')}
        ${lbl(mode, 360, 198, 'Axon terminals', 'D', 360, 152, 'middle')}
      `),
  },
  {
    id: 'bio-dna',
    name: 'DNA Double Helix',
    subject: 'Biology',
    topics: ['Genetics & DNA'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['dna', 'helix', 'gene', 'nucleotide', 'base pair', 'genetics', 'chromosome'],
    supportsLabels: true,
    caption: 'Fig: DNA Double Helix Structure',
    renderSvg: (mode) => {
      let body = '';
      for (let i = 0; i <= 8; i++) {
        const x = 66 + i * 36;
        const y1 = 130 + Math.sin(i * 0.85) * 48;
        const y2 = 130 - Math.sin(i * 0.85) * 48;
        body += `<line x1="${x}" y1="${y1.toFixed(1)}" x2="${x}" y2="${y2.toFixed(1)}" stroke="${i % 2 === 0 ? '#16a34a' : '#d97706'}" stroke-width="5"/>`;
      }
      const p1 = Array.from({ length: 40 }, (_, i) => `${(60 + i * 7.8).toFixed(1)},${(130 + Math.sin((i * 7.8 - 6) / 36 * 0.85) * 48).toFixed(1)}`).join(' ');
      const p2 = Array.from({ length: 40 }, (_, i) => `${(60 + i * 7.8).toFixed(1)},${(130 - Math.sin((i * 7.8 - 6) / 36 * 0.85) * 48).toFixed(1)}`).join(' ');
      return wrapSvg(`
        ${body}
        <polyline points="${p1}" fill="none" stroke="#1d4ed8" stroke-width="6" stroke-linecap="round"/>
        <polyline points="${p2}" fill="none" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/>
        ${lbl(mode, 138, 42, 'Sugar-phosphate backbone', 'A', 138, 84, 'middle')}
        ${lbl(mode, 210, 224, 'Nitrogenous base pair', 'B', 210, 148, 'middle')}
      `);
    },
  },
  {
    id: 'bio-punnett',
    name: 'Punnett Square (Monohybrid Cross)',
    subject: 'Biology',
    topics: ['Genetics & DNA'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['punnett', 'genetics', 'allele', 'dominant', 'recessive', 'genotype', 'cross'],
    supportsLabels: true,
    caption: 'Fig: Monohybrid Punnett Square (Tt × Tt)',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="130" y="64" width="160" height="160" fill="#ffffff" stroke="#0f172a" stroke-width="3"/>
        <line x1="210" y1="64" x2="210" y2="224" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="130" y1="144" x2="290" y2="144" stroke="#0f172a" stroke-width="2.5"/>
        <text x="170" y="50" text-anchor="middle" font-size="18" font-weight="800" fill="#0E6A33">T</text>
        <text x="250" y="50" text-anchor="middle" font-size="18" font-weight="800" fill="#dc2626">t</text>
        <text x="108" y="110" text-anchor="middle" font-size="18" font-weight="800" fill="#0E6A33">T</text>
        <text x="108" y="190" text-anchor="middle" font-size="18" font-weight="800" fill="#dc2626">t</text>
        ${
          mode === 'unlabelled'
            ? ''
            : mode === 'letter_labelled'
            ? `<text x="170" y="110" text-anchor="middle" font-size="18" font-weight="800">A</text><text x="250" y="110" text-anchor="middle" font-size="18" font-weight="800">B</text><text x="170" y="190" text-anchor="middle" font-size="18" font-weight="800">C</text><text x="250" y="190" text-anchor="middle" font-size="18" font-weight="800">D</text>`
            : `<text x="170" y="110" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">TT</text><text x="250" y="110" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">Tt</text><text x="170" y="190" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">Tt</text><text x="250" y="190" text-anchor="middle" font-size="20" font-weight="800" fill="#dc2626">tt</text>`
        }
      `),
  },
  {
    id: 'bio-amoeba',
    name: 'Amoeba (Microorganism)',
    subject: 'Biology',
    topics: ['Microorganisms', 'Cell Structure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['amoeba', 'protozoa', 'pseudopodia', 'microorganism', 'vacuole', 'nucleus'],
    supportsLabels: true,
    caption: 'Fig: Structure of Amoeba',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M126,120 C94,96 130,52 170,74 C194,42 252,48 258,86 C306,82 322,126 286,154 C308,196 254,226 226,192 C192,226 134,204 148,166 C98,170 96,136 126,120 Z" fill="#e0f2fe" stroke="#0369a1" stroke-width="3"/>
        <circle cx="204" cy="128" r="20" fill="#7c3aed" stroke="#4c1d95" stroke-width="2"/>
        <circle cx="256" cy="112" r="14" fill="#ffffff" stroke="#0284c7" stroke-width="2"/>
        <circle cx="176" cy="166" r="10" fill="#22c55e" opacity="0.7" stroke="#15803d" stroke-width="1.5"/>
        ${lbl(mode, 76, 76, 'Pseudopodium', 'A', 124, 96, 'end')}
        ${lbl(mode, 210, 32, 'Nucleus', 'B', 204, 110, 'middle')}
        ${lbl(mode, 326, 98, 'Contractile vacuole', 'C', 268, 108)}
        ${lbl(mode, 106, 212, 'Food vacuole', 'D', 170, 170, 'end')}
      `),
  },
  {
    id: 'bio-bacterium',
    name: 'Bacterial Cell',
    subject: 'Biology',
    topics: ['Microorganisms', 'Cell Structure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['bacteria', 'bacterium', 'prokaryote', 'flagellum', 'plasmid', 'cell wall'],
    supportsLabels: true,
    caption: 'Fig: Generalized Bacterial Cell',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="116" y="88" width="196" height="86" rx="43" fill="#fef3c7" stroke="#92400e" stroke-width="6"/>
        <rect x="128" y="100" width="172" height="62" rx="31" fill="#ecfdf5" stroke="#0E6A33" stroke-width="2.5"/>
        <path d="M164,132 Q186,104 206,136 Q226,106 244,138" fill="none" stroke="#7c3aed" stroke-width="3"/>
        <circle cx="268" cy="126" r="10" fill="none" stroke="#dc2626" stroke-width="2.5"/>
        <path d="M312,130 Q342,108 358,136 Q374,158 392,132" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
        ${lbl(mode, 146, 54, 'Cell wall / capsule', 'A', 162, 88, 'middle')}
        ${lbl(mode, 210, 216, 'DNA (nucleoid)', 'B', 206, 138, 'middle')}
        ${lbl(mode, 286, 58, 'Plasmid', 'C', 270, 118)}
        ${lbl(mode, 366, 198, 'Flagellum', 'D', 362, 144, 'middle')}
      `),
  },
  {
    id: 'bio-virus',
    name: 'Virus (Bacteriophage)',
    subject: 'Biology',
    topics: ['Microorganisms'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['virus', 'bacteriophage', 'capsid', 'dna', 'tail fibres', 'microorganism'],
    supportsLabels: true,
    caption: 'Fig: Structure of a Bacteriophage Virus',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="210,36 254,62 254,108 210,134 166,108 166,62" fill="#ddd6fe" stroke="#5b21b6" stroke-width="3"/>
        <path d="M192,76 Q210,58 228,78 Q210,104 192,98" fill="none" stroke="#dc2626" stroke-width="3"/>
        <rect x="196" y="134" width="28" height="58" fill="#cbd5e1" stroke="#334155" stroke-width="2.5"/>
        <rect x="180" y="190" width="60" height="10" fill="#475569"/>
        <g stroke="#0f172a" stroke-width="3" stroke-linecap="round">
          <path d="M180,196 L136,226 L124,238"/><path d="M188,200 L158,236"/>
          <path d="M240,196 L284,226 L296,238"/><path d="M232,200 L262,236"/>
        </g>
        ${lbl(mode, 294, 62, 'Capsid (protein coat)', 'A', 252, 76)}
        ${lbl(mode, 118, 76, 'Nucleic acid', 'B', 194, 82, 'end')}
        ${lbl(mode, 286, 162, 'Tail sheath', 'C', 224, 162)}
        ${lbl(mode, 326, 224, 'Tail fibres', 'D', 280, 224)}
      `),
  },
  {
    id: 'bio-leaf-ts',
    name: 'Leaf Cross-Section (TS)',
    subject: 'Biology',
    topics: ['Plant Anatomy'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['leaf', 'section', 'palisade', 'spongy', 'stomata', 'xylem', 'phloem', 'cuticle'],
    supportsLabels: true,
    caption: 'Fig: Transverse Section of a Dicot Leaf',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="74" y="54" width="272" height="14" fill="#fef08a" stroke="#ca8a04" stroke-width="1.5"/>
        <rect x="74" y="68" width="272" height="24" fill="#bbf7d0" stroke="#15803d" stroke-width="1.5"/>
        <g fill="#4ade80" stroke="#15803d" stroke-width="1.5">
          <rect x="82" y="92" width="24" height="52" rx="4"/><rect x="112" y="92" width="24" height="52" rx="4"/>
          <rect x="142" y="92" width="24" height="52" rx="4"/><rect x="172" y="92" width="24" height="52" rx="4"/>
          <rect x="202" y="92" width="24" height="52" rx="4"/><rect x="232" y="92" width="24" height="52" rx="4"/>
          <rect x="262" y="92" width="24" height="52" rx="4"/><rect x="292" y="92" width="24" height="52" rx="4"/>
          <rect x="318" y="92" width="22" height="52" rx="4"/>
        </g>
        <g fill="#86efac" stroke="#15803d" stroke-width="1.5">
          <circle cx="102" cy="166" r="14"/><circle cx="144" cy="176" r="15"/>
          <circle cx="268" cy="172" r="14"/><circle cx="312" cy="166" r="15"/>
        </g>
        <circle cx="210" cy="168" r="22" fill="#fee2e2" stroke="#991b1b" stroke-width="2"/>
        <rect x="74" y="198" width="114" height="18" fill="#bbf7d0" stroke="#15803d" stroke-width="1.5"/>
        <rect x="232" y="198" width="114" height="18" fill="#bbf7d0" stroke="#15803d" stroke-width="1.5"/>
        ${lbl(mode, 362, 60, 'Cuticle', 'A', 342, 60)}
        ${lbl(mode, 362, 118, 'Palisade layer', 'B', 338, 118)}
        ${lbl(mode, 362, 168, 'Vascular bundle', 'C', 232, 168)}
        ${lbl(mode, 210, 240, 'Stoma (pore)', 'D', 210, 208, 'middle')}
      `),
  },
  {
    id: 'bio-skin',
    name: 'Human Skin (Section)',
    subject: 'Biology',
    topics: ['Skin & Homeostasis'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['skin', 'epidermis', 'dermis', 'sweat gland', 'hair follicle', 'homeostasis'],
    supportsLabels: true,
    caption: 'Fig: Vertical Section of Mammalian Skin',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="70" y="76" width="280" height="32" fill="#fdba74" stroke="#9a3412" stroke-width="2"/>
        <rect x="70" y="108" width="280" height="86" fill="#fed7aa" stroke="#9a3412" stroke-width="2"/>
        <rect x="70" y="194" width="280" height="32" fill="#fef08a" stroke="#a16207" stroke-width="2"/>
        <path d="M168,184 Q162,118 148,40" fill="none" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
        <path d="M256,184 Q240,188 256,168 Q272,152 256,134 L256,76" fill="none" stroke="#0284c7" stroke-width="4"/>
        ${lbl(mode, 362, 92, 'Epidermis', 'A', 336, 92)}
        ${lbl(mode, 362, 148, 'Dermis', 'B', 336, 148)}
        ${lbl(mode, 108, 48, 'Hair shaft', 'C', 152, 54, 'end')}
        ${lbl(mode, 304, 180, 'Sweat gland', 'D', 260, 174)}
      `),
  },
  {
    id: 'bio-nitrogen-cycle',
    name: 'Nitrogen Cycle',
    subject: 'Biology / Agriculture',
    topics: ['Ecology & Cycles'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['nitrogen cycle', 'nitrification', 'bacteria', 'nitrate', 'ecology', 'soil'],
    supportsLabels: true,
    caption: 'Fig: Simplified Nitrogen Cycle',
    renderSvg: (mode) =>
      wrapSvg(`
        <defs><marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#0f172a"/></marker></defs>
        <rect x="140" y="24" width="140" height="40" rx="10" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>
        <text x="210" y="49" text-anchor="middle" font-size="11.5" font-weight="800" fill="#1e3a8a">Atmospheric N₂</text>
        <rect x="44" y="122" width="110" height="44" rx="10" fill="#dcfce7" stroke="#15803d" stroke-width="2"/>
        <text x="99" y="148" text-anchor="middle" font-size="11" font-weight="800" fill="#14532d">Plants &amp; Protein</text>
        <rect x="266" y="122" width="110" height="44" rx="10" fill="#fef3c7" stroke="#92400e" stroke-width="2"/>
        <text x="321" y="148" text-anchor="middle" font-size="11" font-weight="800" fill="#78350f">Nitrates (NO₃⁻)</text>
        <rect x="140" y="206" width="140" height="38" rx="10" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
        <text x="210" y="229" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">Ammonia (NH₃)</text>
        <path d="M270,64 L320,120 M150,64 L98,120 M98,166 L160,206 M260,206 L320,166 M266,144 L156,144" fill="none" stroke="#0f172a" stroke-width="2" marker-end="url(#arr)"/>
        ${lbl(mode, 336, 84, 'Fixation', 'A', undefined, undefined, 'start')}
        ${lbl(mode, 98, 206, 'Decomposition', 'B', undefined, undefined, 'end')}
        ${lbl(mode, 334, 204, 'Nitrification', 'C', undefined, undefined, 'start')}
      `),
  },
  {
    id: 'bio-mitosis',
    name: 'Stages of Mitosis (Cell Division)',
    subject: 'Biology',
    topics: ['Cell Division', 'Cell Structure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['mitosis', 'prophase', 'metaphase', 'anaphase', 'telophase', 'chromosome', 'division'],
    supportsLabels: true,
    caption: 'Fig: Main Stages of Mitosis',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="62" cy="118" r="38" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
        <path d="M52,102 L72,126 M72,102 L52,126" stroke="#7c3aed" stroke-width="3"/>
        <circle cx="162" cy="118" r="38" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
        <line x1="162" y1="84" x2="162" y2="152" stroke="#cbd5e1" stroke-dasharray="3 2"/>
        <g stroke="#7c3aed" stroke-width="3">
          <line x1="152" y1="100" x2="172" y2="100"/><line x1="152" y1="118" x2="172" y2="118"/><line x1="152" y1="136" x2="172" y2="136"/>
        </g>
        <circle cx="262" cy="118" r="38" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
        <path d="M242,104 L234,118 L242,132 M282,104 L290,118 L282,132" fill="none" stroke="#7c3aed" stroke-width="3"/>
        <ellipse cx="352" cy="118" rx="22" ry="30" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
        <ellipse cx="386" cy="118" rx="22" ry="30" fill="#f0fdf4" stroke="#15803d" stroke-width="2.5"/>
        ${lbl(mode, 62, 184, 'Prophase', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 162, 184, 'Metaphase', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 262, 184, 'Anaphase', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 368, 184, 'Telophase', 'D', undefined, undefined, 'middle')}
      `),
  },

  // --- CHEMISTRY ---
  {
    id: 'chem-distillation',
    name: 'Simple Distillation Apparatus',
    subject: 'Chemistry',
    topics: ['Separation Techniques', 'Laboratory Apparatus'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'apparatus',
    keywords: ['distillation', 'condenser', 'liebig', 'flask', 'thermometer', 'boiling', 'chemistry'],
    supportsLabels: true,
    caption: 'Fig: Simple Distillation Setup',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="96" cy="158" r="38" fill="#e0f2fe" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="86" y="84" width="20" height="40" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="96" y1="50" x2="96" y2="122" stroke="#dc2626" stroke-width="3"/>
        <path d="M106,96 L142,96 L284,158" fill="none" stroke="#0f172a" stroke-width="5"/>
        <rect x="164" y="102" width="102" height="28" rx="6" fill="#bae6fd" stroke="#0284c7" stroke-width="2" transform="rotate(24 215 116)" opacity="0.8"/>
        <path d="M276,178 L314,178 L328,220 L262,220 Z" fill="#dbeafe" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M84,210 Q96,192 108,210" fill="#f97316"/>
        ${lbl(mode, 96, 36, 'Thermometer', 'A', 96, 54, 'middle')}
        ${lbl(mode, 214, 72, 'Liebig condenser', 'B', 214, 110, 'middle')}
        ${lbl(mode, 344, 198, 'Distillate', 'C', 316, 200)}
        ${lbl(mode, 96, 238, 'Heat source', 'D', 96, 208, 'middle')}
      `),
  },
  {
    id: 'chem-titration',
    name: 'Titration Setup (Burette & Flask)',
    subject: 'Chemistry',
    topics: ['Titration', 'Laboratory Apparatus'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'apparatus',
    keywords: ['titration', 'burette', 'conical flask', 'pipette', 'endpoint', 'acid', 'base'],
    supportsLabels: true,
    caption: 'Fig: Acid-Base Titration Setup',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="118" y="218" width="164" height="12" fill="#334155"/>
        <rect x="132" y="34" width="10" height="184" fill="#64748b"/>
        <rect x="142" y="96" width="66" height="8" fill="#475569"/>
        <rect x="200" y="32" width="16" height="114" fill="#f0f9ff" stroke="#0f172a" stroke-width="2"/>
        <rect x="202" y="64" width="12" height="80" fill="#93c5fd"/>
        <line x1="208" y1="146" x2="208" y2="162" stroke="#0f172a" stroke-width="3"/>
        <line x1="196" y1="148" x2="220" y2="148" stroke="#dc2626" stroke-width="4"/>
        <polygon points="196,170 220,170 244,218 172,218" fill="#fef3c7" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 256, 76, 'Burette', 'A', 216, 76)}
        ${lbl(mode, 256, 146, 'Tap / stopcock', 'B', 220, 148)}
        ${lbl(mode, 286, 198, 'Conical flask', 'C', 232, 198)}
        ${lbl(mode, 76, 128, 'Retort stand', 'D', 132, 128, 'end')}
      `),
  },
  {
    id: 'chem-electrolysis',
    name: 'Electrolysis Cell',
    subject: 'Chemistry / Physics',
    topics: ['Electrolysis', 'Electric Circuits'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'apparatus',
    keywords: ['electrolysis', 'anode', 'cathode', 'electrolyte', 'electrode', 'ion', 'battery'],
    supportsLabels: true,
    caption: 'Fig: Electrolytic Cell',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="122" y="114" width="176" height="112" rx="4" fill="#e0f2fe" stroke="#0f172a" stroke-width="3"/>
        <rect x="158" y="88" width="18" height="106" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <rect x="244" y="88" width="18" height="106" fill="#475569" stroke="#0f172a" stroke-width="2"/>
        <path d="M167,88 L167,48 L198,48 M253,88 L253,48 L222,48" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="202" y1="32" x2="202" y2="64" stroke="#0f172a" stroke-width="3"/>
        <line x1="218" y1="40" x2="218" y2="56" stroke="#0f172a" stroke-width="5"/>
        <text x="188" y="34" font-size="12" font-weight="800">+</text>
        <text x="226" y="34" font-size="14" font-weight="800">−</text>
        ${lbl(mode, 108, 128, 'Anode (+)', 'A', 158, 128, 'end')}
        ${lbl(mode, 316, 128, 'Cathode (−)', 'B', 262, 128)}
        ${lbl(mode, 210, 246, 'Electrolyte', 'C', 210, 206, 'middle')}
      `),
  },
  {
    id: 'chem-filtration',
    name: 'Filtration Apparatus',
    subject: 'Chemistry / General Science',
    topics: ['Separation Techniques', 'Laboratory Apparatus'],
    bands: ['primary', 'secondary'],
    diagramType: 'apparatus',
    keywords: ['filtration', 'filter funnel', 'filter paper', 'residue', 'filtrate', 'beaker'],
    supportsLabels: true,
    caption: 'Fig: Filtration Setup',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="146,56 274,56 220,136 220,174 200,174 200,136" fill="#fef9c3" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="158" y1="68" x2="210" y2="128" stroke="#92400e" stroke-width="2" stroke-dasharray="4 2"/>
        <line x1="262" y1="68" x2="210" y2="128" stroke="#92400e" stroke-width="2" stroke-dasharray="4 2"/>
        <rect x="160" y="164" width="100" height="68" fill="#dbeafe" fill-opacity="0.55" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="176" x2="210" y2="196" stroke="#2563eb" stroke-width="3" stroke-dasharray="4 4"/>
        ${lbl(mode, 300, 68, 'Filter paper &amp; funnel', 'A', 258, 68)}
        ${lbl(mode, 118, 92, 'Residue', 'B', 194, 92, 'end')}
        ${lbl(mode, 294, 212, 'Filtrate', 'C', 248, 206)}
      `),
  },
  {
    id: 'chem-ph-scale',
    name: 'pH Scale (0 to 14)',
    subject: 'Chemistry',
    topics: ['Acids Bases & pH'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['ph', 'acid', 'base', 'alkali', 'neutral', 'indicator', 'chemistry'],
    supportsLabels: true,
    caption: 'Fig: The pH Scale (0–14)',
    renderSvg: (mode) => {
      const colors = ['#dc2626', '#ef4444', '#f97316', '#fb923c', '#f59e0b', '#facc15', '#a3e635', '#22c55e', '#10b981', '#06b6d4', '#0ea5e9', '#3b82f6', '#4f46e5', '#6d28d9', '#581c87'];
      const boxes = colors.map((c, i) => {
        const x = 30 + i * 24;
        return `<rect x="${x}" y="102" width="23" height="44" fill="${c}" stroke="#ffffff" stroke-width="1"/><text x="${x + 11.5}" y="164" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${i}</text>`;
      }).join('');
      return wrapSvg(`
        ${boxes}
        ${lbl(mode, 102, 74, 'Acidic (pH < 7)', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 74, 'Neutral (7)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 318, 74, 'Alkaline (pH > 7)', 'C', undefined, undefined, 'middle')}
      `);
    },
  },
  {
    id: 'chem-periodic-excerpt',
    name: 'Periodic Table (Periods 1–3)',
    subject: 'Chemistry',
    topics: ['Periodic Table', 'Atomic Structure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['periodic table', 'elements', 'hydrogen', 'carbon', 'oxygen', 'sodium', 'groups'],
    supportsLabels: false,
    caption: 'Fig: First 18 Elements of the Periodic Table',
    renderSvg: () => {
      const cells = [
        [0, 0, 'H', '1', '#fecaca'], [7, 0, 'He', '2', '#e9d5ff'],
        [0, 1, 'Li', '3', '#fed7aa'], [1, 1, 'Be', '4', '#fef08a'], [2, 1, 'B', '5', '#bbf7d0'], [3, 1, 'C', '6', '#bae6fd'], [4, 1, 'N', '7', '#bae6fd'], [5, 1, 'O', '8', '#bae6fd'], [6, 1, 'F', '9', '#fbcfe8'], [7, 1, 'Ne', '10', '#e9d5ff'],
        [0, 2, 'Na', '11', '#fed7aa'], [1, 2, 'Mg', '12', '#fef08a'], [2, 2, 'Al', '13', '#cbd5e1'], [3, 2, 'Si', '14', '#bbf7d0'], [4, 2, 'P', '15', '#bae6fd'], [5, 2, 'S', '16', '#bae6fd'], [6, 2, 'Cl', '17', '#fbcfe8'], [7, 2, 'Ar', '18', '#e9d5ff'],
      ];
      return wrapSvg(
        cells
          .map(([c, r, sym, num, fill]) => {
            const x = 34 + (c as number) * 44;
            const y = 44 + (r as number) * 58;
            return `<rect x="${x}" y="${y}" width="40" height="50" rx="4" fill="${fill}" stroke="#334155" stroke-width="1.5"/><text x="${x + 5}" y="${y + 13}" font-size="9" font-weight="700">${num}</text><text x="${x + 20}" y="${y + 34}" text-anchor="middle" font-size="14" font-weight="800">${sym}</text>`;
          })
          .join('')
      );
    },
  },
  {
    id: 'chem-energy-profile',
    name: 'Exothermic Reaction Energy Profile',
    subject: 'Chemistry',
    topics: ['Energy Profiles'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'graph',
    keywords: ['exothermic', 'endothermic', 'activation energy', 'enthalpy', 'energy profile'],
    supportsLabels: true,
    caption: 'Fig: Exothermic Energy Profile Diagram',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="64" y1="220" x2="366" y2="220" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="64" y1="220" x2="64" y2="34" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M84,124 L138,124 Q192,40 242,178 L338,178" fill="none" stroke="#dc2626" stroke-width="4"/>
        <line x1="138" y1="124" x2="290" y2="124" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3"/>
        <line x1="190" y1="124" x2="190" y2="74" stroke="#0E6A33" stroke-width="2.5"/>
        <line x1="274" y1="124" x2="274" y2="178" stroke="#2563eb" stroke-width="2.5"/>
        ${lbl(mode, 110, 112, 'Reactants', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 300, 196, 'Products', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 190, 56, 'Ea', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 300, 152, 'ΔH', 'D', undefined, undefined, 'start')}
      `),
  },

  // --- PHYSICS ---
  {
    id: 'phy-circuit-symbols',
    name: 'Standard Circuit Symbols Chart',
    subject: 'Physics / Electrical Installation & Electronics',
    topics: ['Circuit Symbols', 'Electric Circuits', 'Domestic Wiring'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'symbol_chart',
    keywords: ['circuit symbol', 'cell', 'bulb', 'resistor', 'switch', 'ammeter', 'voltmeter'],
    supportsLabels: true,
    caption: 'Fig: Standard Electrical Circuit Symbols',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="36" y1="68" x2="64" y2="68" stroke="#0f172a" stroke-width="2.5"/><line x1="64" y1="48" x2="64" y2="88" stroke="#0f172a" stroke-width="2.5"/><line x1="76" y1="58" x2="76" y2="78" stroke="#0f172a" stroke-width="4"/><line x1="76" y1="68" x2="104" y2="68" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="176" y1="68" x2="196" y2="68" stroke="#0f172a" stroke-width="2.5"/><rect x="196" y="54" width="48" height="28" fill="none" stroke="#0f172a" stroke-width="2.5"/><line x1="244" y1="68" x2="264" y2="68" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="312" y1="68" x2="334" y2="68" stroke="#0f172a" stroke-width="2.5"/><circle cx="350" cy="68" r="16" fill="none" stroke="#0f172a" stroke-width="2.5"/><line x1="339" y1="57" x2="361" y2="79" stroke="#0f172a" stroke-width="2"/><line x1="361" y1="57" x2="339" y2="79" stroke="#0f172a" stroke-width="2"/><line x1="366" y1="68" x2="388" y2="68" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="36" y1="178" x2="58" y2="178" stroke="#0f172a" stroke-width="2.5"/><circle cx="62" cy="178" r="3" fill="#0f172a"/><line x1="62" y1="178" x2="88" y2="156" stroke="#0f172a" stroke-width="2.5"/><circle cx="88" cy="178" r="3" fill="#0f172a"/><line x1="92" y1="178" x2="112" y2="178" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="176" y1="178" x2="204" y2="178" stroke="#0f172a" stroke-width="2.5"/><circle cx="220" cy="178" r="16" fill="none" stroke="#0f172a" stroke-width="2.5"/><text x="220" y="183" text-anchor="middle" font-size="14" font-weight="800">A</text><line x1="236" y1="178" x2="264" y2="178" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="306" y1="178" x2="334" y2="178" stroke="#0f172a" stroke-width="2.5"/><circle cx="350" cy="178" r="16" fill="none" stroke="#0f172a" stroke-width="2.5"/><text x="350" y="183" text-anchor="middle" font-size="14" font-weight="800">V</text><line x1="366" y1="178" x2="394" y2="178" stroke="#0f172a" stroke-width="2.5"/>
        ${lbl(mode, 70, 108, 'Cell', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 220, 108, 'Resistor', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 350, 108, 'Lamp / bulb', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 74, 214, 'Switch', 'D', undefined, undefined, 'middle')}
        ${lbl(mode, 220, 214, 'Ammeter', 'E', undefined, undefined, 'middle')}
        ${lbl(mode, 350, 214, 'Voltmeter', 'F', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'phy-series-parallel',
    name: 'Parallel Resistors Circuit',
    subject: 'Physics / Electrical Installation & Electronics',
    topics: ['Electric Circuits', 'Domestic Wiring'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'schematic',
    keywords: ['parallel', 'resistor', 'series', 'circuit', 'ohm', 'voltage', 'current'],
    supportsLabels: true,
    caption: 'Fig: Resistors Connected in Parallel',
    renderSvg: (mode) =>
      wrapSvg(`
        <rect x="84" y="64" width="252" height="148" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="126" y1="124" x2="294" y2="124" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="126" y1="64" x2="126" y2="124" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="294" y1="64" x2="294" y2="124" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="176" y="48" width="68" height="32" fill="#fef08a" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="176" y="108" width="68" height="32" fill="#bae6fd" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="196" y="198" width="28" height="28" fill="#ffffff"/>
        <line x1="202" y1="194" x2="202" y2="230" stroke="#0f172a" stroke-width="3"/>
        <line x1="216" y1="202" x2="216" y2="222" stroke="#0f172a" stroke-width="5"/>
        ${lbl(mode, 210, 68, 'R₁', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 128, 'R₂', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 246, 'DC supply', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'phy-prism-dispersion',
    name: 'Triangular Prism Dispersion',
    subject: 'Physics',
    topics: ['Mirrors & Dispersion', 'Optics & Lenses'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['prism', 'dispersion', 'spectrum', 'light', 'refraction', 'roygbiv', 'rainbow'],
    supportsLabels: true,
    caption: 'Fig: Dispersion of White Light by a Prism',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="210,48 118,210 302,210" fill="#e0f2fe" fill-opacity="0.7" stroke="#0284c7" stroke-width="3"/>
        <line x1="36" y1="176" x2="152" y2="146" stroke="#0f172a" stroke-width="4"/>
        <polygon points="152,146 254,118 262,150" fill="#fef08a" opacity="0.5"/>
        <line x1="254" y1="118" x2="380" y2="88" stroke="#dc2626" stroke-width="4"/>
        <line x1="256" y1="126" x2="380" y2="112" stroke="#f97316" stroke-width="4"/>
        <line x1="258" y1="134" x2="380" y2="136" stroke="#22c55e" stroke-width="4"/>
        <line x1="260" y1="142" x2="380" y2="160" stroke="#2563eb" stroke-width="4"/>
        <line x1="262" y1="150" x2="380" y2="184" stroke="#7c3aed" stroke-width="4"/>
        ${lbl(mode, 76, 134, 'White light', 'A', 98, 158, 'middle')}
        ${lbl(mode, 344, 72, 'Red', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 344, 206, 'Violet', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'phy-concave-mirror',
    name: 'Concave Mirror Ray Diagram',
    subject: 'Physics',
    topics: ['Mirrors & Dispersion', 'Optics & Lenses'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['concave', 'mirror', 'focus', 'centre of curvature', 'reflection', 'optics'],
    supportsLabels: true,
    caption: 'Fig: Concave Mirror Focusing Parallel Rays',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="42" y1="130" x2="378" y2="130" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5 3"/>
        <path d="M292,48 Q338,130 292,212" fill="none" stroke="#0f172a" stroke-width="5"/>
        <line x1="60" y1="86" x2="306" y2="86" stroke="#dc2626" stroke-width="2.5"/>
        <line x1="306" y1="86" x2="152" y2="166" stroke="#dc2626" stroke-width="2.5"/>
        <line x1="60" y1="174" x2="306" y2="174" stroke="#2563eb" stroke-width="2.5"/>
        <line x1="306" y1="174" x2="152" y2="94" stroke="#2563eb" stroke-width="2.5"/>
        <circle cx="222" cy="130" r="4" fill="#0E6A33"/>
        <circle cx="132" cy="130" r="4" fill="#0f172a"/>
        ${lbl(mode, 222, 152, 'F', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 132, 152, 'C', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 336, 130, 'Pole (P)', 'C', 315, 130)}
      `),
  },
  {
    id: 'phy-bar-magnet',
    name: 'Bar Magnet Magnetic Field',
    subject: 'Physics',
    topics: ['Magnetism'],
    bands: ['primary', 'secondary'],
    diagramType: 'diagram',
    keywords: ['magnet', 'magnetic field', 'north', 'south', 'flux', 'lines', 'physics'],
    supportsLabels: true,
    caption: 'Fig: Magnetic Field Around a Bar Magnet',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M138,118 C138,34 282,34 282,118" fill="none" stroke="#334155" stroke-width="1.8"/>
        <path d="M138,112 C104,10 316,10 282,112" fill="none" stroke="#334155" stroke-width="1.8"/>
        <path d="M138,142 C138,226 282,226 282,142" fill="none" stroke="#334155" stroke-width="1.8"/>
        <path d="M138,148 C104,250 316,250 282,148" fill="none" stroke="#334155" stroke-width="1.8"/>
        <rect x="132" y="108" width="78" height="44" fill="#ef4444" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="210" y="108" width="78" height="44" fill="#2563eb" stroke="#0f172a" stroke-width="2.5"/>
        <text x="171" y="136" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">${mode === 'unlabelled' ? '' : 'N'}</text>
        <text x="249" y="136" text-anchor="middle" font-size="18" font-weight="800" fill="#ffffff">${mode === 'unlabelled' ? '' : 'S'}</text>
      `),
  },
  {
    id: 'phy-pendulum',
    name: 'Simple Pendulum',
    subject: 'Physics',
    topics: ['Forces & Motion', 'Waves & Sound'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['pendulum', 'oscillation', 'bob', 'period', 'gravity', 'length', 'shm'],
    supportsLabels: true,
    caption: 'Fig: Simple Pendulum',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="120" y1="42" x2="300" y2="42" stroke="#0f172a" stroke-width="6"/>
        <line x1="210" y1="42" x2="210" y2="196" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4"/>
        <line x1="210" y1="42" x2="278" y2="182" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="210" cy="196" r="18" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
        <circle cx="278" cy="182" r="18" fill="#64748b" stroke="#0f172a" stroke-width="2.5"/>
        <path d="M142,182 Q210,218 262,188" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 2"/>
        ${lbl(mode, 184, 114, 'Length (L)', 'A', 210, 114, 'end')}
        ${lbl(mode, 326, 182, 'Bob (mass)', 'B', 296, 182)}
        ${lbl(mode, 232, 82, 'θ', 'C', undefined, undefined, 'start')}
      `),
  },
  {
    id: 'phy-free-body',
    name: 'Free-Body Force Diagram',
    subject: 'Physics',
    topics: ['Forces & Motion'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'diagram',
    keywords: ['force', 'weight', 'normal', 'friction', 'applied', 'free body', 'newton'],
    supportsLabels: true,
    caption: 'Fig: Forces Acting on a Sliding Block',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="56" y1="162" x2="364" y2="162" stroke="#475569" stroke-width="4"/>
        <rect x="166" y="102" width="88" height="60" fill="#dbeafe" stroke="#1e3a8a" stroke-width="2.5"/>
        <line x1="210" y1="102" x2="210" y2="42" stroke="#0E6A33" stroke-width="4"/><polygon points="203,46 217,46 210,32" fill="#0E6A33"/>
        <line x1="210" y1="162" x2="210" y2="222" stroke="#dc2626" stroke-width="4"/><polygon points="203,218 217,218 210,232" fill="#dc2626"/>
        <line x1="254" y1="132" x2="328" y2="132" stroke="#2563eb" stroke-width="4"/><polygon points="324,125 324,139 338,132" fill="#2563eb"/>
        <line x1="166" y1="132" x2="96" y2="132" stroke="#d97706" stroke-width="4"/><polygon points="100,125 100,139 86,132" fill="#d97706"/>
        ${lbl(mode, 224, 48, 'Normal (R)', 'A', undefined, undefined, 'start')}
        ${lbl(mode, 224, 222, 'Weight (mg)', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 336, 114, 'Push / pull (F)', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 86, 114, 'Friction (f)', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'phy-manometer',
    name: 'U-Tube Manometer',
    subject: 'Physics / Chemistry',
    topics: ['Measurement & Pressure'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'apparatus',
    keywords: ['manometer', 'pressure', 'u-tube', 'gas', 'liquid', 'height', 'physics'],
    supportsLabels: true,
    caption: 'Fig: U-Tube Manometer',
    renderSvg: (mode) =>
      wrapSvg(`
        <circle cx="96" cy="96" r="34" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
        <path d="M130,96 L176,96 L176,192 Q176,226 218,226 Q260,226 260,192 L260,44" fill="none" stroke="#0f172a" stroke-width="18" stroke-linecap="round"/>
        <path d="M130,96 L176,96 L176,192 Q176,226 218,226 Q260,226 260,192 L260,44" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round"/>
        <path d="M176,148 L176,192 Q176,226 218,226 Q260,226 260,192 L260,92" fill="none" stroke="#2563eb" stroke-width="12"/>
        <line x1="286" y1="92" x2="286" y2="148" stroke="#dc2626" stroke-width="2"/>
        ${lbl(mode, 96, 152, 'Gas supply', 'A', 96, 130, 'middle')}
        ${lbl(mode, 300, 122, 'Height (h)', 'B', 286, 122)}
        ${lbl(mode, 260, 32, 'Open to air', 'C', undefined, undefined, 'middle')}
      `),
  },

  // --- MATHEMATICS ---
  {
    id: 'math-histogram',
    name: 'Histogram / Bar Chart',
    subject: 'Mathematics',
    topics: ['Statistics & Probability', 'Graphs & Coordinates'],
    bands: ['primary', 'secondary', 'tertiary'],
    diagramType: 'graph',
    keywords: ['histogram', 'bar graph', 'bar chart', 'frequency', 'statistics', 'data'],
    supportsLabels: true,
    caption: 'Fig: Sample Bar Graph / Histogram',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="68" y1="216" x2="366" y2="216" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="68" y1="216" x2="68" y2="34" stroke="#0f172a" stroke-width="2.5"/>
        <rect x="92" y="138" width="44" height="78" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.5"/>
        <rect x="148" y="88" width="44" height="128" fill="#34d399" stroke="#065f46" stroke-width="1.5"/>
        <rect x="204" y="54" width="44" height="162" fill="#fbbf24" stroke="#92400e" stroke-width="1.5"/>
        <rect x="260" y="114" width="44" height="102" fill="#f87171" stroke="#991b1b" stroke-width="1.5"/>
        <rect x="316" y="164" width="44" height="52" fill="#a78bfa" stroke="#5b21b6" stroke-width="1.5"/>
        ${lbl(mode, 48, 126, 'Freq', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 218, 244, 'Class interval', 'B', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-pie-chart',
    name: 'Pie Chart (4 Sectors)',
    subject: 'Mathematics / Business, Economics & Accounting',
    topics: ['Statistics & Probability', 'Financial Charts'],
    bands: ['primary', 'secondary', 'tertiary'],
    diagramType: 'chart',
    keywords: ['pie chart', 'sector', 'angle', 'percentage', 'statistics', 'data'],
    supportsLabels: true,
    caption: 'Fig: Pie Chart Showing Proportional Shares',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M210,130 L210,44 A86,86 0 0,1 296,130 Z" fill="#22c55e" stroke="#0f172a" stroke-width="2"/>
        <path d="M210,130 L296,130 A86,86 0 0,1 167,204 Z" fill="#3b82f6" stroke="#0f172a" stroke-width="2"/>
        <path d="M210,130 L167,204 A86,86 0 0,1 124,130 Z" fill="#f59e0b" stroke="#0f172a" stroke-width="2"/>
        <path d="M210,130 L124,130 A86,86 0 0,1 210,44 Z" fill="#ef4444" stroke="#0f172a" stroke-width="2"/>
        ${lbl(mode, 272, 76, '90° (25%)', 'A', 248, 92)}
        ${lbl(mode, 266, 210, '120°', 'B', 242, 180)}
        ${lbl(mode, 92, 198, '60°', 'C', 148, 174, 'end')}
        ${lbl(mode, 92, 76, '90°', 'D', 156, 94, 'end')}
      `),
  },
  {
    id: 'math-parabola',
    name: 'Quadratic Parabola Graph',
    subject: 'Mathematics',
    topics: ['Graphs & Coordinates', 'Calculus Curves'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'graph',
    keywords: ['quadratic', 'parabola', 'vertex', 'roots', 'curve', 'algebra', 'graph'],
    supportsLabels: true,
    caption: 'Fig: Quadratic Curve y = x² − 4',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="60" y1="156" x2="360" y2="156" stroke="#0f172a" stroke-width="2"/>
        <line x1="210" y1="28" x2="210" y2="238" stroke="#0f172a" stroke-width="2"/>
        <path d="M116,44 Q210,368 304,44" fill="none" stroke="#2563eb" stroke-width="3.5"/>
        <circle cx="152" cy="156" r="4" fill="#dc2626"/><circle cx="268" cy="156" r="4" fill="#dc2626"/>
        <circle cx="210" cy="206" r="4.5" fill="#0E6A33"/>
        ${lbl(mode, 138, 178, 'Root', 'A', 152, 156, 'end')}
        ${lbl(mode, 282, 178, 'Root', 'B', 268, 156)}
        ${lbl(mode, 236, 224, 'Vertex (min)', 'C', 210, 206)}
      `),
  },
  {
    id: 'math-trig-unit-circle',
    name: 'Trigonometry Unit Circle',
    subject: 'Mathematics',
    topics: ['Trigonometry', 'Circles'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'geometry',
    keywords: ['unit circle', 'trigonometry', 'sin', 'cos', 'tan', 'theta', 'radian'],
    supportsLabels: true,
    caption: 'Fig: Unit Circle with Sine and Cosine',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="90" y1="130" x2="330" y2="130" stroke="#475569" stroke-width="2"/>
        <line x1="210" y1="26" x2="210" y2="234" stroke="#475569" stroke-width="2"/>
        <circle cx="210" cy="130" r="82" fill="none" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="130" x2="268" y2="72" stroke="#2563eb" stroke-width="3"/>
        <line x1="268" y1="72" x2="268" y2="130" stroke="#dc2626" stroke-width="3"/>
        <line x1="210" y1="130" x2="268" y2="130" stroke="#0E6A33" stroke-width="3"/>
        ${lbl(mode, 238, 92, 'r = 1', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 276, 102, 'sin θ', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 239, 148, 'cos θ', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-angle-types',
    name: 'Types of Angles',
    subject: 'Mathematics',
    topics: ['Geometry & Angles'],
    bands: ['primary', 'secondary'],
    diagramType: 'geometry',
    keywords: ['angle', 'acute', 'right', 'obtuse', 'straight', 'geometry'],
    supportsLabels: true,
    caption: 'Fig: Classification of Angles',
    renderSvg: (mode) =>
      wrapSvg(`
        <path d="M36,120 L114,120 M36,120 L92,66" stroke="#0f172a" stroke-width="3"/>
        <path d="M64,120 A28,28 0 0,0 56,100" fill="none" stroke="#2563eb" stroke-width="2"/>
        <path d="M168,120 L240,120 M168,120 L168,52" stroke="#0f172a" stroke-width="3"/>
        <rect x="168" y="102" width="18" height="18" fill="none" stroke="#dc2626" stroke-width="2"/>
        <path d="M312,120 L386,120 M312,120 L270,64" stroke="#0f172a" stroke-width="3"/>
        <path d="M336,120 A24,24 0 0,0 296,100" fill="none" stroke="#0E6A33" stroke-width="2"/>
        <path d="M110,202 L310,202" stroke="#0f172a" stroke-width="3"/>
        <circle cx="210" cy="202" r="4" fill="#0f172a"/>
        <path d="M236,202 A26,26 0 0,0 184,202" fill="none" stroke="#7c3aed" stroke-width="2"/>
        ${lbl(mode, 74, 146, 'Acute (< 90°)', 'A', undefined, undefined, 'middle')}
        ${lbl(mode, 204, 146, 'Right (90°)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 336, 146, 'Obtuse (> 90°)', 'C', undefined, undefined, 'middle')}
        ${lbl(mode, 210, 232, 'Straight (180°)', 'D', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-cone-3d',
    name: 'Cone (3D Solid)',
    subject: 'Mathematics',
    topics: ['3D Solids', 'Geometry & Angles'],
    bands: ['primary', 'secondary'],
    diagramType: 'geometry',
    keywords: ['cone', '3d', 'solid', 'slant height', 'radius', 'volume'],
    supportsLabels: true,
    caption: 'Fig: Right Circular Cone',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="210" y1="42" x2="128" y2="196" stroke="#0f172a" stroke-width="3"/>
        <line x1="210" y1="42" x2="292" y2="196" stroke="#0f172a" stroke-width="3"/>
        <ellipse cx="210" cy="196" rx="82" ry="22" fill="#e0f2fe" stroke="#0f172a" stroke-width="3"/>
        <line x1="210" y1="42" x2="210" y2="196" stroke="#dc2626" stroke-width="2" stroke-dasharray="5 4"/>
        <line x1="210" y1="196" x2="292" y2="196" stroke="#0E6A33" stroke-width="2.5"/>
        ${lbl(mode, 198, 124, 'Height (h)', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 272, 108, 'Slant height (l)', 'B', 250, 118)}
        ${lbl(mode, 250, 234, 'Radius (r)', 'C', 250, 196, 'middle')}
      `),
  },
  {
    id: 'math-square-pyramid',
    name: 'Square-Based Pyramid (3D)',
    subject: 'Mathematics',
    topics: ['3D Solids', 'Geometry & Angles'],
    bands: ['primary', 'secondary'],
    diagramType: 'geometry',
    keywords: ['pyramid', 'square base', 'vertex', 'apex', '3d', 'solid', 'volume'],
    supportsLabels: true,
    caption: 'Fig: Square-Based Pyramid',
    renderSvg: (mode) =>
      wrapSvg(`
        <polygon points="104,196 248,214 316,170 172,154" fill="#fef3c7" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="40" x2="104" y2="196" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="40" x2="248" y2="214" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="40" x2="316" y2="170" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="210" y1="40" x2="172" y2="154" stroke="#64748b" stroke-width="2" stroke-dasharray="4 3"/>
        <line x1="210" y1="40" x2="210" y2="184" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 3"/>
        ${lbl(mode, 210, 28, 'Apex / vertex', 'A', 210, 40, 'middle')}
        ${lbl(mode, 224, 134, 'Height (h)', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 176, 236, 'Base edge', 'C', undefined, undefined, 'middle')}
      `),
  },
  {
    id: 'math-bearing',
    name: 'Three-Figure Bearing Diagram',
    subject: 'Mathematics / Geography',
    topics: ['Bearings', 'Maps & Compass'],
    bands: ['secondary'],
    diagramType: 'geometry',
    keywords: ['bearing', 'north', 'clockwise', 'angle', 'navigation', 'angle'],
    supportsLabels: true,
    caption: 'Fig: Bearing of B from A (065°)',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="142" y1="196" x2="142" y2="48" stroke="#0f172a" stroke-width="2.5"/><polygon points="136,54 148,54 142,40" fill="#0f172a"/>
        <line x1="142" y1="196" x2="296" y2="112" stroke="#2563eb" stroke-width="3"/>
        <path d="M142,140 A56,56 0 0,1 190,170" fill="none" stroke="#dc2626" stroke-width="2.5"/>
        <circle cx="142" cy="196" r="5" fill="#0f172a"/><circle cx="296" cy="112" r="5" fill="#2563eb"/>
        <text x="142" y="30" text-anchor="middle" font-size="14" font-weight="800">N</text>
        ${lbl(mode, 132, 216, 'Point A', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 308, 108, 'Point B', 'B', undefined, undefined, 'start')}
        ${lbl(mode, 184, 134, '065°', 'C', undefined, undefined, 'start')}
      `),
  },
  {
    id: 'econ-supply-demand',
    name: 'Supply and Demand Curve',
    subject: 'Business, Economics & Accounting',
    topics: ['Supply & Demand Curve'],
    bands: ['secondary', 'tertiary'],
    diagramType: 'graph',
    keywords: ['supply', 'demand', 'equilibrium', 'price', 'quantity', 'economics', 'market'],
    supportsLabels: true,
    caption: 'Fig: Market Equilibrium (Supply & Demand)',
    renderSvg: (mode) =>
      wrapSvg(`
        <line x1="76" y1="216" x2="356" y2="216" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="76" y1="216" x2="76" y2="34" stroke="#0f172a" stroke-width="2.5"/>
        <line x1="108" y1="54" x2="322" y2="196" stroke="#dc2626" stroke-width="3.5"/>
        <line x1="108" y1="196" x2="322" y2="54" stroke="#0E6A33" stroke-width="3.5"/>
        <circle cx="215" cy="125" r="5" fill="#0f172a"/>
        <line x1="76" y1="125" x2="215" y2="125" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3"/>
        <line x1="215" y1="125" x2="215" y2="216" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3"/>
        ${lbl(mode, 66, 125, 'Price (P)', 'A', undefined, undefined, 'end')}
        ${lbl(mode, 215, 240, 'Quantity (Q)', 'B', undefined, undefined, 'middle')}
        ${lbl(mode, 330, 56, 'Supply (S)', 'C', undefined, undefined, 'start')}
        ${lbl(mode, 330, 198, 'Demand (D)', 'D', undefined, undefined, 'start')}
      `),
  },
];
