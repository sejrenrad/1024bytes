<p align="center"><img src="public/img/favicon.svg" width="120" alt=""></p>

<h1 align="center">1024 Bytes</h1>

<p align="center"><a href="README.md">English</a> · <b>Français</b></p>

Le *Mille Bornes* des geeks : un jeu de cartes qui se joue sur une carte mère. Envoyez 1024 bytes avant tout le monde, pendant que les autres vous infligent des coupures de courant, des plantages système et des pelleteuses dans la fibre.

On joue seul contre des robots, ou en ligne jusqu'à quatre, sur ordinateur, tablette ou téléphone. Pas de publicité, pas de compte, pas de pistage.

**[Voir le site](https://sejrenrad.github.io/1024bytes/)** · **[Jouer dans le navigateur](https://sejrenrad.github.io/1024bytes/play/)** · **[Imprimer les cartes](../../releases/latest/download/1024-Bytes-cards.pdf)** · [toutes les versions](../../releases)

<p align="center">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/table.webp" width="780" alt="Une manche en cours, sur ordinateur">
</p>
<p align="center">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-home.webp" width="190" alt="L'accueil">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-table.webp" width="190" alt="La table sur un téléphone">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-captcha.webp" width="190" alt="Une carte Captcha : prouvez que vous n'êtes pas un robot">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-file.webp" width="190" alt="Fin de manche : le fichier est envoyé">
</p>

## Ce qu'il contient

- **En solo** contre un à trois robots, entièrement dans le navigateur. La partie est sauvegardée après chaque coup : fermez la page, vous la reprendrez plus tard.
- **En ligne** de deux à quatre joueurs, avec un code de salon à quatre caractères. Des robots occupent les sièges vides et remplacent ceux qui décrochent.
- **Sur papier** : 123 cartes au format poker, neuf par page A4, avec leurs aide-mémoire.
- **Trois formules de règles** : *Stable* est le Mille Bornes tout simple, *Bêta* est plus rapide et ajoute des contrats, des événements réseau, une hotline et des fichiers à collectionner, et *Nightly* ajoute 22 cartes Hack.
- **Des robots qui ont du caractère** : trois niveaux, et HAL 9000 ne joue pas comme Bender.
- **Tout est dessiné par le code** : cartes, machines et circuits. Il n'y a aucune image à charger, et les sons sont synthétisés.

## Jouer en ligne avec des amis

La version navigateur ci-dessus est faite pour les parties en solo. Les salons en ligne demandent le petit serveur fourni avec le jeu, et Node.js 18 ou plus récent :

```sh
npm install
npm start     # http://localhost:8080
```

Hébergez-le là où Node tourne et partagez son adresse : [comment l'héberger](docs/fr/DEVELOPMENT.md#jouer-en-ligne-avec-des-amis).

## En savoir plus

- [Les cartes et les règles](docs/fr/RULES.md)
- [Le lancer, le tester, le publier](docs/fr/DEVELOPMENT.md)
- [Sources et licences](docs/fr/CREDITS.md)

Les polices gardent leur licence libre. Le code et le reste du contenu n'ont pas de licence libre : tous droits réservés.
