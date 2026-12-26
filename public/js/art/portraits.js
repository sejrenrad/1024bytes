// Portraits des 12 robots (bot0 à bot11, dans l'ordre de PERSONAS) et machines des joueurs.

import { C } from './palette.js';
import { machineSVG } from './machines.js';

const o = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const b = (x, y, w, h, fill, r = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const l = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const s = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;

const BOTS = [
  // HAL 9000 : une lentille rouge dans son cadre d'aluminium
  ['#5b6675', `${b(15, 5, 34, 54, '#c9d2de', 3)}${b(18, 8, 28, 48, '#10151d', 2)}${b(20, 10, 24, 6, '#2f6bb0', 1)}${o(32, 34, 13, '#4a0f13')}${o(32, 34, 10.4, '#a3161d')}${o(32, 34, 6.4, '#e8352b')}${o(32, 34, 2.8, '#ffd76a')}${o(28, 29, 2, '#fff', 'opacity=".7"')}`],
  // Clippy : un trombone qui vous regarde
  ['#ffe9a8', `${l('M22 40V19a10 10 0 0 1 20 0V44a7 7 0 0 1 -14 0V24a4 4 0 0 1 8 0V42', '#7f8b9b', 4.4)}${o(24, 23, 6.4, '#fff')}${o(41, 23, 6.4, '#fff')}${o(25.5, 24, 2.8, C.ink)}${o(39.5, 24, 2.8, C.ink)}${l('M18 13.5L26 12M39 12L47 13.5', C.ink, 2.6)}`],
  // GLaDOS : tête blanche suspendue, œil jaune
  ['#26303e', `${l('M32 0V14', '#59677a', 6)}${l('M20 0C20 10 24 14 28 16M44 0C44 10 40 14 36 16', '#8b98a8', 2.4)}${s('M14 28C14 17 22 12 32 12C42 12 50 17 50 28V38C50 50 42 56 32 56C22 56 14 50 14 38Z', '#eef2f6')}${s('M14 33H50V38H14Z', '#26303e')}${o(32, 35, 11, '#26303e')}${o(32, 35, 7.6, '#ffb020')}${o(32, 35, 3.6, '#fff1c4')}`],
  // Skynet : une pyramide rouge
  ['#1b1216', `${s('M32 8L58 54H6Z', '#c9202a')}${s('M32 8L32 54H6Z', '#7d141b')}${s('M32 24L43 44H21Z', '#1b1216')}${o(32, 37.5, 4.6, '#ff5a4a')}${o(32, 37.5, 1.9, '#ffe3df')}`],
  // ELIZA : terminal à phosphore vert
  ['#e8d9c4', `${b(8, 9, 48, 40, '#cbb898', 6)}${b(13, 14, 38, 28, '#0e2a1c', 4)}${l('M22 24V27M42 24V27', '#5ff0a0', 3.6)}${l('M23 33C28 37.5 36 37.5 41 33', '#5ff0a0', 2.8)}${b(20, 49, 24, 5, '#a8946f', 2)}${b(13, 54, 38, 5, '#cbb898', 2.5)}`],
  // WOPR : armoire à voyants
  ['#59663c', `${b(7, 10, 50, 46, '#8c9a68', 4)}${b(7, 10, 50, 11, '#6f7d4e', 4)}${b(12, 14, 40, 3.6, '#2d3520', 1.8)}${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4, 5, 6].map((k) => b(12 + k * 6, 25 + r * 6, 4, 3.6, ['#ff5a4a', '#3b4527', '#ffc629', '#3b4527', '#ff5a4a'][(r * 3 + k * 2) % 5], 0.8)).join('')).join('')}${b(12, 50, 40, 2.4, '#3b4527', 1)}`],
  // Deep Blue : une tour bleue et un cavalier
  ['#cfe2f8', `${b(12, 6, 40, 54, '#0f2f66', 4)}${b(12, 6, 8, 54, '#1c4c9a', 4)}${s('M26 48C26 38 34 35 33 29C30 31 27 32 25 30L24 27C27 25 29 20 33 18L34 14L37 17C44 19 47 27 46 36C46 41 44 44 45 48Z', '#fff')}${o(33.5, 23.5, 1.6, '#0f2f66')}${b(23, 49, 25, 5, '#fff', 1.6)}`],
  // Bender : visière et sourire de tôle
  ['#cdd6e0', `${l('M32 4V13', '#7f90a2', 3)}${o(32, 4.5, 3, '#7f90a2')}${s('M17 60V24C17 15 23 10 32 10C41 10 47 15 47 24V60Z', '#94a6b8')}${b(11, 22, 42, 15, '#5d6d7f', 7.5)}${b(14, 25, 36, 9.4, '#1d2836', 4.7)}${o(23.5, 29.6, 4.6, '#fff6d8')}${o(40.5, 29.6, 4.6, '#fff6d8')}${b(22, 28.2, 3, 3, '#1d2836')}${b(39, 28.2, 3, 3, '#1d2836')}${b(21, 43, 22, 11, '#f4efe0', 3)}${l('M21 48.5H43M26.5 43V54M32 43V54M37.5 43V54', '#5d6d7f', 1.5)}`],
  // R2-D2 : un dôme bleu et blanc
  ['#0b4da2', `${s('M9 40C9 22 18 11 32 11C46 11 55 22 55 40Z', '#e6ebf2')}${b(9, 40, 46, 5, '#aab6c5')}${b(11, 45, 42, 19, '#f4f7fb')}${s('M22 22H42V36H22Z', '#2f6bb0')}${o(32, 28.5, 5, '#10151d')}${o(33.6, 27, 1.6, '#fff')}${b(13, 31, 6, 6, '#2f6bb0', 1)}${b(45, 31, 6, 6, '#2f6bb0', 1)}${o(44, 21, 2, '#ff5a4a')}${b(17, 50, 13, 5, '#2f6bb0', 1)}${b(34, 50, 13, 5, '#2f6bb0', 1)}`],
  // Tamagotchi : un œuf et son écran
  ['#ffe3ee', `${s('M32 4C46 4 55 22 55 37C55 51 45 60 32 60C19 60 9 51 9 37C9 22 18 4 32 4Z', '#e85a8c')}${b(16, 20, 32, 25, '#fff', 5)}${b(19, 23, 26, 19, '#cfdcae', 2)}${b(25, 28, 3, 4, '#33402a')}${b(36, 28, 3, 4, '#33402a')}${b(28, 35, 2, 2, '#33402a')}${b(30, 37, 4, 2, '#33402a')}${b(34, 35, 2, 2, '#33402a')}${o(23, 52, 2.3, '#ffd23e')}${o(32, 53.5, 2.3, '#ffd23e')}${o(41, 52, 2.3, '#ffd23e')}`],
  // J.A.R.V.I.S. : des anneaux de visée
  ['#0b2038', `${o(32, 32, 23, 'none', 'stroke="#2b86b8" stroke-width="2" stroke-dasharray="26 8"')}${o(32, 32, 17.4, 'none', 'stroke="#6fd3f5" stroke-width="3.4" stroke-dasharray="64 14"')}${o(32, 32, 11, 'none', 'stroke="#ffb020" stroke-width="2.4" stroke-dasharray="12 5"')}${o(32, 32, 5.4, '#d9f6ff')}${l('M32 3V9M32 55V61M3 32H9M55 32H61', '#6fd3f5', 2.4)}`],
  // Marvin : grosse tête, petit moral
  ['#9fb0c4', `${b(26, 50, 12, 14, '#8b98a8', 3)}${o(32, 30, 24, '#f1f4f8')}${s('M8 30a24 24 0 0 0 48 0z', '#dbe1ea')}${s('M16 27L28 31L17 35Z M48 27L36 31L47 35Z', '#1f8f5a')}${l('M26 43C29 40.6 35 40.6 38 43', '#5d6d7f', 2.6)}`],
];

/** Portrait carré (64 × 64) d'un robot, ou machine d'un joueur. */
export function avatarSVG(id) {
  const bot = /^bot(\d+)$/.exec(id || '');
  if (!bot) return machineSVG(id);
  const [bg, art] = BOTS[Number(bot[1]) % BOTS.length];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${art}</svg>`;
}
