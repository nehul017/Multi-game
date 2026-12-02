# Unity implementation status

Date: 2026-12-02. Project: `unity/MultiGame`. Editor: Unity 6000.6.11f1.

The web frontend and the backend were not modified.

An earlier batchmode compile of this project exited 0. The editor is now open on the same project, so a second batch compile cannot start. The open editor's last finished script compile still reported errors that were edited afterward (`LabelRef.Text` had no getter, `JigsawView` still referenced `pieces`). Those edits are in the files. A compile of the latest files has not been observed, because the editor log has not recorded a newer script compile.

## Project contents

| Area | Status | Evidence |
| --- | --- | --- |
| Scenes | Not implemented | `Assets` contains no `.unity` files. The shell boots from `RuntimeInitializeOnLoadMethod`. |
| Prefabs | Not implemented | No `.prefab` files. UI is built in code. |
| ScriptableObjects | Not implemented | Colors live in `GameTheme`. No `.asset` data objects for games. |
| URP assignment | Partially implemented | URP 17.6.0 is in the manifest. `GraphicsSettings.m_CustomRenderPipeline` is unassigned. `ProjectSetup.EnsurePipeline` can create and assign the asset. It has not been executed. |
| TextMeshPro essentials | Partially implemented | TMP comes from `com.unity.ugui`. Essentials import is in `ProjectSetup.ImportTmp` and has not been executed. The shell falls back to legacy `Text` when the SDF font is missing. |
| Addressables | Partially implemented | Package `2.11.2` is in `manifest.json` and `packages-lock.json`. No Addressables settings or groups exist. |
| Android identifier | Implemented, not built | `com.multigame.mobile`, IL2CPP, ARM64, min SDK 26, cleartext manifest for development HTTP. |
| iOS identifier | Implemented, not built | `com.multigame.mobile`. Keychain plugin is in `Assets/Plugins/iOS`. `insecureHttpOption` is set to Development Only inside `ProjectSetup`, which has not been executed. |
| App icons and splash | Not implemented | No custom icon or splash assets. |

## Screens

| Screen | Status |
| --- | --- |
| Splash, onboarding, login, register, verify, forgot, reset | Implemented. Login, register, refresh, me, and a real email-verify token were tested over HTTP. Forgot-password returns 500 because the server cannot send mail. |
| Home, catalog, search, details | Implemented. Catalog parsing was wrong (`data` is `{ data, total, page, pages }`) and now reads `data.data`. Not exercised inside the Unity player. |
| Profile, edit profile, wallet tabs, leaderboard, history, friends, notifications, chat, settings, help, privacy, terms | Implemented. The matching GET routes returned 200. Chat now sends `type: "text"`, which the validator accepts. A chat POST returned 201. |
| Offline, session expired, language, confirm | Implemented as pages plus a status banner. Not exercised in the player. |
| Avatar upload | Partially implemented. `POST /users/avatar` multipart upload exists. The UI takes a file path. There is no gallery picker. The upload was not sent. |
| Rematch | Partially implemented. There is no `game:rematch` event. The button starts a new `game:matchmaking` search. |
| In-match invite | Implemented against `game:inviteFriend`. Not exercised in the player. |
| Loading, empty, error | Partially implemented. A loading overlay and toasts exist. Empty lists depend on the paginated `Rows` helper. Dedicated recovery is a banner, not a full player test. |

## Games

Every catalog slug has a native view in `GameHost`. None of the 17 were played inside Unity. Solo completion was tested only for a zero-score Block Master session over HTTP.

| Game | Status | Notes |
| --- | --- | --- |
| Block Master | Partially implemented | 10x20, hold, bag, line scores `[0,100,300,500,800] * current level`, then level update. Clears null full rows and column-packs, matching `collapseClearedRows`. Not play-tested. |
| Puzzle World | Partially implemented | 12 generated rooms and the web score cap. Paths are not the website's seeded rooms. |
| Jigsaw World | Partially implemented | Drag a piece onto its home slot. Score uses `level * 400 + timeBonus + 200`. Duration is the real elapsed time, not a forced 2000 ms. Not play-tested. |
| Arrows | Partially implemented | Generator retries until a removal order exists. Scoring matches `max(100, level*100+400-moves*8+stars*120+hearts*40)`. Seeds are not proven identical to the website. |
| Block Exit | Partially implemented | 80 baked levels. Stars use `moves <= optimal`, `optimal+3`, or `optimal+6` under 120 seconds. The search stops at 8000 states and then records 1 star. Not compared with the website solver tests. |
| Bottle Shooter 3D | Partially implemented | Eight level configs, raycast, ammo, timer, moving and spinning bottles. Scores follow the website kind table. Not play-tested. |
| Coil Rush | Partially implemented | One `LineRenderer` per snake and frame-rate-independent interpolation. No 50-player run. |
| Tic Tac Toe | Partially implemented | Server `place` moves, private room, bot button, matchmaking. A long-poll `game:createRoom` returned `game:roomCreated`. The board was not played. |
| Connect Four | Partially implemented | Server `drop`. Not play-tested. |
| Chess | Partially implemented | Ranked moves go to the server. Computer and local use a local rules table. A computer win is sent as `loss` for the human. En passant state is restored after a legality test. Not play-tested. |
| Ludo | Partially implemented | `roll` and `move` with the seat's numeric `tokenId`. Only the signed-in seat can send a move. Not play-tested. |
| Quiz Battle | Partially implemented | Sends `answer`. The server replaces `timeMs` with its own clock. The local 20-second label no longer resets on every redraw. Not play-tested. |
| Carrom | Partially implemented | Sends `shoot` and draws the last server piece positions. It does not decide pockets or fouls. Not play-tested. |
| Mindi | Partially implemented | `play-card` and `select-trump` from `myHand`. Not play-tested. |
| Rummy | Partially implemented | Actions come from `legalActions`. Declare is sent only when `declareCardIds` contains the selected card. Meld legality stays on the server. Not play-tested. |
| Poker | Partially implemented | Table create and sit use the REST routes. The view renders `players`, `myCards`, `communityCards`, `pot`, and `allowedActions`. No table was opened in this audit. |
| Fruit Slots | Partially implemented | Join, spin, and leave use the server events. Reels are shown as 3 rows of 5 from `game:state` or `game:spin:result`. Config GET returned 200. No spin was sent, so no balance was changed. |
