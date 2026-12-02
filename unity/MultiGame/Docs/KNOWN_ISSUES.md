# Known issues

Date: 2026-12-02. Web frontend and backend were not changed.

1. The latest script edits have not had a confirmed Unity compile. The editor is open and its last recorded script compile failed on errors that were then edited. Batchmode cannot open the project while that editor is running.
2. There are no scenes, prefabs, or Addressables groups. The app is one code-built canvas.
3. URP is not assigned. `ProjectSetup.Apply` can create `Assets/_Project/Settings/UniversalRP.asset` and has not been run.
4. TextMeshPro essentials have not been imported.
5. Android and iOS Unity modules are not installed, so APK, AAB, and the Xcode project were not built.
6. No game has been played in Unity. Only a zero-score Block Master completion was proven over HTTP.
7. Arrow levels use the website's retry-until-solvable approach, but the random stream was not compared with the website's `mulberry32` output.
8. Block Exit optimal search gives up after 8000 states and then stores 1 star. Hard levels can therefore under-rate stars.
9. Puzzle World rooms are generated in the client. They follow the connection and gem rules, not the website's seeded atlas.
10. Chess computer play is a local rules implementation. It is not the server engine. Ranked chess still sends moves to the server.
11. Quiz timing on the scoreboard is entirely the server clock. The on-screen timer is local.
12. The socket client has no ack support and no WebSocket transport. A dropped poll retries three times, then opens a new Engine.IO session. That retry was not induced.
13. Logout leaves the current access token usable. `GET /auth/me` returned 200 after logout.
14. Forgot-password returns 500 because outbound mail failed. Reset password was not tested.
15. Avatar upload has no photo picker. It uploads a file path through `POST /users/avatar`, and that call was not made.
16. There is no `game:rematch` event. Rematch starts a new matchmaking request.
17. Language selection stores `en` on the device. The shell and the server content stay English.
18. Android tokens use private shared preferences, not the keystore.
19. Coin packs, if used, call the existing virtual-coin purchase route. Store billing is not connected, on purpose.
20. Coil Rush has not been run with 50 players. Rendering is one line per snake, which is the intended structure, and its cost is unmeasured.
21. `ProjectSetup` now calls `UnityEditor.AssetPackage.Package.Import`. That call has not been compiled.
