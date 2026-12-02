using System.Collections.Generic;
using MultiGame.App;
using MultiGame.Core;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class ChessView : LiveMatch
    {
        string mode = "ranked";
        ChessTable local;
        int selected = -1;
        string soloMatch;
        float soloStarted;

        void Start()
        {
            slug = "chess";
            local = new ChessTable();
            Render();
        }

        protected override void Render()
        {
            ClearRoot();
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            var modes = UiKit.Node("Modes", content);
            modes.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            modes.AddComponent<LayoutElement>().minHeight = 40;
            UiKit.Button(modes.transform, "Ranked", () => { mode = "ranked"; Render(); }, GameTheme.Purple);
            UiKit.Button(modes.transform, "Computer", () => BeginSolo("computer"), GameTheme.Blue);
            UiKit.Button(modes.transform, "Local", () => BeginSolo("local"), GameTheme.Cyan);
            if (mode == "ranked")
            {
                LobbyButtons(content, false);
                DrawBoard(content, state["board"] as JArray, true);
            }
            else
            {
                UiKit.Text(content, local.StatusText(), 16, GameTheme.Gold);
                DrawBoard(content, local.ToJson(), false);
            }
        }

        void BeginSolo(string next)
        {
            mode = next;
            selected = -1;
            soloStarted = Time.time;
            local.Reset();
            AppShell.Instance.Api.Request("POST", "/matches/session", new JObject { ["gameType"] = "chess", ["gameId"] = "chess", ["settings"] = new JObject { ["mode"] = next } }, json =>
            {
                soloMatch = json["data"]?["matchId"]?.ToString() ?? json["data"]?["sessionId"]?.ToString();
            }, (message, _) => AppShell.Instance.Toast(message));
            Render();
        }

        void DrawBoard(Transform parent, JArray board, bool online)
        {
            if (board == null) return;
            var grid = UiKit.Node("Board", parent);
            var layout = grid.AddComponent<GridLayoutGroup>();
            layout.cellSize = new Vector2(40, 40);
            layout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            layout.constraintCount = 8;
            grid.AddComponent<LayoutElement>().minHeight = 360;
            for (var r = 0; r < 8; r++)
            {
                for (var c = 0; c < 8; c++)
                {
                    var piece = board.Count > r ? board[r]?[c] : null;
                    var glyph = Glyph(piece);
                    var index = r * 8 + c;
                    var row = r;
                    var col = c;
                    var light = (r + c) % 2 == 0;
                    UiKit.Button(grid.transform, glyph, () => OnSquare(row, col, index, online), light ? new Color(0.93f, 0.89f, 0.78f) : new Color(0.36f, 0.24f, 0.16f));
                }
            }
        }

        void OnSquare(int row, int col, int index, bool online)
        {
            if (online)
            {
                if (!MyTurn()) return;
                if (selected < 0) { selected = index; return; }
                Send("move", new JObject
                {
                    ["from"] = new JObject { ["row"] = selected / 8, ["col"] = selected % 8 },
                    ["to"] = new JObject { ["row"] = row, ["col"] = col },
                    ["promotion"] = "queen"
                });
                selected = -1;
                return;
            }

            if (local.Over) return;
            if (mode == "computer" && local.Turn != "white") return;
            if (selected < 0)
            {
                selected = index;
                return;
            }
            var fromR = selected / 8;
            var fromC = selected % 8;
            if (local.TryMove(fromR, fromC, row, col))
            {
                selected = -1;
                if (mode == "computer" && !local.Over && local.Turn == "black") local.ComputerMove();
                if (local.Over) FinishSolo();
            }
            else selected = index;
            Render();
        }

        void FinishSolo()
        {
            if (string.IsNullOrEmpty(soloMatch)) return;
            var winner = local.Winner;
            var result = winner == "draw" ? "draw" : winner == "white" ? "win" : "loss";
            AppShell.Instance.Api.Request("POST", "/matches/" + soloMatch + "/complete", new JObject
            {
                ["result"] = result,
                ["reason"] = winner == "draw" ? "draw" : "checkmate",
                ["score"] = result == "win" ? 1 : 0,
                ["moves"] = local.Moves,
                ["mode"] = mode,
                ["durationMs"] = Mathf.Max(0, Mathf.RoundToInt((Time.time - soloStarted) * 1000f))
            }, _ => AppShell.Instance.Toast("Chess result saved"), (message, _) => AppShell.Instance.Toast(message));
            soloMatch = null;
        }

        static string Glyph(JToken piece)
        {
            if (piece == null || piece.Type == JTokenType.Null) return "";
            var type = piece["type"]?.ToString() ?? "";
            var color = piece["color"]?.ToString() ?? "";
            var white = color == "white";
            if (type == "king") return white ? "♔" : "♚";
            if (type == "queen") return white ? "♕" : "♛";
            if (type == "rook") return white ? "♖" : "♜";
            if (type == "bishop") return white ? "♗" : "♝";
            if (type == "knight") return white ? "♘" : "♞";
            if (type == "pawn") return white ? "♙" : "♟";
            return "";
        }
    }

    public class ChessPiece
    {
        public string Type;
        public string Color;
        public bool Moved;
        public ChessPiece Clone() => new ChessPiece { Type = Type, Color = Color, Moved = Moved };
    }

    public class ChessTable
    {
        public ChessPiece[,] Board = new ChessPiece[8, 8];
        public string Turn = "white";
        public bool Over;
        public string Winner = "";
        public int Moves;
        int epRow = -1;
        int epCol = -1;

        public ChessTable() { Reset(); }

        public void Reset()
        {
            Board = new ChessPiece[8, 8];
            string[] back = { "rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook" };
            for (var c = 0; c < 8; c++)
            {
                Board[0, c] = new ChessPiece { Type = back[c], Color = "black" };
                Board[1, c] = new ChessPiece { Type = "pawn", Color = "black" };
                Board[6, c] = new ChessPiece { Type = "pawn", Color = "white" };
                Board[7, c] = new ChessPiece { Type = back[c], Color = "white" };
            }
            Turn = "white";
            Over = false;
            Winner = "";
            Moves = 0;
            epRow = -1;
            epCol = -1;
        }

        public string StatusText()
        {
            if (!Over) return Turn + " to move";
            return Winner == "draw" ? "Draw" : Winner + " wins";
        }

        public JArray ToJson()
        {
            var rows = new JArray();
            for (var r = 0; r < 8; r++)
            {
                var row = new JArray();
                for (var c = 0; c < 8; c++)
                {
                    var piece = Board[r, c];
                    row.Add(piece == null ? null : new JObject { ["type"] = piece.Type, ["color"] = piece.Color, ["hasMoved"] = piece.Moved });
                }
                rows.Add(row);
            }
            return rows;
        }

        public bool TryMove(int fr, int fc, int tr, int tc)
        {
            if (!Legal(fr, fc, tr, tc, Turn, true)) return false;
            Apply(fr, fc, tr, tc);
            Moves++;
            Turn = Turn == "white" ? "black" : "white";
            if (InCheck(Turn) && !HasMove(Turn))
            {
                Over = true;
                Winner = Turn == "white" ? "black" : "white";
            }
            else if (!HasMove(Turn))
            {
                Over = true;
                Winner = "draw";
            }
            return true;
        }

        public void ComputerMove()
        {
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
            {
                var piece = Board[r, c];
                if (piece == null || piece.Color != Turn) continue;
                for (var tr = 0; tr < 8; tr++)
                for (var tc = 0; tc < 8; tc++)
                {
                    if (!Legal(r, c, tr, tc, Turn, true)) continue;
                if (Board[tr, tc] != null)
                {
                    TryMove(r, c, tr, tc);
                    return;
                }
                }
            }
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
            {
                if (Board[r, c] == null || Board[r, c].Color != Turn) continue;
                for (var tr = 0; tr < 8; tr++)
                for (var tc = 0; tc < 8; tc++)
                    if (Legal(r, c, tr, tc, Turn, true)) { TryMove(r, c, tr, tc); return; }
            }
        }

        void Apply(int fr, int fc, int tr, int tc)
        {
            var piece = Board[fr, fc];
            epRow = -1;
            epCol = -1;
            if (piece.Type == "pawn" && Mathf.Abs(tr - fr) == 2)
            {
                epRow = (fr + tr) / 2;
                epCol = fc;
            }
            if (piece.Type == "pawn" && fc != tc && Board[tr, tc] == null)
                Board[fr, tc] = null;
            if (piece.Type == "king" && Mathf.Abs(tc - fc) == 2)
            {
                if (tc > fc) { Board[fr, 5] = Board[fr, 7]; Board[fr, 7] = null; Board[fr, 5].Moved = true; }
                else { Board[fr, 3] = Board[fr, 0]; Board[fr, 0] = null; Board[fr, 3].Moved = true; }
            }
            Board[tr, tc] = piece;
            Board[fr, fc] = null;
            piece.Moved = true;
            if (piece.Type == "pawn" && (tr == 0 || tr == 7)) piece.Type = "queen";
        }

        bool Legal(int fr, int fc, int tr, int tc, string color, bool testCheck)
        {
            if (fr == tr && fc == tc) return false;
            if (!Inside(fr, fc) || !Inside(tr, tc)) return false;
            var piece = Board[fr, fc];
            if (piece == null || piece.Color != color) return false;
            var target = Board[tr, tc];
            if (target != null && target.Color == color) return false;
            if (!Pseudo(piece, fr, fc, tr, tc)) return false;
            if (!testCheck) return true;
            var savedEpRow = epRow;
            var savedEpCol = epCol;
            var copy = Snapshot();
            Apply(fr, fc, tr, tc);
            var bad = InCheck(color);
            Restore(copy);
            epRow = savedEpRow;
            epCol = savedEpCol;
            return !bad;
        }

        bool Pseudo(ChessPiece piece, int fr, int fc, int tr, int tc)
        {
            var dr = tr - fr;
            var dc = tc - fc;
            var adr = Mathf.Abs(dr);
            var adc = Mathf.Abs(dc);
            if (piece.Type == "knight") return adr == 2 && adc == 1 || adr == 1 && adc == 2;
            if (piece.Type == "bishop") return adr == adc && adr > 0 && Clear(fr, fc, tr, tc);
            if (piece.Type == "rook") return (dr == 0 || dc == 0) && adr + adc > 0 && Clear(fr, fc, tr, tc);
            if (piece.Type == "queen") return (dr == 0 || dc == 0 || adr == adc) && adr + adc > 0 && Clear(fr, fc, tr, tc);
            if (piece.Type == "king")
            {
                if (adr <= 1 && adc <= 1) return true;
                if (!piece.Moved && dr == 0 && adc == 2 && !InCheck(piece.Color))
                {
                    if (tc > fc) return Board[fr, 7] != null && Board[fr, 7].Type == "rook" && !Board[fr, 7].Moved && Board[fr, 5] == null && Board[fr, 6] == null;
                    return Board[fr, 0] != null && Board[fr, 0].Type == "rook" && !Board[fr, 0].Moved && Board[fr, 1] == null && Board[fr, 2] == null && Board[fr, 3] == null;
                }
                return false;
            }
            var direction = piece.Color == "white" ? -1 : 1;
            var start = piece.Color == "white" ? 6 : 1;
            if (dc == 0 && dr == direction && Board[tr, tc] == null) return true;
            if (dc == 0 && dr == 2 * direction && fr == start && Board[fr + direction, fc] == null && Board[tr, tc] == null) return true;
            if (adc == 1 && dr == direction && (Board[tr, tc] != null || (tr == epRow && tc == epCol))) return true;
            return false;
        }

        bool Clear(int fr, int fc, int tr, int tc)
        {
            var sr = System.Math.Sign(tr - fr);
            var sc = System.Math.Sign(tc - fc);
            var r = fr + sr;
            var c = fc + sc;
            while (r != tr || c != tc)
            {
                if (Board[r, c] != null) return false;
                r += sr;
                c += sc;
            }
            return true;
        }

        bool InCheck(string color)
        {
            int kr = -1, kc = -1;
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
                if (Board[r, c] != null && Board[r, c].Type == "king" && Board[r, c].Color == color) { kr = r; kc = c; }
            if (kr < 0) return false;
            var enemy = color == "white" ? "black" : "white";
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
            {
                var piece = Board[r, c];
                if (piece == null || piece.Color != enemy) continue;
                if (piece.Type == "king")
                {
                    if (Mathf.Abs(r - kr) <= 1 && Mathf.Abs(c - kc) <= 1) return true;
                }
                else if (Pseudo(piece, r, c, kr, kc)) return true;
            }
            return false;
        }

        bool HasMove(string color)
        {
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
            for (var tr = 0; tr < 8; tr++)
            for (var tc = 0; tc < 8; tc++)
                if (Legal(r, c, tr, tc, color, true)) return true;
            return false;
        }

        ChessPiece[,] Snapshot()
        {
            var copy = new ChessPiece[8, 8];
            for (var r = 0; r < 8; r++)
            for (var c = 0; c < 8; c++)
                if (Board[r, c] != null) copy[r, c] = Board[r, c].Clone();
            return copy;
        }

        void Restore(ChessPiece[,] copy)
        {
            Board = copy;
        }

        static bool Inside(int r, int c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    }
}
