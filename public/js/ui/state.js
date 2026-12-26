// État partagé de la partie côté interface.

export const S = {
  view: null,      // dernière vue reçue du moteur
  session: null,   // LocalSession ou RemoteSession
  room: null,      // salon en ligne, sinon null
  youId: null,
  selected: null,  // id de la carte sélectionnée
  pair: false,     // la carte jumelle part avec la carte sélectionnée
  order: [],       // ordre des cartes choisi par le joueur
  advice: null,    // dernier conseil demandé {seq, action, why}
  lastPlay: null,  // dernière action marquante, pour le tableau de bord
};

export const isMyTurn = (v = S.view) => !!v && v.phase === 'play' && v.current === v.you;
export const canAct = (v = S.view) => isMyTurn(v) && !v.mustDraw;
export const cardById = (id, v = S.view) => v?.hand.find((c) => c.id === id) || null;
export const selectedCard = () => cardById(S.selected);
export const seatName = (i, v = S.view) => (i === v.you ? 'Vous' : v.players[i].name);

export const act = (action) => S.session?.send({ t: 'action', action });
