<p align="center"><img src="public/img/favicon.svg" width="120" alt=""></p>

<h1 align="center">1024 Bytes</h1>

<p align="center"><b>English</b> · <a href="README.fr.md">Français</a></p>

The geek's *Mille Bornes*: a card game played on a motherboard. Send 1024 bytes before anyone else, while the other players throw power cuts, system crashes and excavators at your cable.

Play alone against robots, or online with up to four players, on a computer, a tablet or a phone. No ads, no account, no tracking. The game is in French.

**[See the website](https://sejrenrad.github.io/1024bytes/)** · **[Play in your browser](https://sejrenrad.github.io/1024bytes/play/)** · **[Print the cards](../../releases/latest/download/1024-Bytes-cards.pdf)** · [all versions](../../releases)

<p align="center">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/table.webp" width="780" alt="A round in progress, on a computer">
</p>
<p align="center">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-home.webp" width="190" alt="Home page">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-table.webp" width="190" alt="The table on a phone">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-captcha.webp" width="190" alt="A Captcha card: prove that you are not a robot">
<img src="https://sejrenrad.github.io/1024bytes/screenshots/phone-file.webp" width="190" alt="End of a round: the file is sent">
</p>

## What is in it

- **Solo** against one to three robots, entirely in the browser. The game is saved after every move: close the page and pick it up later.
- **Online** for two to four players, with a four-character room code. Robots fill the empty seats, and take over for anyone who drops out.
- **On paper**: 123 cards at poker size, nine to an A4 page, with their cheat sheets.
- **Three sets of rules**: *Stable* is plain Mille Bornes, *Bêta* is quicker and adds contracts, network events, a hotline and files to collect, and *Nightly* adds 22 Hack cards.
- **Robots with a temper**: three levels, and HAL 9000 does not play like Bender.
- **Everything is drawn by the code**: cards, machines and circuit boards. There are no pictures to load, and the sounds are synthesised.

## Play online with friends

The browser version above is for solo games. Online rooms need the small server that comes with the game, and Node.js 18 or later:

```sh
npm install
npm start     # http://localhost:8080
```

Host it anywhere that runs Node and share its address: [how to host it](docs/DEVELOPMENT.md#play-online-with-friends).

## Read more

- [The cards and the rules](docs/RULES.md)
- [Run it, test it, release it](docs/DEVELOPMENT.md)
- [Sources and licences](docs/CREDITS.md)

The fonts keep their own free licence. The code and the rest of the content have no open licence: all rights reserved.
