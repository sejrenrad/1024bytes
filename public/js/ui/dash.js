// Le tableau de bord : ce que je peux faire maintenant, et ce que fait la carte sélectionnée.

import { $, esc, canHover, plural } from './dom.js';
import { CARD_TYPES, FAMILIES, CATEGORY_LABEL } from '../cards.js';
import { CONTRACTS } from '../contracts.js';
import { SCORING } from '../engine.js';
import { ICONS } from '../art/icons.js';
import { emblemSVG } from '../art/emblems.js';
import { cardSVG, cardBackSVG } from '../art/card-art.js';
import { avatarSVG } from '../art/portraits.js';
import { S, act, canAct, isMyTurn, seatName, selectedCard } from './state.js';
import { play, discard, deselect } from './hand.js';
import { skipNotice } from './fx.js';

const N = (t) => CARD_TYPES[t].name;
/** Attaques qu'une botte arrête : « DENY, Throttle ». */
export const stoppedBy = (safety) => CARD_TYPES[safety].families.map((f) => N(FAMILIES[f].hazard)).join(', ');
const familyOf = (hazard) => Object.values(FAMILIES).find((f) => f.hazard === hazard);
const kbd = (k) => (canHover ? `<kbd>${k}</kbd>` : '');

/** Ce que fait une carte, en une phrase. */
export function cardEffect(type, gain) {
  const d = CARD_TYPES[type];
  if (d.cat !== 'distance') return d.effect;
  return `Transfère ${gain || d.value} bytes.${d.value === 256 ? ' Deux par manche au maximum.' : ''}`;
}

/** Ce que la carte contre, et ce qui la contre. `reconnect` : la reprise automatique est active. */
export function cardRelation(type, reconnect) {
  const d = CARD_TYPES[type];
  if (d.cat === 'hazard') return `La botte ${N(FAMILIES[d.family].safety)} l’arrête.`;
  if (type === 'allow') return reconnect ? 'À poser en début de manche et contre un DENY.' : 'À poser en début de manche, contre un DENY et après chaque réparation.';
  if (type === 'upgrade') return 'Il ne demande pas de nouvel ALLOW.';
  if (d.cat === 'remedy') return reconnect ? 'Et la connexion se rouvre aussitôt.' : 'Il faudra ensuite un ALLOW.';
  if (d.cat === 'safety') return 'Gardée en main, elle contre l’attaque : Hotfix, +300 points.';
  return '';
}

/** Pour une botte, ce qu'elle arrête et l'intérêt de la garder tiennent dans la même phrase quand la place manque. */
const safetyLine = (type) => `Arrête ${CARD_TYPES[type].families.map((f) => N(FAMILIES[f].hazard)).join(' et ')}<span class="roomy">${type === 'root' ? ', et remplace ALLOW' : ' pour toute la manche'}</span>.<span class="tight"> En main : Hotfix, +300 pts.</span>`;

/** Ce que cette botte change si je la pose maintenant : cela passe avant l'intérêt de la garder. */
function frees(type, v) {
  const me = v.players[v.you];
  const { families } = CARD_TYPES[type];
  const { code, hazard } = me.status;
  const gone = [];
  if (code === 'blocked' && families.includes(CARD_TYPES[hazard].family)) gone.push(N(hazard));
  if (me.limited && families.includes('speed')) gone.push(N('throttle'));
  const opens = code === 'waiting' ? type === 'root' : code === 'blocked' && gone.includes(N(hazard));
  if (!gone.length && !opens) return '';
  if (!gone.length) return 'Ouvre la connexion et vous protège de DENY et Throttle.';
  return `Annule ${gone.join(' et ')}${opens ? ', vous en protège et rouvre la connexion' : ' et vous en protège'}.`;
}

/** Ma situation quand quelque chose bloque mon transfert : ce qui le bloque, et la carte de ma main qui y répond (la botte d'abord). */
function situation(v) {
  const me = v.players[v.you];
  const held = (...types) => types.find((t) => v.hand.some((c) => c.type === t));
  if (me.status.code === 'blocked') {
    const f = familyOf(me.status.hazard);
    const fix = held(f.safety, f.remedy, 'ctrlz');
    return { icon: emblemSVG(me.status.hazard), lead: 'Bloqué :', text: `${N(me.status.hazard)}. ${fix ? `${N(fix)} l’annule.` : `Il faut ${N(f.remedy)}.`}` };
  }
  if (me.status.code === 'waiting') {
    const key = held('allow', 'root');
    return { icon: emblemSVG('closed'), text: `Connexion fermée : ${key ? `${key === 'allow' ? 'votre ' : ''}${N(key)} l’ouvre` : 'il vous faut un ALLOW'}.` };
  }
  if (me.limited) {
    const fix = held('root', 'upgrade', 'ctrlz');
    const { limitedFor: n } = me; // l'avantage d'un adversaire ne dure que quelques tours
    return { icon: emblemSVG('throttle'), text: `Débit bridé à 32 bytes par tour. ${fix ? `${N(fix)} l’annule.` : n ? `Encore ${n} tour${n > 1 ? 's' : ''}.` : 'Il faut Upgrade.'}` };
  }
  return null;
}

/** Mes bottes posées, avec ce qu'elles arrêtent. Un VPN arrête tout jusqu'à mon tour. */
function guards(v) {
  const me = v.players[v.you];
  const shields = me.safeties.map((s) => [s.type, stoppedBy(s.type)]);
  if (me.vpn) shields.unshift(['vpn', 'tout, jusqu’à votre tour']);
  if (shields.length >= 4) return '<p class="guards"><b>Vos quatre bottes sont posées :</b> plus aucune attaque ne vous touche.</p>';
  return shields.length ? `<p class="guards"><b>Sans effet sur vous</b>${shields.map(([t, what]) => `<span title="${N(t)}"><span class="sig">${emblemSVG(t)}</span>${esc(what)}</span>`).join('')}</p>` : '';
}

/** Un coup raconté en une phrase, du point de vue du joueur qui regarde. */
function tell(la, v) {
  const you = la.by === v.you;
  // Un robot a joué à la place d'un humain : on ne lui attribue pas ce coup sans le dire.
  const who = `${seatName(la.by, v)}${la.auto ? ` (${la.auto === 'late' ? 'temps écoulé' : 'absent'})` : ''}`;
  const verb = (mine, theirs) => `${who} ${you ? mine : theirs}`;
  const name = la.card && N(la.card.type);
  const foe = la.target != null && la.target !== la.by ? seatName(la.target, v) : '';
  const hitMe = !!foe && la.target === v.you;
  switch (la.type) {
    case 'pass': return `${verb('passez', 'passe')}${you ? '' : ' son tour'}.`;
    case 'discard': return `${verb('jetez', 'jette')} ${name}.`;
    case 'hotline': return `${verb('appelez', 'appelle')} la hotline et ${you ? 'recevez' : 'reçoit'} ${la.got ? N(la.got) : 'une carte'}.`;
    case 'captcha': return `${la.ok ? verb('passez', 'passe') : verb('ratez', 'rate')} le Captcha.`;
    case 'extension': return `${verb('relancez', 'relance')} jusqu’à 1024.`;
  }
  if (la.type !== 'play') return '';
  const shown = !S.flight; // tant que la carte est en vol, on ne dit pas ce qui va lui arriver
  // L'attaque est sur la vignette : la phrase nomme la botte.
  if (la.coupFourre && shown) return hitMe ? `Hotfix : votre ${N(la.coupFourre.type)} arrête l’attaque.` : `Hotfix de ${foe} : ${N(la.coupFourre.type)} arrête l’attaque.`;
  if (la.proxied && shown) return la.bounced ? `Proxy : ${name} revient sur ${you ? 'vous' : who}.` : `Proxy : ${hitMe ? 'vous arrêtez' : `${foe} arrête`} ${name}.`;
  if (la.gain) return `${verb('transférez', 'transfère')} ${la.pair && la.gain >= 2 * CARD_TYPES[la.card.type].value ? `deux fois ${la.gain / 2}` : la.gain} bytes.`;
  switch (la.card.type) {
    case 'ctrlz': return `${verb('annulez', 'annule')} ${N(la.undone)}.`;
    case 'phishing': {
      if (!shown) break; // la carte volée se découvre sur la table
      const what = la.stolen === true ? 'une carte' : N(la.stolen);
      return hitMe ? `${who} vous vole ${what}.` : `${verb('volez', 'vole')} ${what} à ${foe}.`;
    }
    case 'ddos': {
      const foes = la.hits.filter((i) => i !== v.you).map((i) => v.players[i].name);
      const them = foes.length > 2 || (foes.length > 1 && la.hits.includes(v.you)) ? `${foes.length} ${la.hits.includes(v.you) ? 'autres' : 'joueurs'}` : foes.join(' et ');
      return `${you ? 'Votre DDoS' : `DDoS de ${who}`} : ${[la.hits.includes(v.you) && 'vous', them].filter(Boolean).join(' et ')} hors ligne.`;
    }
    case 'loss': return hitMe ? `${who} vous fait perdre ${la.lost.v} bytes.` : `${verb('faites', 'fait')} perdre ${la.lost.v} bytes à ${foe}.`;
  }
  if (foe) return hitMe ? `${who} vous envoie ${name}.` : `${verb('envoyez', 'envoie')} ${name} à ${foe}.`;
  if (CARD_TYPES[la.card.type].cat === 'safety') return `${verb('posez', 'pose')} ${name}${you ? ` : +${SCORING.safety} points, et vous rejouez` : ' et rejoue'}.`;
  return `${verb('posez', 'pose')} ${name}.`;
}

/** Résumé de la dernière action, pour suivre le jeu des autres. */
function lastPlayLine(v) {
  const la = S.lastPlay;
  if (!la) return '';
  return `<p class="last">${la.card ? `<span class="thumb">${cardSVG(la.got || la.as || la.card.type)}</span>` : ''}<span>${esc(tell(la, v))}</span></p>`;
}

const btn = (action, label, cls = '', extra = '') => `<button class="btn ${cls}" data-act="${action}" ${extra}>${label}</button>`;
const SECONDS = '<span class="secs num"></span>'; // temps restant, tenu à jour par tick()

/** Question avant un geste qu'on ne rattrape pas. */
function question(v, card) {
  if (S.ask === 'hotline' && v.canHotline) {
    return `<div class="dash-text"><h2>Un seul appel<span class="per"> par manche</span>${SECONDS}</h2><p>Une carte au hasard contre ${v.supportCard ? esc(N(v.supportCard)) : 'la première venue'}<span class="per">, et fin du tour</span>.<span class="roomy"> Vos bottes ne risquent rien.</span></p></div>
      <div class="dash-actions">${btn('cancel', 'Annuler')}${btn('call', `${ICONS.phone}Appeler`, 'btn-go')}</div>`;
  }
  if (S.ask === 'discard' && card && canAct(v)) {
    return `<div class="dash-text"><h2>Jeter cette botte ?${SECONDS}</h2><p>Posée, ${esc(N(card.type))} vaut ${SCORING.safety} points et vous fait rejouer.<span class="roomy"> À la corbeille, elle ne sert plus à rien.</span></p></div>
      <div class="dash-actions">${btn('cancel', 'La garder', 'btn-go')}${btn('throw', `${ICONS.trash}Jeter`)}</div>`;
  }
  return '';
}

/** Une carte Transfert qui termine : le dire, et dire ce que coûte un surplus. */
function finishing(card, v) {
  const value = CARD_TYPES[card.type].value;
  if (!card.gain || card.gain < v.goal - v.players[v.you].total) return '';
  if (value > card.gain && v.contracts.some((c) => c.id === 'exact' && c.by == null)) return `Elle termine votre transfert, sans le contrat ${CONTRACTS.exact.name}.`;
  return value > card.gain ? `Elle termine votre transfert : ${card.gain} bytes suffisent, le reste est perdu.` : 'Elle termine votre transfert.';
}

function render(v) {
  const card = selectedCard();
  if (S.offline) return `<div class="dash-text"><h2 class="wait">Connexion perdue</h2><p>Nouvelle tentative en cours. Votre place et vos cartes sont gardées.</p>${lastPlayLine(v)}</div>`;
  const asked = question(v, card);
  if (asked) return asked;
  // Tant que le coup d'un autre est en vol, ma situation reste celle d'avant et mon tour n'est pas annoncé.
  const own = S.flight || v;
  const now = situation(own);
  const note = now ? `<p class="now ${canAct(v) ? 'must' : ''}"><span class="sig">${now.icon}</span><span>${now.lead ? `<i>${now.lead}</i> ` : ''}${esc(now.text)}</span></p>` : '';
  const mustDraw = isMyTurn(v) && v.mustDraw;
  if (S.flight && (!card || mustDraw)) return `<div class="dash-text"><h2 class="wait">${S.lastPlay.by === v.you ? 'Vous jouez' : `${esc(v.players[S.lastPlay.by].name)} joue`}</h2>${lastPlayLine(v)}${note}${guards(own)}</div>`;
  if (mustDraw) {
    return `<div class="dash-text"><h2>À vous${SECONDS}</h2>${lastPlayLine(v) || '<p>Commencez par piocher une carte.</p>'}${note}${guards(v)}</div>
      <div class="dash-actions">${btn('draw', `Piocher ${kbd('Espace')}`, 'btn-go')}</div>`;
  }
  if (!card) {
    if (canAct(v)) {
      const left = v.goal - v.players[v.you].total;
      // Rien à jouer, sauf peut-être une botte qui ne débloque rien : le titre dit ce qu'il reste à faire.
      const lit = v.hand.filter((c) => c.targets.length);
      const bottes = lit.filter((c) => CARD_TYPES[c.type].cat === 'safety');
      const stuck = lit.length === bottes.length && !bottes.some((c) => frees(c.type, v));
      const hint = stuck && bottes.length ? `Ou posez ${bottes.length > 1 ? 'une' : 'votre'} botte : +${SCORING.safety} points, et vous rejouez.` : `Connexion ouverte : encore ${left} bytes à transférer.`;
      return `<div class="dash-text"><h2>${!stuck ? 'À vous de jouer' : v.canPass ? 'Jetez ou passez' : 'Jetez une carte'}${SECONDS}</h2>${note || `<p class="idle">${hint}</p>`}${guards(v)}</div>
        <div class="dash-actions">${v.canPass ? btn('pass', `${ICONS.pass}Passer`) : ''}${v.canHotline ? btn('hotline', `${ICONS.phone}Hotline`, '', 'title="Un seul appel par manche : vous laissez une carte au hasard et le support vous trouve la bonne"') : ''}</div>`;
    }
    const who = v.players[v.current];
    const mineNow = v.current === v.you;
    const title = {
      play: `${who.name} joue`,
      captcha: mineNow ? 'Test anti-robot' : `${who.name} passe un Captcha`,
      extension: mineNow ? 'Objectif atteint' : `${who.name} hésite : Overclocking ?`,
    }[v.phase] || 'Manche terminée';
    return `<div class="dash-text"><h2 class="wait">${esc(title)}</h2>${lastPlayLine(v)}${note}${guards(v)}</div>`;
  }
  const d = CARD_TYPES[card.type];
  const mine = canAct(v);
  const freed = d.cat === 'safety' ? frees(card.type, v) : '';
  const rel = freed ? `+${SCORING.safety} points, et vous rejouez.` : finishing(card, v) || cardRelation(card.type, v.config.reconnect);
  const why = mine && !card.targets.length;
  const foes = card.targets.filter((t) => t !== v.you);
  let actions = '';
  if (mine) {
    const self = card.targets.includes(v.you);
    if (self && S.pair) actions += btn('play', `Agréger : ${card.pairGain} bytes`, 'btn-go', `data-target="${v.you}"`);
    else if (self) {
      const me = v.players[v.you];
      const undo = card.type === 'ctrlz' && N(me.status.hazard || 'throttle'); // ce que Ctrl+Z annulerait
      actions += btn('play', card.gain ? `<span class="wide">Transférer ${card.gain}</span><span class="narrow">Jouer</span>` : undo ? `<span class="nm">Annuler ${esc(undo)}</span>` : 'Jouer', 'btn-go', `data-target="${v.you}"`);
      if (card.pair) actions += btn('bond', `${ICONS.bond}Les deux : ${card.pairGain}`);
    }
    actions += foes.map((t) => btn('play', `<span class="face">${avatarSVG(v.players[t].avatar)}</span><span class="nm">${esc(v.players[t].name)}</span>`, d.cat === 'hazard' ? 'btn-red' : 'btn-go', `data-target="${t}" aria-label="Viser ${esc(v.players[t].name)}"`)).join('');
    actions += btn('discard', `${ICONS.trash}<span class="nm">Jeter</span>`, '', 'aria-label="Jeter la carte"');
  }
  return `<button class="dash-x" data-act="cancel" aria-label="Désélectionner la carte">${ICONS.x}</button>
    <div class="dash-text"><h2 class="named">${esc(d.name)}${SECONDS}<small class="cat cat-${d.cat}">${CATEGORY_LABEL[d.cat]}</small></h2>
      <p>${why ? `<strong class="why">${esc(card.reason || 'Injouable pour l’instant.')}</strong>` : d.cat === 'safety' ? freed || safetyLine(card.type) : `<span class="sub">${esc(d.sub)}</span> ${esc(cardEffect(card.type, card.gain))}`}</p>${rel && !why ? `<p class="rel">${esc(rel)}</p>` : ''}</div>
    <div class="dash-actions${foes.length > 2 ? ' crowd' : card.pair && !S.pair ? ' duo' : ''}">${actions}</div>`;
}

let heldUntil = 0; // un double clic sur « Piocher » ne doit pas tomber sur le bouton qui prend sa place

export function renderDash() {
  const el = $('#dash');
  const html = render(S.view);
  if (el.dataset.h === html) return;
  el.dataset.h = html;
  $('#console').classList.toggle('picked', !!selectedCard());
  const focused = el.contains(document.activeElement) && document.activeElement !== el ? document.activeElement.dataset.act : null;
  const drawing = !!$('[data-act="draw"]', el);
  el.innerHTML = html;
  if (drawing && !$('[data-act="draw"]', el)) heldUntil = performance.now() + 450;
  // Le clavier garde sa place sur la même action. Jamais sur une autre : la touche suivante la déclencherait.
  if (focused) ($(`[data-act="${focused}"]`, el) || el).focus({ preventScroll: true });
  fit();
  tick();
}

/** Quand la place manque, mes protections se resserrent sur une ligne, puis passent avant ce que la table montre déjà. */
function fit() {
  const text = $('#dash .dash-text');
  const guard = text && $('.guards', text);
  if (!guard) return;
  text.classList.remove('slim', 'short');
  for (const step of ['slim', 'short']) {
    if (guard.offsetLeft - text.offsetLeft < text.clientWidth) return; // une ligne en trop passe dans une colonne cachée
    text.classList.add(step);
  }
}

/** Secondes qu'il me reste, affichées dans le titre quand le temps presse (en ligne). */
function tick() {
  const el = $('#dash .secs');
  if (!el) return;
  const s = S.deadline ? Math.max(0, Math.ceil((S.deadline - performance.now()) / 1000)) : Infinity;
  const text = s <= 20 ? `${s} s` : '';
  if (el.textContent !== text) el.textContent = text;
}

/** Pioche et corbeille. `hold` garde l'ancienne corbeille tant qu'une carte est en vol. */
export function renderPiles(v = S.view) {
  const deck = $('#deck');
  const ready = isMyTurn(v) && v.mustDraw;
  deck.classList.toggle('ready', ready);
  deck.disabled = !ready;
  deck.dataset.left = v.deckCount;
  deck.setAttribute('aria-label', ready ? 'Piocher une carte' : `Pioche : ${plural(v.deckCount, 'carte')}`);
  const again = v.maxReshuffles - v.reshuffles;
  deck.title = `${plural(v.deckCount, 'carte')} dans la pioche. ${again ? `La corbeille peut encore être recyclée ${again} fois.` : 'La corbeille ne sera plus recyclée.'}`;
  if (!deck.firstChild) deck.innerHTML = `<span class="pc">${cardBackSVG()}</span><span class="pl"><span>Pioche </span><b class="num"></b></span>`;
  $('b', deck).textContent = v.deckCount || 'vide';
  deck.classList.toggle('empty', !v.deckCount);
  const bin = $('#bin');
  const key = v.discardTop || '';
  if (bin.dataset.k !== key || !bin.firstChild) {
    bin.dataset.k = key;
    bin.innerHTML = `<span class="pc">${v.discardTop ? cardSVG(v.discardTop) : `<span class="hole">${ICONS.trash}</span>`}</span><span class="pl"><span>Corbeille </span><b class="num"></b></span>`;
  }
  $('b', bin).textContent = v.discardCount || '';
  const canDrop = canAct(v) && !!S.selected;
  bin.classList.toggle('armed', canDrop);
  bin.disabled = !canDrop;
  bin.setAttribute('aria-label', canDrop ? 'Jeter la carte sélectionnée' : `Corbeille : ${plural(v.discardCount, 'carte')}`);
}

let drawPending = 0;
export const clearDrawPending = () => { drawPending = 0; };
export function drawCard() {
  const v = S.view;
  // Un double clic ne doit pas piocher deux fois avant la réponse.
  if (!isMyTurn(v) || !v.mustDraw || drawPending === v.seq) return;
  drawPending = v.seq;
  skipNotice(); // piocher, c'est avoir fini de lire
  act({ type: 'draw' });
}

export const pass = () => { if (canAct() && S.view.canPass) { S.selected = null; act({ type: 'pass' }); } };

export function initDash() {
  $('#dash').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || (e.isTrusted && performance.now() < heldUntil)) return;
    const card = selectedCard();
    switch (b.dataset.act) {
      case 'draw': drawCard(); break;
      case 'pass': pass(); break;
      case 'hotline': S.selected = null; S.ask = 'hotline'; renderDash(); break;
      case 'call': if (S.view.canHotline) { S.ask = null; act({ type: 'hotline' }); } break;
      case 'play': if (card) play(card.id, Number(b.dataset.target), S.pair ? card.pair : undefined); break;
      case 'bond': if (card) play(card.id, S.view.you, card.pair); break;
      case 'discard': if (card) discard(card.id); break;
      case 'throw': if (card) discard(card.id, true); break;
      case 'cancel': deselect(); break;
    }
  });
  setInterval(tick, 500);
  new ResizeObserver(fit).observe($('#dash'));
  $('#deck').addEventListener('click', drawCard);
  $('#bin').addEventListener('click', () => { if (S.selected && canAct()) discard(S.selected); });
}
