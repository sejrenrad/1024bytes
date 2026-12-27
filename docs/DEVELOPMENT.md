# Run it, test it, release it

**English** · [Français](fr/DEVELOPMENT.md) · [Back to the README](../README.md)

You need Node.js 18 or later. There is no build step: the pages are plain JavaScript (ES modules), HTML and CSS.

```sh
npm install
npm start            # http://localhost:8080, or PORT=3000 npm start
npm test             # the rules, online play, robots against robots
```

## Play online with friends

Host `server.js` anywhere that runs Node and share its address. Behind a reverse proxy, allow the WebSocket upgrade on `/ws`. On a home network, `http://<address of the computer>:8080` is enough.

The server is authoritative: a client only ever receives its own hand and what is public at the table.

A player who loses the connection keeps the seat, and a robot plays there until they are back. If the host stays away for more than 20 seconds, another player becomes the host; whoever created the room gets the role back on returning. An empty room lasts 30 minutes.

## Test it

`npm test` checks the rules one by one, the turns and timers of a match, plays online against a real server, and runs robots against each other while checking after every move that no card is lost or duplicated.

`node test/levels.js` measures how far apart the robot levels are, and `node test/hotline.js` does the same for the hotline. For debugging, `/?speed=0.1` speeds the robots up in solo games.

## Print the cards

`print.html` lays the cards out nine to an A4 page, at poker size (63 × 88 mm), with a cheat sheet. Boxes add the Hack cards and the card backs, for double-sided printing. The address can tick them too: `print.html?hacker&backs`.

## The pictures

The website and the READMEs show pictures of the real game, in rounds set up by hand. GitHub takes them again on every push to `main`, so they always match it: a missing or blank picture stops the build. They are not in the repository. To see them before a push, `node tools/screenshots.mjs` puts them in `screenshots/`; it needs Chrome or Chromium.

## Release it

On every push to `main`, GitHub Actions ([`build.yml`](../.github/workflows/build.yml)) runs the tests, prints the cards to a PDF, takes the pictures and updates the website. The website is a presentation page in English and French (`site/`), with the solo game in `play/`. `node tools/site.mjs` puts it together in `_site/`; it goes online only if the repository is public.

To release an update, raise `version` in `package.json` and `package-lock.json`. The game reads it from there and shows it in its settings and at the end of its rules. The workflow publishes the new version by itself, with the PDF. Its notes are the message of the commit that raised the version.

Solo games are saved in the browser. If the format of a save changes, raise `SAVE_VERSION` in `public/js/session.js` and convert the old one there, so that nobody loses a game.

## What is where

```
server.js              static files and WebSocket rooms
public/
  js/cards.js          the 123 cards                       ┐
  js/engine.js         the rules: pure, state is JSON      │
  js/contracts.js      contracts                           │ shared by the
  js/events.js         network events                      │ browser and
  js/files.js          the files players send              │ the server
  js/bot.js            the robots                          │
  js/personas.js       their tempers and lines             │
  js/commentary.js     the commentator                     │
  js/host.js           runs a match: turns, timers, robots ┘
  js/session.js        solo session, with its save, or online session
  js/app.js            wires the screens to the session
  js/ui/               screens, dialogs, animations
  js/art/              cards, emblems, machines, boards, LCD and LED displays
  css/                 base, home, table, sheets
  print.html           the printable cards
test/                  rules, online play, simulations
site/                  the presentation page
tools/                 puts the website together, takes the pictures
```
