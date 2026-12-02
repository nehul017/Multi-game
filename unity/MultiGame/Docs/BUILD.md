# MultiGame Unity client

Native Android and iOS client for the existing MultiGame platform. The Next.js app and the Node backend are not modified by this project.

## Open

Unity 6000.6.11f1 or the same 6000.6 line.

`unity/MultiGame` is the Unity project.

## Server

The client reads `Assets/StreamingAssets/config.json`.

- `apiBaseUrl` defaults to `http://localhost:5000/api`
- `socketUrl` defaults to `http://localhost:5000`

A device on the same network cannot use `localhost`. Set the machine LAN address in Settings, then restart. Development builds allow HTTP. Release builds should use HTTPS.

Socket.IO uses Engine.IO v4 long-polling, which this server already accepts (`EIO=4`, transport polling). The JWT is sent in the namespace connect packet as `{ "token" }`, matching `socket.handshake.auth.token`.

## What is implemented

- Auth: register, login, email-token verification, forgot and reset password, refresh token, logout.
- Shell: splash, onboarding, home, catalog, search, categories, details, profile, wallet, daily reward, missions, store, inventory, leaderboard, history, friends, chat, notifications, settings, help, privacy, terms.
- All 17 games have a native scene module. Multiplayer games send the existing socket events. Solo games post `/api/matches/session` and `/complete` with the same score fields the website uses.
- Poker and slots do not calculate payouts. They render server payloads.
- Tokens use the iOS Keychain and Android app-private storage on device. The editor uses PlayerPrefs.

## Not done in this pass

- Store billing. Coin packs call the existing server endpoint and are labeled as virtual coins. Apple and Google real-money purchase is intentionally not enabled.
- Device APK, AAB, and Xcode export. Those require this project opened in Unity, then File > Build Settings. A successful editor compile is not a device test.
- CORS. If a device handshake is rejected, the backend `CORS_ORIGIN` allow-list needs an explicit approval before it is changed.

## Build notes

Android package: `com.multigame.mobile`. IL2CPP, ARM64, minimum SDK 26.

iOS bundle id: `com.multigame.mobile`.

Portrait and landscape are both allowed. The shell uses the device safe area.
