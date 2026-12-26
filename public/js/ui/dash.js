// Le tableau de bord : ce que je peux faire maintenant, et ce que fait la carte sélectionnée.

import { $, esc, canHover, plural } from './dom.js';
import { CARD_TYPES, FAMILIES, CATEGORY_LABEL } from '../cards.js';
import { ICONS } from '../art/icons.js';
import { emblemSVG } from '../art/emblems.js';
import { cardSVG, cardBackSVG } from '../art/card-art.js';
import { avatarSVG } from '../art/portraits.js';
import { S, act, canAct, isMyTurn, seatName, selectedCard, cardById } from './state.js';
import { play, discard, deselect } from './hand.js';

const N = (t) => CARD_TYPES[t].name;
const familyOf = (hazard) => Object.values(FAMILIES).find((f) => f.hazard === hazard);
const kbd = (k) => (canHover ? `<kbd>${k}</kbd>` : '');

/** Ce que fait une carte, en une phrase. */
export function cardEffect(type, gain) {
  const d = CARD_TYPES[type];
  if (d.cat !== 'distance') return d.effect;
  return `Transfère ${gain || d.value} bytes.${d.value === 256 ? ' Deux par manche au maximum.' : ''}`;
}

/** Ce que la carte contre, et ce qui la contre. */
export function cardRelation(type) {
  const d = CARD_TYPES[type];
  if (d.cat === 'hazard') { const f = FAMILIES[d.family]; return `Réparé par ${N(f.remedy)}. Sans effet sur ${N(f.safety)}.`; }
  if (type === 'allow') return 'À poser en début de manche, contre un DENY et après chaque réparation.';
  if (type === 'upgrade') return 'Votre connexion reste ouverte.';
  if (d.cat === 'remedy') return 'Il faudra ensuite un ALLOW pour reprendre.';
  if (d.cat === 'safety') return 'Gardée en main, elle part en Hotfix si l’on vous attaque : +300 points.';
  return '';
}

/** Ma situation quand quelque chose bloque mon transfert. */
function situation(v) {
  const me = v.players[v.you];
  const has = (t) => v.hand.some((c) => c.type === t);
  if (me.status.code === 'blocked') {
    const f = familyOf(me.status.hazard);
    const fix = has(f.remedy) ? `Jouez ${N(f.remedy)}.` : has(f.safety) ? `Posez votre botte ${N(f.safety)}.` : has('ctrlz') ? 'Jouez Ctrl+Z.' : `Il vous faut ${N(f.remedy)}.`;
    return { icon: emblemSVG(me.status.hazard), text: `Bloqué : ${N(me.status.hazard)}. ${fix}` };
  }
  if (me.status.code === 'waiting') return { icon: emblemSVG('closed'), text: has('allow') ? 'Connexion fermée : posez votre ALLOW pour l’ouvrir.' : 'Connexion fermée : il vous faut un ALLOW pour l’ouvrir.' };
  if (me.limited) return { icon: emblemSVG('throttle'), text: has('upgrade') ? 'Débit bridé à 32 bytes par tour. Jouez Upgrade pour le libérer.' : 'Débit bridé : seules les cartes 16 et 32 passent.' };
  return null;
}

/** Résumé de la dernière action, pour suivre le jeu des autres. */
function lastPlayLine(v) {
  const la = S.lastPlay;
  if (!la) return '';
  const who = seatName(la.by, v);
  const you = la.by === v.you;
  const to = la.target != null && la.target !== la.by ? (la.target === v.you ? 'vous' : v.players[la.target].name) : '';
  let text = '';
  if (la.type === 'pass') text = you ? 'Vous passez.' : `${who} passe.`;
  else if (la.type === 'discard') text = `${who} ${you ? 'jetez' : 'jette'} ${N(la.card.type)}.`;
  else if (la.type === 'hotline') text = `${who} ${you ? 'appelez' : 'appelle'} la hotline.`;
  else if (la.type === 'captcha') text = la.ok ? `${who} ${you ? 'passez' : 'passe'} le Captcha.` : `${who} ${you ? 'ratez' : 'rate'} le Captcha.`;
  else if (la.type === 'extension') text = `${who} ${you ? 'relancez' : 'relance'} jusqu’à 1024.`;
  else if (la.type === 'play') {
    text = la.gain ? `${who} ${you ? 'transférez' : 'transfère'} ${la.gain} bytes.`
      : to ? (to === 'vous' ? `${who} vous envoie ${N(la.card.type)}.` : `${who} ${you ? 'envoyez' : 'envoie'} ${N(la.card.type)} à ${to}.`) : `${who} ${you ? 'posez' : 'pose'} ${N(la.card.type)}.`;
  }
  return `<p class="last">${la.card ? `<span class="thumb">${cardSVG(la.as || la.card.type)}</span>` : ''}<span>${esc(text)}</span></p>`;
}

const btn = (action, label, cls = '', extra = '') => `<button class="btn ${cls}" data-act="${action}" ${extra}>${label}</button>`;

function adviceHTML(v) {
  const a = S.advice?.action;
  if (!a) return '';
  const card = cardById(a.cardId);
  const what = a.type === 'play' ? (a.pairId ? `Agrégez vos deux ${N(card.type)}` : card.targets.length > 1 || a.target !== v.you ? `${N(card.type)} contre ${v.players[a.target].name}` : `Jouez ${N(card.type)}`)
    : a.type === 'discard' ? `Jetez ${N(card.type)}` : a.type === 'pass' ? 'Passez votre tour' : 'Appelez la hotline';
  return `<div class="dash-text"><h2>${esc(what)}</h2><p>${esc(S.advice.why || '')}</p></div>
    <div class="dash-actions">${btn('follow', 'Suivre<span class="tail"> le conseil</span>', 'btn-go')}${btn('cancel', 'Non merci')}</div>`;
}

function render(v) {
  const card = selectedCard();
  if (v.phase === 'play' && isMyTurn(v) && v.mustDraw) {
    return `<div class="dash-text"><h2>À vous</h2><p>Commencez par piocher une carte.</p></div>
      <div class="dash-actions">${btn('draw', `Piocher ${kbd('Espace')}`, 'btn-go')}</div>`;
  }
  if (S.advice && canAct(v)) return adviceHTML(v);
  if (!card) {
    const now = situation(v);
    const note = now ? `<p class="now"><span class="sig">${now.icon}</span><span>${esc(now.text)}</span></p>` : '';
    if (canAct(v)) {
      const left = v.goal - v.players[v.you].total;
      return `<div class="dash-text"><h2>À vous de jouer</h2>${note || `<p>La connexion est ouverte : il vous reste ${left} bytes à transférer.</p>`}</div>
        <div class="dash-actions">${v.copilot === false ? '' : btn('advice', `${ICONS.bulb}Conseil`)}${v.canPass ? btn('pass', `${ICONS.pass}Passer`) : ''}${v.canHotline ? btn('hotline', `${ICONS.phone}Hotline`, '', 'title="Une carte au hasard part au support, qui vous dépannera peut-être"') : ''}</div>`;
    }
    const who = v.players[v.current];
    const mineNow = v.current === v.you;
    const title = {
      play: `${who.name} joue`,
      captcha: mineNow ? 'Test anti-robot' : `${who.name} passe un Captcha`,
      extension: mineNow ? 'Objectif atteint' : `${who.name} hésite : Overclocking ?`,
    }[v.phase] || 'Manche terminée';
    return `<div class="dash-text"><h2 class="wait">${esc(title)}</h2>${lastPlayLine(v)}${note}</div>`;
  }
  const d = CARD_TYPES[card.type];
  const mine = canAct(v);
  const rel = cardRelation(card.type);
  const why = mine && !card.targets.length;
  const foes = card.targets.filter((t) => t !== v.you);
  let actions = '';
  if (mine) {
    const self = card.targets.includes(v.you);
    if (self && S.pair) actions += btn('play', `Agréger : ${card.gain * 2} bytes`, 'btn-go', `data-target="${v.you}"`);
    else if (self) {
      actions += btn('play', card.gain ? `<span class="wide">Transférer ${card.gain}</span><span class="narrow">Jouer</span>` : 'Jouer', 'btn-go', `data-target="${v.you}"`);
      if (card.pair) actions += btn('bond', `${ICONS.bond}Les deux : ${card.gain * 2}`);
    }
    actions += foes.map((t) => btn('play', `<span class="face">${avatarSVG(v.players[t].avatar)}</span><span class="nm">${esc(v.players[t].name)}</span>`, d.cat === 'hazard' ? 'btn-red' : 'btn-go', `data-target="${t}" aria-label="Viser ${esc(v.players[t].name)}"`)).join('');
    actions += btn('discard', `${ICONS.trash}<span class="nm">Jeter</span>`, '', 'aria-label="Jeter la carte"');
  }
  return `<button class="dash-x" data-act="cancel" aria-label="Désélectionner la carte">${ICONS.x}</button>
    <div class="dash-text"><h2 class="named">${esc(d.name)}<small class="cat cat-${d.cat}">${CATEGORY_LABEL[d.cat]}</small></h2>
      <p><span class="sub">${esc(d.sub)}</span> ${why ? `<strong class="why">${esc(card.reason || 'Injouable pour l’instant.')}</strong>` : esc(cardEffect(card.type, card.gain))}</p>${rel && !why ? `<p class="rel">${esc(rel)}</p>` : ''}</div>
    <div class="dash-actions${foes.length > 2 ? ' crowd' : card.pair && !S.pair ? ' duo' : ''}">${actions}</div>`;
}

export function renderDash() {
  const el = $('#dash');
  const html = render(S.view);
  if (el.dataset.h === html) return;
  el.dataset.h = html;
  $('#console').classList.toggle('picked', !!selectedCard());
  const hadFocus = el.contains(document.activeElement) ? document.activeElement.dataset.act : null;
  el.innerHTML = html;
  if (hadFocus) (el.querySelector(`[data-act="${hadFocus}"]`) || el.querySelector('.btn'))?.focus({ preventScroll: true });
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
  act({ type: 'draw' });
}

export const askAdvice = () => { if (canAct() && S.view.copilot !== false) S.session.send({ t: 'advice' }); };
export const pass = () => { if (canAct() && S.view.canPass) { S.selected = null; S.advice = null; act({ type: 'pass' }); } };

export function initDash() {
  $('#dash').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const card = selectedCard();
    switch (b.dataset.act) {
      case 'draw': drawCard(); break;
      case 'advice': askAdvice(); break;
      case 'pass': pass(); break;
      case 'hotline': if (S.view.canHotline) { S.selected = null; act({ type: 'hotline' }); } break;
      case 'play': if (card) play(card.id, Number(b.dataset.target), S.pair ? card.pair : undefined); break;
      case 'bond': if (card) play(card.id, S.view.you, card.pair); break;
      case 'discard': if (card) discard(card.id); break;
      case 'cancel': deselect(); break;
      case 'follow': { const a = S.advice?.action; S.advice = null; S.selected = null; if (a) act(a); break; }
    }
  });
  $('#deck').addEventListener('click', drawCard);
  $('#bin').addEventListener('click', () => { if (S.selected && canAct()) discard(S.selected); });
}
