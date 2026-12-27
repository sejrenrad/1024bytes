// Contrats : deux objectifs publics à la fois. Le premier joueur qui en remplit un empoche ses points,
// puis un autre contrat le remplace.
// Module partagé client / serveur. L'avancement se lit dans l'état du moteur (voir engine.js).

export const CONTRACTS = {
  half:     { name: 'Moitié transférée',       pts: 100, desc: 'Passer la moitié en premier.' },
  powers:   { name: 'Puissances de 2',         pts: 150, desc: 'Poser 16, 32, 64 et 128.' },
  dialup:   { name: 'Nostalgie du 56k',        pts: 100, desc: 'Poser trois cartes Dial-up (16).' },
  fiber:    { name: 'Premier raccordé',        pts: 100, desc: 'Poser la première Fibre (256).' },
  bond:     { name: 'Double lien',             pts: 100, desc: 'Réussir deux agrégations.' },
  fixes:    { name: 'Tickets résolus',         pts: 100, desc: 'Réparer deux attaques.' },
  exact:    { name: 'Au byte près',            pts: 150, desc: 'Finir pile sur l’objectif.' },
  belts:    { name: 'Haute disponibilité',     pts: 150, desc: 'Poser deux bottes.' },
  zen:      { name: 'White hat',               pts: 150, desc: 'Passer la moitié sans attaquer.' },
  flow:     { name: 'Flux continu',            pts: 100, desc: 'Transférer trois tours de suite.' },
  chaos:    { name: 'Ingénieur du chaos',      pts: 100, desc: 'Réussir trois attaques.' },
};

// Contrats trop proches l'un de l'autre pour sortir la même manche.
const EXCLUSIVE = [['half', 'zen']];

/** Vrai si le contrat a un sens avec les règles de la partie. */
export const fitsRules = (id, config) => (id !== 'bond' || !!config.bonding) && (id !== 'exact' || !!config.overflow);

/**
 * Tire `n` contrats compatibles entre eux et avec les options de la partie.
 * @param {string[]} [o.taken] contrats déjà sortis dans la manche
 * @param {(id: string) => boolean} [o.open] vrai si le contrat reste à prendre
 */
export function pickContracts(n, config, rand, { taken = [], open = () => true } = {}) {
  const pool = Object.keys(CONTRACTS).filter((id) => !taken.includes(id) && open(id) && fitsRules(id, config));
  const out = [];
  while (out.length < n && pool.length) {
    const id = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    if (EXCLUSIVE.some((pair) => pair.includes(id) && pair.some((o) => out.includes(o) || taken.includes(o)))) continue;
    out.push(id);
  }
  return out;
}
