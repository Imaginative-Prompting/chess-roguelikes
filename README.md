# Chess as a roguelike, made by AI in 1 minute, 1 hour and 1 day

Claude Opus 5.6 got the same request three times: turn chess into a roguelike that runs in a web browser. Once it had 1 minute, once 1 hour, once 1 day. This is the code of all three games, the way it stood when the time was over.

**[Play all three in your browser](https://imaginativeprompting.com/chess/)**

The video about it: [Watch it on YouTube](https://www.youtube.com/watch?v=NH_CNOEm9_s).

You're one pawn in the middle of a game of chess. To take a piece, you fight it. Win, and you become that piece, or you stay what you are and take a power. At the far end waits the king.

| | [1 minute](1-minute/) | [1 hour](1-hour/) | [1 day](1-day/) |
|---|---|---|---|
| The game's name | The Pawn | Passed Pawn | Passed Pawn |
| Size on your disk | 0.1 MB | 35 MB | 89 MB |
| Sound | made in code | music, sounds and voices | music, sounds and voices |

Each game was made by five sessions of Claude Opus 5.6, working at the same time in the same folder. They could write to each other and try their game in a browser.

## Play on your own computer

It works without the internet once you have the files. You need a computer with a keyboard and mouse, or a controller, and a current desktop browser. The files have to come from a small web server, because browsers don't start games like these from a double click. `play.py` is one, and all it needs is Python 3.

```sh
git clone https://github.com/Imaginative-Prompting/chess-roguelikes.git
cd chess-roguelikes
python3 play.py
```

On Windows the last line is `py play.py`. No git? Use the green “Code” button on this page, then “Download ZIP”. Then open one of these:

- 1 minute: <http://localhost:8000/1-minute/>
- 1 hour: <http://localhost:8000/1-hour/>
- 1 day: <http://localhost:8000/1-day/>

Too hard? The hour's and the day's game have a practice mode in the menu, where you can't die. And they can play themselves: “Watch” in the hour's menu, “Demo” in the day's.

### The keys

**1 minute.** If a click on the board does nothing, use the arrow keys and Enter: the mouse often misses. After you win, click to play again.

| Keyboard and mouse | | Controller |
|---|---|---|
| Click, or arrows and Enter | choose a gold square | Left stick, A |
| W A S D | walk in a fight | Left stick |
| Click | strike, one swing per click | X |
| Space | dodge | A in a fight, B against the king |

**1 hour**

| Keyboard and mouse | | Controller |
|---|---|---|
| Mouse, or W A S D | choose a square, walk | Left stick |
| Left click | go there, strike | A on the board, X in a fight |
| Right click | special attack | Y |
| Space | dash | A |
| E | let your army move, call for help | B |
| Q | slow the clock, or listen with the blindfold on | RB |
| Esc | pause | Start |

**1 day**

| Keyboard and mouse | | Controller |
|---|---|---|
| Mouse, or arrows and Enter | choose a square, go there | Left stick, A |
| W A S D | walk in a fight | Left stick |
| Left click | strike | X |
| Right click | special attack | Y |
| Space | dash | A or B |
| Q | let your army move, call for help | RB |
| F | brilliant move, when the clock around you is full | RT |
| E | listen with the blindfold on | LT |
| Esc | menu | Start |

## The prompts

[PROMPT-1-minute.txt](PROMPT-1-minute.txt), [PROMPT-1-hour.txt](PROMPT-1-hour.txt) and [PROMPT-1-day.txt](PROMPT-1-day.txt) are the whole prompts, word for word, the way session 1 of each team got them. They're the same except for the part about time. The other four sessions got theirs with their own number in it.

Four commands in them were ours, and they aren't in here: `team` was the group chat, `shot` opened the game in a hidden browser and took pictures of it, and `sound` and `voice` ordered sounds and spoken lines.

## What's in here, and what isn't

- **The games are complete.** Nothing in them was changed. We only added a short text file, `ABOUT-THE-SOUND.txt`, to the folders with sound.
- **Not in here:** the teams' own notes and their group chats. So some comments in the code mention files you won't find. The games don't need them.

## License

The games' own code, models and words are under the [MIT license](LICENSE): do what you want with them.

**The sound files are different.** The music, sounds and voices of the hour's and the day's game are here so you can play the games. They're not under the MIT license, so please don't take them out and use them for something else. The voices were made with ElevenLabs, the music and the sounds with OpenAI's sound tool.

The libraries and fonts belong to other people and keep their own licenses. The list is in [THIRD-PARTY.md](THIRD-PARTY.md).
