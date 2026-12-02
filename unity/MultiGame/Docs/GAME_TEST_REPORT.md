# Game test report

Date: 2026-12-02. No Unity player session was run. The editor has the project open, so batchmode play mode could not be started.

## What was executed

A zero-score Block Master solo session was created and completed through the live API, using the same routes the Unity `SoloSession` class calls.

- `POST /api/matches/session` with `gameType: block-master` returned 201 and a match id.
- `POST /api/matches/:id/complete` with `score: 0`, `lines: 0`, `level: 1`, `durationMs: 1200`, `result: completed` returned 200.

A chess computer session create returned 201. It was not played and was not completed.

No other game was started from Unity, and no multiplayer move was submitted.

## Rule fixes made before this report

These are code changes, not passing play tests.

1. Chess computer result is `win` only when the human (white) wins, `loss` when black wins, and `draw` on a draw. Duration is elapsed time. The legality test restores the en-passant square.
2. Quiz no longer resets its local clock on every redraw. The server still scores with `Date.now() - roundStartTime` and ignores the client's `timeMs`.
3. Jigsaw pieces drag onto a home slot. Completion no longer marks a piece placed because it was near its scrambled index, and it no longer reports a fake minimum duration.
4. Arrow levels are rejected unless a full removal order exists.
5. Block Exit stars use the website formula against a breadth-first optimal-move search, capped at 8000 states.
6. Block Master scores a clear with the level before the level increases, then column-packs the nulled rows. That matches `lineScore` and `collapseClearedRows`.
7. Carrom only displays server piece coordinates.
8. Ludo move buttons are limited to the signed-in seat. Token ids stay the server's per-seat numbers.
9. Rummy declare uses `declareCardIds` from the authorized board. The client does not evaluate melds.
10. Poker buttons come from `allowedActions`. Hole cards come from `myCards`.
11. Fruit Slots reads `balance`, `lastWin`, and `lastReels` from `game:state` and the spin result. The grid is 3 rows by 5 reels.
12. Coil Rush keeps one line per snake and interpolates with `1 - exp(-10 * dt)`.

## Not tested

- Any of the 17 games inside the Unity editor or on a device.
- A non-zero solo score against the validator.
- Puzzle World room parity with the website seeds.
- Arrow seed parity with `mulberry32` on the website.
- Block Exit optimal moves against `solver.test.ts`.
- Carrom shot acceptance, queen, and fouls.
- Ludo dice and capture timing.
- Rummy show acceptance and rejection.
- Poker betting, draw, and showdown rendering.
- A slots spin and the following balance.
- Coil Rush with more than one snapshot, or with 50 players.
- 60 FPS, memory, battery, and scene load time. There is one runtime scene bootstrap and no scene files to load.
