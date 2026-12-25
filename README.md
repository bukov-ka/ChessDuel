# Chess Duel

[Русская версия](README.ru.md)

A turn-based tactics game that crosses chess with X-COM: sixteen pieces a side, guns, cover, fog of war, and a game that lasts until a king dies.

**[Play in the browser](https://bukov-ka.github.io/ChessDuel/)** on a computer or a phone. Nothing to install.

![Chess Duel](docs/screenshot.jpg)

- One piece acts per turn, just like in chess, spending action points on steps and shots.
- Pawns are riflemen, knights leap over walls, bishops are snipers, rooks carry miniguns and rockets, and the queen does nearly everything.
- Large random maps with destructible cover. Any map can be replayed by its number.
- Against the computer (three levels), two players on one device, or the AI against itself.
- English and Russian, chosen by the browser's language or in the menu.

The short rules are in the game. For line of fire, shots around corners, hit chances and all the numbers, see **[Mechanics](docs/mechanics.md)**.

## Running locally

Open `index.html` in a browser. It is plain HTML, CSS and JavaScript with no dependencies and no build step.

## Code

| File | Contents |
| --- | --- |
| `js/data.js` | all balance: terrain, pieces, weapons, rules |
| `js/map.js` | map generator |
| `js/engine.js` | game rules, independent of the browser |
| `js/ai.js` | computer player |
| `js/art.js`, `js/view.js` | drawing, camera, effects |
| `js/ui.js`, `js/coach.js` | input, panels, sound, first-game tutorial |
| `js/i18n.js` | Russian dictionary |

`node tests/sim.js 20 normal hard` plays 20 AI games (White normal, Black hard) and checks that the state stays consistent.

## Feedback and license

Ideas and bugs go to [Issues](https://github.com/bukov-ka/ChessDuel/issues). The code is under the [MIT license](LICENSE).
