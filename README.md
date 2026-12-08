# summit-sunday-soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Bounty-Hunter99/summit-sunday-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Bounty-Hunter99/summit-sunday-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Summit Sunday** — alpine broadcast soccer: a 7-a-side match between Summit
Athletic and Valley Rovers at the Summit Bowl, presented like a Sunday TV
game with a scorebug, live commentary line, crowd and half-time statistics.

## The game

- Complete matches: two halves, a running clock, kick-offs after goals,
  throw-ins, corners, goal kicks, fouls, free kicks and penalties.
- Depth that rewards shaping a move: weighted passes, through balls,
  pressing with a hunting defender and a screening second man, charged
  shots that rise, diving keepers, and stamina that makes sprinting and
  pressing real decisions.
- Rehearsed corner routines: the taker swings it to the penalty-spot
  corridor while three attackers split near-post / penalty-spot /
  far-post, markers stay touch-tight, and the keeper shades the near
  post or claims the six-yard drop — headers, clearances and claims all
  come out of the same contested cross.
- A broadcast read on every decision: shot trajectory to the far post,
  pass and through-ball lanes, PRESS/SCREEN markers, a labelled stamina
  card, and possession + momentum bars under the scorebug.
- Three modes: Quick Match, the Summit Cup (quarter-final, semi-final,
  final, penalties if level) and a standalone Penalty Shootout.
- Three difficulties, synthesised crowd and whistle audio, and a live
  AI-versus-AI attract match behind the title screen.

Controls: WASD / arrows to move, X pass or tackle, C through ball, hold
SPACE to charge a shot, SHIFT to sprint, Q to switch player, P pause, M mute.

## Run it

```sh
node serve.ts
# then open http://127.0.0.1:8939/
```

The hand-in program is `main.ts`: it copies `game/` and `screenshots/` to
the output directory and writes `dossier.json` with the kit's
`buildDossier`. The game itself is plain static files under `game/` with
no network requests and no build step.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7053etrm&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>

## License

MIT
