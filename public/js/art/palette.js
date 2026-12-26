// Couleurs du jeu : celles des vernis de circuits imprimés, de leurs contacts dorés et des voyants.

export const C = {
  ink: '#15191d', white: '#ffffff', paper: '#f5f6f3',
  graphite: '#20262c', slate: '#3a4550', steel: '#c8d0d8', silver: '#e4e9ee', grey: '#8d99a5',
  beige: '#e9dfc9', beigeDeep: '#cdbf9f',
  gold: '#e6b64c', goldLight: '#f9dc8f', goldDeep: '#a97a20',
  orange: '#ff7a1a', orangeDeep: '#d95a00',
  led: '#3ddc84', ledRed: '#ff5546', ledAmber: '#ffb52e', cyan: '#45c4ea',
};

/** Une couleur de vernis par famille de cartes. `rim` borde la carte, `trace` dessine les pistes. */
export const MASKS = {
  distance: { base: '#1b50b8', trace: '#2a61cb', deep: '#113887', rim: '#6c9af0', ink: '#ffffff', soft: '#d7e5fd', pad: '#e6b64c', padLight: '#f9dc8f' },
  hazard: { base: '#bf2430', trace: '#d03843', deep: '#8a141e', rim: '#f0868b', ink: '#ffffff', soft: '#fddcdc', pad: '#e6b64c', padLight: '#f9dc8f' },
  remedy: { base: '#0c754d', trace: '#17885d', deep: '#07502f', rim: '#5cc299', ink: '#ffffff', soft: '#d0f0e1', pad: '#e6b64c', padLight: '#f9dc8f' },
  safety: { base: '#f3b221', trace: '#fbc552', deep: '#c48606', rim: '#ffe5a6', ink: '#1d1704', soft: '#4d3b05', pad: '#fffaf0', padLight: '#d9c38c' },
  hack: { base: '#56309b', trace: '#6841b2', deep: '#3a1d72', rim: '#a98be2', ink: '#ffffff', soft: '#e5daf9', pad: '#e6b64c', padLight: '#f9dc8f' },
  back: { base: '#171b20', trace: '#262d34', deep: '#0c0f12', rim: '#4b5660', ink: '#ffffff', soft: '#c8d0d8', pad: '#e6b64c', padLight: '#f9dc8f' },
};

/** Du plus petit au plus gros transfert : les cases allumées virent du bleu pâle au bleu franc. */
export const DIST_COLORS = { d16: '#cfe6ff', d32: '#9ccbff', d64: '#69adff', d128: '#3b8cff', d256: '#1f6dfa' };
