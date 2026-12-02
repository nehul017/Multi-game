# Socket test report

Date: 2026-12-02. Server: Socket.IO 4 on `http://localhost:5000`. The server allows `websocket` and `polling`.

## Transport

The Unity client uses Engine.IO v4 long-polling (`EIO=4&transport=polling`). It does not open a WebSocket.

Long-polling was chosen because it matches a transport this server already accepts and it stays inside `UnityWebRequest`, so the project does not add a native socket plugin. The same HTTP polling path was used for the tests below.

The JWT is sent in the namespace connect packet as `{"token":"..."}`, which the server reads from `socket.handshake.auth.token`.

## Results

| Check | Status | Evidence |
| --- | --- | --- |
| Engine.IO open packet | Tested successfully | `GET /socket.io/?EIO=4&transport=polling` returned a `0{sid}` packet. |
| Socket.IO connect with auth | Tested successfully | POST of `40{"token"}` returned 200. |
| Namespaces `/`, `/game`, `/chat`, `/notifications`, `/presence` | Tested successfully | A later poll contained `40`, `40/game`, `40/chat`, `40/notifications`, and `40/presence`, each with its own sid. |
| Private room | Tested successfully | `42/game,["game:createRoom", {gameType:"tic-tac-toe", settings:{mode:"private"}}]` was accepted. A following poll contained `game:roomCreated` and `game:created`. The first poll after the POST did not contain the room event. The client must keep polling, which it does. |
| Bot fill, ready, moves, game over | Not tested | The room was created and then the test stopped. |
| Event acknowledgements | Not implemented | The client parses event packets. It does not send Socket.IO ack ids. The game API used here emits events rather than requiring acks. |
| Event ordering | Partially tested | Packets in one poll body are split on the Engine.IO record separator and handled in that order. |
| Duplicate handlers | Partially implemented | `On` appends. `Off` removes every handler for that event name. One game view is open at a time. |
| Match restoration | Implemented, not tested | `LiveMatch` stores `mg_active_room` and emits `game:joinRoom` on enable. |
| Reconnection | Partially implemented | After three failed polls the client drops the sid and opens a new handshake. This failure path was not induced. |
| Network drop, background, foreground | Not tested | No device or player run. The shell shows "Reconnecting to the game server." when the socket reports a poll failure. |
| Notifications push | Partially tested | During the room session a poll contained `notification:unreadCount`. |
