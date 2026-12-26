# Les cartes et les règles

[English](../RULES.md) · **Français** · [Retour au README](../../README.fr.md)

## Les cartes

| Mille Bornes | 1024 Bytes | Nombre |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 bornes | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Feu rouge → Feu vert | **DENY** (filtrage excessif) → **ALLOW** | 5 → 14 |
| Limite de vitesse → Fin de limite | **Bandwidth Throttle** → **Bandwidth Upgrade** | 4 → 6 |
| Panne d'essence → Essence | **Panne de courant** → **Groupe électrogène** | 3 → 6 |
| Crevaison → Roue de secours | **System Crash** → **Restauration** (backup) | 3 → 6 |
| Accident → Réparations | **Coup de pelleteuse** → **Réparation fibre** | 3 → 6 |
| Véhicule prioritaire | **Accès prioritaire** (`root`) | 1 |
| Citerne d'essence | **Onduleur** (UPS) | 1 |
| Increvable | **Hot Standby** | 1 |
| As du volant | **Redondance** | 1 |

## Les règles en bref

- Chaque tour, on **pioche** (clic sur la pioche ou `Espace`, ou pioche automatique dans les réglages), puis on **joue** une carte ou on en **met une à la corbeille**.
- Quand la pioche est vide, la **corbeille est remélangée** pour refaire une pioche, trois fois au maximum par manche. Ensuite, la manche se termine quand les mains sont vides.
- Pour transférer des bytes, il faut une connexion ouverte : il faut donc poser un `ALLOW` au départ, puis après chaque réparation.
- Une attaque se joue sur un adversaire **connecté**. Le *Throttle* limite la cible à 16 ou 32 bytes par carte, mais ne la bloque pas.
- On ne peut pas dépasser l'objectif, et on ne peut poser que deux cartes Fibre (256) par manche.
- On ne pioche pas en début de tour si l'on a déjà sept cartes ou plus en main.
- Une **botte** protège définitivement contre sa famille d'attaques et donne un tour supplémentaire.
- **Hotfix** (le coup fourré) : si on vous attaque alors que vous avez la botte correspondante en main, elle est jouée instantanément. Vous gagnez 300 points de plus et c'est à vous de jouer.
- **Objectif** : 1024 bytes à deux ou trois joueurs, 768 à quatre. À quatre joueurs, celui qui atteint 768 peut déclarer l'**allonge** jusqu'à 1024 (+200 points s'il réussit).
- **Score**, selon le barème officiel du Mille Bornes :
  - un point par byte transféré ;
  - 100 points par botte, et 300 de plus pour les quatre ;
  - 300 points par Hotfix ;
  - 400 points pour un transfert terminé, plus les bonus : action retardée, sans Fibre, capot, allonge.
- La partie se joue en une manche (*Éclair*), ou jusqu'à 2500 ou 5000 points.

## Les fichiers : que se passe-t-il à la fin de l'upload ?

À chaque manche, chaque joueur reçoit un **fichier secret** à uploader (`chat.gif`, `rickroll.mp3`, `doom.wad`, `virus.exe`…). Son image en pixel art **se charge ligne par ligne** au rythme de la progression, comme un JPEG sur un modem 56k, et tout le monde voit ce que chacun est en train d'envoyer.

Quand un upload est terminé, le fichier **s'exécute** : une fenêtre rétro s'ouvre, avec une animation et un jingle propres à chaque fichier. Il donne aussi un **effet pour la manche suivante** :

| Effet | Fichiers |
|---|---|
| Une carte de plus en main | `chat.gif`, `nyan.gif` |
| Démarrer connecté (ALLOW posé) | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
| 32 bytes d'avance | `tetris.exe`, `doom.wad` |
| Tous les adversaires bridés | `rickroll.mp3`, `virus.exe` |

Les fichiers ont trois raretés : commun, rare, légendaire. Ceux que vous terminez rejoignent votre collection, visible depuis l'accueil dans **~/Téléchargements**.

## Les options

Chaque option s'active ou se désactive au lancement, dans le menu solo ou dans les réglages de l'hôte en ligne :

- **Fichiers et effets** : voir plus haut.
- **Événements réseau** : tous les cinq à huit tours de table, un aléa touche toute la table (panne DNS, maintenance, heures creuses, mise en prod du vendredi, migration vers le cloud, stagiaire en salle serveur, livraison de matériel).
- **Mode Hacker** : 15 cartes spéciales en plus.
  - **Ctrl+Z** annule la dernière attaque subie.
  - **Proxy** renvoie automatiquement la prochaine attaque à son auteur.
  - **VPN** rend intouchable jusqu'à son prochain tour.
  - **Mise à jour** fait piocher deux cartes et rejouer.
  - **Phishing** vole une carte au hasard.
  - **DDoS** fait perdre leur ALLOW à tous les adversaires.
- **Hotline** : quand vous ne pouvez pas transférer, vous pouvez appeler le support au lieu de défausser. Une carte au hasard de votre main, jamais une botte, part au support :
  - 60 % du temps, personne ne décroche et la carte part à la corbeille ;
  - 40 % du temps, elle est échangée contre une autre, que vous découvrez à réception. Un support compétent (six fois sur dix) envoie la carte qui vous débloque ; sinon, il se plante.

  En moyenne, un appel sur quatre vous remet en route.
- **Commentateur** : une voix off commente les temps forts, par écrit.

## Les robots

Le niveau (*Stagiaire*, *Sysadmin*, *BOFH*) règle la compétence. Le nom du robot règle son caractère :

- HAL 9000 frappe quand vous touchez au but ;
- Skynet attaque sans arrêt ;
- Bender se venge de qui l'a attaqué ;
- Deep Blue et GLaDOS gardent leurs bottes pour le Hotfix ;
- ELIZA préfère parler.

Chaque robot a ses répliques (« Je suis désolé, Dave. »).

## Les commandes

- **Souris** : cliquer une carte pour la sélectionner, puis cliquer la cible ou utiliser la barre d'actions. On peut aussi glisser-déposer la carte sur sa cible, ou double-cliquer pour la jouer directement.
- **Clavier** : `1`–`7` pour sélectionner une carte, `Entrée` pour la jouer, `Suppr` pour la mettre à la corbeille, `Maj`+`←`/`→` pour la déplacer dans la main, `H` pour ouvrir ou fermer l'aide-mémoire, `Échap` pour annuler.
- **Tactile** : toucher, glisser, et appui long pour voir le détail d'une carte.
- **Ranger sa main** : glisser une carte à l'intérieur de la main, même pendant le tour des autres, ou utiliser le bouton « Trier ».
- **Aide-mémoire** (bouton en haut à droite) : tableau illustré Attaque → Parade → Botte. Quand vous êtes bloqué, la barre d'actions indique aussi quelle carte il vous faut.
