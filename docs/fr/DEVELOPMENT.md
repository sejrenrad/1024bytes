# Le lancer, le tester, le publier

[English](../DEVELOPMENT.md) · **Français** · [Retour au README](../../README.fr.md)

Il faut Node.js 18 ou plus récent. Il n'y a pas d'étape de build : les pages sont en JavaScript natif (modules ES), HTML et CSS.

```sh
npm install
npm start            # http://localhost:8080, ou PORT=3000 npm start
npm test             # les règles, le jeu en ligne, robots contre robots
```

## Jouer en ligne avec des amis

Hébergez `server.js` là où Node tourne et partagez son adresse. Derrière un reverse proxy, autorisez l'upgrade WebSocket sur `/ws`. Sur un réseau domestique, `http://<adresse de l'ordinateur>:8080` suffit.

Le serveur fait autorité : un client ne reçoit que sa propre main et ce qui est public à la table.

Un joueur qui perd la connexion garde sa place, et un robot joue pour lui jusqu'à son retour. Si l'hôte s'absente plus de 20 secondes, un autre joueur prend son rôle ; celui qui a créé le salon le retrouve en revenant. Un salon vide dure 30 minutes.

## Le tester

`npm test` vérifie les règles une par une, les tours et le chrono d'une partie, joue en ligne contre un vrai serveur, et fait s'affronter des robots en contrôlant après chaque coup qu'aucune carte ne se perd ni ne se duplique.

`node test/levels.js` mesure l'écart entre les niveaux de robots, et `node test/hotline.js` fait de même pour la hotline. Pour la mise au point, `/?speed=0.1` accélère les robots en solo.

## Imprimer les cartes

`print.html` met les cartes en page, neuf par feuille A4, au format poker (63 × 88 mm), avec un aide-mémoire. Des cases ajoutent les cartes Hack et les dos, pour imprimer en recto verso. L'adresse peut aussi les cocher : `print.html?hacker&backs`.

## Les images

Le site et les README montrent des images du vrai jeu, dans des manches préparées à la main. GitHub les reprend à chaque envoi sur `main`, elles correspondent donc toujours au jeu : une image manquante ou vide arrête la construction. Elles ne sont pas dans le dépôt. Pour les voir avant un envoi, `node tools/screenshots.mjs` les met dans `screenshots/` ; il faut Chrome ou Chromium.

## Le publier

À chaque envoi sur `main`, GitHub Actions ([`build.yml`](../../.github/workflows/build.yml)) lance les tests, imprime les cartes dans un PDF, prend les images et met le site à jour. Le site est une page de présentation en anglais et en français (`site/`), avec le jeu en solo dans `play/`. `node tools/site.mjs` l'assemble dans `_site/` ; il n'est mis en ligne que si le dépôt est public.

Pour publier une mise à jour, augmentez `version` dans `package.json` et `package-lock.json`. Le jeu l'y lit, et l'affiche dans ses réglages et à la fin de ses règles. Le workflow publie tout seul la nouvelle version, avec le PDF. Ses notes sont le message du commit qui a changé la version.

Les parties en solo sont sauvegardées dans le navigateur. Si le format d'une sauvegarde change, augmentez `SAVE_VERSION` dans `public/js/session.js` et convertissez l'ancien format au même endroit, pour que personne ne perde sa partie.

## Où se trouve quoi

```
server.js              fichiers statiques et salons WebSocket
public/
  js/cards.js          les 123 cartes                      ┐
  js/engine.js         les règles, état en JSON pur        │
  js/contracts.js      les contrats                        │ partagés par
  js/events.js         les événements réseau               │ le navigateur
  js/files.js          les fichiers à envoyer              │ et le serveur
  js/bot.js            les robots                          │
  js/personas.js       leurs caractères et leurs répliques │
  js/commentary.js     le commentateur                     │
  js/host.js           mène la partie : tours, chrono      ┘
  js/session.js        partie solo, avec sa sauvegarde, ou en ligne
  js/app.js            relie les écrans à la session
  js/ui/               écrans, fenêtres, animations
  js/art/              cartes, emblèmes, machines, circuits, écrans LCD et à diodes
  css/                 base, accueil, table, fenêtres
  print.html           les cartes à imprimer
test/                  règles, parties en ligne, simulations
site/                  la page de présentation
tools/                 assemble le site, prend les images
```
