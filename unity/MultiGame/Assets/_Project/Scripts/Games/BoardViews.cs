using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class TicTacToeView : LiveMatch
    {
        void Start()
        {
            slug = "tic-tac-toe";
            Render();
        }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            var board = state["board"] as JArray;
            var grid = UiKit.Node("Grid", content);
            var layout = grid.AddComponent<GridLayoutGroup>();
            layout.cellSize = new Vector2(96, 96);
            layout.spacing = new Vector2(8, 8);
            layout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            layout.constraintCount = 3;
            grid.AddComponent<LayoutElement>().minHeight = 320;
            for (var r = 0; r < 3; r++)
            {
                for (var c = 0; c < 3; c++)
                {
                    var mark = board != null && board.Count > r ? board[r]?[c]?.ToString() : "";
                    if (mark == "") mark = "·";
                    var row = r;
                    var col = c;
                    UiKit.Button(grid.transform, string.IsNullOrEmpty(mark) ? "·" : mark, () =>
                    {
                        if (!MyTurn()) return;
                        Send("place", new JObject { ["row"] = row, ["col"] = col });
                    }, GameTheme.Card);
                }
            }
            var winner = state.Value<string>("winner");
            if (!string.IsNullOrEmpty(winner)) UiKit.Text(content, "Winner " + winner, 18, GameTheme.Gold);
        }
    }

    public class ConnectFourView : LiveMatch
    {
        void Start()
        {
            slug = "connect-four";
            Render();
        }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            var board = state["board"] as JArray;
            var drops = UiKit.Node("Drops", content);
            drops.AddComponent<HorizontalLayoutGroup>().spacing = 4;
            drops.AddComponent<LayoutElement>().minHeight = 42;
            for (var c = 0; c < 7; c++)
            {
                var col = c;
                UiKit.Button(drops.transform, (c + 1).ToString(), () =>
                {
                    if (MyTurn()) Send("drop", new JObject { ["col"] = col });
                }, GameTheme.Cyan);
            }
            if (board == null) return;
            for (var r = 0; r < board.Count; r++)
            {
                var row = board[r] as JArray;
                var line = "";
                if (row != null) foreach (var cell in row) line += string.IsNullOrEmpty(cell?.ToString()) ? "· " : cell + " ";
                UiKit.Text(content, line, 20, GameTheme.Text, TMPro.FontStyles.Bold, TextAnchor.MiddleCenter);
            }
        }
    }

    public class QuizView : LiveMatch
    {
        float askedAt;
        int shownQuestion = -1;
        LabelRef clock;

        void Update()
        {
            if (clock == null) return;
            var remain = Mathf.Max(0f, 20f - (Time.time - askedAt));
            var total = state["board"]?["totalQuestions"]?.ToString() ?? "10";
            clock.Text = "Round " + Mathf.Max(1, shownQuestion) + " / " + total + "   " + Mathf.CeilToInt(remain) + "s";
        }

        void Start()
        {
            slug = "quiz-battle";
            askedAt = Time.time;
            Render();
        }

        protected override void Render()
        {
            var questionNumber = state["board"]?["questionNumber"]?.Value<int>() ?? 0;
            if (questionNumber != shownQuestion)
            {
                shownQuestion = questionNumber;
                askedAt = Time.time;
            }
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, false);
            var board = state["board"] as JObject;
            var question = board?["currentQuestion"] as JObject;
            var remain = Mathf.Max(0f, 20f - (Time.time - askedAt));
            clock = UiKit.Text(content, "Round " + (board?["questionNumber"] ?? "1") + " / " + (board?["totalQuestions"] ?? 10) + "   " + Mathf.CeilToInt(remain) + "s", 16, GameTheme.Gold);
            UiKit.Text(content, "The server clocks each answer. This timer only shows the local round.", 12, GameTheme.Muted);
            UiKit.Text(content, question?["question"]?.ToString() ?? "Waiting for the next question", 20, GameTheme.Text);
            var options = question?["options"] as JArray;
            if (options != null)
            {
                for (var i = 0; i < options.Count; i++)
                {
                    var index = i;
                    UiKit.Button(content, options[i].ToString(), () =>
                    {
                        var elapsed = Mathf.RoundToInt((Time.time - askedAt) * 1000f);
                        Send("answer", new JObject { ["answer"] = index, ["timeMs"] = elapsed });
                    }, GameTheme.Card);
                }
            }
            UiKit.Text(content, "Scores " + (board?["scores"]?.ToString() ?? ""), 14, GameTheme.Muted);
        }
    }

    public class LudoView : LiveMatch
    {
        void Start()
        {
            slug = "ludo";
            Render();
        }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            LobbyButtons(content, true);
            UiKit.Button(content, "Roll dice", () => { if (MyTurn()) Send("roll", new JObject()); }, GameTheme.Gold);
            var board = state["board"] as JObject;
            UiKit.Text(content, "Last dice " + (board?["lastDice"]?.ToString() ?? "0"), 16, GameTheme.Text);
            var seats = board?["players"] as JArray;
            if (seats == null) return;
            foreach (var seat in seats)
            {
                var mine = seat["playerId"]?.ToString() == MultiGame.Core.Session.UserId;
                UiKit.Text(content, (seat["color"]?.ToString() ?? "seat") + (mine ? "  you" : ""), 14, GameTheme.Cyan);
                var tokens = seat["tokens"] as JArray;
                if (tokens == null) continue;
                var row = UiKit.Node("Tokens", content);
                row.AddComponent<HorizontalLayoutGroup>().spacing = 6;
                row.AddComponent<LayoutElement>().minHeight = 42;
                foreach (var token in tokens)
                {
                    var id = token["id"]?.Value<int>() ?? 0;
                    var label = token["status"] + " " + token["position"];
                    if (!mine)
                    {
                        UiKit.Text(row.transform, label, 12, GameTheme.Muted);
                        continue;
                    }
                    UiKit.Button(row.transform, label, () =>
                    {
                        if (MyTurn()) Send("move", new JObject { ["tokenId"] = id });
                    }, ColorFor(seat["color"]?.ToString()));
                }
            }
        }

        static Color ColorFor(string name)
        {
            if (name == "red") return new Color(0.8f, 0.2f, 0.25f);
            if (name == "green") return new Color(0.15f, 0.6f, 0.35f);
            if (name == "blue") return new Color(0.2f, 0.4f, 0.85f);
            if (name == "yellow") return new Color(0.85f, 0.7f, 0.2f);
            return GameTheme.Card;
        }
    }
}
