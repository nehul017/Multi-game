using System.Collections.Generic;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class BlockMasterView : MonoBehaviour
    {
        const int Cols = 10;
        const int Rows = 20;
        static readonly int[] Scores = { 0, 100, 300, 500, 800 };
        readonly string[] types = { "I", "O", "T", "S", "Z", "J", "L" };
        string[,] board = new string[Rows, Cols];
        string active = "T";
        int rot;
        int ax = 3;
        int ay;
        string hold;
        bool canHold = true;
        string next = "L";
        readonly List<string> bag = new List<string>();
        int score;
        int lines;
        int level = 1;
        float drop;
        bool over;
        SoloSession session;
        bool started;

        void OnEnable()
        {
            session = new SoloSession();
            session.Begin("block-master", null, () => { started = true; });
            next = Pull();
            Spawn();
        }

        void Update()
        {
            if (!started || over) return;
            if (Input.GetKeyDown(KeyCode.LeftArrow)) Move(-1);
            if (Input.GetKeyDown(KeyCode.RightArrow)) Move(1);
            if (Input.GetKeyDown(KeyCode.UpArrow)) Rotate();
            if (Input.GetKeyDown(KeyCode.DownArrow)) Soft();
            if (Input.GetKeyDown(KeyCode.Space)) Hard();
            if (Input.GetKeyDown(KeyCode.C)) Hold();
            var touch = Input.touchCount > 0 ? Input.GetTouch(0) : default;
            if (Input.touchCount > 0 && touch.phase == TouchPhase.Ended)
            {
                var x = touch.position.x / Screen.width;
                if (x < 0.33f) Move(-1);
                else if (x > 0.66f) Move(1);
                else Rotate();
            }
            drop += Time.deltaTime * 1000f;
            var interval = Mathf.Max(90f, Mathf.Round(850f * Mathf.Pow(0.88f, level - 1)));
            if (drop >= interval)
            {
                drop = 0;
                if (!Fits(active, rot, ax, ay + 1)) Lock();
                else ay += 1;
                dirty = true;
            }
            if (dirty)
            {
                dirty = false;
                Draw();
            }
        }

        bool dirty = true;

        void Move(int dir) { if (Fits(active, rot, ax + dir, ay)) { ax += dir; dirty = true; } }
        void Rotate() { var n = (rot + 1) % 4; if (Fits(active, n, ax, ay)) { rot = n; dirty = true; } }
        void Soft() { if (Fits(active, rot, ax, ay + 1)) { ay += 1; dirty = true; } else Lock(); }
        void Hard() { while (Fits(active, rot, ax, ay + 1)) ay += 1; Lock(); }
        void Hold()
        {
            if (!canHold) return;
            canHold = false;
            var current = active;
            if (string.IsNullOrEmpty(hold)) { active = next; next = Pull(); }
            else { active = hold; }
            hold = current;
            rot = 0;
            ax = 3;
            ay = 0;
            dirty = true;
            if (!Fits(active, rot, ax, ay)) Finish();
        }

        void Spawn()
        {
            active = next;
            next = Pull();
            rot = 0;
            ax = active == "O" ? 4 : 3;
            ay = active == "I" ? -1 : 0;
            canHold = true;
            drop = 0;
            if (!Fits(active, rot, ax, ay)) Finish();
        }

        void Lock()
        {
            foreach (var cell in Cells(active, rot, ax, ay))
            {
                if (cell.y < 0) { Finish(); return; }
                board[cell.y, cell.x] = active;
            }
            var clearedRows = new List<int>();
            for (var y = 0; y < Rows; y++)
            {
                var full = true;
                for (var x = 0; x < Cols; x++) if (board[y, x] == null) full = false;
                if (full) clearedRows.Add(y);
            }
            while (clearedRows.Count > 0)
            {
                var count = Mathf.Min(clearedRows.Count, 4);
                foreach (var y in clearedRows)
                    for (var x = 0; x < Cols; x++) board[y, x] = null;
                PackColumns();
                lines += clearedRows.Count;
                score += Scores[count] * level;
                level = 1 + lines / 10;
                clearedRows.Clear();
                for (var y = 0; y < Rows; y++)
                {
                    var full = true;
                    for (var x = 0; x < Cols; x++) if (board[y, x] == null) full = false;
                    if (full) clearedRows.Add(y);
                }
            }
            dirty = true;
            Spawn();
        }

        void PackColumns()
        {
            for (var x = 0; x < Cols; x++)
            {
                var packed = new List<string>();
                for (var y = 0; y < Rows; y++) if (board[y, x] != null) packed.Add(board[y, x]);
                for (var y = 0; y < Rows; y++) board[y, x] = null;
                for (var i = 0; i < packed.Count; i++) board[Rows - packed.Count + i, x] = packed[i];
            }
        }

        void Finish()
        {
            if (over) return;
            over = true;
            session.Complete(new JObject { ["score"] = score, ["lines"] = lines, ["level"] = level, ["result"] = "completed" });
            Draw();
        }

        string Pull()
        {
            if (bag.Count == 0)
            {
                bag.AddRange(types);
                for (var i = bag.Count - 1; i > 0; i--)
                {
                    var j = Random.Range(0, i + 1);
                    var swap = bag[i];
                    bag[i] = bag[j];
                    bag[j] = swap;
                }
            }
            var piece = bag[0];
            bag.RemoveAt(0);
            return piece;
        }

        bool Fits(string type, int rotation, int x, int y)
        {
            foreach (var cell in Cells(type, rotation, x, y))
            {
                if (cell.x < 0 || cell.x >= Cols || cell.y >= Rows) return false;
                if (cell.y >= 0 && board[cell.y, cell.x] != null) return false;
            }
            return true;
        }

        IEnumerable<Vector2Int> Cells(string type, int rotation, int x, int y)
        {
            var shape = Shape(type, rotation);
            for (var r = 0; r < shape.GetLength(0); r++)
            for (var c = 0; c < shape.GetLength(1); c++)
                if (shape[r, c] == 1) yield return new Vector2Int(x + c, y + r);
        }

        static int[,] Shape(string type, int rotation)
        {
            int[,] raw;
            if (type == "I") raw = new[,] { { 0, 0, 0, 0 }, { 1, 1, 1, 1 }, { 0, 0, 0, 0 }, { 0, 0, 0, 0 } };
            else if (type == "O") raw = new[,] { { 1, 1 }, { 1, 1 } };
            else if (type == "T") raw = new[,] { { 0, 1, 0 }, { 1, 1, 1 }, { 0, 0, 0 } };
            else if (type == "S") raw = new[,] { { 0, 1, 1 }, { 1, 1, 0 }, { 0, 0, 0 } };
            else if (type == "Z") raw = new[,] { { 1, 1, 0 }, { 0, 1, 1 }, { 0, 0, 0 } };
            else if (type == "J") raw = new[,] { { 1, 0, 0 }, { 1, 1, 1 }, { 0, 0, 0 } };
            else raw = new[,] { { 0, 0, 1 }, { 1, 1, 1 }, { 0, 0, 0 } };
            for (var i = 0; i < rotation; i++) raw = Turn(raw);
            return raw;
        }

        static int[,] Turn(int[,] source)
        {
            var h = source.GetLength(0);
            var w = source.GetLength(1);
            var next = new int[w, h];
            for (var r = 0; r < h; r++)
            for (var c = 0; c < w; c++) next[c, h - 1 - r] = source[r, c];
            return next;
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, (over ? "Game over  " : "") + "Score " + score + "  lines " + lines + "  level " + level + "  next " + next + "  hold " + (hold ?? "-"), 14, GameTheme.Gold);
            var grid = UiKit.Node("Well", content);
            var layout = grid.AddComponent<GridLayoutGroup>();
            layout.cellSize = new Vector2(22, 22);
            layout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            layout.constraintCount = Cols;
            grid.AddComponent<LayoutElement>().minHeight = 460;
            var ghost = new HashSet<Vector2Int>(Cells(active, rot, ax, ay));
            for (var y = 0; y < Rows; y++)
            for (var x = 0; x < Cols; x++)
            {
                var filled = board[y, x] != null || ghost.Contains(new Vector2Int(x, y));
                var cell = UiKit.Panel(grid.transform, "c", filled ? GameTheme.Cyan : new Color(0.08f, 0.1f, 0.16f));
                cell.raycastTarget = false;
            }
            var controls = UiKit.Node("Controls", content);
            controls.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            controls.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(controls.transform, "Left", () => Move(-1), GameTheme.Card);
            UiKit.Button(controls.transform, "Right", () => Move(1), GameTheme.Card);
            UiKit.Button(controls.transform, "Rot", Rotate, GameTheme.Purple);
            UiKit.Button(controls.transform, "Drop", Hard, GameTheme.Gold);
            UiKit.Button(controls.transform, "Hold", Hold, GameTheme.Blue);
        }
    }
}
