# Le lancer, le tester, le publier

[English](../DEVELOPMENT.md) · **Français** · [Retour au README](../../README.fr.md)

Il faut Node.js 18 ou plus récent. Il n'y a pas d'étape de build : le client est en JavaScript natif (modules ES) et les cartes sont dessinées en SVG par le code, sans aucun fichier image.

```sh
npm install
npm start            # http://localhost:8080, ou PORT=3000 npm start
npm test             # robots contre robots
```

## Jouer en ligne avec des amis

Hébergez le serveur sur n'importe quel hébergeur Node (Render, Fly.io, un VPS…) et partagez son adresse. Derrière un reverse proxy, il faut autoriser l'upgrade WebSocket sur `/ws`.

Le serveur fait autorité : chaque client ne reçoit que sa propre main, et ce qui est public à la table.

## Le tester

`npm test` joue des milliers de manches entre robots et vérifie après chaque coup que la partie reste cohérente. Ces simulations ont aussi servi à régler les objectifs. Avec le recyclage de la corbeille, plus de 95 % des manches vont au bout. À quatre joueurs en chacun pour soi, viser 1024 bytes n'en termine que 72 %, d'où l'objectif de 768 avec allonge.

Les probabilités de la hotline se règlent dans `HOTLINE` (`public/js/engine.js`), et `node test/hotline.js` mesure les résultats. `node test/levels.js` compare les niveaux des robots.

Pour la mise au point, `/?speed=0.1` accélère les robots en solo.

## Imprimer les cartes

`print.html` met en page les 106 cartes au format poker (63 × 88 mm), neuf par page A4. Des cases ajoutent les dos et les cartes de hacker.

## Le publier

À chaque envoi sur `main`, GitHub Actions ([`build.yml`](../../.github/workflows/build.yml)) lance les tests et imprime les cartes dans un PDF. Quand la version de `package.json` est nouvelle, il la publie avec ce PDF.

## Où se trouve quoi

```
server.js               serveur HTTP statique et salons WebSocket (ws)
public/
  index.html            l'interface : accueil, salon, table de jeu
  print.html            les cartes à imprimer
  css/style.css
  js/cards.js           les 106 cartes                      ┐
  js/engine.js          les règles, état en JSON pur        │
  js/bot.js             les robots, trois niveaux           │
  js/host.js            mène la partie : robots, chrono     │ partagés par
  js/files.js           les fichiers : pixel art, effets    │ le navigateur
  js/events.js          les événements réseau               │ et le serveur
  js/personas.js        caractères et répliques des robots  │
  js/commentary.js      le commentateur                     ┘
  js/session.js         session locale (solo) ou distante (WebSocket)
  js/payload.js         vignettes, fenêtre d'exécution, collection
  js/art.js             illustrations SVG des cartes, avatars, icônes
  js/audio.js           effets sonores synthétisés (WebAudio)
  js/app.js             écrans, rendu, interactions, animations
test/                   simulations entre robots
```
