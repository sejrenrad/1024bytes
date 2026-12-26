# Les cartes et les règles

[English](../RULES.md) · **Français** · [Retour au README](../../README.fr.md)

## Les cartes

| Mille Bornes | 1024 Bytes | Exemplaires |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 bornes | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Feu rouge → Feu vert | **DENY** → **ALLOW** | 5 → 14 |
| Limite de vitesse → Fin de limite | **Throttle** → **Upgrade** | 4 → 6 |
| Panne d'essence → Essence | **Panne de courant** → **Groupe électrogène** | 3 → 6 |
| Crevaison → Roue de secours | **System Crash** → **Restauration** | 3 → 6 |
| Accident → Réparations | **Coup de pelleteuse** → **Réparation fibre** | 3 → 6 |
| Les quatre bottes | **Accès root**, **Onduleur**, **Hot Standby**, **Redondance** | 1 de chaque |

Soit 106 cartes. Le jeu Hack en ajoute 22 :

| Carte | Exemplaires | Effet |
|---|---|---|
| Ctrl+Z | 3 | Annule la dernière attaque subie |
| Proxy | 2 | Gardé en main, renvoie la prochaine attaque à son auteur |
| VPN | 2 | Personne ne peut vous viser jusqu'à votre prochain tour |
| Mise à jour | 3 | Piochez deux cartes, puis rejouez |
| Phishing | 3 | Vole une carte au hasard à un adversaire |
| DDoS | 2 | Tous les adversaires connectés perdent leur ALLOW |
| Captcha | 3 | À son prochain tour, la cible prouve qu'elle n'est pas un robot, ou passe |
| Fork | 2 | Copie la dernière carte Transfert posée à la table |
| Perte de paquets | 2 | La cible perd sa dernière carte Transfert, sauf une Fibre |

## Une manche

L'objectif est de 1024 bytes à deux ou trois joueurs, et de 768 à quatre. À votre tour, piochez une carte, puis jouez-en une, jetez-en une, ou passez si vous en avez six ou moins.

- Il faut un `ALLOW` pour ouvrir sa connexion, et un autre après chaque réparation.
- On n'attaque que les joueurs connectés. Le *Throttle* ne coupe pas sa cible : il la limite à 32 bytes par tour.
- On ne dépasse pas l'objectif, et on ne pose que deux Fibres par manche.
- Une **botte** protège pour toute la manche, rapporte 100 points et fait rejouer.
- **Hotfix**, le coup fourré : gardez une botte en main, elle se joue toute seule quand on vous attaque avec la carte qu'elle contre. C'est 300 points de plus, et la main est à vous.
- Quand la pioche est vide, on remélange la corbeille, trois fois au plus par manche.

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

Un match dure une manche, ou va jusqu'à 2 500 ou 5 000 points.

## Les règles additionnelles

Trois formules choisissent celles qui s'appliquent, et chacune peut aussi s'activer ou se couper seule.

| Formule | Contenu |
|---|---|
| **Stable** | Les règles du Mille Bornes, rien d'autre |
| **Bêta** | Toutes les règles additionnelles ci-dessous |
| **Nightly** | La même chose, plus les 22 cartes Hack |

- **Agrégation** : deux cartes Transfert identiques, sauf la Fibre, peuvent partir dans le même tour. Le total compte pour le Throttle : deux 16 passent, deux 32 non.
- **Contrats** : deux objectifs publics par manche, parmi dix, comme poser un 16, un 32, un 64 et un 128, ou atteindre la moitié sans avoir attaqué. Le premier qui en remplit un empoche ses points.
- **Événements réseau** : le premier arrive après trois ou quatre tours de table, les suivants tous les cinq à huit. Un incident parmi neuf touche tout le monde : panne DNS, stagiaire en salle serveur, pare-feu resté grand ouvert, etc.
- **Hotline** : quand votre connexion est coupée, appelez le support au lieu de jouer. Vous y laissez une carte au hasard, jamais une botte, et quatre fois sur dix quelqu'un décroche et vous en donne une autre. Six fois sur dix, c'est celle qu'il vous faut.
- **Fichiers** : chaque joueur envoie un fichier dont l'image en pixels se charge au fil du transfert. L'envoyer en entier donne un avantage à la manche suivante, et l'ajoute à une collection de huit :

  | Avantage | Fichiers |
  |---|---|
  | Une carte de plus en main | `chat.gif`, `nyan.gif` |
  | Démarrer connecté | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
  | 32 bytes d'avance | `tetris.exe`, `doom.wad` |
  | Tous les adversaires sous Throttle | `rickroll.mp3`, `virus.exe` |

- **Overclocking**, l'allonge du jeu d'origine : quand l'objectif est inférieur à 1024, celui qui l'atteint peut encaisser, ou relancer jusqu'à 1024 pour toute la table.

## Jouer

Touchez une carte et choisissez l'action dans le panneau, ou glissez-la sur une ligne ou dans la corbeille. Un double-clic la joue tout de suite quand sa cible est évidente.

| Touche | Action |
|---|---|
| `Espace` | Piocher |
| `1` à `9` | Choisir une carte |
| `Entrée` / `Suppr` | La jouer / la jeter |
| `Maj` + `←` `→` | La déplacer dans la main |
| `C` | Demander un conseil |
| `P` | Passer |
| `T` | Trier la main |
| `H` / `J` | Aide-mémoire / journal système |
| `Échap` | Annuler |

## Les robots

Le niveau règle la compétence. Le *Stagiaire* joue sans trop réfléchir, le *Sysadmin* suit une bonne méthode, et le *BOFH* imagine les cartes qu'il ne voit pas, puis joue plusieurs fois la suite de la manche avant chaque décision. Il ne regarde jamais votre main.

Le nom règle le caractère. HAL 9000 frappe quand vous touchez au but, Skynet attaque sans arrêt, Bender est rancunier, Deep Blue garde ses bottes pour un Hotfix, et chacun des douze robots a ses répliques.
