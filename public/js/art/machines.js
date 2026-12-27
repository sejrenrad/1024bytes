// Les machines des joueurs : huit ordinateurs, dessinés dans un carré de 64 sur leur fond de couleur.

import { C } from './palette.js';
import { rect, circ, line, shape } from './draw.js';

const keys = (x, y, cols, rows, pitch, fill, size = pitch - 1.2, slant = 0) =>
  [...Array(rows)].map((_, r) => [...Array(cols)].map((_, k) => rect(x + k * pitch - r * slant, y + r * pitch, size, size, fill, 0.7)).join('')).join('');

const ART = [
  // Le 486 : l'écran cathodique posé sur son boîtier de bureau
  () => rect(8, 43, 48, 14, C.beige, 2) + shape('M8 53H56V55A2 2 0 0 1 54 57H10A2 2 0 0 1 8 55Z', C.beigeDeep) + rect(32, 46.4, 19, 2.4, '#7d7050', 0.8) + rect(32, 50.4, 19, 1.6, '#bcae8c', 0.8) + circ(13, 48, 1.7, C.led) + circ(18, 48, 1.7, C.ledAmber) + rect(23, 46.4, 5, 3.4, C.orange, 0.8)
    + rect(25, 38, 14, 5, C.beigeDeep) + rect(12, 7, 40, 32, C.beige, 3.5) + shape('M12 34H52V35.500A3.5 3.5 0 0 1 48.5 39H15.500A3.5 3.5 0 0 1 12 35.500Z', C.beigeDeep) + rect(16, 10.5, 32, 21, '#10251b', 2.5) + line('M20 16H33M20 20.500H28M20 25H24', C.led, 2) + rect(26.5, 23.8, 3.6, 2.6, C.led),
  // Minitel : clavier rabattu, écran en mosaïque
  () => shape('M12 9H52A5 5 0 0 1 57 14V45H7V14A5 5 0 0 1 12 9Z', '#d8c29c') + rect(12, 13.5, 32, 25, '#15181b', 3) + [[16, 18, 9, '#45c4ea'], [16, 22, 14, '#fff'], [16, 26, 6, '#ffb52e'], [24, 26, 12, '#fff'], [16, 30, 17, '#45c4ea'], [33, 18, 7, '#ff5546']].map(([x, y, w, c]) => rect(x, y, w, 2.6, c)).join('') + rect(47.5, 14, 5.5, 11, '#a88b5e', 1.5) + circ(50.2, 31, 2.5, '#a88b5e')
    + shape('M7 45H57L61.5 57A1.5 1.5 0 0 1 60 59H4A1.5 1.5 0 0 1 2.5 57Z', '#8d7046') + keys(11, 47.6, 8, 2, 5, '#efe0c0', 3.8, 0.9) + rect(51, 47.6, 6, 8.4, C.orange, 1),
  // Tout-en-un 84 : une façade, une fente, un sourire
  () => shape('M17 5H47A4 4 0 0 1 51 9V51H13V9A4 4 0 0 1 17 5Z', '#efe6d2') + rect(17, 9.5, 30, 25, '#c9bc9c', 3.5) + rect(19.5, 12, 25, 20, '#e9f1f6', 2) + line('M27.5 18V20.500M36.5 18V20.500M27.5 25.500C30 28.3 34 28.3 36.5 25.5', C.ink, 2) + rect(31, 40.5, 15, 2.2, '#4a4130', 1) + rect(18, 40, 5, 3.4, C.orange, 0.8) + shape('M15 51H49V56A3 3 0 0 1 46 59H18A3 3 0 0 1 15 56Z', '#cdbf9f'),
  // 8 bits : tout l'ordinateur est dans le clavier, et les jeux sur cassette
  () => rect(14, 7, 36, 23, '#f4efe2', 2.5) + rect(18, 10.5, 28, 6, C.orange, 1) + rect(21, 18, 22, 8.5, '#3a4550', 4) + circ(26.5, 22.2, 2.5, '#fff') + circ(37.5, 22.2, 2.5, '#fff') + shape('M6 33H58L62.5 55A2.5 2.5 0 0 1 60 58H4A2.5 2.5 0 0 1 1.5 55Z', C.graphite) + keys(9.5, 37, 10, 3, 4.6, '#e4e9ee', 3.5, 0.8) + rect(18, 51.6, 26, 3, '#e4e9ee', 1)
    + ['#ff5546', '#ffb52e', '#3ddc84', '#45c4ea'].map((c, k) => shape(`M${50 + k * 2.6} 58L${54.5 + k * 2.6} 47H${56.5 + k * 2.2}L${52.4 + k * 2.6} 58Z`, c)).join(''),
  // Portable : du code plein l'écran
  () => rect(9, 10, 46, 33, C.graphite, 3.5) + rect(12.5, 13.5, 39, 26, '#0f2233', 1.5) + [[16, 18, 8, '#c58bff'], [26, 18, 13, '#fff'], [19, 22.5, 11, '#45c4ea'], [32, 22.5, 9, '#ffb52e'], [19, 27, 6, '#3ddc84'], [27, 27, 16, '#fff'], [16, 31.5, 5, '#c58bff']].map(([x, y, w, c]) => rect(x, y, w, 2.4, c, 1.2)).join('') + shape('M4 44H60L63 51A2.5 2.5 0 0 1 60.5 54H3.500A2.5 2.5 0 0 1 1 51Z', C.steel) + shape('M1.2 50H62.800L63 51A2.5 2.5 0 0 1 60.5 54H3.500A2.5 2.5 0 0 1 1 51Z', '#99a6b2') + rect(25, 44, 14, 2.8, '#99a6b2', 1),
  // Tour RGB : une paroi de verre, et tout ce qui peut s'allumer à l'intérieur
  () => rect(13, 57, 8, 4, '#0a0d10', 1) + rect(43, 57, 8, 4, '#0a0d10', 1) + rect(8, 4, 48, 55, '#161b20', 4) + ['#ff5fd2', '#c58bff', '#7d8bff', '#45c4ea', '#8af3ff'].map((c, k) => rect(12, 9 + k * 9.2, 3, 9.2, c)).join('')
    + rect(20, 8, 32, 47, '#33404c', 2) + rect(20, 43, 32, 12, '#161b20', 1) + rect(24, 47.5, 15, 3, '#33404c', 1) + circ(33, 21, 8.6, '#161b20') + line('M33 13.500A7.5 7.5 0 0 1 33 28.5', '#ff5fd2', 2.8) + line('M33 28.500A7.5 7.5 0 0 1 33 13.5', '#45c4ea', 2.8)
    + [0, 90, 180, 270].map((r) => `<path d="M33 21C31.5 18.5 32.5 16.500 35.5 16.500C35.8 18.5 34.8 20 33 21Z" fill="#dbe4ec" transform="rotate(${r} 33 21)"/>`).join('') + ['#ff5fd2', '#c58bff', '#8af3ff'].map((c, k) => rect(43.4 + k * 2.6, 12.5, 1.7, 16, '#161b20') + rect(43.4 + k * 2.6, 12.5, 1.7, 5, c)).join('') + rect(20, 33, 28, 8, '#161b20', 1.5) + rect(23, 35.4, 22, 2.6, '#c58bff', 1.2),
  // Framboise : un ordinateur entier sur une carte de crédit
  () => rect(4, 13, 56, 38, '#17885d', 4) + [[8.5, 17.5], [8.5, 46.5], [43, 17.5], [43, 46.5]].map(([x, y]) => circ(x, y, 2.2, C.gold) + circ(x, y, 1.1, '#0b5a3b')).join('') + rect(13, 15.5, 26, 5, C.graphite, 0.8) + [...Array(8)].map((_, k) => rect(14.3 + k * 3.1, 16.5, 1.7, 1.2, C.goldLight) + rect(14.3 + k * 3.1, 18.5, 1.7, 1.2, C.goldLight)).join('') + rect(19, 25.5, 14, 14, C.graphite, 1.5) + rect(47, 17, 15, 8, C.silver, 1) + rect(47, 27.5, 15, 8, C.silver, 1) + rect(47, 38, 15, 10, C.steel, 1) + rect(54, 19, 8, 4, C.graphite) + rect(54, 29.5, 8, 4, C.graphite) + rect(54, 40.5, 8, 5, C.graphite) + rect(13, 46, 7, 6.5, C.silver, 1) + rect(23, 46, 9, 6.5, C.silver, 1)
    + [[23.5, 31], [28.5, 31], [26, 34.8], [21.8, 34.8], [30.2, 34.8]].map(([x, y]) => circ(x, y - 0.5, 2, '#ff5c86')).join('') + line('M26 28.500L24 27M26 28.500L28 27', C.led, 1.5),
  // Console de poche : écran vert et deux boutons
  () => shape('M18 3H46A4 4 0 0 1 50 7V49A12 12 0 0 1 38 61H18A4 4 0 0 1 14 57V7A4 4 0 0 1 18 3Z', '#dde1da') + shape('M20 8H44A2 2 0 0 1 46 10V27A6 6 0 0 1 40 33H20A2 2 0 0 1 18 31V10A2 2 0 0 1 20 8Z', '#59636c') + rect(22.5, 11, 19, 17.5, '#a9c23f') + [[26, 15], [28, 13], [30, 13], [32, 13], [34, 15], [28, 17], [30, 17], [32, 17], [26, 19], [34, 19], [24.5, 22], [35.5, 22]].map(([x, y]) => rect(x, y, 2, 2, '#33451a')).join('') + rect(18.5, 42, 12, 4.2, C.graphite, 1) + rect(22.4, 38.1, 4.2, 12, C.graphite, 1) + circ(44, 40.5, 3.3, '#c2315f') + circ(37, 44.5, 3.3, '#c2315f') + line('M36 55.500L38.5 51.500M39.5 55.500L42 51.500M43 54.500L45 51.3', '#a6ada4', 1.5),
];

const CAST = [
  ['Le 486', 'Bouton turbo enfoncé.', '#bcd6ea'], ['Minitel', 'Tapez 3615 BYTES.', '#cfe0d2'],
  ['Tout-en-un 84', 'Dit bonjour au démarrage.', '#f6c3a6'], ['8 bits', 'Chargement de la cassette…', '#bfe3df'],
  ['Portable', '94 onglets, 3 % de batterie.', '#d8cff0'], ['Tour RGB', 'Plus elle brille, plus elle va vite.', '#f3dc9b'],
  ['Framboise', 'Fait tourner toute la maison.', '#f6cfd9'], ['Console de poche', 'Quatre piles, zéro réseau.', '#a9d7e4'],
];

/** user0 à user7 : l'identifiant de l'avatar donne la machine. */
export const MACHINES = CAST.map(([name, tag, bg]) => ({ name, tag, bg }));
const indexOf = (id) => Number(/^user(\d)$/.exec(id || '')?.[1] || 0) % MACHINES.length;
export const machineOf = (id) => MACHINES[indexOf(id)];

/** Dessin de la machine, avec ou sans son fond. */
export const machineSVG = (id, { bg = true } = {}) => `<svg viewBox="0 0 64 64" aria-hidden="true">${bg ? rect(0, 0, 64, 64, machineOf(id).bg) : ''}${ART[indexOf(id)]()}</svg>`;
