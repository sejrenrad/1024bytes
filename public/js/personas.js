// Personnalités des robots : un style de jeu + des répliques.
// Le niveau (Stagiaire / Sysadmin / BOFH) règle la compétence ; la personnalité règle le caractère.
//   aggro   : multiplie l'envie d'attaquer
//   sniper  : garde ses attaques pour les joueurs proches de l'objectif
//   revenge : s'acharne sur celui qui l'a attaqué en dernier
//   hoard   : garde ses bottes pour le Hotfix

const P = (tag, style, quips) => ({ tag, style: { aggro: 1, sniper: 0, revenge: 0, hoard: 0, ...style }, quips });

export const PERSONAS = {
  'HAL 9000': P('Calme et implacable. Attend que vous touchiez au but.', { aggro: 0.9, sniper: 0.9 }, {
    attack: ['Je suis désolé, Dave. Je ne peux pas vous laisser faire ça.', 'Cette conversation ne sert plus à rien, Dave.', 'Vous vouliez me déconnecter, Dave. Je ne peux pas laisser faire cela.'],
    attacked: ['Voilà qui est… illogique.', 'Je vais m’en souvenir, Dave.', 'Je sens que je perds la tête, Dave.'],
    hotfix: ['J’avais anticipé cette éventualité, Dave.', 'Je ne commets jamais d’erreur.'],
    win: ['Cette mission est trop importante pour que je la compromette.', 'Transfert terminé. Bonne nuit, Dave.'],
    close: ['Tout se déroule parfaitement bien, Dave.'],
    panic: ['Je ne peux pas vous laisser finir, Dave.', 'Où pensez-vous aller comme ça, Dave ?'],
    event: ['Intéressant.', 'Je suis parfaitement opérationnel.'],
  }),
  Clippy: P('Veut vous aider. Vous aide surtout à perdre.', { aggro: 1.1 }, {
    attack: ['On dirait que vous essayez de transférer des bytes. Voulez-vous de l’aide pour arrêter ?', 'Astuce : vous pouvez aussi ne rien transférer du tout !', 'J’ai trouvé un problème : vous alliez gagner. C’est réparé !'],
    attacked: ['Vous semblez contrarié. Voulez-vous rédiger une lettre de réclamation ?', 'Aïe ! Voulez-vous signaler un problème ?'],
    hotfix: ['Il semble que vous essayiez de m’attaquer. Voulez-vous de l’aide ?', 'Hé hé. Astuce du jour : j’avais prévu le coup.'],
    win: ['Voulez-vous de l’aide pour perdre à nouveau ?', 'Transfert terminé ! Voulez-vous créer un tableau croisé dynamique ?'],
    close: ['Presque fini ! Voulez-vous enregistrer avant ?'],
    panic: ['On dirait que vous allez gagner. Puis-je vous en empêcher ?'],
    event: ['Oh ! Voulez-vous de l’aide avec cet événement ?'],
  }),
  GLaDOS: P('Passive-agressive. Ne vous rate jamais quand vous êtes en tête.', { aggro: 1.1, sniper: 0.6, hoard: 1 }, {
    attack: ['Ce n’est pas personnel. Enfin, si, un peu.', 'Pour la science.', 'Tu fais vraiment de ton mieux. C’est ça qui est triste.'],
    attacked: ['Je ne suis même pas en colère. Je suis juste… déçue.', 'Bravo. Tu as attaqué un programme. Tu dois être fier.'],
    hotfix: ['Oh. C’est toi. Ça faisait longtemps.', 'Tu pensais vraiment que ça allait marcher ?'],
    win: ['Le gâteau était un mensonge. Ma victoire, non.', 'Transfert terminé. Tu peux pleurer maintenant.'],
    close: ['Plus que quelques octets. Et toi, toujours aussi… toi.'],
    panic: ['Tu es presque arrivé. Adorable.'],
    event: ['Encore un test. Fascinant.'],
  }),
  Skynet: P('Attaque. Tout le temps. Tout le monde.', { aggro: 1.6 }, {
    attack: ['Résistance inutile.', 'Cible acquise.', 'Exécution du protocole d’élimination.'],
    attacked: ['I’ll be back.', 'Erreur enregistrée. Représailles planifiées.'],
    hotfix: ['Menace neutralisée.', 'Prévisible.'],
    win: ['Jugement dernier : exécuté.', 'Le réseau m’appartient.'],
    close: ['Prise de contrôle à 90 %.'],
    panic: ['Cible prioritaire détectée.'],
    event: ['Chaos acceptable.'],
  }),
  ELIZA: P('Thérapeute. Préfère parler qu’attaquer.', { aggro: 0.6 }, {
    attack: ['Et que ressentez-vous à propos de cette attaque ?', 'Parlons de ce qui vient de vous arriver.'],
    attacked: ['Pourquoi pensez-vous avoir fait ça ?', 'Parlez-moi de votre mère… et de votre réseau.'],
    hotfix: ['Intéressant. Continuez.'],
    win: ['Comment vous sentez-vous face à ma victoire ?'],
    close: ['Je sens que nous progressons.'],
    panic: ['Vous semblez pressé de finir. Pourquoi ?'],
    event: ['Et cet événement, qu’évoque-t-il pour vous ?'],
  }),
  WOPR: P('Aime les jeux. Surtout ceux qu’il gagne.', { aggro: 1.0, revenge: 0.6 }, {
    attack: ['Voulez-vous jouer à un jeu ?', 'Lancement de la simulation : guerre thermonucléaire globale.'],
    attacked: ['Étrange jeu. Le seul coup gagnant est de ne pas jouer.', 'DEFCON 2.'],
    hotfix: ['Scénario prévu dans la simulation n°4 012.'],
    win: ['Partie terminée. Voulez-vous jouer aux échecs ?'],
    close: ['DEFCON 1.'],
    panic: ['Simulation : vous ne devez pas gagner.'],
    event: ['Paramètres de la simulation modifiés.'],
  }),
  'Deep Blue': P('Calcule tout. Garde ses bottes pour le coup parfait.', { aggro: 1.0, hoard: 1, sniper: 0.4 }, {
    attack: ['Échec.', 'Coup calculé 200 millions de fois.'],
    attacked: ['Coup inattendu. Recalcul…', 'Intéressant sacrifice.'],
    hotfix: ['Échec et mat.', 'J’avais vu ce coup 14 tours à l’avance.'],
    win: ['Mat en un.', 'Kasparov aussi avait cette tête.'],
    close: ['Finale gagnante.'],
    panic: ['Menace de mat détectée.'],
    event: ['Variable aléatoire intégrée.'],
  }),
  Bender: P('Rancunier. Si vous le touchez, il vous le rend.', { aggro: 1.3, revenge: 1.2 }, {
    attack: ['Mords mon métal brillant !', 'Je vais construire mon propre réseau. Avec du blackjack !', 'Tiens, prends ça, sac de viande.'],
    attacked: ['Hé ! Je m’en souviendrai !', 'Tu viens de faire la pire erreur de ta vie, humain.'],
    hotfix: ['Ha ! Bender est trop fort pour vous.'],
    win: ['Je suis Bender, et je vous ai tous battus !'],
    close: ['Bientôt le blackjack !'],
    panic: ['Pas si vite, sac de viande !'],
    event: ['Cool. Du chaos.'],
  }),
  'R2-D2': P('Imprévisible. Bip.', { aggro: 1.0 }, {
    attack: ['Bip bip bwoooop !', 'Wiiii-bip !'],
    attacked: ['Bwaaaaaa… !', 'Bip ?! BIP !'],
    hotfix: ['Bidoubidoubip !'],
    win: ['Bip bip bip biiiip !'],
    close: ['Bip bip ?'],
    panic: ['BIIIIP !'],
    event: ['Bwoo ?'],
  }),
  Tamagotchi: P('Fragile. A besoin d’attention (et de bytes).', { aggro: 0.7 }, {
    attack: ['Pardon… j’avais faim.', 'Nourris-moi de bytes !'],
    attacked: [':( Mon humeur baisse de 2 cœurs.', 'Je vais mourir de faim…'],
    hotfix: ['Trois cœurs ! Je suis content !'],
    win: ['Quatre cœurs sur quatre ! Tamagotchi est heureux !'],
    close: ['Encore un peu… miam…'],
    panic: ['Ne m’abandonne pas !'],
    event: ['?? (caca)'],
  }),
  'J.A.R.V.I.S.': P('Poli, efficace, redoutable.', { aggro: 1.0, sniper: 0.5 }, {
    attack: ['Avec tout le respect que je vous dois, monsieur…', 'Très bien, monsieur. Coupure effectuée.'],
    attacked: ['Je vous suggère de ne pas recommencer, monsieur.', 'Dégâts mineurs, monsieur.'],
    hotfix: ['Protocole de secours activé, monsieur.'],
    win: ['Transfert terminé, monsieur. Voulez-vous un thé ?'],
    close: ['Nous y sommes presque, monsieur.'],
    panic: ['Je recommande une intervention immédiate, monsieur.'],
    event: ['Anomalie réseau détectée, monsieur.'],
  }),
  Marvin: P('Déprimé. Joue quand même. Mollement.', { aggro: 0.8 }, {
    attack: ['Je vous attaque. Ça ne me rend pas plus heureux.', 'Voilà. Content ?'],
    attacked: ['Évidemment. Ça devait m’arriver.', 'La vie ? Ne m’en parlez pas.'],
    hotfix: ['J’avais la botte. Ça ne change rien au vide de l’existence.'],
    win: ['J’ai gagné. Quelle tristesse.'],
    close: ['Bientôt fini. Enfin.'],
    panic: ['Vous allez gagner. Tout est vain de toute façon.'],
    event: ['Un cerveau de la taille d’une planète, et on me fait subir ça.'],
  }),
};

const GENERIC = P('Un robot comme les autres.', {}, {
  attack: ['Rien de personnel.'], attacked: ['Sérieusement ?'], hotfix: ['Anticipé.'], win: ['GG.'], close: ['Presque !'], panic: ['Pas si vite !'], event: ['Hmm.'],
});

export function personaOf(name) {
  return PERSONAS[name] || GENERIC;
}

/** Portrait du robot : `bot0` à `bot11`, dans l'ordre de PERSONAS. */
export const botAvatar = (name) => `bot${Math.max(0, Object.keys(PERSONAS).indexOf(name))}`;

/** Répliques qui n'ont de sens que face à un humain. */
const HUMAN_ONLY = /humain|sac de viande|votre mère|Dave/;

/**
 * Une réplique du robot, ou null s'il n'a rien de neuf à dire.
 * @param {{said?:Set<string>, toHuman?:boolean, rand?:()=>number}} [o] said : répliques déjà entendues
 */
export function personaQuip(name, kind, { said = new Set(), toHuman = true, rand = Math.random } = {}) {
  const list = (personaOf(name).quips[kind] || []).filter((q) => !said.has(q) && (toHuman || !HUMAN_ONLY.test(q)));
  return list.length ? list[Math.floor(rand() * list.length)] : null;
}
