# What the teams didn't make themselves

The teams were allowed to use code libraries and fonts, and could order sounds and voices. Everything else in the games is theirs.

## Libraries and fonts

Each one keeps its own license, and the full text lies next to it.

| What | Where | License |
|---|---|---|
| three.js, draws the 3D | `1-hour/vendor/three/`, `1-day/vendor/three/` | MIT |
| SculptGL, a part of it inside three.js | `1-hour/vendor/three/addons/misc/` | MIT |
| Marcellus, font | `1-hour/assets/fonts/`, `1-day/assets/fonts/` | SIL Open Font License 1.1 |
| Alegreya Sans, font | `1-hour/assets/fonts/`, `1-day/assets/fonts/` | SIL Open Font License 1.1 |
| La Belle Aurore, font | `1-day/assets/fonts/` | SIL Open Font License 1.1 |

## Chess positions

The positions the boards start from come out of real games in the [Lichess open database](https://database.lichess.org/), which is free to use (CC0). They're in `positions.json` in each game.

## Sound files

They come with the games so you can play them. **They are not under the MIT license.**

| What | Where | Made with |
|---|---|---|
| Voices | `1-hour/assets/audio/voice.bin`, `1-day/assets/voices/` | ElevenLabs |
| Music and sounds | the rest of `1-hour/assets/audio/`, `1-day/assets/audio/` | OpenAI's sound tool |

The minute's game has no sound files. It makes its music and sounds in code (`1-minute/sound.js`), and that's under the MIT license like the rest of its code.
