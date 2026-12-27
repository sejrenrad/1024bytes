# The cards and the rules

**English** · [Français](fr/RULES.md) · [Back to the README](../README.md)

## The cards

The names on the cards are in French, or in the English of computer people.

| Mille Bornes | 1024 Bytes | Copies |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 km | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Stop → Roll | **DENY** → **ALLOW** | 4 → 14 |
| Speed limit → End of limit | **Throttle** → **Upgrade** | 3 → 6 |
| Out of gas → Gasoline | **Panne de courant** (power cut) → **Groupe électrogène** (generator) | 2 → 6 |
| Flat tire → Spare tire | **System Crash** → **Restauration** (backup) | 2 → 6 |
| Accident → Repairs | **Coup de pelleteuse** (excavator) → **Réparation fibre** (fibre splice) | 2 → 6 |
| The four safeties | **Accès root**, **Onduleur** (UPS), **Hot Standby**, **Redondance** (redundancy) | 1 each |

That is 101 cards. The full Mille Bornes deck has 106, with one more attack of each kind. The Hack set adds 22 more:

| Card | Copies | Effect |
|---|---|---|
| Ctrl+Z | 3 | Undoes the last attack against you |
| Proxy | 2 | Held in hand, stops the next attack and sends it back to its author if it can hurt them |
| VPN | 2 | Nobody can target you until your next turn |
| Mise à jour (update) | 3 | Draw two cards, then play again |
| Phishing | 3 | Steals a random card from an opponent |
| DDoS | 2 | Every connected opponent loses their ALLOW |
| Captcha | 3 | On their next turn, the target has to prove they are not a robot, or skip it |
| Fork | 2 | Copies the last transfer card played at the table |
| Perte de paquets (packet loss) | 2 | The target loses their last transfer card, unless it is a Fibre |

## A round

The target is 1024 bytes with two or three players, and 768 with four. On your turn, draw a card, unless you already hold eight, then play one or throw one away. If you hold six or fewer after drawing, you can also pass.

- You need an `ALLOW` to open your connection, and another one after each repair.
- Attacks only hit players who are connected, except *Throttle*, which can land at any time: it does not cut its target off, it caps them at 32 bytes per turn.
- You cannot overshoot the target, nor play more than two Fibre cards in a round.
- A **safety** stops its attacks for the whole round, scores 100 points and gives you another turn. Placed after the hit, it also cancels the attack you are under, with no new `ALLOW` needed.
- **Hotfix**, the *coup fourré*: keep a safety in hand, and it plays itself when someone attacks you with the card it counters. It is worth 300 points more, and the turn is yours.
- When the draw pile runs out, the discard pile is shuffled back in, up to three times per round.
- The round also ends when nobody can move forward any more.

| Safety | What it stops |
|---|---|
| **Accès root** | DENY and Throttle. It also stands in for every `ALLOW` you would need |
| **Onduleur** | Panne de courant |
| **Hot Standby** | System Crash |
| **Redondance** | Coup de pelleteuse |

## Score

| | Points |
|---|---|
| Each byte transferred | 1 |
| Each safety | 100 |
| All four safeties | 300 |
| Each Hotfix | 300 |
| Each contract | 100 or 150 |
| Transfer completed | 400 |
| … without any Fibre card | 300 |
| … after the draw pile ran out | 300 |
| … while every opponent is at zero | 500 |
| … after an Overclocking | 200 |

A match lasts one round, or runs to 2,500 points (usually two rounds) or 5,000 (four).

## The additional rules

Three presets choose which of them apply, and each rule can also be switched on or off on its own.

| Preset | What is in it |
|---|---|
| **Stable** | The rules of Mille Bornes, except that the discard pile is shuffled back into the draw pile, up to three times |
| **Bêta** | All the additional rules below |
| **Nightly** | The same, plus the 22 Hack cards |

- **Automatic reconnection** (*reprise automatique*): everyone starts the round with an `ALLOW` in hand, and a repair is enough to open the connection again. There is less waiting, and rounds are shorter.
- **Last packet** (*dernier paquet*): the card that completes a transfer may overshoot the target, and the surplus is lost. Without this rule, you have to land exactly on it.
- **Bonding** (*agrégation*): two identical transfer cards, Fibre aside, can leave in the same turn. The sum counts against a Throttle, so two 16s pass and two 32s do not.
- **Contracts**: two public goals at a time, such as playing a 16, a 32, a 64 and a 128, or reaching halfway without attacking anyone. The first player to fill one takes its points. One turn around the table later, another contract replaces it. A contract that nobody can fill any more is replaced at once.
- **Network events**: the first one comes after three or four turns around the table, the next ones every five to eight. One of nine incidents hits everybody: a DNS outage, an intern loose in the server room, a firewall left wide open, and so on.
- **Hotline**: once per round, when your connection is down and nothing in your hand repairs it, call support instead of playing. It costs a random card, never a safety or a card that would complete your transfer, and support finds the one that gets you going again.
- **Files**: each player sends a file whose pixel art loads as they progress. Sending it in full gives an advantage in the next round, and adds it to a collection of eight:

  | Advantage | Files |
  |---|---|
  | One more card in hand | `chat.gif`, `nyan.gif` |
  | Start connected | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
  | A 64-byte head start | `tetris.exe`, `doom.wad` |
  | Every opponent is throttled for three turns | `rickroll.mp3`, `virus.exe` |

**Overclocking** (the *extension* of the original) applies in all three presets: when the target is lower than 1024, whoever reaches it can cash in, or raise it to 1024 for the whole table.

## Playing

Tap a card and pick an action in the panel, or drag the card to a lane or to the bin. Double-clicking plays it straight away when its target is obvious.

Tap a player to see which safeties they have placed and what each one stops. A card that can no longer do anything for you is marked *Inutile*.

| Key | Action |
|---|---|
| `Space` | Draw |
| `1` to `9` | Select a card |
| `Enter` / `Delete` | Play it / throw it away. With several targets, `Tab` moves between them |
| `Shift` + `←` `→` | Move it within your hand |
| `P` | Pass |
| `T` | Sort your hand |
| `H` / `J` | The rules / the system log |
| `Esc` | Cancel |

## The robots

The level sets the skill. *Stagiaire* (the intern) plays carelessly, *Sysadmin* follows a sound method, and *BOFH* imagines the cards it cannot see and plays the next turn dozens of times before each decision. It never looks at your hand, and luck still counts for a lot: against two Sysadmins, it wins 35 rounds out of 100 instead of 33.

The name sets the temper. HAL 9000 strikes when you get close, Skynet attacks all the time, Bender holds grudges, Deep Blue saves its safeties for a Hotfix, and each of the twelve robots has its own lines.
