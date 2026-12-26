<p align="center"><img src="public/img/favicon.svg" width="120" alt=""></p>

<h1 align="center">1024 Bytes</h1>

<p align="center"><b>English</b> · <a href="README.fr.md">Français</a></p>

The geek's *Mille Bornes*: a card game where you transfer exactly 1024 bytes before the others, while they send you `DENY` rules, system crashes and excavators through your fibre.

Play alone against robots, or online with up to four players. No ads, no account, no tracking. The game is in French.

**[Print the cards](../../releases/download/v1.0.0/1024-Bytes-cards.pdf)** · [all versions](../../releases)

<p align="center">
<img src="docs/screenshots/table.webp" width="780" alt="A round in progress, on a computer">
</p>
<p align="center">
<img src="docs/screenshots/phone-home.webp" width="190" alt="Home page">
<img src="docs/screenshots/phone-setup.webp" width="190" alt="Setting up a solo game">
<img src="docs/screenshots/phone-table.webp" width="190" alt="The table on a phone">
<img src="docs/screenshots/phone-file.webp" width="190" alt="A file runs once it is sent">
</p>

## What is in it

- **Solo** against one to three robots, entirely in the browser. Three levels, three speeds, and each robot has its own temper.
- **Online** rooms for two to four players, with an invitation code. Robots fill the empty seats, a reload brings you back to your seat, and an autopilot plays for anyone who drops out.
- **On paper**: the 106 cards at poker size, nine to an A4 page.
- **Files**: each player sends a secret file whose pixel art loads line by line. Once it is sent, it runs, and gives an advantage in the next round.
- **Options** to switch on or off: network events, 15 hacker cards, a hotline that rarely helps, and a commentator.

## Play

You need Node.js 18 or later.

```sh
npm install
npm start     # http://localhost:8080
```

To play with friends, host the server anywhere that runs Node: [how to host it](docs/DEVELOPMENT.md).

## Read more

- [The cards and the rules](docs/RULES.md)
- [Run it, test it, release it](docs/DEVELOPMENT.md)
- [Sources and licences](docs/CREDITS.md)

The pages load their fonts from Google Fonts. The fonts keep their own free licence. The code and the rest of the content have no open licence: all rights reserved.
