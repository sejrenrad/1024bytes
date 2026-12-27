// Événements réseau : de temps en temps (tous les 5 à 8 tours de table), un incident touche toute la table.
// Module partagé client / serveur. Les effets sont appliqués par engine.js.
//   duration : en tours de table (0 = effet immédiat)
//   led      : ce que l'écran LCD affiche
//   draws    : fait piocher (jamais tiré quand la pioche est presque vide)
//   hands    : change aussitôt les cartes en main

export const EVENTS = {
  dns: {
    name: 'Panne DNS générale', duration: 0, led: 'PANNE DNS',
    desc: 'Toutes les connexions ouvertes tombent : chacun doit reposer un ALLOW (sauf avec l’Accès root).',
    quote: 'It’s always DNS.',
  },
  maintenance: {
    name: 'Maintenance programmée', duration: 1, led: 'MAINTENANCE',
    desc: 'Pendant un tour de table, 32 bytes maximum par tour.',
    quote: 'Maintenance de 2 h à 4 h. Il est 14 h.',
  },
  happyhour: {
    name: 'Heures creuses', duration: 1, led: 'HEURES CREUSES',
    desc: 'Pendant un tour de table, chaque carte Transfert rapporte 16 bytes de plus.',
    quote: 'Le réseau est à vous, profitez-en.',
  },
  friday: {
    name: 'Mise en prod du vendredi', duration: 1, led: 'VENDREDI 17 H', draws: true,
    desc: 'Pendant un tour de table, chaque attaque réussie fait piocher une carte à son auteur.',
    quote: 'Qu’est-ce qui pourrait mal tourner ?',
  },
  migration: {
    name: 'Migration vers le cloud', duration: 0, led: 'MIGRATION CLOUD', hands: true,
    desc: 'Chaque joueur donne toute sa main au joueur suivant.',
    quote: 'Vos données sont en sécurité. Chez quelqu’un d’autre.',
  },
  intern: {
    name: 'Stagiaire en salle serveur', duration: 0, led: 'STAGIAIRE EN SALLE', draws: true, hands: true,
    desc: 'Chaque joueur perd une carte au hasard et en pioche une nouvelle.',
    quote: 'J’ai juste débranché le truc qui clignotait.',
  },
  delivery: {
    name: 'Nouveau matériel', duration: 0, led: 'NOUVEAU MATÉRIEL', draws: true, hands: true,
    desc: 'Chaque joueur pioche une carte.',
    quote: 'Trois cartons de câbles RJ45. Toujours pas de souris.',
  },
  leak: {
    name: 'Fuite de données', duration: 1, led: 'FUITE DE DONNÉES',
    desc: 'Pendant un tour de table, toutes les mains sont visibles.',
    quote: 'Nous prenons votre vie privée très au sérieux.',
  },
  gates: {
    name: 'Règle any/any', duration: 0, led: 'PERMIT ANY ANY',
    desc: 'Toutes les attaques en cours sont annulées et toutes les connexions se rouvrent.',
    quote: 'Quelqu’un a ouvert le pare-feu « juste pour tester ».',
  },
};
