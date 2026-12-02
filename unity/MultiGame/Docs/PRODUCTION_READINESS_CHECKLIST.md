# Production readiness checklist

Date: 2026-12-02. This build is not production ready.

| Requirement | Classification | Evidence |
| --- | --- | --- |
| Web frontend unchanged | Implemented | No frontend files were edited in this audit. |
| Backend unchanged | Implemented | No backend files were edited. |
| Unity project compiles | Partially implemented | An earlier batchmode compile exited 0. The latest edits are waiting on the open editor. |
| All 17 games have a native module | Implemented | `GameHost` switches on every catalog slug. |
| All 17 games tested | Not implemented | No Unity play session. |
| Server-authoritative multiplayer, poker, and slots | Implemented in the client paths | Those views render server payloads. The paths were not played. |
| Authentication | Tested successfully for register, login, refresh, me, and email verify | Forgot-password is blocked on mail. Reset was not tested. |
| Catalog, wallet, leaderboard, history, friends, notifications | Tested successfully over HTTP | Unity player display was not opened. Catalog and paged lists now read `data.data`. |
| Chat | Tested successfully over HTTP | 201 with `type: "text"`. |
| Socket.IO v4 long-poll, four namespaces, private room | Tested successfully | See `SOCKET_TEST_REPORT.md`. |
| Socket reconnect, background, 50-player Coil | Not tested | |
| Offline, session expired, confirm, language, reconnect banner | Implemented | Not opened in the player. |
| Avatar upload | Partially implemented | No picker, no upload call. |
| URP, TMP essentials, Addressables groups | Partially implemented | Packages or scripts exist. Assets were not created. |
| Android APK and AAB | Blocked | Unity Android module is not installed. |
| iOS Xcode project | Blocked | Unity iOS module is not installed. |
| Real-device test | Not implemented | |
| 60 FPS, memory, battery | Not tested | |
| Store billing | Not implemented | Intentionally off until store gambling rules are approved. |
| Production HTTP | Not enabled | Development cleartext remains for local API use. |

## Before a release build

1. Close the open Unity editor and confirm a clean compile.
2. Run `MultiGame.EditorTools.ProjectSetup.Apply` so URP, TMP essentials, bundle ids, and development-only HTTP are applied.
3. Install the Unity Android and iOS modules.
4. Play each of the 17 games against the local server and record the server's accept or reject.
5. Replace development HTTP with HTTPS before a store build.
6. Add icons, a splash screen, and a release signing setup.
7. Run the signed build on a phone and a tablet for each platform.
