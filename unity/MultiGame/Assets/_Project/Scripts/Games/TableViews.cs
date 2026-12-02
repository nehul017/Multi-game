using MultiGame.App;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class MindiView : LiveMatch
    {
        void Start() { slug = "mindi"; Render(); }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            var board = state["board"] as JObject;
            UiKit.Text(content, "Trump " + (board?["trumpSuit"]?.ToString() ?? "hidden") + "  ·  phase " + board?["phase"], 15, GameTheme.Gold);
            var trick = board?["currentTrick"] as JArray;
            if (trick != null) UiKit.Text(content, "Trick " + trick.Count + " cards", 14, GameTheme.Muted);
            var hand = board?["myHand"] as JArray ?? board?["hand"] as JArray;
            if (hand == null) return;
            foreach (var card in hand)
            {
                var id = card["id"]?.ToString();
                UiKit.Button(content, CardLabel(card), () => Send("play-card", new JObject { ["cardId"] = id }), GameTheme.Card);
            }
            if (board?["phase"]?.ToString() == "trump_selection")
            {
                foreach (var suit in new[] { "hearts", "diamonds", "clubs", "spades" })
                {
                    var chosen = suit;
                    UiKit.Button(content, "Trump " + chosen, () => Send("select-trump", new JObject { ["suit"] = chosen }), GameTheme.Gold);
                }
            }
        }

        public static string CardLabel(JToken card)
        {
            if (card == null) return "";
            return (card["rank"]?.ToString() ?? "?") + " " + (card["suit"]?.ToString() ?? "");
        }
    }

    public class RummyView : LiveMatch
    {
        string selected;

        void Start() { slug = "rummy"; Render(); }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            var formats = UiKit.Node("Formats", content);
            formats.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            formats.AddComponent<LayoutElement>().minHeight = 40;
            foreach (var format in new[] { "points", "pool", "deals" })
            {
                var captured = format;
                UiKit.Button(formats.transform, captured, () => CreateRoom(new JObject { ["format"] = captured, ["seatCount"] = 2 }), GameTheme.Blue);
            }
            var board = state["board"] as JObject;
            var openCard = board?["openTop"];
            if (openCard == null && board?["open"] is JArray pile && pile.Count > 0) openCard = pile[pile.Count - 1];
            UiKit.Text(content, "Open " + MindiView.CardLabel(openCard), 14, GameTheme.Gold);
            var groups = board?["suggestedGroups"] as JArray;
            if (groups != null && groups.Count > 0)
                UiKit.Text(content, "Server groups " + groups.Count + ". Show is accepted only when the server lists the card.", 13, GameTheme.Muted);
            var actions = board?["legalActions"] as JArray;
            if (actions != null)
            {
                foreach (var action in actions)
                {
                        var name = action.ToString();
                        if ((name == "discard" || name == "declare") && string.IsNullOrEmpty(selected))
                        {
                            UiKit.Button(content, name, () => AppShell.Instance.Toast("Select a card first."), GameTheme.Purple);
                            continue;
                        }
                        if (name == "declare")
                        {
                            var allowed = board?["declareCardIds"] as JArray;
                            var cardId = selected;
                            var permitted = allowed == null;
                            if (allowed != null)
                            {
                                permitted = false;
                                foreach (var id in allowed) if (id.ToString() == cardId) permitted = true;
                            }
                            UiKit.Button(content, name, () =>
                            {
                                if (!permitted)
                                {
                                    AppShell.Instance.Toast("The server does not accept a show with that card.");
                                    return;
                                }
                                Send(name, new JObject { ["cardId"] = cardId });
                            }, GameTheme.Purple);
                            continue;
                        }
                        UiKit.Button(content, name, () =>
                        {
                            var body = new JObject();
                            if (name == "discard") body["cardId"] = selected;
                            Send(name, body);
                        }, GameTheme.Purple);
                }
            }
            var hand = board?["myHand"] as JArray;
            if (hand == null) return;
            foreach (var card in hand)
            {
                var id = card["id"]?.ToString();
                UiKit.Button(content, MindiView.CardLabel(card), () => { selected = id; AppShell.Instance.Toast("Selected " + MindiView.CardLabel(card)); }, id == selected ? GameTheme.Gold : GameTheme.Card);
            }
        }
    }

    public class PokerView : MonoBehaviour
    {
        JObject table;
        string tableId;
        bool listening;

        void OnEnable()
        {
            if (listening) return;
            var socket = AppShell.Instance.Socket;
            socket.On("poker:table:state", data => { table = data as JObject; tableId = table?["tableId"]?.ToString() ?? tableId; Draw(); });
            socket.On("poker:error", data => AppShell.Instance.Toast(data?["message"]?.ToString() ?? "Poker error"));
            socket.On("poker:action:rejected", data => AppShell.Instance.Toast(data?["message"]?.ToString() ?? "Action rejected"));
            listening = true;
            Draw();
        }

        void OnDisable()
        {
            if (!listening || AppShell.Instance == null) return;
            AppShell.Instance.Socket.Off("poker:table:state");
            AppShell.Instance.Socket.Off("poker:error");
            AppShell.Instance.Socket.Off("poker:action:rejected");
            listening = false;
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, "Poker Room", 24, GameTheme.Text, TMPro.FontStyles.Bold);
            UiKit.Text(content, "Cards, bets, and pots come from the server. Real-money buy-in is disabled.", 13, GameTheme.Gold);
            foreach (var variant in new[] { "texas-holdem", "omaha", "omaha-hi-lo", "five-card-draw" })
            {
                var game = variant;
                UiKit.Button(content, "Sit " + game, () => OpenTable(game), GameTheme.Purple);
            }
            if (table == null) return;
            UiKit.Text(content, (table.Value<string>("gameType") ?? "") + "  ·  pot " + table["pot"] + "  ·  " + table["phase"] + "  ·  to act " + table["currentPlayerId"], 16, GameTheme.Cyan);
            var mine = table["myCards"] as JArray;
            if (mine != null && mine.Count > 0)
            {
                var hole = "";
                foreach (var card in mine) hole += MindiView.CardLabel(card) + "  ";
                UiKit.Text(content, "Your cards  " + hole, 18, GameTheme.Gold);
            }
            var community = table["communityCards"] as JArray ?? table["board"] as JArray;
            if (community != null)
            {
                var line = "";
                foreach (var card in community) line += MindiView.CardLabel(card) + "  ";
                UiKit.Text(content, line, 18, GameTheme.Text);
            }
            var seats = table["players"] as JArray ?? table["seats"] as JArray;
            if (seats != null)
            {
                foreach (var seat in seats)
                {
                    var cards = seat["holeCards"] as JArray;
                    var hidden = cards == null ? (seat["holeCardCount"]?.ToString() ?? "0") + " cards" : "";
                    if (cards != null) foreach (var card in cards) hidden += MindiView.CardLabel(card) + " ";
                    UiKit.Card(content, seat["username"]?.ToString() ?? "Seat", "chips " + seat["chips"] + "  " + hidden);
                }
            }
            var allowed = table["allowedActions"] as JArray;
            if (allowed != null)
            {
                foreach (var action in allowed)
                {
                    var type = action["type"]?.ToString() ?? action.ToString();
                    var amount = action["amount"]?.Value<int>() ?? 0;
                    UiKit.Button(content, amount > 0 ? type + " " + amount : type, () => Act(type, amount), GameTheme.Card);
                }
            }
            if (table.Value<string>("street") == "draw" || table.Value<string>("phase") == "draw")
                UiKit.Button(content, "Stand pat", () => AppShell.Instance.Socket.EmitNamespace("/game", "poker:draw", new JObject { ["tableId"] = tableId, ["discardIndexes"] = new JArray() }), GameTheme.Blue);
        }

        void OpenTable(string gameType)
        {
            var body = new JObject { ["gameType"] = gameType, ["name"] = "Mobile " + gameType, ["fillBots"] = true, ["maxSeats"] = 6 };
            AppShell.Instance.Api.Request("POST", "/games/poker/tables", body, json =>
            {
                tableId = json["data"]?["tableId"]?.ToString() ?? json["data"]?["id"]?.ToString();
                var sit = new JObject { ["tableId"] = tableId, ["buyIn"] = 400 };
                AppShell.Instance.Api.Request("POST", "/games/poker/sit", sit, _ =>
                {
                    AppShell.Instance.Socket.EmitNamespace("/game", "poker:table:join", sit);
                }, (message, _) => AppShell.Instance.Toast(message));
            }, (message, _) => AppShell.Instance.Toast(message));
        }

        void Act(string type, int amount)
        {
            var body = new JObject { ["tableId"] = tableId, ["type"] = type };
            if (amount > 0) body["amount"] = amount;
            AppShell.Instance.Socket.EmitNamespace("/game", "poker:action", body);
        }
    }

    public class FruitSlotsView : MonoBehaviour
    {
        int bet = 10;
        JArray reels;
        int balance;
        int lastWin;
        bool listening;

        void OnEnable()
        {
            if (listening) return;
            var socket = AppShell.Instance.Socket;
            socket.On("game:state", data =>
            {
                balance = data?["balance"]?.Value<int>() ?? balance;
                lastWin = data?["lastWin"]?.Value<int>() ?? lastWin;
                if (data?["lastReels"] is JArray last) reels = last;
                Draw();
            });
            socket.On("game:spin:result", data =>
            {
                reels = data?["reels"] as JArray;
                balance = data?["balanceAfter"]?.Value<int>() ?? balance;
                lastWin = data?["winAmount"]?.Value<int>() ?? 0;
                if (lastWin > 0) AppShell.Instance.Audio.Play("win");
                Draw();
            });
            socket.On("game:balance", data => { balance = data?["balance"]?.Value<int>() ?? balance; Draw(); });
            socket.On("game:error", data => AppShell.Instance.Toast(data?["message"]?.ToString() ?? "Spin failed"));
            socket.EmitNamespace("/game", "game:join", new JObject { ["gameId"] = "classic-fruit-slots" });
            listening = true;
            Draw();
        }

        void OnDisable()
        {
            if (!listening || AppShell.Instance == null) return;
            AppShell.Instance.Socket.EmitNamespace("/game", "game:leave", new JObject { ["gameId"] = "classic-fruit-slots" });
            AppShell.Instance.Socket.Off("game:spin:result");
            AppShell.Instance.Socket.Off("game:state");
            AppShell.Instance.Socket.Off("game:balance");
            AppShell.Instance.Socket.Off("game:error");
            listening = false;
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, "Classic Fruit Slots", 24, GameTheme.Text, TMPro.FontStyles.Bold);
            UiKit.Text(content, "Balance " + balance + "   last win " + lastWin + "   bet " + bet, 16, GameTheme.Gold);
            UiKit.Text(content, "The server generates the reels. This screen only animates the result.", 13, GameTheme.Muted);
            if (reels != null)
            {
                UiKit.Text(content, "Server grid, 3 rows by 5 reels", 13, GameTheme.Muted);
                foreach (var row in reels)
                {
                    var line = "";
                    var cells = row as JArray;
                    if (cells == null) line = row.ToString();
                    else foreach (var symbol in cells) line += symbol + "   ";
                    UiKit.Text(content, line, 18, GameTheme.Cyan, TMPro.FontStyles.Bold, TextAnchor.MiddleCenter);
                }
            }
            var bets = UiKit.Node("Bets", content);
            bets.AddComponent<HorizontalLayoutGroup>();
            bets.AddComponent<LayoutElement>().minHeight = 42;
            foreach (var amount in new[] { 10, 25, 50, 100, 250, 500 })
            {
                var value = amount;
                UiKit.Button(bets.transform, value.ToString(), () => { bet = value; Draw(); }, bet == value ? GameTheme.Gold : GameTheme.Card);
            }
            UiKit.Button(content, "Spin", () =>
            {
                AppShell.Instance.Socket.EmitNamespace("/game", "game:spin", new JObject
                {
                    ["gameId"] = "classic-fruit-slots",
                    ["bet"] = bet,
                    ["requestId"] = System.Guid.NewGuid().ToString()
                });
            }, GameTheme.Purple);
            UiKit.Button(content, "History", () =>
            {
                AppShell.Instance.Api.Request("GET", "/games/classic-fruit-slots/history", null, json =>
                    AppShell.Instance.Toast("Spins loaded"), (message, _) => AppShell.Instance.Toast(message));
            }, GameTheme.BackgroundRaised);
        }
    }

    public class CarromView : LiveMatch
    {
        float power = 0.45f;
        float along = 500f;

        void Start() { slug = "carrom"; Render(); }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            var board = state["board"] as JObject;
            UiKit.Text(content, "Queen " + (board?["queenStatus"]?.ToString() ?? "on-board") + "  " + board?["foulMessage"], 14, GameTheme.Gold);
            UiKit.Text(content, "Pieces stay where the server last reported them. This client does not decide pockets or fouls.", 13, GameTheme.Muted);
            var area = UiKit.Panel(content, "Board", new Color(0.55f, 0.32f, 0.16f));
            area.gameObject.AddComponent<LayoutElement>().minHeight = 320;
            var pieces = board?["pieces"] as JArray;
            if (pieces != null)
            {
                foreach (var piece in pieces)
                {
                    if (piece.Value<bool?>("pocketed") == true) continue;
                    var dot = UiKit.Panel(area.transform, piece["kind"]?.ToString(), ColorFor(piece["kind"]?.ToString()));
                    var rect = UiKit.Rect(dot.gameObject);
                    var x = piece.Value<float?>("x") ?? 0f;
                    var y = piece.Value<float?>("y") ?? 0f;
                    rect.anchorMin = rect.anchorMax = new Vector2(x / 1000f, 1f - y / 1000f);
                    rect.sizeDelta = new Vector2(18, 18);
                }
            }
            UiKit.Button(content, "Power " + power.ToString("0.00"), () => { power = power >= 0.9f ? 0.2f : power + 0.1f; Render(); }, GameTheme.Card);
            UiKit.Button(content, "Striker " + along.ToString("0"), () => { along = along >= 800 ? 180 : along + 80; Render(); }, GameTheme.Card);
            UiKit.Button(content, "Shoot", () =>
            {
                if (!MyTurn()) return;
                Send("shoot", new JObject
                {
                    ["shotId"] = System.Guid.NewGuid().ToString("N"),
                    ["strikerX"] = along,
                    ["strikerY"] = 882,
                    ["angle"] = -1.57f,
                    ["power"] = power
                });
            }, GameTheme.Gold);
        }

        static Color ColorFor(string kind)
        {
            if (kind == "black") return new Color(0.08f, 0.08f, 0.08f);
            if (kind == "queen") return GameTheme.Danger;
            if (kind == "striker") return GameTheme.Gold;
            return new Color(0.95f, 0.95f, 0.92f);
        }
    }
}
