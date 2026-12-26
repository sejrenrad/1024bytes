<p align="center"><img src="public/img/favicon.svg" width="120" alt=""></p>

<h1 align="center">1024 Bytes</h1>

<p align="center"><a href="README.md">English</a> · <b>Français</b></p>

Le *Mille Bornes* des geeks : un jeu de cartes où il faut transférer exactement 1024 bytes avant les autres, pendant qu'ils vous envoient des `DENY`, des *System Crash* et des coups de pelleteuse dans la fibre.

On joue seul contre des robots, ou en ligne jusqu'à quatre. Pas de publicité, pas de compte, pas de pistage.

**[Imprimer les cartes](../../releases/download/v1.0.0/1024-Bytes-cards.pdf)** · [toutes les versions](../../releases)

<p align="center">
<img src="docs/screenshots/table.webp" width="780" alt="Une manche en cours, sur ordinateur">
</p>
<p align="center">
<img src="docs/screenshots/phone-home.webp" width="190" alt="L'accueil">
<img src="docs/screenshots/phone-setup.webp" width="190" alt="La préparation d'une partie solo">
<img src="docs/screenshots/phone-table.webp" width="190" alt="La table sur un téléphone">
<img src="docs/screenshots/phone-file.webp" width="190" alt="Un fichier s'exécute une fois envoyé">
</p>

## Ce qu'il contient

- **En solo** contre un à trois robots, entièrement dans le navigateur. Trois niveaux, trois rythmes, et chaque robot a son caractère.
- **En ligne**, des salons de deux à quatre joueurs avec un code d'invitation. Des robots complètent les sièges vides, un rechargement de page vous rend votre place, et un pilote automatique joue pour ceux qui décrochent.
- **Sur papier** : les 106 cartes au format poker, neuf par page A4.
- **Les fichiers** : chaque joueur envoie un fichier secret, dont l'image en pixels se charge ligne par ligne. Une fois envoyé, il s'exécute et donne un avantage à la manche suivante.
- **Des options** à activer ou non : événements réseau, 15 cartes de hacker, une hotline qui aide rarement et un commentateur.

## Jouer

Il faut Node.js 18 ou plus récent.

```sh
npm install
npm start     # http://localhost:8080
```

Pour jouer avec des amis, hébergez le serveur là où Node tourne : [comment l'héberger](docs/fr/DEVELOPMENT.md).

## En savoir plus

- [Les cartes et les règles](docs/fr/RULES.md)
- [Le lancer, le tester, le publier](docs/fr/DEVELOPMENT.md)
- [Sources et licences](docs/fr/CREDITS.md)

Les pages chargent leurs polices depuis Google Fonts. Les polices gardent leur licence libre. Le code et le reste du contenu n'ont pas de licence libre : tous droits réservés.
