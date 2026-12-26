// Contrats : deux objectifs publics par manche. Le premier joueur qui en remplit un empoche ses points.
// Module partagé client / serveur. L'avancement se lit dans l'état du moteur (voir engine.js).

export const CONTRACTS = {
  half:     { name: 'Moitié transférée',       pts: 100, desc: 'Transférer la moitié de l’objectif avant les autres.' },
  powers:   { name: 'Puissances de 2',         pts: 150, desc: 'Poser un 16, un 32, un 64 et un 128.' },
  dialup:   { name: 'Nostalgie du 56k',        pts: 100, desc: 'Poser trois cartes Dial-up (16).' },
  fiber:    { name: 'Premier raccordé',        pts: 100, desc: 'Poser la première Fibre (256).' },
  bond:     { name: 'Double lien',             pts: 100, desc: 'Réussir deux agrégations.' },
  quickfix: { name: 'Ticket résolu',           pts: 100, desc: 'Réparer une attaque au tour suivant.' },
  belts:    { name: 'Haute disponibilité',     pts: 150, desc: 'Poser deux bottes.' },
  zen:      { name: 'White hat',               pts: 150, desc: 'Transférer la moitié de l’objectif sans avoir attaqué.' },
  flow:     { name: 'Flux continu',            pts: 100, desc: 'Transférer trois tours de suite.' },
  chaos:    { name: 'Ingénieur du chaos',      pts: 100, desc: 'Réussir trois attaques.' },
};

// Contrats trop proches l'un de l'autre pour sortir la même manche.
const EXCLUSIVE = [['half', 'zen']];

/** Tire `n` contrats compatibles entre eux et avec les options de la partie. */
export function pickContracts(n, config, rand) {
  const pool = Object.keys(CONTRACTS).filter((id) => id !== 'bond' || config.bonding);
  const out = [];
  while (out.length < n && pool.length) {
    const id = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    if (EXCLUSIVE.some((pair) => pair.includes(id) && pair.some((o) => out.includes(o)))) continue;
    out.push(id);
  }
  return out;
}
