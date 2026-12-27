// État partagé de la partie côté interface.

export const S = {
  view: null,      // dernière vue reçue du moteur
  session: null,   // LocalSession ou RemoteSession
  room: null,      // salon en ligne, sinon null
  youId: null,
  selected: null,  // id de la carte sélectionnée
  pair: false,     // la carte jumelle part avec la carte sélectionnée
  order: [],       // ordre des cartes choisi par le joueur
  lastPlay: null,  // dernière action marquante, pour le tableau de bord
  novice: false,   // toute première partie : les règles s'ouvrent d'elles-mêmes
  flight: null,    // vue d'avant, tant qu'un coup est en vol et que ma situation n'a pas encore changé
  ask: null,       // question posée dans le tableau de bord : 'hotline' ou 'discard'
  offline: false,  // en ligne, connexion perdue
  deadline: null,  // en ligne, fin de mon tour (horloge de performance.now())
};

export const isMyTurn = (v = S.view) => !!v && v.phase === 'play' && v.current === v.you;
export const canAct = (v = S.view) => isMyTurn(v) && !v.mustDraw;
export const cardById = (id, v = S.view) => v?.hand.find((c) => c.id === id) || null;
export const selectedCard = () => cardById(S.selected);
/** Millisecondes qu'il reste au joueur dont c'est le tour, ou null si le temps n'est pas compté. */
export const timeLeft = (v = S.view) => (v.turnLeft != null && v.turnTime ? v.turnLeft - (performance.now() - v.at) : null);
export const seatName = (i, v = S.view) => (i === v.you ? 'Vous' : v.players[i].name);

export const act = (action) => S.session?.send({ t: 'action', action });
