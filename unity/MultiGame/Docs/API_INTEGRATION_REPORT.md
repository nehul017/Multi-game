# API integration report

Date: 2026-12-02. Target: `http://localhost:5000/api` on the already running backend. No backend file was changed.

A throwaway account was registered for the calls. Tokens are not recorded here.

| Call | Result | Status |
| --- | --- | --- |
| POST /auth/register | Tested successfully | 201, "Registration successful. Please verify your email." |
| POST /auth/login | Tested successfully | 200, access and refresh tokens present |
| GET /auth/me | Tested successfully | 200 |
| POST /auth/refresh | Tested successfully | 200, new access token |
| GET /auth/verify-email/:token | Tested successfully | A real token was read from the local `users` collection and returned 200, "Email verified successfully". A following `/auth/me` showed the verified flag. A fake token returned 400. |
| POST /auth/forgot-password | Blocked | 500, "Failed to send reset email. Try again later." The mail provider is not configured. |
| POST /auth/reset-password | Not tested | Needs a reset token from the failed mail send. |
| POST /auth/logout | Tested successfully | 200 |
| GET /auth/me after logout | Tested | Still 200 with the same bearer token. Logout did not revoke that access token. This is existing server behavior. |
| GET /games?limit=100 | Tested successfully | 200. Body is `{ data: { data: [17 games], total, page, pages } }`. The client was reading `data` as an array and would have shown an empty catalog. It now reads `data.data`. |
| GET /economy/wallet, transactions, daily-login, missions, store, inventory | Tested successfully | Each returned 200. |
| GET /leaderboard/tic-tac-toe?period=all_time | Tested successfully | 200. Rows are nested at `data.data` (2 rows in this database). The client now accepts either a bare array or that page object. |
| GET /users/match-history | Tested successfully | 200, nested page, 0 rows for the new user. |
| GET /users/profile | Tested successfully | 200 |
| GET /users/friends | Tested successfully | 200, empty array |
| GET /notifications | Tested successfully | 200, nested page, 0 rows |
| GET /games/classic-fruit-slots/config | Tested successfully | 200 |
| GET /games/poker/config | Tested successfully | 200 |
| POST /matches/session block-master | Tested successfully | 201 with match id |
| POST /matches/:id/complete | Tested successfully | 200 for the zero-score payload |
| POST /matches/session chess computer | Tested successfully | 201. Match was not completed. |
| POST /chat/messages | Tested successfully | 201 when `type` is `text` and `receiver` is a user id. `type: "private"` returned 400. The client now sends `text`. |
| POST /users/avatar | Not tested | Multipart client exists. No file was uploaded. |
| Coin pack purchase | Not tested | Would credit virtual coins. Left uncalled. |
| Poker table create and sit | Not tested | Client code calls the routes. No table was created in this pass. |
