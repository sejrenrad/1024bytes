# Run it, test it, release it

**English** · [Français](fr/DEVELOPMENT.md) · [Back to the README](../README.md)

You need Node.js 18 or later. There is no build step: the client is plain JavaScript (ES modules), and the cards are drawn as SVG by the code, without any image file.

```sh
npm install
npm start            # http://localhost:8080, or PORT=3000 npm start
npm test             # robots against robots
```

## Play online with friends

Host the server on anything that runs Node (Render, Fly.io, a VPS…) and share its address. Behind a reverse proxy, allow the WebSocket upgrade on `/ws`.

The server is authoritative: a client only receives its own hand, and what is public at the table.

## Test it

`npm test` plays thousands of rounds between robots and checks after each move that the game stays consistent. These simulations were also used to tune the targets. With the discard pile shuffled back in, more than 95% of the rounds are completed. With four players on their own, aiming for 1024 bytes completes only 72% of them, hence the target of 768 with an extension.

The odds of the hotline are set in `HOTLINE` (`public/js/engine.js`), and `node test/hotline.js` measures the results. `node test/levels.js` compares the levels of the robots.

For debugging, `/?speed=0.1` speeds the robots up in solo games.

## Print the cards

`print.html` lays out the 106 cards at poker size (63 × 88 mm), nine to an A4 page. Boxes add the card backs and the hacker cards.

## Release it

On every push to `main`, GitHub Actions ([`build.yml`](../.github/workflows/build.yml)) runs the tests and prints the cards to a PDF. When the version in `package.json` is new, it releases it with that PDF.

## What is where

```
server.js               static files and WebSocket rooms (ws)
public/
  index.html            the interface: home, room, table
  print.html            the printable cards
  css/style.css
  js/cards.js           the 106 cards                       ┐
  js/engine.js          the rules: pure, state is JSON      │
  js/bot.js             the robots, three levels            │
  js/host.js            runs a match: robots, timers        │ shared by the
  js/files.js           the files: pixel art, effects       │ browser and
  js/events.js          the network events                  │ the server
  js/personas.js        tempers and lines of the robots     │
  js/commentary.js      the commentator                     ┘
  js/session.js         local session (solo) or remote one (WebSocket)
  js/payload.js         thumbnails, the window that runs a file, the collection
  js/art.js             SVG drawings of the cards, avatars, icons
  js/audio.js           synthesised sound effects (WebAudio)
  js/app.js             screens, rendering, interactions, animations
test/                   simulations between robots
```
