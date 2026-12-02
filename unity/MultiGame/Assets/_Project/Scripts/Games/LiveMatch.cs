using System;
using MultiGame.App;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class LiveMatch : MonoBehaviour
    {
        protected string slug;
        protected string roomId;
        protected string matchId;
        protected JObject state = new JObject();
        protected JArray players = new JArray();
        protected string phase = "idle";
        protected int countdown;
        protected UiKit.Field inviteField;
        protected RectTransform root;
        protected bool bound;

        protected virtual void Awake()
        {
            root = gameObject.GetComponent<RectTransform>();
        }

        protected virtual void OnEnable()
        {
            Bind();
            var savedGame = PlayerPrefs.GetString("mg_active_game", "");
            var savedRoom = PlayerPrefs.GetString("mg_active_room", "");
            if (savedGame == slug && !string.IsNullOrEmpty(savedRoom))
            {
                roomId = savedRoom;
                phase = "reconnecting";
                AppShell.Instance.Socket.EmitNamespace("/game", "game:joinRoom", new JObject { ["roomId"] = roomId });
            }
        }

        protected virtual void OnDisable()
        {
            if (!bound || AppShell.Instance == null) return;
            var socket = AppShell.Instance.Socket;
            socket.Off("game:roomCreated");
            socket.Off("game:matchFound");
            socket.Off("game:reconnected");
            socket.Off("game:moveMade");
            socket.Off("game:gameOver");
            socket.Off("game:countdown");
            socket.Off("game:error");
            socket.Off("error");
            bound = false;
        }

        protected void Bind()
        {
            if (bound) return;
            var socket = AppShell.Instance.Socket;
            socket.On("game:roomCreated", OnRoom);
            socket.On("game:matchFound", OnMatch);
            socket.On("game:reconnected", OnMatch);
            socket.On("game:moveMade", OnMove);
            socket.On("game:gameOver", OnOver);
            socket.On("game:countdown", data =>
            {
                countdown = data?["count"]?.Value<int>() ?? data?.Value<int>() ?? 0;
                phase = "countdown";
                Render();
            });
            socket.On("game:error", data => AppShell.Instance.Toast(data?["message"]?.ToString() ?? "Game error"));
            socket.On("error", data => AppShell.Instance.Toast(data?["message"]?.ToString() ?? "Game error"));
            bound = true;
        }

        void OnRoom(JToken data)
        {
            roomId = data?["roomId"]?.ToString();
            matchId = data?["matchId"]?.ToString();
            phase = "waiting";
            Remember();
            Render();
        }

        void OnMatch(JToken data)
        {
            roomId = data?["roomId"]?.ToString() ?? roomId;
            matchId = data?["matchId"]?.ToString() ?? matchId;
            players = data?["players"] as JArray ?? players;
            if (data?["gameState"] is JObject next) state = next;
            phase = data?["status"]?.ToString() ?? state.Value<string>("status") ?? "playing";
            Remember();
            Render();
        }

        void OnMove(JToken data)
        {
            if (data?["gameState"] is JObject next) state = next;
            if (data?["players"] is JArray nextPlayers) players = nextPlayers;
            phase = state.Value<string>("status") ?? "playing";
            Render();
        }

        void OnOver(JToken data)
        {
            if (data?["gameState"] is JObject next) state = next;
            phase = "finished";
            PlayerPrefs.DeleteKey("mg_active_room");
            AppShell.Instance.Audio.Play("win");
            Render();
        }

        protected void Remember()
        {
            if (string.IsNullOrEmpty(roomId)) return;
            PlayerPrefs.SetString("mg_active_room", roomId);
            PlayerPrefs.SetString("mg_active_game", slug);
        }

        protected bool MyTurn()
        {
            var current = state.Value<string>("currentTurn") ?? state.Value<string>("currentPlayer");
            return !string.IsNullOrEmpty(current) && current == MultiGame.Core.Session.UserId;
        }

        protected void ClearRoot()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
        }

        protected void Matchmake(JObject settings = null)
        {
            phase = "searching";
            Render();
            var body = new JObject { ["gameSlug"] = slug };
            if (settings != null) body["settings"] = settings;
            AppShell.Instance.Socket.EmitNamespace("/game", "game:matchmaking", body);
        }

        protected void CreateRoom(JObject settings)
        {
            phase = "creating";
            AppShell.Instance.Socket.EmitNamespace("/game", "game:createRoom", new JObject
            {
                ["gameType"] = slug,
                ["settings"] = settings ?? new JObject()
            });
        }

        protected void FillBot()
        {
            if (string.IsNullOrEmpty(roomId)) return;
            AppShell.Instance.Socket.EmitNamespace("/game", "game:fillBot", new JObject { ["roomId"] = roomId });
        }

        protected void ReadyUp()
        {
            if (string.IsNullOrEmpty(roomId)) return;
            AppShell.Instance.Socket.EmitNamespace("/game", "game:ready", new JObject { ["roomId"] = roomId });
        }

        protected void Send(string action, JObject move)
        {
            if (string.IsNullOrEmpty(roomId)) return;
            move["action"] = action;
            AppShell.Instance.Socket.EmitNamespace("/game", "game:makeMove", new JObject
            {
                ["roomId"] = roomId,
                ["gameId"] = slug,
                ["matchId"] = matchId,
                ["action"] = action,
                ["type"] = action,
                ["payload"] = move,
                ["moveData"] = move,
                ["actionId"] = Guid.NewGuid().ToString(),
                ["timestamp"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
            });
        }

        protected void Surrender()
        {
            if (!string.IsNullOrEmpty(roomId))
                AppShell.Instance.Socket.EmitNamespace("/game", "game:surrender", new JObject { ["roomId"] = roomId });
        }

        protected void OfferDraw()
        {
            if (!string.IsNullOrEmpty(roomId))
                AppShell.Instance.Socket.EmitNamespace("/game", "game:offerDraw", new JObject { ["roomId"] = roomId });
        }

        protected void AcceptDraw()
        {
            if (!string.IsNullOrEmpty(roomId))
                AppShell.Instance.Socket.EmitNamespace("/game", "game:acceptDraw", new JObject { ["roomId"] = roomId });
        }

        protected void LobbyButtons(Transform parent, bool bots)
        {
            UiKit.Text(parent, phase.ToUpperInvariant() + (string.IsNullOrEmpty(roomId) ? "" : "  ·  " + roomId), 13, GameTheme.Gold);
            UiKit.Button(parent, "Find match", () => Matchmake(), GameTheme.Purple);
            UiKit.Button(parent, "Private room", () => CreateRoom(new JObject { ["mode"] = "private" }), GameTheme.Blue);
            if (bots) UiKit.Button(parent, "Fill bot", FillBot, GameTheme.BackgroundRaised);
            UiKit.Button(parent, "Ready", ReadyUp, GameTheme.Cyan);
            UiKit.Button(parent, "Surrender", Surrender, GameTheme.Danger);
            UiKit.Button(parent, "Offer draw", OfferDraw, GameTheme.BackgroundRaised);
            UiKit.Button(parent, "Accept draw", AcceptDraw, GameTheme.Gold);
            if (phase == "finished")
                UiKit.Button(parent, "Rematch", () => { roomId = null; phase = "idle"; Matchmake(); }, GameTheme.Purple);
            if (!string.IsNullOrEmpty(roomId))
            {
                inviteField = UiKit.FieldBox(parent, "Friend user id");
                UiKit.Button(parent, "Invite friend", () =>
                {
                    var friendId = inviteField != null ? inviteField.Text.Trim() : "";
                    if (string.IsNullOrEmpty(friendId))
                    {
                        AppShell.Instance.Toast("Enter a friend id.");
                        return;
                    }
                    AppShell.Instance.Socket.EmitNamespace("/game", "game:inviteFriend", new JObject
                    {
                        ["friendId"] = friendId,
                        ["roomId"] = roomId,
                        ["gameType"] = slug
                    });
                }, GameTheme.Blue);
            }
            if (countdown > 0) UiKit.Text(parent, "Starting in " + countdown, 22, GameTheme.Text);
        }

        protected virtual void Render() { }
    }
}
