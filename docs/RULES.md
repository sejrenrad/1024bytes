# The cards and the rules

**English** · [Français](fr/RULES.md) · [Back to the README](../README.md)

## The cards

The names on the cards are in French, or in the English of computer people.

| Mille Bornes | 1024 Bytes | Copies |
|---|---|---|
| 25 / 50 / 75 / 100 / 200 km | 16 Dial-up / 32 ADSL / 64 Câble / 128 Wi-Fi / 256 Fibre | 10 / 10 / 10 / 12 / 4 |
| Stop → Roll | **DENY** (over-zealous filtering) → **ALLOW** | 5 → 14 |
| Speed limit → End of limit | **Bandwidth Throttle** → **Bandwidth Upgrade** | 4 → 6 |
| Out of gas → Gasoline | **Panne de courant** (power cut) → **Groupe électrogène** (generator) | 3 → 6 |
| Flat tire → Spare tire | **System Crash** → **Restauration** (backup) | 3 → 6 |
| Accident → Repairs | **Coup de pelleteuse** (excavator) → **Réparation fibre** (fibre splice) | 3 → 6 |
| Right of way | **Accès prioritaire** (`root`) | 1 |
| Extra tank | **Onduleur** (UPS) | 1 |
| Puncture-proof | **Hot Standby** | 1 |
| Driving ace | **Redondance** (redundancy) | 1 |

## The rules in short

- On your turn, **draw** a card (click the draw pile or press `Space`, or let the settings draw for you), then **play** a card or **throw one away**.
- When the draw pile is empty, the **discard pile is shuffled back in**, three times per round at most. After that, the round ends when the hands are empty.
- You need an open connection to transfer bytes: play an `ALLOW` at the start, and another one after each repair.
- You can only attack a player who is **connected**. A *Throttle* limits its target to cards of 16 or 32 bytes, but does not stop them.
- You cannot go past the target, and you can only play two Fibre cards (256) per round.
- You do not draw at the start of your turn if you already hold seven cards or more.
- A **safety** protects you for good against its family of attacks, and gives you another turn.
- **Hotfix** (the *coup fourré*): if someone attacks you while you hold the matching safety, it plays itself at once. You score 300 points more and the turn is yours.
- **Target**: 1024 bytes with two or three players, 768 with four. With four players, whoever reaches 768 can declare the **extension** to 1024 (+200 points if they make it).
- **Score**, as in the official rules of Mille Bornes:
  - one point per byte transferred;
  - 100 points per safety, and 300 more for all four;
  - 300 points per Hotfix;
  - 400 points for a completed transfer, plus the bonuses: delayed action, no Fibre, shutout, extension.
- A match lasts one round (*Éclair*), or runs to 2,500 or 5,000 points.

## Files: what happens at the end of the upload?

In each round, every player gets a **secret file** to upload (`chat.gif`, `rickroll.mp3`, `doom.wad`, `virus.exe`…). Its pixel art **loads line by line** as you progress, like a JPEG on a 56k modem, and everybody sees what the others are sending.

When an upload is complete, the file **runs**: a retro window opens, with an animation and a jingle of its own. It also has an **effect in the next round**:

| Effect | Files |
|---|---|
| One more card in hand | `chat.gif`, `nyan.gif` |
| Start connected (ALLOW already played) | `firmware.bin`, `backup_final_v2_DEFINITIF.zip` |
| A 32-byte head start | `tetris.exe`, `doom.wad` |
| Every opponent is throttled | `rickroll.mp3`, `virus.exe` |

Files are common, rare or legendary. The ones you complete join your collection, which you can open from the home page under **~/Téléchargements**.

## Options

Each option can be switched on or off when a game starts, in the solo menu or in the host's settings online:

- **Files and effects**: see above.
- **Network events**: every five to eight turns around the table, an incident hits everybody (DNS outage, maintenance, off-peak hours, Friday deployment, migration to the cloud, intern in the server room, hardware delivery).
- **Hacker mode**: 15 more cards.
  - **Ctrl+Z** undoes the last attack against you.
  - **Proxy** sends the next attack back to its author by itself.
  - **VPN** makes you untouchable until your next turn.
  - **Mise à jour** (update) draws two cards and plays again.
  - **Phishing** steals a random card.
  - **DDoS** makes every opponent lose their ALLOW.
- **Hotline**: when you cannot transfer, you can call support instead of throwing a card away. A random card from your hand, never a safety, goes to support:
  - 60% of the time, nobody answers and the card goes to the discard pile;
  - 40% of the time, it is exchanged for another one, which you discover when it arrives. A competent agent (six times out of ten) sends the card that gets you going again; the others get it wrong.

  On average, one call in four puts you back online.
- **Commentator**: a voice-over comments on the highlights, in writing.

## The robots

The level (*Stagiaire*, *Sysadmin*, *BOFH*) sets the skill. The name sets the temper:

- HAL 9000 strikes when you are about to finish;
- Skynet attacks all the time;
- Bender takes revenge on whoever attacked him;
- Deep Blue and GLaDOS keep their safeties for a Hotfix;
- ELIZA would rather talk.

Each robot has its own lines (“I'm sorry, Dave.”).

## Controls

- **Mouse**: click a card to select it, then click the target or use the action bar. You can also drag the card onto its target, or double-click to play it straight away.
- **Keyboard**: `1`–`7` select a card, `Enter` plays it, `Delete` throws it away, `Shift`+`←`/`→` move it in your hand, `H` opens or closes the cheat sheet, `Esc` cancels.
- **Touch**: tap, drag, and press for a moment to read a card.
- **Tidy your hand**: drag a card inside your hand, even during the others' turns, or use the sort button.
- **Cheat sheet** (button at the top right): attack, remedy and safety, in pictures. When you are stuck, the action bar also says which card you need.
