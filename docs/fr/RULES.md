# Les cartes et les règles

[English](../RULES.md) · **Français** · [Retour au README](../../README.fr.md)

## Les cartes

| Mille Bornes | 1024 Bytes | Exemplaires |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 bornes | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Feu rouge → Feu vert | **DENY** → **ALLOW** | 4 → 14 |
| Limite de vitesse → Fin de limite | **Throttle** → **Upgrade** | 3 → 6 |
| Panne d'essence → Essence | **Panne de courant** → **Groupe électrogène** | 2 → 6 |
| Crevaison → Roue de secours | **System Crash** → **Restauration** | 2 → 6 |
| Accident → Réparations | **Coup de pelleteuse** → **Réparation fibre** | 2 → 6 |
| Les quatre bottes | **Accès root**, **Onduleur**, **Hot Standby**, **Redondance** | 1 de chaque |

Soit 101 cartes. Le jeu complet du Mille Bornes en compte 106, avec une attaque de plus de chaque sorte. Le jeu Hack en ajoute 22 :

| Carte | Exemplaires | Effet |
|---|---|---|
| Ctrl+Z | 3 | Annule la dernière attaque subie |
| Proxy | 2 | Gardé en main, arrête la prochaine attaque et la renvoie à son auteur s'il la craint |
| VPN | 2 | Personne ne peut vous viser jusqu'à votre prochain tour |
| Mise à jour | 3 | Piochez deux cartes, puis rejouez |
| Phishing | 3 | Vole une carte au hasard à un adversaire |
| DDoS | 2 | Tous les adversaires connectés perdent leur ALLOW |
| Captcha | 3 | À son prochain tour, la cible prouve qu'elle n'est pas un robot, ou passe |
| Fork | 2 | Copie la dernière carte Transfert posée à la table |
| Perte de paquets | 2 | La cible perd sa dernière carte Transfert, sauf une Fibre |

## Une manche

L'objectif est de 1024 bytes à deux ou trois joueurs, et de 768 à quatre. À votre tour, piochez une carte, sauf si vous en avez déjà huit, puis jouez-en une ou jetez-en une. S'il vous en reste six ou moins après la pioche, vous pouvez aussi passer.

- Il faut un `ALLOW` pour ouvrir sa connexion, et un autre après chaque réparation.
- On n'attaque que les joueurs connectés, sauf avec un *Throttle*, qui peut tomber à tout moment : il ne coupe pas sa cible, il la limite à 32 bytes par tour.
- On ne dépasse pas l'objectif, et on ne pose que deux Fibres par manche.
- Une **botte** arrête ses attaques pour toute la manche, rapporte 100 points et fait rejouer. Posée après coup, elle annule aussi l'attaque en cours, sans nouvel `ALLOW`.
- **Hotfix**, le coup fourré : gardez une botte en main, elle se joue toute seule quand on vous attaque avec la carte qu'elle contre. C'est 300 points de plus, et la main est à vous.
- Quand la pioche est vide, on remélange la corbeille, trois fois au plus par manche.
- La manche s'arrête aussi quand plus personne ne peut avancer.

| Botte | Ce qu'elle arrête |
|---|---|
| **Accès root** | DENY et Throttle. Elle remplace aussi tous vos `ALLOW` |
| **Onduleur** | Panne de courant |
| **Hot Standby** | System Crash |
| **Redondance** | Coup de pelleteuse |

## Les points

| | Points |
|---|---|
| Chaque byte transféré | 1 |
| Chaque botte | 100 |
| Les quatre bottes | 300 |
| Chaque Hotfix | 300 |
| Chaque contrat | 100 ou 150 |
| Transfert terminé | 400 |
| … sans aucune carte Fibre | 300 |
| … une fois la pioche épuisée | 300 |
| … avec tous les adversaires à zéro | 500 |
| … après un Overclocking | 200 |

Un match dure une manche, ou va jusqu'à 2 500 points (deux manches en général) ou 5 000 (quatre).

## Les règles additionnelles

Trois formules choisissent celles qui s'appliquent, et chacune peut aussi s'activer ou se couper seule.

| Formule | Contenu |
|---|---|
| **Stable** | Les règles du Mille Bornes, à ceci près que la corbeille se recycle en pioche, jusqu'à trois fois |
| **Bêta** | Toutes les règles additionnelles ci-dessous |
| **Nightly** | La même chose, plus les 22 cartes Hack |

- **Reprise automatique** : chacun commence la manche avec un `ALLOW` en main, et réparer suffit à rouvrir sa connexion. On attend moins, et les manches sont plus courtes.
- **Dernier paquet** : la carte qui termine un transfert peut dépasser l'objectif, le surplus est perdu. Sans cette règle, il faut finir pile.
- **Agrégation** : deux cartes Transfert identiques, sauf la Fibre, peuvent partir dans le même tour. Le total compte pour le Throttle : deux 16 passent, deux 32 non.
- **Contrats** : deux objectifs publics à la fois, comme poser un 16, un 32, un 64 et un 128, ou atteindre la moitié sans avoir attaqué. Le premier qui en remplit un empoche ses points. Un tour de table plus tard, un autre contrat le remplace. Celui que plus personne ne peut remplir est remplacé aussitôt.
- **Événements réseau** : le premier arrive après trois ou quatre tours de table, les suivants tous les cinq à huit. Un incident parmi neuf touche tout le monde : panne DNS, stagiaire en salle serveur, pare-feu resté grand ouvert, etc.
- **Hotline** : une fois par manche, quand votre connexion est coupée et que rien dans votre main ne la répare, appelez le support au lieu de jouer. Vous y laissez une carte au hasard, jamais une botte ni une carte qui terminerait votre transfert, et le support vous trouve celle qui vous débloque.
- **Fichiers** : chaque joueur envoie un fichier dont l'image en pixels se charge au fil du transfert. L'envoyer en entier donne un avantage à la manche suivante, et l'ajoute à une collection de huit :

  | Avantage | Fichiers |
  |---|---|
  | Une carte de plus en main | `chat.gif`, `nyan.gif` |
  | Démarrer connecté | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
  | 64 bytes d'avance | `tetris.exe`, `doom.wad` |
  | Tous les adversaires sous Throttle pendant trois tours | `rickroll.mp3`, `virus.exe` |

L'**Overclocking**, l'allonge du jeu d'origine, vaut dans les trois formules : quand l'objectif est inférieur à 1024, celui qui l'atteint peut encaisser, ou relancer jusqu'à 1024 pour toute la table.

## Jouer

Touchez une carte et choisissez l'action dans le panneau, ou glissez-la sur une ligne ou dans la corbeille. Un double-clic la joue tout de suite quand sa cible est évidente.

Touchez un joueur pour voir quelles bottes il a posées, et ce que chacune arrête. Une carte qui ne peut plus vous servir porte la mention *Inutile*.

| Touche | Action |
|---|---|
| `Espace` | Piocher |
| `1` à `9` | Choisir une carte |
| `Entrée` / `Suppr` | La jouer / la jeter. S'il y a plusieurs cibles, `Tab` en change |
| `Maj` + `←` `→` | La déplacer dans la main |
| `P` | Passer |
| `T` | Trier la main |
| `H` / `J` | Les règles / le journal système |
| `Échap` | Annuler |

## Les robots

Le niveau règle la compétence. Le *Stagiaire* joue sans trop réfléchir, le *Sysadmin* suit une bonne méthode, et le *BOFH* imagine les cartes qu'il ne voit pas, puis joue des dizaines de fois le tour suivant avant chaque décision. Il ne regarde jamais votre main, et la chance garde beaucoup de poids : contre deux Sysadmins, il gagne 35 manches sur 100 au lieu de 33.

Le nom règle le caractère. HAL 9000 frappe quand vous touchez au but, Skynet attaque sans arrêt, Bender est rancunier, Deep Blue garde ses bottes pour un Hotfix, et chacun des douze robots a ses répliques.
