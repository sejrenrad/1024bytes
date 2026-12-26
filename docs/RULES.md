# The cards and the rules

**English** · [Français](fr/RULES.md) · [Back to the README](../README.md)

## The cards

The names on the cards are in French, or in the English of computer people.

| Mille Bornes | 1024 Bytes | Copies |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 km | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Stop → Roll | **DENY** → **ALLOW** | 5 → 14 |
| Speed limit → End of limit | **Throttle** → **Upgrade** | 4 → 6 |
| Out of gas → Gasoline | **Panne de courant** (power cut) → **Groupe électrogène** (generator) | 3 → 6 |
| Flat tire → Spare tire | **System Crash** → **Restauration** (backup) | 3 → 6 |
| Accident → Repairs | **Coup de pelleteuse** (excavator) → **Réparation fibre** (fibre splice) | 3 → 6 |
| The four safeties | **Accès root**, **Onduleur** (UPS), **Hot Standby**, **Redondance** (redundancy) | 1 each |

That is 106 cards. The Hack set adds 22 more:

| Card | Copies | Effect |
|---|---|---|
| Ctrl+Z | 3 | Undoes the last attack against you |
| Proxy | 2 | Held in hand, sends the next attack back to its author |
| VPN | 2 | Nobody can target you until your next turn |
| Mise à jour (update) | 3 | Draw two cards, then play again |
| Phishing | 3 | Steals a random card from an opponent |
| DDoS | 2 | Every connected opponent loses their ALLOW |
| Captcha | 3 | On their next turn, the target has to prove they are not a robot, or skip it |
| Fork | 2 | Copies the last transfer card played at the table |
| Perte de paquets (packet loss) | 2 | The target loses their last transfer card, unless it is a Fibre |

## A round

The target is 1024 bytes with two or three players, and 768 with four. On your turn, draw a card, then play one, throw one away, or pass if you hold six or fewer.

- You need an `ALLOW` to open your connection, and another one after each repair.
- Attacks only hit players who are connected. *Throttle* does not cut its target off: it caps them at 32 bytes per turn.
- You cannot overshoot the target, nor play more than two Fibre cards in a round.
- A **safety** protects you for the whole round, scores 100 points and gives you another turn.
- **Hotfix**, the *coup fourré*: keep a safety in hand, and it plays itself when someone attacks you with the card it counters. It is worth 300 points more, and the turn is yours.
- When the draw pile runs out, the discard pile is shuffled back in, up to three times per round.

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

A match lasts one round, or runs to 2,500 or 5,000 points.

## The additional rules

Three presets choose which of them apply, and each rule can also be switched on or off on its own.

| Preset | What is in it |
|---|---|
| **Stable** | The rules of Mille Bornes and nothing else |
| **Bêta** | All the additional rules below |
| **Nightly** | The same, plus the 22 Hack cards |

- **Bonding** (*agrégation*): two identical transfer cards, Fibre aside, can leave in the same turn. The sum counts against a Throttle, so two 16s pass and two 32s do not.
- **Contracts**: two public goals per round, out of ten, such as playing a 16, a 32, a 64 and a 128, or reaching halfway without attacking anyone. The first player to fill one takes its points.
- **Network events**: the first one comes after three or four turns around the table, the next ones every five to eight. One of nine incidents hits everybody: a DNS outage, an intern loose in the server room, a firewall left wide open, and so on.
- **Hotline**: when your connection is down, call support instead of playing. It costs a random card, never a safety, and four times out of ten somebody answers with another one. Six times out of ten, that one is the card you need.
- **Files**: each player sends a file whose pixel art loads as they progress. Sending it in full gives an advantage in the next round, and adds it to a collection of eight:

  | Advantage | Files |
  |---|---|
  | One more card in hand | `chat.gif`, `nyan.gif` |
  | Start connected | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
  | A 32-byte head start | `tetris.exe`, `doom.wad` |
  | Every opponent is throttled | `rickroll.mp3`, `virus.exe` |

- **Overclocking** (the *extension* of the original): when the target is lower than 1024, whoever reaches it can cash in, or raise it to 1024 for the whole table.

## Playing

Tap a card and pick an action in the panel, or drag the card to a lane or to the bin. Double-clicking plays it straight away when its target is obvious.

| Key | Action |
|---|---|
| `Space` | Draw |
| `1` to `9` | Select a card |
| `Enter` / `Delete` | Play it / throw it away |
| `Shift` + `←` `→` | Move it within your hand |
| `C` | Ask for advice |
| `P` | Pass |
| `T` | Sort your hand |
| `H` / `J` | Cheat sheet / system log |
| `Esc` | Cancel |

## The robots

The level sets the skill. *Stagiaire* (the intern) plays carelessly, *Sysadmin* follows a sound method, and *BOFH* imagines the cards it cannot see and plays the round ahead several times before each decision. It never looks at your hand.

The name sets the temper. HAL 9000 strikes when you get close, Skynet attacks all the time, Bender holds grudges, Deep Blue saves its safeties for a Hotfix, and each of the twelve robots has its own lines.
