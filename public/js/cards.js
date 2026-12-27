// Les cartes de 1024 Bytes : 101 cartes calquées sur le Mille Bornes à deux ou trois joueurs (une carte
// de chaque attaque en moins que le paquet complet), plus 22 cartes Hack en option, soit 123 cartes.
// `name` est le nom de la carte, `sub` sa ligne technique.
// Module partagé : utilisé par le navigateur ET par le serveur Node.

export const TARGET = 1024;
export const MAX_256 = 2;
export const THROTTLE_MAX = 32; // débit maximum par tour sous Throttle

// Familles : chaque attaque a sa parade et sa botte.
export const FAMILIES = {
  firewall: { hazard: 'deny',     remedy: 'allow',     safety: 'root' },
  speed:    { hazard: 'throttle', remedy: 'upgrade',   safety: 'root' },
  power:    { hazard: 'blackout', remedy: 'generator', safety: 'ups' },
  crash:    { hazard: 'crash',    remedy: 'backup',    safety: 'standby' },
  fiber:    { hazard: 'digger',   remedy: 'splice',    safety: 'mesh' },
};

export const CARD_TYPES = {
  // ---- Transferts
  d16:  { cat: 'distance', value: 16,  count: 10, name: 'Dial-up', sub: 'Modem 56k',       flavor: 'Krrrshhh… piiiiii… bdoing-bdoing.' },
  d32:  { cat: 'distance', value: 32,  count: 10, name: 'ADSL',    sub: 'Le bon vieux cuivre', flavor: 'Vous avez bien branché le filtre ?' },
  d64:  { cat: 'distance', value: 64,  count: 10, name: 'Câble',   sub: 'Coaxial',      flavor: 'Celui qui traîne derrière la télé de mamie.' },
  d128: { cat: 'distance', value: 128, count: 12, name: 'Wi-Fi',   sub: '802.11ac',         flavor: 'Le mot de passe est au dos de la box.' },
  d256: { cat: 'distance', value: 256, count: 4,  name: 'Fibre',   sub: 'FTTH',            flavor: 'Deux par manche, pas plus. Faut pas abuser.' },

  // ---- Attaques
  deny:     { cat: 'hazard', family: 'firewall', count: 4, name: 'DENY',               sub: 'Filtrage excessif',      flavor: 'iptables -P INPUT DROP', effect: 'Bloque la cible jusqu’à son prochain ALLOW.' },
  throttle: { cat: 'hazard', family: 'speed',    count: 3, name: 'Throttle',           sub: 'Bridage de débit',       flavor: 'Vous avez atteint votre quota de données.', effect: 'Limite la cible à 16 ou 32 bytes par tour.' },
  blackout: { cat: 'hazard', family: 'power',    count: 2, name: 'Panne de courant',   sub: 'Coupure électrique',        flavor: 'Quelqu’un a branché la bouilloire sur la baie.', effect: 'Bloque la cible jusqu’au Groupe électrogène.' },
  crash:    { cat: 'hazard', family: 'crash',    count: 2, name: 'System Crash',       sub: 'Kernel panic',    flavor: 'Votre PC a rencontré un problème.', effect: 'Bloque la cible jusqu’à la Restauration.' },
  digger:   { cat: 'hazard', family: 'fiber',    count: 2, name: 'Coup de pelleteuse', sub: 'Fibre sectionnée',            flavor: 'Ennemi public n° 1 de la fibre optique.', effect: 'Bloque la cible jusqu’à la Réparation fibre.' },

  // ---- Parades
  allow:     { cat: 'remedy', family: 'firewall', count: 14, name: 'ALLOW',              sub: 'Passage autorisé',          flavor: 'iptables -A INPUT -j ACCEPT', effect: 'Ouvre la connexion : vous pouvez transférer des bytes.' },
  upgrade:   { cat: 'remedy', family: 'speed',    count: 6,  name: 'Upgrade',            sub: 'Fin du bridage', flavor: 'Passage à l’offre Ultra Premium Max+.', effect: 'Annule le Throttle.' },
  generator: { cat: 'remedy', family: 'power',    count: 6,  name: 'Groupe électrogène', sub: 'Générateur de secours',   flavor: 'Diesel, fumée et bonne humeur.', effect: 'Répare la Panne de courant.' },
  backup:    { cat: 'remedy', family: 'crash',    count: 6,  name: 'Restauration',       sub: 'Sauvegarde retrouvée',         flavor: 'Personne ne veut de sauvegarde. Tout le monde veut une restauration.', effect: 'Répare le System Crash.' },
  splice:    { cat: 'remedy', family: 'fiber',    count: 6,  name: 'Réparation fibre',   sub: 'Soudure optique',    flavor: 'Soudure optique en cours, merci de patienter.', effect: 'Répare le Coup de pelleteuse.' },

  // ---- Bottes (1 exemplaire chacune)
  root:    { cat: 'safety', families: ['firewall', 'speed'], count: 1, name: 'Accès root', sub: 'sudo illimité', flavor: 'sudo make me a sandwich.', effect: 'Arrête DENY et Throttle. Vous transférez sans ALLOW.' },
  ups:     { cat: 'safety', families: ['power'],             count: 1, name: 'Onduleur',          sub: 'UPS',    flavor: 'Bip… bip… bip… (tout va bien).', effect: 'Arrête la Panne de courant pour toute la manche.' },
  standby: { cat: 'safety', families: ['crash'],             count: 1, name: 'Hot Standby',       sub: 'Failover',   flavor: 'Le nœud secondaire prend le relais.', effect: 'Arrête le System Crash pour toute la manche.' },
  mesh:    { cat: 'safety', families: ['fiber'],             count: 1, name: 'Redondance',        sub: 'Double adduction',    flavor: 'Deux liens valent mieux qu’un.', effect: 'Arrête le Coup de pelleteuse pour toute la manche.' },

  // ---- Hacks (extension : 22 cartes)
  ctrlz:    { cat: 'hack', hacker: true, count: 3, name: 'Ctrl+Z',           sub: 'Annuler',        flavor: 'Si seulement ça marchait dans la vraie vie.', effect: 'Annule la dernière attaque subie, sans nouvel ALLOW.' },
  proxy:    { cat: 'hack', hacker: true, count: 2, name: 'Proxy',            sub: 'Retour à l’envoyeur',        flavor: '302 Found : voyez à côté.', effect: 'Gardez-le en main : il renvoie la prochaine attaque.' },
  vpn:      { cat: 'hack', hacker: true, count: 2, name: 'VPN',              sub: 'Tunnel chiffré',           flavor: 'Vous n’êtes pas là. Vous n’avez jamais été là.', effect: 'Personne ne peut vous viser jusqu’à votre prochain tour.' },
  update:   { cat: 'hack', hacker: true, count: 3, name: 'Mise à jour',      sub: 'Patch Tuesday',  flavor: 'Installation de la mise à jour 1 sur 347…', effect: 'Piochez 2 cartes, puis rejouez.' },
  phishing: { cat: 'hack', hacker: true, count: 3, name: 'Phishing',         sub: 'Hameçonnage',       flavor: 'Votre compte est suspendu. Cliquez ici.', effect: 'Volez une carte au hasard dans la main d’un adversaire.' },
  ddos:     { cat: 'hack', hacker: true, count: 2, name: 'DDoS',             sub: 'Déni de service',          flavor: '10 000 grille-pains connectés vous saluent.', effect: 'Les adversaires connectés perdent leur ALLOW.' },
  captcha:  { cat: 'hack', hacker: true, count: 3, name: 'Captcha',          sub: 'Test anti-robot', flavor: 'Cochez toutes les cases contenant votre dignité.', effect: 'Un test anti-robot, ou la cible perd son tour.' },
  fork:     { cat: 'hack', hacker: true, count: 2, name: 'Fork',             sub: 'Copie du dépôt',      flavor: '214 pull requests en attente.', effect: 'Copie la dernière carte Transfert posée à la table.' },
  loss:     { cat: 'hack', hacker: true, count: 2, name: 'Perte de paquets', sub: 'Segment perdu',   flavor: 'TCP le renverra. UDP s’en fiche.', effect: 'La cible perd son dernier Transfert, sauf une Fibre.' },
};

export const CATEGORY_LABEL = {
  distance: 'Transfert',
  hazard: 'Attaque',
  remedy: 'Parade',
  safety: 'Botte',
  hack: 'Hack',
};

/** Cartes Transfert que l'on peut agréger (deux identiques dans le même tour). La Fibre s'en passe. */
export const BONDABLE = ['d16', 'd32', 'd64', 'd128'];

export function buildDeck({ hacker = false } = {}) {
  const deck = [];
  let n = 0;
  for (const [type, d] of Object.entries(CARD_TYPES)) {
    if (d.hacker && !hacker) continue;
    for (let i = 0; i < d.count; i++) deck.push({ id: `c${n++}`, type });
  }
  return deck;
}

export function def(card) {
  return CARD_TYPES[typeof card === 'string' ? card : card.type];
}

/** Type « vu » d'une carte posée : un Fork prend le visage de la carte qu'il copie. */
export const faceType = (card) => card.as || card.type;
