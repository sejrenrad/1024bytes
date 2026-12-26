// Définition des 106 cartes de 1024 Bytes (calquées sur le Mille Bornes).
// Module partagé : utilisé par le navigateur ET par le serveur Node.

export const TARGET = 1024;
export const MAX_256 = 2;
export const THROTTLE_MAX = 32; // sous Bandwidth Throttle, on ne peut jouer que 16 ou 32

// Familles de dangers : chaque attaque a sa parade et sa botte.
export const FAMILIES = {
  firewall: { hazard: 'deny',     remedy: 'allow',     safety: 'root' },
  speed:    { hazard: 'throttle', remedy: 'upgrade',   safety: 'root' },
  power:    { hazard: 'blackout', remedy: 'generator', safety: 'ups' },
  crash:    { hazard: 'crash',    remedy: 'backup',    safety: 'standby' },
  fiber:    { hazard: 'digger',   remedy: 'splice',    safety: 'mesh' },
};

export const CARD_TYPES = {
  // ---- Distances (bornes → bytes)
  d16:  { cat: 'distance', value: 16,  count: 10, name: 'Dial-up',  sub: 'Modem 56k',  hex: '0x10',  bin: '0001 0000', flavor: 'Krrrshhh… piiiiii… bdoing-bdoing.' },
  d32:  { cat: 'distance', value: 32,  count: 10, name: 'ADSL',     sub: 'Le bon vieux cuivre', hex: '0x20', bin: '0010 0000', flavor: 'Tu as bien branché le filtre ADSL ?' },
  d64:  { cat: 'distance', value: 64,  count: 10, name: 'Câble',    sub: 'Coaxial',    hex: '0x40',  bin: '0100 0000', flavor: 'Celui qui traîne derrière la télé de mamie.' },
  d128: { cat: 'distance', value: 128, count: 12, name: 'Wi-Fi',    sub: '802.11ac',   hex: '0x80',  bin: '1000 0000', flavor: 'Le mot de passe est au dos de la box.' },
  d256: { cat: 'distance', value: 256, count: 4,  name: 'Fibre',    sub: 'FTTH',       hex: '0x100', bin: '1 0000 0000', flavor: 'Limité à 2 par transfert. Faut pas abuser.' },

  // ---- Attaques
  deny:     { cat: 'hazard', family: 'firewall', count: 5, name: 'DENY',               sub: 'Filtrage excessif',     flavor: 'iptables -P INPUT DROP', effect: 'Bloque la connexion. Il faudra un ALLOW pour repartir.' },
  throttle: { cat: 'hazard', family: 'speed',    count: 4, name: 'Bandwidth Throttle', sub: 'Bridage de débit',      flavor: 'Vous avez atteint votre quota de data.', effect: 'La cible ne peut plus jouer que des cartes de 16 ou 32 bytes.' },
  blackout: { cat: 'hazard', family: 'power',    count: 3, name: 'Panne de courant',   sub: 'Coupure électrique',    flavor: 'Quelqu’un a branché la bouilloire sur la baie.', effect: 'Bloque la cible jusqu’au Groupe électrogène.' },
  crash:    { cat: 'hazard', family: 'crash',    count: 3, name: 'System Crash',       sub: 'Kernel panic',          flavor: ':( Votre PC a rencontré un problème.', effect: 'Bloque la cible jusqu’à la Restauration.' },
  digger:   { cat: 'hazard', family: 'fiber',    count: 3, name: 'Coup de pelleteuse', sub: 'Fibre sectionnée',      flavor: 'Ennemi public n°1 de la fibre optique.', effect: 'Bloque la cible jusqu’à la Réparation fibre.' },

  // ---- Parades
  allow:     { cat: 'remedy', family: 'firewall', count: 14, name: 'ALLOW',             sub: 'Passage autorisé',  flavor: 'iptables -A INPUT -j ACCEPT', effect: 'Ouvre la connexion : vous pouvez transférer des bytes.' },
  upgrade:   { cat: 'remedy', family: 'speed',    count: 6,  name: 'Bandwidth Upgrade', sub: 'Fin du bridage',    flavor: 'Passage à l’offre Ultra Premium Max+.', effect: 'Annule le Bandwidth Throttle.' },
  generator: { cat: 'remedy', family: 'power',    count: 6,  name: 'Groupe électrogène', sub: 'Générateur de secours', flavor: 'Diesel, fumée et bonne humeur.', effect: 'Répare la Panne de courant.' },
  backup:    { cat: 'remedy', family: 'crash',    count: 6,  name: 'Restauration',      sub: 'Backup',            flavor: 'Personne ne veut de backup. Tout le monde veut une restauration.', effect: 'Répare le System Crash.' },
  splice:    { cat: 'remedy', family: 'fiber',    count: 6,  name: 'Réparation fibre',  sub: 'Soudure optique',   flavor: 'Soudure par fusion en cours, merci de patienter.', effect: 'Répare le Coup de pelleteuse.' },

  // ---- Bottes (1 exemplaire chacune)
  root:    { cat: 'safety', families: ['firewall', 'speed'], count: 1, name: 'Accès prioritaire', sub: 'root',        flavor: 'sudo make me a sandwich.', effect: 'Immunisé contre DENY et Throttle. Plus besoin d’ALLOW pour repartir.' },
  ups:     { cat: 'safety', families: ['power'],             count: 1, name: 'Onduleur',          sub: 'UPS',         flavor: 'Bip… bip… bip… (tout va bien).', effect: 'Immunisé contre la Panne de courant.' },
  standby: { cat: 'safety', families: ['crash'],             count: 1, name: 'Hot Standby',       sub: 'Failover',    flavor: 'Le nœud secondaire prend le relais.', effect: 'Immunisé contre le System Crash.' },
  mesh:    { cat: 'safety', families: ['fiber'],             count: 1, name: 'Redondance',        sub: 'Double adduction', flavor: 'Deux chemins valent mieux qu’un.', effect: 'Immunisé contre le Coup de pelleteuse.' },

  // ---- Mode Hacker (variante optionnelle)
  ctrlz:    { cat: 'hack', hacker: true, count: 3, name: 'Ctrl+Z',      sub: 'Annuler',             flavor: 'Si seulement ça marchait dans la vraie vie.', effect: 'Annule la dernière attaque subie : vous revenez à l’état d’avant.' },
  proxy:    { cat: 'hack', hacker: true, count: 2, name: 'Proxy',       sub: 'Retour à l’envoyeur', flavor: '302 Found — ailleurs.', effect: 'Se déclenche tout seul : la prochaine attaque contre vous est renvoyée à l’attaquant.' },
  vpn:      { cat: 'hack', hacker: true, count: 2, name: 'VPN',         sub: 'Tunnel chiffré',      flavor: 'Vous n’êtes pas là. Vous n’avez jamais été là.', effect: 'Personne ne peut vous attaquer jusqu’à votre prochain tour.' },
  update:   { cat: 'hack', hacker: true, count: 3, name: 'Mise à jour', sub: 'Patch Tuesday',       flavor: 'Installation de la mise à jour 1 sur 347…', effect: 'Piochez 2 cartes et rejouez.' },
  phishing: { cat: 'hack', hacker: true, count: 3, name: 'Phishing',    sub: 'Hameçonnage',         flavor: 'Votre colis est bloqué. Cliquez ici.', effect: 'Volez une carte au hasard dans la main d’un adversaire.' },
  ddos:     { cat: 'hack', hacker: true, count: 2, name: 'DDoS',        sub: 'Déni de service',     flavor: '10 000 grille-pains connectés vous saluent.', effect: 'Tous les adversaires connectés perdent leur ALLOW.' },
};

export const CATEGORY_LABEL = {
  distance: 'Transfert',
  hazard: 'Attaque',
  remedy: 'Parade',
  safety: 'Botte',
  hack: 'Hack',
};

export function buildDeck({ hacker = false } = {}) {
  const deck = [];
  let n = 0;
  for (const [type, def] of Object.entries(CARD_TYPES)) {
    if (def.hacker && !hacker) continue;
    for (let i = 0; i < def.count; i++) deck.push({ id: `c${n++}`, type });
  }
  return deck;
}

export function def(card) {
  return CARD_TYPES[typeof card === 'string' ? card : card.type];
}

export function safetyForFamily(family) {
  return FAMILIES[family].safety;
}
