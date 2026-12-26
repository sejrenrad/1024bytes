// Illustrations SVG des cartes (style Mille Bornes vintage × rétro-informatique).
// Tout est vectoriel et généré ici : aucune image externe nécessaire.

import { CARD_TYPES, CATEGORY_LABEL } from './cards.js';

const K = '#1d1d24'; // encre
const RED = '#d7263d';
const GREEN = '#1f8a4c';
const BLUE = '#1f5fbf';
const YELLOW = '#f2b705';
const LIME = '#c8d93a';
const SKY = '#e4eef9';
const CREAM = '#fbf5e6';

export const CAT_COLORS = {
  distance: { main: BLUE, tint: '#e3edf9', label: '#fff' },
  hazard: { main: RED, tint: '#fbe6e3', label: '#fff' },
  remedy: { main: GREEN, tint: '#e2f3e6', label: '#fff' },
  safety: { main: '#0e6b3a', tint: 'transparent', label: '#fff' },
  hack: { main: '#6f42c1', tint: '#ece4fb', label: '#fff' },
};

const NUM_COLORS = { 16: BLUE, 32: RED, 64: K, 128: BLUE, 256: RED };

const s = (w = 3) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ------------------------------------------------------------------ petits éléments

function bricks(x0, x1, y0, rows = 3, h = 16, w = 34, fill = '#c65a3c') {
  let out = '';
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * h;
    const off = r % 2 ? -w / 2 : 0;
    for (let x = x0 + off; x < x1; x += w) {
      const xa = Math.max(x, x0);
      const xb = Math.min(x + w, x1);
      if (xb - xa > 4) out += `<rect x="${xa}" y="${y}" width="${xb - xa}" height="${h}" fill="${fill}" ${s(2)}/>`;
    }
  }
  return out;
}

const shield = (fill = '#fff') =>
  `<path d="M92 14 L142 30 V66 C142 100 120 120 92 132 C64 120 42 100 42 66 V30 Z" fill="${fill}" ${s(4)}/>`;

const puff = (x, y, r = 9, fill = '#d9d9d9') =>
  `<g fill="${fill}" ${s(2)}><circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x + r}" cy="${y - r * 0.6}" r="${r * 0.9}"/><circle cx="${x + r * 1.8}" cy="${y}" r="${r * 0.8}"/></g>`;

const bolt = (x, y, sc = 1, fill = YELLOW) =>
  `<path transform="translate(${x} ${y}) scale(${sc})" d="M6 -22 L-10 4 H0 L-6 24 L12 -4 H2 Z" fill="${fill}" ${s(2.5 / sc)}/>`;

// ------------------------------------------------------------------ illustrations (184 × 150)

const VIOLET = '#6f42c1';
const key = (x, y, w, label, fs = 20) => `<rect x="${x}" y="${y + 6}" width="${w}" height="40" rx="7" fill="#9d9aa6"/><rect x="${x}" y="${y}" width="${w}" height="40" rx="7" fill="#f4f1ea" ${s(3)}/>
  <text x="${x + w / 2}" y="${y + 27}" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="${fs}" fill="${K}">${label}</text>`;

const ART = {
  ctrlz: () => `
    <rect x="16" y="20" width="150" height="100" fill="#d7c6f5" transform="rotate(-7 91 70)"/>
    ${key(18, 78, 76, 'Ctrl', 18)}${key(106, 78, 56, 'Z', 24)}
    <path d="M132 58 C132 22 60 18 52 52" fill="none" stroke="${VIOLET}" stroke-width="9" stroke-linecap="round"/>
    <path d="M38 40 L52 58 L68 42" fill="none" stroke="${VIOLET}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,

  proxy: () => `
    <rect x="24" y="14" width="136" height="104" fill="#d7c6f5" transform="rotate(6 92 66)"/>
    <rect x="30" y="54" width="78" height="54" rx="4" fill="#fff" ${s(3.5)}/>
    <path d="M30 56 L69 86 L108 56" fill="none" ${s(3.5)}/>
    <path d="M118 40 C170 40 172 126 118 124 L60 124" fill="none" stroke="${VIOLET}" stroke-width="8" stroke-linecap="round"/>
    <path d="M74 112 L58 124 L74 136" fill="none" stroke="${VIOLET}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="118" y="30" font-family="JetBrains Mono,monospace" font-weight="800" font-size="13" fill="${K}">302</text>`,

  vpn: () => `
    <rect x="0" y="0" width="184" height="150" fill="#2a2140"/>
    <path d="M12 150 V80 C12 30 172 30 172 80 V150 Z" fill="#4b3a78" ${s(3)}/>
    <path d="M40 150 V88 C40 52 144 52 144 88 V150 Z" fill="#150f24"/>
    <path d="M70 150 V104 C70 86 114 86 114 104 V150 Z" fill="#0a0714"/>
    <rect x="68" y="76" width="48" height="40" rx="6" fill="${YELLOW}" ${s(3.5)}/>
    <path d="M78 76 V64 C78 48 106 48 106 64 V76" fill="none" ${s(5)}/>
    <circle cx="92" cy="93" r="6" fill="${K}"/><rect x="89" y="96" width="6" height="12" fill="${K}"/>`,

  update: () => `
    <rect x="18" y="16" width="150" height="104" fill="#d7c6f5" transform="rotate(-5 93 68)"/>
    <rect x="18" y="30" width="148" height="92" rx="6" fill="#1f5fd6" ${s(3.5)}/>
    <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M76 60 A18 18 0 1 1 74 82"/></g>
    <path d="M66 52 L78 60 L68 70" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="34" y="98" width="116" height="10" rx="3" fill="#0d3a8c"/><rect x="34" y="98" width="14" height="10" rx="3" fill="#8fe39b"/>
    <text x="92" y="116" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="8" fill="#fff">1 sur 347 — ne pas éteindre</text>`,

  phishing: () => `
    <rect x="0" y="96" width="184" height="54" fill="#6fa8dc"/>
    <path d="M0 100 Q23 92 46 100 T92 100 T138 100 T184 100" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>
    <path d="M150 0 V60" stroke="${K}" stroke-width="3"/>
    <path d="M150 60 V92 C150 112 122 112 122 92 L128 98" fill="none" ${s(5)}/>
    <rect x="30" y="30" width="80" height="54" rx="4" fill="#fff" ${s(3.5)} transform="rotate(-10 70 57)"/>
    <path d="M30 32 L70 62 L110 32" fill="none" ${s(3.5)} transform="rotate(-10 70 57)"/>
    <text x="96" y="30" font-family="JetBrains Mono,monospace" font-weight="800" font-size="30" fill="${RED}">@</text>
    <g fill="${K}"><circle cx="40" cy="124" r="4"/><circle cx="60" cy="130" r="3"/></g>`,

  ddos: () => `
    <rect x="0" y="0" width="184" height="150" fill="#fbe6e3" opacity=".5"/>
    ${[[14, 16], [150, 18], [8, 70], [160, 76], [20, 124], [146, 122], [84, 4]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect width="22" height="16" rx="3" fill="#c9ced6" ${s(2)}/><rect x="4" y="-4" width="5" height="5" fill="${K}"/><rect x="13" y="-4" width="5" height="5" fill="${K}"/></g>`).join('')}
    <g stroke="${RED}" stroke-width="3" stroke-linecap="round" opacity=".85"><path d="M36 30 L70 56 M150 34 L114 58 M32 78 L64 76 M158 84 L120 80 M40 124 L70 98 M146 124 L114 98 M95 22 L93 44"/></g>
    <rect x="66" y="46" width="52" height="64" rx="5" fill="#3a3d48" ${s(3.5)}/>
    <g fill="#ff5d73"><rect x="74" y="56" width="36" height="8" rx="2"/><rect x="74" y="70" width="36" height="8" rx="2"/><rect x="74" y="84" width="36" height="8" rx="2"/></g>
    <text x="92" y="136" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="12" fill="${RED}">503</text>`,

  deny: () => `
    <rect x="20" y="8" width="120" height="110" fill="#f4b6ae" transform="rotate(-10 80 63)"/>
    ${bricks(0, 184, 102, 3)}
    ${shield()}
    <path d="M72 50 L112 94 M112 50 L72 94" stroke="${RED}" stroke-width="13" stroke-linecap="round"/>
    <text x="150" y="30" font-family="JetBrains Mono,monospace" font-size="12" font-weight="700" fill="${RED}">DROP</text>`,

  allow: () => `
    <rect x="40" y="10" width="120" height="110" fill="#b9e3c4" transform="rotate(8 100 65)"/>
    ${bricks(0, 56, 102, 3)}${bricks(128, 184, 102, 3)}
    <rect x="56" y="102" width="72" height="48" fill="#fff8" />
    ${shield()}
    <path d="M66 74 L86 94 L120 50" fill="none" stroke="${GREEN}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="146" y="28" font-family="JetBrains Mono,monospace" font-size="10" font-weight="700" fill="${GREEN}">ACCEPT</text>`,

  throttle: () => `
    <rect x="64" y="6" width="96" height="120" fill="#7fb7e8"/>
    <rect x="86" y="96" width="10" height="54" fill="${K}"/>
    <circle cx="91" cy="62" r="50" fill="#fff" stroke="${RED}" stroke-width="13"/>
    <circle cx="91" cy="62" r="57" fill="none" ${s(2)}/>
    <text x="91" y="78" text-anchor="middle" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="48" fill="${K}">32</text>
    <text x="91" y="96" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="10" font-weight="700" fill="${K}">kbps</text>
    ${snail(128, 132, 0.9)}`,

  upgrade: () => `
    <rect x="18" y="20" width="110" height="110" fill="${LIME}" transform="rotate(-8 73 75)"/>
    <rect x="86" y="96" width="10" height="54" fill="${K}"/>
    <circle cx="91" cy="62" r="52" fill="#fff" ${s(3)}/>
    <text x="91" y="80" text-anchor="middle" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="48" fill="#bbb">32</text>
    <g stroke="#555" stroke-width="5"><line x1="50" y1="96" x2="126" y2="22"/><line x1="58" y1="104" x2="134" y2="30"/><line x1="66" y1="110" x2="140" y2="38"/></g>
    <path d="M152 120 V78 M140 90 L152 76 L164 90" fill="none" stroke="${GREEN}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="146" y="138" font-family="JetBrains Mono,monospace" font-size="10" font-weight="700" fill="${K}">1G</text>`,

  blackout: () => `
    <rect x="0" y="0" width="184" height="150" fill="#2a2d44"/>
    <circle cx="150" cy="28" r="14" fill="#f4efc8"/><circle cx="156" cy="24" r="12" fill="#2a2d44"/>
    <g fill="#f4efc8"><circle cx="30" cy="20" r="1.5"/><circle cx="60" cy="34" r="1.2"/><circle cx="110" cy="16" r="1.4"/></g>
    <rect x="14" y="50" width="62" height="78" rx="8" fill="#eee" ${s(3)}/>
    <rect x="30" y="72" width="8" height="18" rx="2" fill="${K}"/><rect x="52" y="72" width="8" height="18" rx="2" fill="${K}"/>
    <circle cx="45" cy="106" r="5" fill="${K}"/>
    <path d="M150 150 C150 120 170 110 150 88" fill="none" stroke="${K}" stroke-width="10"/>
    <path d="M150 150 C150 120 170 110 150 88" fill="none" stroke="#555" stroke-width="6"/>
    <rect x="112" y="66" width="44" height="36" rx="6" fill="#e6e6e6" ${s(3)} transform="rotate(-8 134 84)"/>
    <rect x="96" y="70" width="18" height="6" fill="#bbb" ${s(2)} transform="rotate(-8 134 84)"/>
    <rect x="96" y="88" width="18" height="6" fill="#bbb" ${s(2)} transform="rotate(-8 134 84)"/>
    ${bolt(88, 84, 0.9, '#666')}
    <path d="M76 70 L90 100" stroke="${RED}" stroke-width="6" stroke-linecap="round"/>`,

  generator: () => `
    <rect x="10" y="14" width="120" height="100" fill="#ffd9a0" transform="rotate(-6 70 64)"/>
    ${puff(120, 26, 8)}${puff(136, 12, 6, '#e9e9e9')}
    <rect x="112" y="34" width="10" height="26" fill="#777" ${s(2.5)}/>
    <rect x="24" y="56" width="136" height="64" rx="8" fill="${YELLOW}" ${s(3.5)}/>
    <rect x="34" y="66" width="56" height="44" rx="4" fill="#fff4cf" ${s(2.5)}/>
    ${bolt(62, 88, 0.85)}
    <circle cx="116" cy="80" r="12" fill="#fff" ${s(2.5)}/><path d="M116 80 L124 74" ${s(2.5)}/>
    <rect x="102" y="98" width="48" height="10" rx="3" fill="#333"/>
    <g fill="#333" ${s(2)}><circle cx="44" cy="128" r="9"/><circle cx="140" cy="128" r="9"/></g>
    <rect x="0" y="136" width="184" height="14" fill="#8a7a62"/>`,

  crash: () => `
    <rect x="30" y="8" width="130" height="100" fill="#b7cdf2" transform="rotate(7 95 58)"/>
    <rect x="22" y="14" width="140" height="98" rx="8" fill="#ddd" ${s(3.5)}/>
    <rect x="32" y="23" width="120" height="78" rx="3" fill="#1f5fd6"/>
    <text x="42" y="60" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="34" fill="#fff">:(</text>
    <g fill="#fff"><rect x="42" y="70" width="90" height="4"/><rect x="42" y="78" width="70" height="4"/><rect x="42" y="86" width="80" height="4" opacity=".7"/></g>
    <rect x="118" y="36" width="22" height="22" fill="#fff"/>
    <g fill="#1f5fd6"><rect x="121" y="39" width="5" height="5"/><rect x="131" y="39" width="5" height="5"/><rect x="126" y="46" width="5" height="5"/><rect x="121" y="51" width="5" height="5"/><rect x="133" y="51" width="4" height="4"/></g>
    <path d="M78 112 L106 112 L114 134 L70 134 Z" fill="#bbb" ${s(3)}/>
    <rect x="52" y="134" width="80" height="8" rx="3" fill="#999" ${s(3)}/>`,

  backup: () => `
    <rect x="24" y="16" width="120" height="110" fill="#b9e3c4" transform="rotate(-9 84 70)"/>
    <path d="M52 20 H122 L138 36 V122 H52 Z" fill="#2b3a67" ${s(3.5)}/>
    <rect x="70" y="20" width="44" height="30" fill="#c9ced6" ${s(2.5)}/><rect x="98" y="25" width="9" height="20" fill="#2b3a67"/>
    <rect x="62" y="72" width="66" height="44" rx="2" fill="#fff" ${s(2.5)}/>
    <text x="95" y="92" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="11" font-weight="700" fill="${K}">BACKUP</text>
    <text x="95" y="107" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="8" fill="#666">1.44 MB</text>
    <circle cx="150" cy="118" r="22" fill="#fff" ${s(3)}/>
    <path d="M140 106 A14 14 0 1 1 136 122" fill="none" stroke="${GREEN}" stroke-width="6" stroke-linecap="round"/>
    <path d="M132 100 L140 106 L132 113" fill="none" stroke="${GREEN}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-20 140 106)"/>`,

  digger: () => `
    <rect x="0" y="0" width="184" height="150" fill="#fbe6e3"/>
    <rect x="96" y="6" width="84" height="84" fill="${YELLOW}" opacity=".35" transform="rotate(12 138 48)"/>
    <rect x="0" y="120" width="184" height="30" fill="#9c7a54"/>
    <path d="M0 134 H128" stroke="${K}" stroke-width="8"/><path d="M0 134 H128" stroke="#ff8a00" stroke-width="4"/>
    <path d="M146 134 H184" stroke="${K}" stroke-width="8"/><path d="M146 134 H184" stroke="#ff8a00" stroke-width="4"/>
    <g stroke="#ffe36a" stroke-width="2.5" stroke-linecap="round"><path d="M132 130 L126 122 M134 138 L126 144 M140 128 L142 118 M143 140 L150 146"/></g>
    <rect x="12" y="98" width="86" height="20" rx="10" fill="#444" ${s(3)}/>
    <g fill="#888" ${s(2)}><circle cx="24" cy="108" r="5"/><circle cx="42" cy="108" r="5"/><circle cx="60" cy="108" r="5"/><circle cx="78" cy="108" r="5"/></g>
    <rect x="18" y="72" width="70" height="26" rx="3" fill="${YELLOW}" ${s(3)}/>
    <rect x="52" y="44" width="34" height="30" rx="3" fill="${YELLOW}" ${s(3)}/>
    <rect x="58" y="50" width="22" height="16" fill="#bfe4ff" ${s(2)}/>
    <path d="M84 70 L118 30 L150 92" fill="none" stroke="${K}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M84 70 L118 30 L150 92" fill="none" stroke="${YELLOW}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M138 90 H162 L156 116 L150 110 L146 118 L142 110 L136 116 Z" fill="#666" ${s(3)}/>`,

  splice: () => `
    <rect x="30" y="20" width="126" height="92" fill="#fff3b0" transform="rotate(-6 92 66)"/>
    <rect x="0" y="72" width="78" height="30" fill="${GREEN}" ${s(3)}/>
    <rect x="106" y="72" width="78" height="30" fill="${GREEN}" ${s(3)}/>
    <rect x="62" y="64" width="60" height="46" rx="6" fill="#e9e9e9" ${s(3)}/>
    <g stroke-width="3.5"><line x1="66" y1="74" x2="118" y2="74" stroke="#e63946"/><line x1="66" y1="81" x2="118" y2="81" stroke="#f4a261"/><line x1="66" y1="88" x2="118" y2="88" stroke="#e9c46a"/><line x1="66" y1="95" x2="118" y2="95" stroke="#2a9d8f"/><line x1="66" y1="102" x2="118" y2="102" stroke="#457b9d"/></g>
    <text x="92" y="130" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="10" font-weight="700" fill="${K}">01101 → 01101</text>
    <g transform="translate(92 36) rotate(-35)">
      <rect x="-40" y="-6" width="64" height="12" rx="5" fill="#9aa3ad" ${s(3)}/>
      <path d="M22 -14 A14 14 0 1 1 22 14 L30 6 V-6 Z" fill="#9aa3ad" ${s(3)}/>
    </g>`,

  root: () => `
    <rect x="72" y="0" width="40" height="40" fill="#1f8a4c" opacity=".001"/>
    <path d="M92 0 V22" stroke="#2d6cdf" stroke-width="8"/>
    <rect x="80" y="14" width="24" height="16" rx="3" fill="${YELLOW}" ${s(3)}/>
    <rect x="46" y="28" width="92" height="116" rx="10" fill="#fff" ${s(4)}/>
    <rect x="80" y="36" width="24" height="6" rx="3" fill="#ddd" ${s(2)}/>
    <rect x="70" y="54" width="44" height="44" rx="4" fill="${GREEN}" ${s(3)}/>
    <rect x="80" y="64" width="24" height="24" fill="#0c4a28"/>
    <g ${s(3)}><path d="M78 54 V46 M92 54 V46 M106 54 V46 M78 98 V106 M92 98 V106 M106 98 V106 M70 66 H62 M70 86 H62 M114 66 H122 M114 86 H122"/></g>
    <text x="92" y="132" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="700" font-size="22" fill="${K}"># root</text>`,

  ups: () => `
    <rect x="38" y="22" width="108" height="112" rx="10" fill="#2d2f36" ${s(4)}/>
    <rect x="52" y="36" width="80" height="34" rx="3" fill="#8fe39b" ${s(2.5)}/>
    <text x="92" y="60" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="700" font-size="18" fill="#0d3b18">100%</text>
    <rect x="58" y="84" width="40" height="22" rx="3" fill="none" stroke="#8fe39b" stroke-width="3"/>
    <rect x="98" y="90" width="5" height="10" fill="#8fe39b"/>
    <rect x="62" y="88" width="32" height="14" fill="#8fe39b"/>
    <circle cx="122" cy="95" r="9" fill="#444" stroke="#8fe39b" stroke-width="3"/>
    <path d="M122 89 V95" stroke="#8fe39b" stroke-width="3" stroke-linecap="round"/>
    <g fill="#555"><rect x="54" y="116" width="76" height="4" rx="2"/><rect x="54" y="124" width="76" height="4" rx="2"/></g>
    <path d="M146 110 C170 110 176 130 176 150" fill="none" stroke="${K}" stroke-width="6"/>
    ${bolt(24, 44, 0.8)}`,

  standby: () => `
    <path d="M10 18 H56 L66 4 L76 32 L86 12 L96 18 H174" fill="none" stroke="${GREEN}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
    ${server(22, 36, false)}${server(102, 36, true)}
    <path d="M78 88 H98 M90 80 L98 88 L90 96" fill="none" stroke="${K}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,

  mesh: () => `
    <path d="M36 76 C60 10 124 10 148 76" fill="none" stroke="${K}" stroke-width="14"/>
    <path d="M36 76 C60 10 124 10 148 76" fill="none" stroke="#2d6cdf" stroke-width="8"/>
    <path d="M36 76 C60 142 124 142 148 76" fill="none" stroke="${K}" stroke-width="14"/>
    <path d="M36 76 C60 142 124 142 148 76" fill="none" stroke="#ff8a00" stroke-width="8"/>
    <rect x="80" y="18" width="24" height="24" fill="${CREAM}" transform="rotate(45 92 30)"/>
    <path d="M84 22 L100 38 M100 22 L84 38" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="36" cy="76" r="20" fill="#fff" ${s(4)}/><circle cx="148" cy="76" r="20" fill="#fff" ${s(4)}/>
    <text x="36" y="82" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="700" font-size="14" fill="${K}">A</text>
    <text x="148" y="82" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="700" font-size="14" fill="${K}">B</text>
    <circle cx="92" cy="122" r="5" fill="#8fe39b" ${s(2)}/>`,
};

function server(x, y, active) {
  let slots = '';
  for (let i = 0; i < 4; i++) {
    const yy = y + 12 + i * 20;
    slots += `<rect x="${x + 7}" y="${yy}" width="46" height="14" rx="2" fill="#444" ${s(2)}/>`;
    slots += `<circle cx="${x + 45}" cy="${yy + 7}" r="3" fill="${active ? '#8fe39b' : i === 0 ? RED : '#666'}"/>`;
    slots += `<rect x="${x + 12}" y="${yy + 5}" width="22" height="4" fill="#777"/>`;
  }
  return `<rect x="${x}" y="${y}" width="60" height="100" rx="5" fill="${active ? '#3a3d48' : '#5a5d68'}" ${s(3.5)}/>${slots}
    ${active ? '' : `<path d="M${x + 14} ${y + 104} L${x + 46} ${y + 104}" stroke="${RED}" stroke-width="4"/>`}`;
}

// ------------------------------------------------------------------ bêtes des bornes (clin d'œil au Mille Bornes)

function snail(x, y, sc = 1) {
  return `<g transform="translate(${x} ${y}) scale(${sc})">
    <path d="M-22 0 H18 Q26 0 24 -8 L20 -14" fill="none" stroke="${K}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="-4" cy="-12" r="12" fill="#e9a23b" ${s(2.5)}/>
    <path d="M-4 -12 m-5 0 a5 5 0 1 1 5 5" fill="none" ${s(2)}/>
    <path d="M20 -14 L18 -22 M22 -14 L26 -21" ${s(2)}/></g>`;
}

const BEASTS = {
  16: (x, y) => snail(x, y, 0.9),
  32: (x, y) => `<g transform="translate(${x} ${y})"><path d="M-18 -4 Q-16 8 0 8 Q16 8 18 -6 Q8 -2 -2 -6 Z" fill="#2e8b57" ${s(2.5)}/><circle cx="-14" cy="-14" r="7" fill="#2e8b57" ${s(2.5)}/><path d="M-21 -14 L-30 -11 L-21 -9 Z" fill="${YELLOW}" ${s(2)}/><circle cx="-14" cy="-15" r="1.5" fill="${K}"/></g>`,
  64: (x, y) => `<g transform="translate(${x} ${y})"><ellipse cx="-9" cy="-12" rx="10" ry="12" fill="#f2b705" ${s(2.5)} transform="rotate(-20 -9 -12)"/><ellipse cx="9" cy="-12" rx="10" ry="12" fill="#f2b705" ${s(2.5)} transform="rotate(20 9 -12)"/><ellipse cx="-7" cy="4" rx="7" ry="8" fill="#e76f51" ${s(2.5)}/><ellipse cx="7" cy="4" rx="7" ry="8" fill="#e76f51" ${s(2.5)}/><line x1="0" y1="-18" x2="0" y2="10" ${s(3)}/></g>`,
  128: (x, y) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="18" ry="10" fill="#a0764a" ${s(2.5)}/><circle cx="16" cy="-8" r="7" fill="#a0764a" ${s(2.5)}/><ellipse cx="14" cy="-22" rx="3" ry="10" fill="#a0764a" ${s(2)} transform="rotate(-15 14 -22)"/><ellipse cx="20" cy="-22" rx="3" ry="10" fill="#a0764a" ${s(2)} transform="rotate(10 20 -22)"/><circle cx="-18" cy="-2" r="4" fill="#fff" ${s(2)}/></g>`,
  256: (x, y) => `<g transform="translate(${x} ${y})"><path d="M-24 -10 Q-6 -6 0 0 Q10 -14 26 -16 Q12 -4 6 6 Q2 12 -4 10 L-16 18 L-10 6 Q-18 0 -24 -10 Z" fill="#1d3557" ${s(2)}/><path d="M-2 4 Q2 8 6 5" fill="none" stroke="#fff" stroke-width="2"/></g>`,
};

// Icônes de connexion dans la borne (centre 0,0, ~46×40)
const CONN = {
  16: `<path d="M-20 -4 Q-20 -14 -10 -14 H10 Q20 -14 20 -4 L14 2 L8 -4 H-8 L-14 2 Z" fill="${K}"/><rect x="-14" y="2" width="28" height="14" rx="3" fill="${K}"/><g fill="#fff"><circle cx="-7" cy="7" r="2"/><circle cx="0" cy="7" r="2"/><circle cx="7" cy="7" r="2"/><circle cx="-7" cy="12" r="2"/><circle cx="0" cy="12" r="2"/><circle cx="7" cy="12" r="2"/></g>`,
  32: `<rect x="-20" y="-6" width="40" height="18" rx="4" fill="${K}"/><g fill="#8fe39b"><circle cx="-12" cy="3" r="2.2"/><circle cx="-5" cy="3" r="2.2"/><circle cx="2" cy="3" r="2.2"/></g><path d="M-14 -8 L-10 -16 L-6 -8 L-2 -16 L2 -8 L6 -16 L10 -8 L14 -16" fill="none" stroke="${K}" stroke-width="2.5"/>`,
  64: `<rect x="-4" y="-20" width="8" height="12" fill="${K}"/><path d="M-12 -8 H12 L14 0 L12 8 H-12 L-14 0 Z" fill="#9aa3ad" stroke="${K}" stroke-width="2.5"/><rect x="-6" y="8" width="12" height="12" fill="${K}"/><circle cx="0" cy="0" r="3" fill="${K}"/>`,
  128: `<g fill="none" stroke="${K}" stroke-width="4.5" stroke-linecap="round"><path d="M-20 -4 A28 28 0 0 1 20 -4"/><path d="M-13 3 A18 18 0 0 1 13 3"/><path d="M-6 10 A9 9 0 0 1 6 10"/></g><circle cx="0" cy="15" r="3.5" fill="${K}"/>`,
  256: `<path d="M-2 18 C-2 4 -4 -4 -14 -14 M0 18 C0 0 0 -6 0 -18 M2 18 C2 4 4 -4 14 -14 M-1 18 C-1 4 -10 -2 -20 -4 M1 18 C1 4 10 -2 20 -4" fill="none" stroke="${K}" stroke-width="2.5"/><g fill="#ffe36a" stroke="${K}" stroke-width="1.5"><circle cx="-14" cy="-14" r="3.5"/><circle cx="0" cy="-18" r="3.5"/><circle cx="14" cy="-14" r="3.5"/><circle cx="-20" cy="-4" r="3.5"/><circle cx="20" cy="-4" r="3.5"/></g>`,
};

function distanceArt(value) {
  return `
    <path d="M0 110 L184 40 L184 88 L0 150 Z" fill="${LIME}"/>
    <path d="M0 150 L184 88 L184 94 L0 156 Z" fill="${GREEN}" opacity=".5"/>
    <path d="M58 44 Q58 12 92 12 Q126 12 126 44 Z" fill="${RED}" ${s(3)}/>
    <rect x="58" y="44" width="68" height="70" fill="#fff" ${s(3)}/>
    <rect x="52" y="114" width="80" height="10" fill="#ddd" ${s(3)}/>
    <g transform="translate(92 78)">${CONN[value]}</g>
    ${BEASTS[value](value === 256 ? 150 : 152, value === 256 ? 34 : 108)}`;
}

// ------------------------------------------------------------------ cartes

function fitFont(text, max, width, ratio = 0.5) {
  return Math.min(max, width / (text.length * ratio));
}

const cache = new Map();

/** SVG complet d'une face de carte. */
export function cardSVG(type) {
  if (cache.has(type)) return cache.get(type);
  const d = CARD_TYPES[type];
  const col = CAT_COLORS[d.cat];
  let body = '';
  const oswald = `font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700"`;
  const mono = `font-family="JetBrains Mono,monospace"`;

  if (d.cat === 'distance') {
    body = `
      <rect x="8" y="8" width="184" height="26" rx="7" fill="${col.main}"/>
      <text x="16" y="26" ${oswald} font-size="13" letter-spacing="2" fill="#fff">${CATEGORY_LABEL.distance.toUpperCase()}</text>
      <text x="184" y="26" text-anchor="end" ${mono} font-size="12" font-weight="700" fill="#fff">${d.hex}</text>
      <rect x="8" y="40" width="184" height="132" rx="6" fill="${SKY}"/>
      <svg x="8" y="40" width="184" height="132" viewBox="0 0 184 132">${distanceArt(d.value)}</svg>
      <rect x="8" y="40" width="184" height="132" rx="6" fill="none" stroke="${col.main}" stroke-width="3"/>
      <text x="100" y="236" text-anchor="middle" ${oswald} font-size="62" fill="${NUM_COLORS[d.value]}">${d.value}</text>
      <text x="100" y="262" text-anchor="middle" ${mono} font-size="12" font-weight="700" fill="${K}">BYTES · ${d.name.toUpperCase()}</text>`;
  } else if (d.cat === 'safety') {
    body = `
      <path d="M24 278 L104 278 L178 2 L98 2 Z" fill="#2e9a4a"/>
      <rect x="8" y="8" width="184" height="26" rx="7" fill="${col.main}"/>
      <text x="16" y="26" ${oswald} font-size="13" letter-spacing="2" fill="#fff">BOTTE</text>
      <text x="184" y="27" text-anchor="end" font-size="15" fill="${YELLOW}">★</text>
      <g transform="translate(8 42)">${ART[type]()}</g>
      <rect x="14" y="196" width="172" height="36" rx="6" fill="${CREAM}" opacity=".92"/>
      <text x="100" y="224" text-anchor="middle" ${oswald} font-size="${fitFont(d.name, 28, 168)}" fill="${K}">${d.name}</text>
      <text x="100" y="252" text-anchor="middle" ${mono} font-size="12" font-weight="700" fill="${K}" stroke="${CREAM}" stroke-width="4" paint-order="stroke">${d.sub}</text>`;
  } else {
    body = `
      <rect x="8" y="8" width="184" height="26" rx="7" fill="${col.main}"/>
      <text x="16" y="26" ${oswald} font-size="13" letter-spacing="2" fill="#fff">${CATEGORY_LABEL[d.cat].toUpperCase()}</text>
      <text x="184" y="26" text-anchor="end" ${mono} font-size="13" font-weight="700" fill="#fff">${d.cat === 'hazard' ? '!' : d.cat === 'hack' ? '&lt;/&gt;' : '✓'}</text>
      <rect x="8" y="40" width="184" height="150" rx="6" fill="${col.tint}"/>
      <svg x="8" y="40" width="184" height="150" viewBox="0 0 184 150">${ART[type]()}</svg>
      <rect x="8" y="40" width="184" height="150" rx="6" fill="none" stroke="${col.main}" stroke-width="3"/>
      <text x="100" y="226" text-anchor="middle" ${oswald} font-size="${fitFont(d.name, 30, 176)}" fill="${col.main}">${d.name}</text>
      <text x="100" y="252" text-anchor="middle" ${mono} font-size="12" font-weight="700" fill="${K}">${d.sub}</text>`;
  }

  const svg = `<svg class="card-svg" viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${d.name}">
    <rect x="1" y="1" width="198" height="278" rx="14" fill="${CREAM}" stroke="#cfc3a6" stroke-width="2"/>
    ${body}
    <text x="100" y="274" text-anchor="middle" ${mono} font-size="7" letter-spacing="1.5" fill="#9b917a">1024·BYTES</text>
  </svg>`;
  cache.set(type, svg);
  return svg;
}

/** Dos de carte : la grille de 0/1 façon dos du Mille Bornes. */
export function cardBackSVG() {
  if (cache.has('__back')) return cache.get('__back');
  const rows = ['0011', '0111', '0100', '0110', '1010', '0101'];
  let cells = '';
  rows.forEach((r, y) => [...r].forEach((b, x) => {
    const filled = (x + y) % 3 === 0;
    const color = (x * 7 + y * 3) % 5 < 2 ? RED : '#1b4f9c';
    const cx = 22 + x * 40;
    const cy = 20 + y * 41;
    cells += filled
      ? `<rect x="${cx}" y="${cy}" width="36" height="37" rx="7" fill="${color}"/><text x="${cx + 18}" y="${cy + 30}" text-anchor="middle" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="30" fill="${CREAM}">${b}</text>`
      : `<rect x="${cx + 1.5}" y="${cy + 1.5}" width="33" height="34" rx="6" fill="none" stroke="${color}" stroke-width="3"/><text x="${cx + 18}" y="${cy + 30}" text-anchor="middle" font-family="Oswald,'Arial Narrow',sans-serif" font-weight="700" font-size="30" fill="${color}">${b}</text>`;
  }));
  const svg = `<svg class="card-svg" viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="1" y="1" width="198" height="278" rx="14" fill="${CREAM}" stroke="#cfc3a6" stroke-width="2"/>
    <rect x="10" y="10" width="180" height="260" rx="10" fill="none" stroke="#1b4f9c" stroke-width="3"/>
    ${cells}</svg>`;
  cache.set('__back', svg);
  return svg;
}

// ------------------------------------------------------------------ avatars

export const AVATARS = ['user0', 'user1', 'user2', 'user3', 'user4', 'user5', 'user6', 'user7'];
const AV_GLYPHS = ['λ', '>_', '{ }', '</>', '$', '#!', '0x', '&&'];
const AV_COLORS = ['#39d98a', '#ffb020', '#4da3ff', '#ff5d73', '#b28dff', '#2ee6d6', '#ff8a3d', '#e8e8e8'];
const BOT_COLORS = ['#ff5d73', '#4da3ff', '#ffb020', '#39d98a', '#b28dff', '#2ee6d6'];

export function avatarSVG(key = 'user0') {
  if (key && key.startsWith('bot')) {
    const n = Number(key.slice(3)) || 0;
    const c = BOT_COLORS[n % BOT_COLORS.length];
    const eyes = [
      '<circle cx="24" cy="32" r="5" fill="#0d1117"/><circle cx="40" cy="32" r="5" fill="#0d1117"/>',
      '<rect x="18" y="28" width="12" height="7" rx="2" fill="#0d1117"/><rect x="34" y="28" width="12" height="7" rx="2" fill="#0d1117"/>',
      '<circle cx="32" cy="32" r="9" fill="#d7263d" stroke="#0d1117" stroke-width="3"/><circle cx="32" cy="32" r="3" fill="#ffe36a"/>',
      '<path d="M18 32 L30 30 M34 30 L46 32" stroke="#0d1117" stroke-width="4" stroke-linecap="round"/>',
      '<circle cx="24" cy="31" r="6" fill="#fff" stroke="#0d1117" stroke-width="2.5"/><circle cx="40" cy="31" r="6" fill="#fff" stroke="#0d1117" stroke-width="2.5"/><circle cx="25" cy="32" r="2.5" fill="#0d1117"/><circle cx="41" cy="32" r="2.5" fill="#0d1117"/>',
      '<rect x="16" y="28" width="32" height="7" rx="3" fill="#0d1117"/><rect x="20" y="30" width="8" height="3" fill="#39d98a"/>',
    ][n % 6];
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="${c}"/>
      <path d="M32 6 V13" stroke="#0d1117" stroke-width="3"/><circle cx="32" cy="6" r="3.5" fill="#0d1117"/>
      <rect x="11" y="15" width="42" height="36" rx="9" fill="#f4f1ea" stroke="#0d1117" stroke-width="3"/>${eyes}
      <rect x="24" y="42" width="16" height="3" rx="1.5" fill="#0d1117"/></svg>`;
  }
  const n = Math.max(0, AVATARS.indexOf(key));
  const glyph = AV_GLYPHS[n];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#141a2a"/>
    <rect x="3" y="3" width="58" height="58" rx="12" fill="none" stroke="${AV_COLORS[n]}" stroke-width="3"/>
    <text x="32" y="${glyph.length > 2 ? 40 : 42}" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="${glyph.length > 2 ? 18 : 24}" fill="${AV_COLORS[n]}">${glyph.replace('<', '&lt;').replace('>', '&gt;')}</text></svg>`;
}

// ------------------------------------------------------------------ icônes UI

const I = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;

export const ICONS = {
  sound: I('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute: I('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>'),
  help: I('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'),
  exit: I('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  trash: I('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  copy: I('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  link: I('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
  chat: I('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
  bot: I('<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  x: I('<path d="M18 6 6 18M6 6l12 12"/>'),
  play: I('<path d="m6 4 14 8-14 8z"/>'),
  crown: I('<path d="m2 18 3-11 5 5 2-7 2 7 5-5 3 11z"/>'),
  log: I('<path d="M4 17l6-6-6-6M12 19h8"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  wifi: I('<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 20h.01"/>'),
  back: I('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  sort: I('<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>'),
  book: I('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M8 7h8M8 11h6"/>'),
};
