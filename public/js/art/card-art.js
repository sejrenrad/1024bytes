// Les cartes à jouer sont des cartes d'extension : un circuit à la couleur de la famille, un objet monté
// dessus, un nom sérigraphié et un connecteur doré. Tout est vectoriel, sans image ni identifiant :
// une carte peut apparaître autant de fois que nécessaire dans la page. Cadre 200 × 280.

import { CARD_TYPES } from '../cards.js';
import { C, MASKS } from './palette.js';
import { rect, circ, line, shape, text, textWidth, keycap, win } from './draw.js';
import { emblem } from './emblems.js';

const G = (art, x, y, r = 0, s = 1) => `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ''}${s !== 1 ? ` scale(${s})` : ''}">${art}</g>`;

// ------------------------------------------------------------------ le circuit

// Contour : corps arrondi, puis connecteur à deux segments séparés par le détrompeur.
const OUTLINE = 'M12 0H188A12 12 0 0 1 200 12V246A8 8 0 0 1 192 254H187V275A5 5 0 0 1 182 280H73A5 5 0 0 1 68 275V262H60V275A5 5 0 0 1 55 280H18A5 5 0 0 1 13 275V254H8A8 8 0 0 1 0 246V12A12 12 0 0 1 12 0Z';
const RIM = 'M12 1.500H188A10.5 10.5 0 0 1 198.5 12V246A6.5 6.5 0 0 1 192 252.500H8A6.5 6.5 0 0 1 1.5 246V12A10.5 10.5 0 0 1 12 1.500Z';
const FINGERS = [...Array(4)].map((_, k) => 18.6 + k * 9.6).concat([...Array(12)].map((_, k) => 73.4 + k * 9.2));
const connector = (m) => FINGERS.map((x) => rect(x, 258, 6.4, 19, m.pad, 1.6)).join('') + FINGERS.map((x) => rect(x, 258, 6.4, 4.6, m.padLight, 1.6)).join('');

const via = (x, y, m) => circ(x, y, 4, m.trace) + circ(x, y, 1.7, m.deep);
const hole = (x, y, m) => circ(x, y, 9, m.pad) + circ(x, y, 5, m.deep);

/** Pistes de décor : elles relient l'objet au connecteur sans gêner la lecture. */
const wiring = (m) => line('M22 254V214L12 204V96M34 254V222M178 254V210L190 198V60M166 254V218M154 254V226M100 0V26L116 42M88 0V22M112 0V18L132 38H150', m.trace, 3) + via(12, 92, m) + via(190, 56, m) + via(34, 219, m) + via(166, 215, m) + via(154, 223, m) + via(150, 38, m) + via(88, 26, m);

/** Bus d'un Transfert : une piste par tranche de 16 bytes, de 1 (Dial-up) à 16 (Fibre). */
function bus(value) {
  const n = value / 16;
  const pitch = n > 8 ? 7.4 : n > 4 ? 11 : 16;
  const y0 = 122 - ((n - 1) * pitch) / 2;
  const w = n > 8 ? 3.2 : 4.6;
  return line([...Array(n)].map((_, k) => `M2 ${y0 + k * pitch}H198`).join(''), n > 8 ? '#4a80e8' : '#6fa2ff', w, 'style="stroke-linecap:butt"');
}

// ------------------------------------------------------------------ les objets

const leds = (x, y, n, colors, step = 11, r = 3) => [...Array(n)].map((_, k) => circ(x + k * step, y, r, colors[k % colors.length])).join('');

/** Mur de briques entre x0 et x1. `gap` ouvre le mur en son milieu, bords irréguliers compris. */
function bricks(x0, x1, y0, rows, [a, b, c], gap = null) {
  const W = 30;
  const H = 15;
  let out = '';
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? -W / 2 : 0;
    for (let x = x0 + off; x < x1; x += W) {
      const l = Math.max(x0, x);
      const e = Math.min(x1, x + W);
      if (e - l < 6) continue;
      if (gap && e > gap[0] + 2 && l < gap[1] - 2) continue;
      out += rect(l + 1.2, y0 + r * H + 1.2, e - l - 2.4, H - 2.4, [a, b, a, c, b][(r * 2 + Math.round((x - x0) / W) * 3 + 20) % 5], 2);
    }
  }
  return out;
}
const SHIELD = 'M0 -46C12 -38 25 -34 38 -33V-2C38 22 21 39 0 48C-21 39 -38 22 -38 -2V-33C-25 -34 -12 -38 0 -46Z';
const shield = (fill, edge, mark) => shape(SHIELD, edge, 'transform="scale(1.13)"') + shape(SHIELD, fill) + mark;

const server = (w, h, { body = C.graphite, face = '#323c46', slots = 6, lit = [C.led, C.led, C.ledAmber] } = {}) =>
  rect(0, 0, w, h, body, 5) + rect(4, 4, w - 8, h - 8, face, 3) + [...Array(slots)].map((_, k) => rect(10 + k * ((w - 58) / slots), 9, (w - 58) / slots - 3, h - 18, '#4c5863', 1.5)).join('') + leds(w - 38, h / 2, 3, lit, 11, 3.2);

/** Paire torsadée : à chaque demi-tour, l'autre brin passe devant. */
function twisted(y, amp, x0, turns, half, [ca, cb], w, edge) {
  const strand = (k, s) => {
    const x = x0 + k * half;
    const d = `M${x} ${y - amp * s}C${x + half * 0.45} ${y - amp * s} ${x + half * 0.55} ${y + amp * s} ${x + half} ${y + amp * s}`;
    return line(d, edge, w + 5, 'style="stroke-linecap:butt"') + line(d, s > 0 ? ca : cb, w);
  };
  let out = '';
  for (let k = 0; k < turns; k++) out += strand(k, -1) + strand(k, 1);
  // Second passage : un demi-tour sur deux, le brin clair repasse au-dessus.
  for (let k = 1; k < turns; k += 2) out += strand(k, -1);
  return out;
}

/** Des bits en file dans un câble. */
const bits = (x, y, cols, rows, fill, step) => [...Array(cols)].map((_, c) => [...Array(rows)].map((_, r) => ((c * 5 + r * 3) % 7 === 4 ? '' : rect(x + c * step, y + r * 13, 8, 8, fill, 1.5))).join('')).join('');

const clip = shape('M-26 28L-17 -20H17L26 28Z', C.graphite) + shape('M-17 -20H17L19 -9H-19Z', C.slate) + rect(-28, 26, 56, 7, '#0e1216', 3);

const SCENES = {
  // Modem 56k, son combiné et le fil en tire-bouchon
  d16: () => G(line('M-40 6C-58 6 -60 -4 -52 -12C-44 -20 -62 -26 -54 -34C-46 -42 -62 -48 -50 -56', '#f1e7d2', 5), 90, 128)
    + G(shape('M-54 6C-62 -8 -52 -22 -34 -24C-12 -27 12 -27 34 -24C52 -22 62 -8 54 6C51 11 45 12 39 11L28 8C24 7 22 4 22 0V-5C8 -8 -8 -8 -22 -5V0C-22 4 -24 7 -28 8L-39 11C-45 12 -51 11 -54 6Z', C.beige) + shape('M-54 6C-51 11 -45 12 -39 11L-28 8C-24 7 -22 4 -22 0V-5C-22 1 -26 2 -31 3L-41 5C-46 6 -52 5 -54 6ZM54 6C51 11 45 12 39 11L28 8C24 7 22 4 22 0V-5C22 1 26 2 31 3L41 5C46 6 52 5 54 6Z', C.beigeDeep), 108, 84, -7)
    + rect(34, 112, 136, 60, C.beige, 7) + shape('M34 150H170V165A7 7 0 0 1 163 172H41A7 7 0 0 1 34 165Z', C.beigeDeep) + rect(44, 122, 116, 21, C.graphite, 4) + leds(56, 132.5, 9, [C.ledRed, C.ledRed, '#5b3230', C.ledRed, '#5b3230'], 11.6, 3.4) + text(102, 166, 13, '56 000 bps', { weight: 800, fill: '#5c4f33' }),
  // La paire torsadée du téléphone, sertie dans sa fiche
  d32: () => twisted(122, 15, -14, 5, 27, ['#ff9a3c', '#fdf6e6'], 14, '#123a8f')
    + rect(110, 90, 24, 64, '#5a6672', 5) + rect(130, 84, 54, 76, '#dfe9f3', 6) + rect(130, 84, 54, 12, '#f6fafd', 6) + rect(146, 100, 38, 44, '#b9c9d8', 3) + [0, 1, 2, 3].map((k) => rect(150, 104 + k * 9.8, 34, 5.6, C.gold, 1.5)).join('') + rect(136, 72, 30, 14, '#c8d6e3', 3),
  // Câble coaxial dénudé : gaine, tresse, isolant, âme de cuivre
  d64: () => rect(-4, 88, 78, 68, C.graphite) + rect(-4, 88, 78, 14, '#46525d') + rect(70, 94, 36, 56, '#aebbc7', 3) + line([0, 1, 2, 3].map((k) => `M${74 + k * 8} 147L${80 + k * 8} 97M${80 + k * 8} 147L${74 + k * 8} 97`).join(''), '#74848f', 2.2)
    + rect(103, 102, 38, 40, '#f6f8f6', 3) + rect(103, 132, 38, 10, '#d5dde2', 3) + rect(139, 114, 46, 16, '#e08a3a', 4) + rect(139, 114, 46, 5.4, '#ffc07a', 3),
  // Routeur Wi-Fi, trois antennes et ses ondes
  d128: () => line('M62 82A54 54 0 0 1 138 82M76 97A34 34 0 0 1 124 97', '#fff', 8) + circ(100, 110, 7, '#fff')
    + [[48, -11], [152, 11]].map(([x, r]) => G(rect(-5, -74, 10, 78, C.graphite, 5) + rect(-5, -74, 4, 78, '#46525d', 4), x, 142, r)).join('')
    + rect(26, 136, 148, 36, '#f4f6f4', 9) + shape('M26 158H174V163A9 9 0 0 1 165 172H35A9 9 0 0 1 26 163Z', '#cdd6db') + leds(46, 148, 5, [C.led], 13, 3.8) + rect(124, 144, 36, 8, '#dbe2e6', 4),
  // Faisceau de fibres : chaque brin sort de la gaine et porte sa lumière
  d256: () => {
    const tips = [[178, 66, 1], [186, 82, 0], [170, 90, 2], [189, 104, 1], [174, 113, 0], [191, 126, 2], [172, 137, 1], [186, 148, 0], [168, 160, 2], [180, 172, 1], [160, 58, 0]];
    const cols = ['#8af3ff', '#ffffff', '#ffe08a'];
    return tips.map(([x, y, c]) => line(`M66 122C104 122 118 ${y} ${x} ${y}`, cols[c], 3.6, 'opacity=".92"')).join('') + tips.map(([x, y, c]) => circ(x, y, 8, cols[c], 'opacity=".32"') + circ(x, y, 4.4, '#fff')).join('')
      + rect(-4, 100, 62, 44, C.graphite) + rect(-4, 100, 62, 10, '#46525d') + rect(54, 94, 22, 56, C.orange, 5) + rect(54, 94, 22, 12, '#ffa35c', 5);
  },

  // Le pare-feu : un mur, et un bouclier qui dit non
  deny: () => bricks(16, 184, 72, 7, ['#ffc4a8', '#f7a083', '#ffdcc9']) + G(shield(C.graphite, '#8a141e', line('M-16 -15L16 17M16 -15L-16 17', '#fff', 10)), 100, 122, 0, 1.02),
  allow: () => bricks(4, 196, 72, 7, ['#8edbb6', '#68c79b', '#b6ebd0'], [50, 150]) + G(shield('#fff', '#07502f', line('M-18 1L-5 15L19 -13', '#0c754d', 11)), 100, 122, 0, 1.02),
  // Le câble pincé, puis libéré
  throttle: () => shape('M-4 90H54C76 90 74 108 92 108H108C126 108 124 112 146 112H204V126H146C124 126 126 130 108 130H92C74 130 76 148 54 148H-4Z', '#fff1d2') + shape('M-4 134H60C76 132 78 122 92 122H108C126 122 124 121 146 121H204V126H146C124 126 126 130 108 130H92C74 130 76 148 54 148H-4Z', '#e2c995')
    + bits(6, 98, 4, 3, '#bf2430', 13.5) + rect(166, 115, 7, 7, '#bf2430', 1.6)
    + G(line('M-9 -20V-46A9 9 0 0 1 9 -46V-20', C.steel, 4.6) + clip, 104, 90, 0, 0.94) + G(line('M-9 -20V-34A9 9 0 0 1 9 -34V-20', C.steel, 4.6) + clip, 104, 148, 180, 0.94),
  upgrade: () => shape('M-4 100H204V160H-4Z', '#fff1d2') + shape('M-4 146H204V160H-4Z', '#e2c995') + bits(8, 109, 14, 3, '#0c754d', 13.5)
    + G(line('M-9 -20C-14 -34 -30 -42 -36 -34C-40 -28 -28 -18 -17 -16M9 -20C14 -34 30 -42 36 -34C40 -28 28 -18 17 -16', C.steel, 4.6) + clip, 130, 62, 24, 0.82) + line('M90 80L80 72M88 62L75 58M96 44L88 33', '#d0f0e1', 4.4),
  // La prise arrachée
  blackout: () => rect(112, 78, 80, 88, '#f7f4ee', 12) + shape('M112 150H192V154A12 12 0 0 1 180 166H124A12 12 0 0 1 112 154Z', '#d9d2c6') + circ(152, 120, 30, '#ddd6ca') + circ(152, 120, 25, '#8d877c') + circ(142, 122, 4.6, '#26221c') + circ(162, 122, 4.6, '#26221c') + rect(149.4, 100, 5.2, 9, C.gold, 2)
    + line('M-6 152C8 152 6 120 26 120', C.graphite, 11) + shape('M20 106C20 98 26 94 34 94H62V146H34C26 146 20 142 20 134Z', C.graphite) + rect(58, 88, 12, 64, '#3a4550', 4) + rect(69, 102, 24, 8, C.steel, 2.5) + rect(69, 130, 24, 8, C.steel, 2.5) + shape('M20 106C20 98 26 94 34 94H58V103H34C28 103 23 104 20 110Z', '#4a5661')
    + line('M99 88L104 76M99 152L104 164M104 120H97', '#ffd6d6', 4.4),
  generator: () => line('M22 172V80A8 8 0 0 1 30 72H170A8 8 0 0 1 178 80V172', '#0a3a26', 9) + rect(36, 80, 128, 34, C.orange, 9) + rect(36, 80, 128, 11, '#ffa35c', 6) + rect(88, 74, 26, 9, C.graphite, 3)
    + rect(36, 112, 60, 52, '#3a4550', 5) + line('M46 122H86M46 131H86M46 140H86M46 149H86', '#20262c', 4) + rect(98, 112, 66, 52, '#f4f6f4', 5) + G(emblem('generator').replace(/<path[^>]*stroke="#aeb8c1"[^>]*\/>/, ''), 117, 131, 0, 0.72) + circ(147, 126, 9.4, '#c4ced4') + circ(147, 126, 6.4, '#7d8a94') + circ(144.8, 126, 1.5, '#20262c') + circ(149.2, 126, 1.5, '#20262c') + leds(110, 154, 4, [C.led, C.led, C.ledAmber], 10, 3)
    + rect(14, 164, 172, 11, '#0a3a26', 5) + rect(134, 52, 13, 22, '#5a6672', 3) + circ(154, 44, 7, '#d0f0e1', 'opacity=".8"') + circ(166, 33, 9.5, '#d0f0e1', 'opacity=".55"'),
  // L'écran bleu
  crash: () => shape('M72 160H128L136 180H64Z', C.beigeDeep) + rect(28, 58, 144, 106, C.beige, 10) + shape('M28 146H172V154A10 10 0 0 1 162 164H38A10 10 0 0 1 28 154Z', C.beigeDeep) + rect(39, 68, 122, 74, '#1257d6', 5) + G(circ(-22, -11, 4.6, '#fff') + circ(-22, 9, 4.6, '#fff') + line('M0 -20C-10 -10 -10 10 0 20', '#fff', 6), 84, 102) + line('M100 92H148M100 104H140M100 116H146', '#9cc0ff', 5) + leds(152, 154, 1, [C.ledRed], 0, 3.8) + rect(40, 151, 26, 6, '#a89a78', 3),
  backup: () => line('M50 80A62 62 0 0 1 160 106', '#d0f0e1', 9) + shape('M146 104L163 124L178 100Z', '#d0f0e1') + line('M150 164A62 62 0 0 1 40 140', '#d0f0e1', 9) + shape('M54 142L37 122L22 146Z', '#d0f0e1')
    + shape('M58 78H134L146 90V166A6 6 0 0 1 140 172H60A6 6 0 0 1 54 166V82Z', C.graphite) + rect(74, 78, 50, 32, C.steel, 2) + rect(106, 83, 11, 22, C.graphite, 1.5) + rect(66, 122, 68, 50, '#fbfaf4', 3) + line('M75 135H125M75 146H125M75 157H106', '#9db4a8', 4) + rect(66, 122, 68, 7, C.orange, 2),
  // La pelleteuse n'a que faire du plan des réseaux
  digger: () => {
    const strands = (dir) => ['#8af3ff', '#ffe08a', '#fff', '#8af3ff'].map((c, k) => line(`M0 ${-9 + k * 6}C${dir * 12} ${-9 + k * 6} ${dir * 16} ${-20 + k * 13} ${dir * 25} ${-23 + k * 15}`, c, 3.6) + circ(dir * 25, -23 + k * 15, 3.4, '#fff')).join('');
    return rect(108, -8, 34, 34, '#b87405', 3) + rect(92, 12, 12, 30, '#c97f0c', 3) + rect(146, 12, 12, 30, '#c97f0c', 3) + circ(98, 18, 3.4, '#5c3a02') + circ(152, 18, 3.4, '#5c3a02')
      + shape('M78 28H172A9 9 0 0 1 181 36L188 94H62L69 36A9 9 0 0 1 78 28Z', '#f0a51f') + shape('M78 28H172A9 9 0 0 1 181 36L182 44H68L69 36A9 9 0 0 1 78 28Z', '#ffc95e') + shape('M92 44H100L96 94H84ZM150 44H158L166 94H154Z', '#c97f0c') + rect(58, 88, 134, 12, C.graphite, 3)
      + [0, 1, 2, 3, 4].map((k) => shape(`M${63 + k * 26} 100H${81 + k * 26}L${76 + k * 26} 124H${68 + k * 26}Z`, C.steel)).join('')
      + G(strands(1), 80, 158) + G(strands(-1), 170, 158) + rect(-4, 142, 82, 32, C.graphite) + rect(-4, 142, 82, 8, '#46525d') + rect(172, 142, 32, 32, C.graphite) + rect(172, 142, 32, 8, '#46525d') + rect(72, 138, 10, 40, '#3a4550', 3) + rect(168, 138, 10, 40, '#3a4550', 3) + line('M125 134V146M125 170V182', '#ffe08a', 4.4);
  },
  splice: () => line('M100 70V88M62 80L72 95M138 80L128 95M42 104L56 110M158 104L144 110', '#d0f0e1', 6) + rect(-4, 124, 64, 32, C.graphite) + rect(-4, 124, 64, 8, '#46525d') + rect(140, 124, 64, 32, C.graphite) + rect(140, 124, 64, 8, '#46525d') + line('M56 132H144M56 140H144M56 148H144', '#8af3ff', 4) + rect(50, 114, 100, 52, '#fff', 14, 'opacity=".34"') + rect(50, 114, 100, 52, 'none', 14, 'stroke="#fff" stroke-width="5"') + rect(46, 118, 15, 44, C.orange, 5) + rect(139, 118, 15, 44, C.orange, 5) + circ(100, 140, 19, '#fff') + line('M91 140L98 147L110 133', '#0c754d', 6.4),

  root: () => G(circ(-44, 0, 43, C.graphite) + circ(-44, 0, 32, '#fff8e2') + line('M-52 -18L-57 18M-32 -18L-37 18M-66 -6.500H-24M-65 6.500H-25', C.graphite, 6.6) + rect(-4, -8.5, 86, 17, C.graphite, 5) + rect(46, 4, 13, 24, C.graphite, 3) + rect(67, 4, 13, 18, C.graphite, 3) + rect(0, -8.5, 78, 5.5, '#4a5661', 2.5), 94, 126, -24),
  ups: () => line('M130 162C168 166 176 140 166 122C160 110 166 100 178 96', '#7a5402', 7) + rect(44, 58, 92, 118, C.graphite, 10) + rect(44, 58, 92, 14, '#46525d', 9) + rect(56, 78, 68, 46, '#0d3a2a', 5) + rect(63, 88, 47, 26, 'none', 4, `stroke="${C.led}" stroke-width="4"`) + rect(112, 95, 6, 12, C.led, 2) + [0, 1, 2].map((k) => rect(69 + k * 12.5, 94, 9.5, 14, C.led, 1.5)).join('')
    + circ(66, 146, 10, '#3a4550') + line('M66 141V147', '#fff', 3.2) + leds(90, 146, 4, [C.led, C.led, C.led, C.ledAmber], 11, 3.6) + rect(56, 163, 68, 5, '#11161a', 2.5) + G(shape('M-11 -8H11V10C11 16 6 19 0 19C-6 19 -11 16 -11 10Z', C.graphite) + rect(-7, -18, 4, 11, '#6d7a86', 1) + rect(3, -18, 4, 11, '#6d7a86', 1), 180, 88, 40),
  standby: () => G(server(142, 44, { body: '#8a5f05', face: '#a87508', lit: [C.ledRed, '#7a5402', '#7a5402'] }).replaceAll('#4c5863', '#c58c12'), 14, 74) + G(server(142, 44), 14, 128) + line('M162 96C184 98 188 134 170 148', C.graphite, 8) + shape('M160 150L178 136L182 160Z', C.graphite),
  mesh: () => line('M30 124L78 80M122 80L170 124', '#a87508', 8, 'stroke-dasharray="1 15"') + line('M30 124L76 168H124L170 124', C.graphite, 10) + line('M86 66L114 94M114 66L86 94', '#b3202a', 9)
    + [[30, 124, 21], [170, 124, 21]].map(([x, y, r]) => circ(x, y, r, C.graphite) + circ(x, y, r - 7, '#fff8e2')).join('') + [[76, 168, 14], [124, 168, 14]].map(([x, y, r]) => circ(x, y, r, C.graphite) + circ(x, y, r - 6.5, C.led)).join('') + circ(30, 124, 6, C.graphite) + circ(170, 124, 6, C.graphite),

  ctrlz: () => line('M150 76C132 42 72 40 52 74', '#e5daf9', 9) + shape('M38 62L48 88L70 72Z', '#e5daf9') + G(keycap(0, 0, 94, 82, 'Ctrl', { size: 32 }), 14, 96, -4) + G(keycap(0, 0, 78, 82, 'Z', { top: C.orange, side: C.orangeDeep, size: 46 }), 111, 90, 4),
  proxy: () => rect(128, 60, 56, 118, C.graphite, 8) + rect(128, 60, 56, 12, '#46525d', 7) + [0, 1, 2].map((k) => rect(136, 80 + k * 21, 40, 14, '#3a4550', 3) + leds(143, 87 + k * 21, 2, [C.led, C.ledAmber], 9, 2.6)).join('') + circ(156, 160, 7, C.led)
    + shape('M10 78H92V66L122 92L92 118V106H10Z', '#ff9b9b') + text(16, 99, 19, 'DENY', { anchor: 'start', weight: 900, fill: '#5c0f18' }) + shape('M116 138H44V126L12 152L44 178V166H116Z', C.goldLight) + text(77, 159, 19, '302', { weight: 900, fill: '#4d3b05', mono: true }),
  vpn: () => ['8f#Kx2q$7Lz9', 'Q@4vd!R1m&0T', 'z7%Hy3s?W5e*', '1n$Gc8+Pj6u='].map((t, k) => text(-2, 98 + k * 25, 26, t, { anchor: 'start', mono: true, weight: 700, fill: '#8f6ed0' })).join('')
    + line('M74 104V84A26 26 0 0 1 126 84V104', '#56309b', 25) + line('M74 104V84A26 26 0 0 1 126 84V104', C.steel, 13) + rect(48, 94, 104, 86, '#56309b', 15) + rect(54, 100, 92, 74, C.gold, 11) + shape('M54 159H146V163A11 11 0 0 1 135 174H65A11 11 0 0 1 54 163Z', C.goldDeep) + rect(54, 100, 92, 12, C.goldLight, 9) + circ(100, 131, 11, '#3a1d72') + shape('M95 135H105L109 156H91Z', '#3a1d72'),
  update: () => win(18, 66, 164, 108, { r: 9 }) + text(100, 118, 27, '1 %', { weight: 900 }) + rect(32, 128, 136, 17, '#d9d3e6', 8.5) + rect(32, 128, 18, 17, C.orange, 8.5) + text(100, 164, 14.5, 'Étape 1 sur 347', { weight: 700, fill: '#4a4458' }),
  phishing: () => line('M128 14V136A33 33 0 0 1 62 136V124', C.steel, 10) + shape('M62 98L82 130L50 128Z', C.steel) + G(rect(-58, -34, 116, 72, '#fff', 6) + shape('M-58 -28L0 18L58 -28V-28A6 6 0 0 0 52 -34H-52A6 6 0 0 0 -58 -28Z', '#e2dcef') + line('M-54 -31L0 13L54 -31', '#8d7bb5', 4.5) + circ(0, 12, 16, C.ledRed) + text(0, 19.5, 22, '!', { fill: '#fff', weight: 900 }), 92, 108, -7) + line('M128 14V74', C.steel, 10),
  ddos: () => [...Array(10)].map((_, k) => `<g transform="translate(100 121) rotate(${k * 36 + 18})">${line('M0 -80V-60', k % 2 ? '#ff8f8f' : C.goldLight, 9, 'style="stroke-linecap:butt"')}${shape('M-13 -62H13L0 -43Z', k % 2 ? '#ff8f8f' : C.goldLight)}</g>`).join('') + rect(66, 88, 68, 70, C.graphite, 8) + rect(66, 88, 68, 10, '#46525d', 7) + rect(74, 104, 52, 28, '#3b1013', 4) + text(100, 125, 20, '503', { fill: C.ledRed, weight: 900, mono: true }) + leds(82, 146, 4, [C.ledRed], 12, 3.8),
  captcha: () => rect(10, 82, 180, 78, '#fbfaf6', 8) + rect(24, 100, 42, 42, '#fff', 6, 'stroke="#8d7bb5" stroke-width="4"') + line('M34 121L43 131L64 100', '#0c8a55', 9) + text(77, 117, 17.5, 'Je ne suis', { anchor: 'start', weight: 700 }) + text(77, 138, 17.5, 'pas un robot', { anchor: 'start', weight: 700 }) + shape('M150 134L150 176L160 167L167 182L175 178L168 164L181 163Z', C.graphite, 'stroke="#fff" stroke-width="3.5" stroke-linejoin="round"'),
  fork: () => line('M108 190V136M66 84V100C66 130 150 130 150 100V84M108 122V84', '#fff', 12) + [[66, 80, C.led], [108, 80, C.goldLight], [150, 80, '#8af3ff']].map(([x, y, c]) => circ(x, y, 16, '#fff') + circ(x, y, 9.5, c)).join('') + circ(108, 154, 15, '#fff') + circ(108, 154, 8.5, C.orange),
  loss: () => {
    const px = [[132, 82, 14], [150, 68, 11], [138, 104, 11], [158, 94, 14], [176, 78, 9], [152, 120, 13], [174, 112, 11], [134, 130, 13], [156, 142, 10], [176, 136, 8], [140, 154, 11], [164, 160, 8]];
    return shape('M20 74H128V88H118V102H130V116H118V130H128V146H116V170H20Z', '#fff') + shape('M20 74H128V88H118V94H20Z', '#8d7bb5') + text(30, 89, 13, 'paquet', { anchor: 'start', fill: '#fff', weight: 800 }) + ['01101', '10010', '00111'].map((b, k) => text(30, 116 + k * 21, 19, b, { anchor: 'start', mono: true, weight: 700, fill: '#56309b' })).join('') + px.map(([x, y, s], k) => rect(x, y, s, s, ['#fff', C.goldLight, '#cdb9f2'][k % 3], 1.5)).join('');
  },
};

// ------------------------------------------------------------------ le nom sérigraphié

// Noms coupés en deux lignes quand une seule serait trop petite.
const SPLIT = {
  blackout: ['Panne', 'de courant'], digger: ['Coup de', 'pelleteuse'], generator: ['Groupe', 'électrogène'],
  splice: ['Réparation', 'fibre'], loss: ['Perte', 'de paquets'],
};
// Version courte pour les cartes serrées : deux lignes plus grosses, sans sous-titre.
const SHORT = { ...SPLIT, crash: ['System', 'Crash'], standby: ['Hot', 'Standby'], root: ['Accès', 'root'], update: ['Mise', 'à jour'], backup: ['Restau-', 'ration'], mesh: ['Redon-', 'dance'] };
const fit = (max, width, lines) => Math.min(max, width / Math.max(...lines.map(textWidth)));

function silkscreen(type, d, m) {
  const put = (y, size, str, weight, fill = m.ink) => text(15, y, size, str, { anchor: 'start', weight, fill });
  const lines = SPLIT[type] || [d.name];
  const size = fit(lines.length > 1 ? 23 : 28, 170, lines);
  const sub = put(lines.length > 1 ? 246 : 244, fit(16.5, 170, [d.sub]), d.sub, 600, m.soft);
  const name = lines.length > 1 ? put(206, size, lines[0], 900) + put(228, size, lines[1], 900) : put(224, size, lines[0], 900);
  const short = SHORT[type] || [d.name];
  const big = fit(short.length > 1 ? 32 : 40, 172, short);
  const small = short.length > 1 ? put(215, big, short[0], 900) + put(215 + big * 0.95, big, short[1], 900) : put(238, big, short[0], 900);
  return `<g class="label">${name}${sub}</g><g class="label-s" display="none">${small}</g>`;
}

const cache = new Map();

/** Face d'une carte. */
export function cardSVG(type) {
  if (cache.has(type)) return cache.get(type);
  const d = CARD_TYPES[type];
  if (!d) return '';
  const m = MASKS[d.cat];
  const index = d.cat === 'distance' ? text(13, 48, 46, d.value, { anchor: 'start', weight: 1000, fill: m.ink }) + text(20 + String(d.value).length * 27.8, 48, 16.5, 'bytes', { anchor: 'start', weight: 700, fill: m.soft }) : G(emblem(type, { plain: true }), 33, 33, 0, 1.06);
  const svg = `<svg class="card-svg" viewBox="0 0 200 280" aria-hidden="true"><path d="${OUTLINE}" fill="${m.base}"/>${wiring(m)}${hole(182, 18, m)}${d.cat === 'distance' ? bus(d.value) : ''}<svg x="3" y="3" width="194" height="248" viewBox="3 3 194 248">${SCENES[type]()}</svg>${connector(m)}${index}${silkscreen(type, d, m)}<path class="rim" d="${RIM}" fill="none" stroke="${m.rim}" stroke-width="3"/></svg>`;
  cache.set(type, svg);
  return svg;
}

let back = null;
/** Dos des cartes : un circuit noir et, au centre, la puce du jeu. */
export function cardBackSVG() {
  if (back) return back;
  const m = MASKS.back;
  const pins = [...Array(9)].map((_, k) => 85 + k * 12);
  const top = [...Array(7)].map((_, k) => 64 + k * 12);
  // Vu de dos, le contour est en miroir : son détrompeur tombe derrière celui de la face.
  const flip = 'transform="translate(200 0) scale(-1 1)"';
  back = `<svg class="card-svg" viewBox="0 0 200 280" aria-hidden="true"><path d="${OUTLINE}" fill="${m.base}" ${flip}/>${line(pins.map((y, k) => `M46 ${y}H${30 - (k % 3) * 8}L${16 - (k % 3) * 4} ${y + (k < 4 ? -12 : 12)}V${k < 4 ? 40 + k * 8 : 236 - (8 - k) * 8}M154 ${y}H${170 + (k % 3) * 8}L${184 + (k % 3) * 4} ${y + (k < 4 ? -12 : 12)}V${k < 4 ? 40 + k * 8 : 236 - (8 - k) * 8}`).join('') + top.map((x) => `M${x} 78V${46 + Math.abs(x - 100) * 0.4}L${x + (x < 100 ? -14 : 14)} ${28 + Math.abs(x - 100) * 0.4}V3M${x} 188V254`).join(''), m.trace, 3)}
    <g class="core">${pins.map((y) => rect(36, y - 3, 128, 6, C.steel, 1)).join('')}${top.map((x) => rect(x - 3, 69, 6, 128, C.steel, 1)).join('')}${rect(46, 79, 108, 108, '#0a0d10', 8)}${rect(50, 83, 100, 100, '#1f262d', 6)}${circ(62, 95, 4.5, '#0a0d10')}${text(100, 141, 37, '1024', { fill: '#fff', weight: 1000 })}${text(100, 163, 18, 'bytes', { fill: C.steel, weight: 600 })}</g>
    ${hole(182, 18, m)}${hole(18, 18, m)}${hole(182, 236, m)}${hole(18, 236, m)}<g ${flip}>${connector(m)}</g><path class="rim" d="${RIM}" fill="none" stroke="${m.rim}" stroke-width="3"/></svg>`;
  return back;
}
