// Événements réseau : de temps en temps (tous les 5 à 8 tours de table), un aléa touche toute la table.
// Module partagé client / serveur. Les effets sont appliqués par engine.js.

export const EVENTS = {
  dns: {
    name: 'Panne DNS générale', icon: '🌐', duration: 0,
    desc: 'Toutes les connexions ouvertes tombent : chacun doit reposer un ALLOW (sauf avec root).',
    quote: 'It’s always DNS.',
  },
  maintenance: {
    name: 'Maintenance programmée', icon: '🚧', duration: 1,
    desc: 'Pendant un tour de table, plus aucun transfert au-dessus de 32 bytes.',
    quote: 'Maintenance de 2h à 4h. Il est 14h.',
  },
  happyhour: {
    name: 'Heures creuses', icon: '🌙', duration: 1,
    desc: 'Pendant un tour de table, chaque carte Transfert rapporte 16 bytes de bonus.',
    quote: 'Le réseau est à vous, profitez-en.',
  },
  friday: {
    name: 'Vendredi 17h, mise en prod', icon: '🔥', duration: 1,
    desc: 'Pendant un tour de table, chaque attaque réussie fait piocher une carte à son auteur.',
    quote: 'Qu’est-ce qui pourrait mal tourner ?',
  },
  migration: {
    name: 'Migration vers le cloud', icon: '☁️', duration: 0,
    desc: 'Chaque joueur donne toute sa main à son voisin (le joueur suivant).',
    quote: 'Vos données sont en sécurité. Chez quelqu’un d’autre.',
  },
  intern: {
    name: 'Un stagiaire en salle serveur', icon: '🧑‍💻', duration: 0,
    desc: 'Chaque joueur perd une carte au hasard (elle part à la corbeille) et en pioche une nouvelle.',
    quote: 'J’ai juste débranché le truc qui clignotait.',
  },
  delivery: {
    name: 'Livraison de matériel', icon: '📦', duration: 0,
    desc: 'Chaque joueur pioche une carte.',
    quote: 'Colis livré (dans la salle de pause).',
  },
};
