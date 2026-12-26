// Les « payloads » : chaque joueur uploade un fichier secret par manche.
// Son image se charge ligne par ligne au fil du transfert ; une fois l'upload terminé,
// le fichier s'exécute et donne un avantage pour la manche suivante.
// Module partagé client / serveur.

export const RARITY_WEIGHT = { commun: 5, rare: 3, 'légendaire': 1 };

export const PERKS = {
  "extra": {
    "short": "+1 carte",
    "desc": "Commence la manche suivante avec une carte de plus en main."
  },
  "allow": {
    "short": "Démarre connecté",
    "desc": "Commence la manche suivante avec un ALLOW déjà posé."
  },
  "bytes32": {
    "short": "+32 bytes",
    "desc": "Commence la manche suivante avec 32 bytes déjà transférés."
  },
  "throttle": {
    "short": "Adversaires bridés",
    "desc": "Tous les adversaires commencent la manche suivante sous Bandwidth Throttle."
  }
};

export const FILES = {
  cat: {
    name: "chat.gif", rarity: 'commun', perk: 'extra', app: "Visionneuse d’images", fx: 'bounce',
    caption: "Internet a été inventé pour ça. Ronronnement en 256 couleurs.",
    melody: [659, 784, 988, 784, 659, 784],
    pal: {"k": "#1d1d24", "o": "#f2a541", "w": "#fbf5e6", "p": "#ff8fab", "g": "#39d98a"},
    px: [
      "................",
      "..k..........k..",
      ".kok........kok.",
      ".kook......kook.",
      ".koookkkkkkoook.",
      ".kooooooooooook.",
      ".koggooooooggok.",
      ".kogkoooooogkok.",
      ".kooooooooooook.",
      ".kwwooopppoowwk.",
      "kwwwooooopoowwwk",
      ".kwwwoooooowwwk.",
      "..kwwwwwwwwwwk..",
      "...kkwwwwwwkk...",
      ".....kkkkkk.....",
      "................",
    ],
  },
  zip: {
    name: "backup_final_v2_DEFINITIF.zip", rarity: 'commun', perk: 'allow', app: "Archiveur", fx: 'bounce',
    caption: "La vraie version finale. Enfin, jusqu’à la v3.",
    melody: [523, 523, 659, 784],
    pal: {"y": "#f2b705", "Y": "#d99a00", "k": "#1d1d24", "c": "#c9ced6", "d": "#b07800"},
    px: [
      "................",
      "................",
      "................",
      ".YYYYYY.........",
      ".yyyyyyckyyyyyy.",
      ".yyyyyykcyyyyyy.",
      ".yyyyyyckyyyyyy.",
      ".yyyyyykcyyyyyy.",
      ".yyyyyyckyyyyyy.",
      ".yyyyyccccyyyyy.",
      ".yyyyyckkcyyyyy.",
      ".yyyyyccccyyyyy.",
      ".yyyyyyckyyyyyy.",
      ".dddddddddddddd.",
      "................",
      "................",
    ],
  },
  chip: {
    name: "firmware.bin", rarity: 'commun', perk: 'allow', app: "Flasheur de firmware", fx: 'pulse',
    caption: "Flash réussi. Ne débranchez pas l’appareil. (Trop tard.)",
    melody: [880, 988, 1175, 1319],
    pal: {"k": "#0c3b22", "G": "#1f8a4c", "d": "#0c4a28", "y": "#f2b705", "w": "#8fe3b4"},
    px: [
      "................",
      "...y.y.y.y.y....",
      "...y.y.y.y.y....",
      ".yykkkkkkkkkkyy.",
      "...kwGGGGGGGk...",
      ".yykGGGGGGGGkyy.",
      "...kGGddddGGk...",
      ".yykGGddddGGkyy.",
      "...kGGddddGGk...",
      ".yykGGddddGGkyy.",
      "...kGGGGGGGGk...",
      ".yykGGGGGGGGkyy.",
      "...kkkkkkkkkk...",
      "...y.y.y.y.y....",
      "...y.y.y.y.y....",
      "................",
    ],
  },
  tetris: {
    name: "tetris.exe", rarity: 'commun', perk: 'bytes32', app: "Tetris", fx: 'drop',
    caption: "Ligne complète ! Les blocs, c’est la vie.",
    melody: [659, 494, 523, 587, 523, 494, 440],
    pal: {"c": "#2ee6d6", "y": "#f2d03b", "p": "#b28dff", "r": "#ff4d5e", "g": "#39d98a", "o": "#ff8a3d", "b": "#4da3ff"},
    px: [
      "......pppppp....",
      "......pppppp....",
      "........pp......",
      "........pp......",
      "................",
      "................",
      "................",
      "cc..............",
      "cc..........oo..",
      "ccyyyy......oo..",
      "ccyyyy..bb..oooo",
      "ccrrrrggbbbbbooo",
      "ccrrrrggbbbbbbgg",
      "rrrrggggyyyyyygg",
      "rrrrggggyyyyyygg",
      "bbbbbbbbrrrrrrgg",
    ],
  },
  skull: {
    name: "doom.wad", rarity: 'rare', perk: 'bytes32', app: "It runs DOOM", fx: 'shake',
    caption: "Oui, même ton grille-pain fait tourner DOOM.",
    melody: [196, 196, 392, 196, 196, 349, 196, 196, 330],
    pal: {"k": "#1d1d24", "w": "#e8e2d0", "r": "#ff2d3d", "s": "#b8b09a"},
    px: [
      "................",
      "....kkkkkkkk....",
      "...kwwwwwwwwk...",
      "..kwwwwwwwwwwk..",
      ".kwwwwwwwwwwwwk.",
      ".kwkkkwwwwkkkwk.",
      ".kwkrrkwwkrrkwk.",
      ".kwkrrkwwkrrkwk.",
      ".kwwkkwwwwkkwwk.",
      "..kwwwwkkwwwwk..",
      "..kswwwkkwwwsk..",
      "...kwwwwwwwwk...",
      "...kwkwkwkwkk...",
      "...kwkwkwkwk....",
      "....kkkkkkkk....",
      "................",
    ],
  },
  vinyl: {
    name: "rickroll.mp3", rarity: 'rare', perk: 'throttle', app: "Lecteur audio", fx: 'spin',
    caption: "Never gonna let your bandwidth down.",
    melody: [587, 659, 784, 659, 988, 988, 880],
    pal: {"k": "#15151b", "g": "#3a3a48", "r": "#ff4d5e", "w": "#9aa3ad"},
    px: [
      "................",
      "....kkkkkkkk....",
      "...kkggggggkk...",
      "..kkwgkkkkggkk..",
      ".kkwgkggggkggkk.",
      ".kggkgkkkkgkggk.",
      ".kgkgkrrrrkgkgk.",
      ".kgkgkrrrrkgkgk.",
      ".kgkgkrrrrkgkgk.",
      ".kgkgkrrrrkgkgk.",
      ".kggkgkkkkgkggk.",
      ".kkggkggggkggkk.",
      "..kkggkkkkggkk..",
      "...kkggggggkk...",
      "....kkkkkkkk....",
      "................",
    ],
  },
  nyan: {
    name: "nyan.gif", rarity: 'légendaire', perk: 'extra', app: "Visionneuse d’images", fx: 'rainbow',
    caption: "Nyan nyan nyan nyan nyan nyan nyan nyan…",
    melody: [1047, 1175, 1319, 1175, 1047, 988, 1047, 1175],
    pal: {"r": "#ff4d5e", "o": "#ff8a3d", "y": "#f2d03b", "g": "#39d98a", "b": "#4da3ff", "v": "#b28dff", "k": "#1d1d24", "t": "#f5d7a1", "p": "#ff8fab", "c": "#9aa3ad"},
    px: [
      "................",
      "................",
      "rrrrr.kkkkkkk...",
      "rrrrrktttttttk..",
      "oooooktpppptpk..",
      "oooooktpkkkpkkk.",
      "yyyyyktpkcckcck.",
      "yyyyyktpkccccck.",
      "gggggktpkckcckck",
      "gggggktpkccccck.",
      "bbbbbkttkcpcpck.",
      "bbbbbkkkkkccccck",
      "vvvvvkk.kk.kk.k.",
      "vvvvv...........",
      "................",
      "................",
    ],
  },
  virus: {
    name: "virus.exe", rarity: 'légendaire', perk: 'throttle', app: "⚠ Programme inconnu", fx: 'glitch',
    caption: "Vos adversaires ont été infectés. C’est pas joli joli.",
    melody: [110, 220, 110, 233, 110, 208],
    pal: {"g": "#39d98a", "G": "#1f8a4c", "k": "#0d1117", "r": "#ff2d3d", "w": "#ffffff"},
    px: [
      ".......g........",
      "...g...g...g....",
      "....g..g..g.....",
      ".....GGGGG......",
      "g...GgggggG...g.",
      ".g.GgwkgwkgG.g..",
      "..gGgkkgkkggGg..",
      "...GggggggggG...",
      "gggGgrrrrrrgGggg",
      "...GggrggrggG...",
      "..gGggggggggGg..",
      ".g..GgggggggG.g.",
      "g....GGGGGGG...g",
      "....g...g...g...",
      "...g....g....g..",
      "................",
    ],
  },
};

/** Tire des fichiers distincts (pondérés par rareté) pour n joueurs. */
export function pickFiles(n, rand) {
  const pool = Object.keys(FILES);
  const out = [];
  for (let i = 0; i < n; i++) {
    const avail = pool.filter((k) => !out.includes(k));
    const total = avail.reduce((s, k) => s + RARITY_WEIGHT[FILES[k].rarity], 0);
    let r = rand() * total;
    let pick = avail[avail.length - 1];
    for (const k of avail) { r -= RARITY_WEIGHT[FILES[k].rarity]; if (r <= 0) { pick = k; break; } }
    out.push(pick);
  }
  return out;
}
