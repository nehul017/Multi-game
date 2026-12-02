using System.Collections.Generic;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class PuzzleWorldView : MonoBehaviour
    {
        class Tile { public int X, Y, Mask, Rot; public string Role; public bool Gem; }
        readonly int[] templates = { 3, 3, 3, 4, 4, 4, 5, 5, 5, 5, 5, 5 };
        readonly int[] gems = { 0, 0, 1, 0, 1, 1, 1, 1, 2, 2, 2, 2 };
        List<Tile> tiles = new List<Tile>();
        int room;
        int solved;
        int score;
        int moves;
        SoloSession session;
        bool live;

        void OnEnable()
        {
            session = new SoloSession();
            session.Begin("puzzle-world", null, () => live = true);
            BuildRoom();
            Draw();
        }

        void BuildRoom()
        {
            var size = templates[room];
            tiles.Clear();
            var path = new List<Vector2Int> { new Vector2Int(0, 0) };
            var x = 0;
            var y = 0;
            var rng = room * 17 + 3;
            while (path.Count < size + room % 3 + 2)
            {
                rng = (rng * 1103515245 + 12345) & 0x7fffffff;
                var horizontal = rng % 2 == 0;
                if (horizontal && x < size - 1) x++;
                else if (y < size - 1) y++;
                else if (x < size - 1) x++;
                else break;
                var next = new Vector2Int(x, y);
                if (path[path.Count - 1] != next) path.Add(next);
                if (x == size - 1 && y == size - 1) break;
            }
            if (path[path.Count - 1] != new Vector2Int(size - 1, size - 1)) path.Add(new Vector2Int(size - 1, size - 1));
            var set = new HashSet<Vector2Int>(path);
            var gemCells = new HashSet<Vector2Int>();
            for (var i = 1; i < path.Count - 1 && gemCells.Count < gems[room]; i += 2) gemCells.Add(path[i]);
            for (var yy = 0; yy < size; yy++)
            for (var xx = 0; xx < size; xx++)
            {
                if (!set.Contains(new Vector2Int(xx, yy))) continue;
                var mask = 0;
                if (set.Contains(new Vector2Int(xx, yy - 1))) mask |= 1;
                if (set.Contains(new Vector2Int(xx + 1, yy))) mask |= 2;
                if (set.Contains(new Vector2Int(xx, yy + 1))) mask |= 4;
                if (set.Contains(new Vector2Int(xx - 1, yy))) mask |= 8;
                var role = xx == 0 && yy == 0 ? "start" : xx == size - 1 && yy == size - 1 ? "goal" : "path";
                tiles.Add(new Tile { X = xx, Y = yy, Mask = mask, Rot = (xx + yy + room) % 4, Role = role, Gem = gemCells.Contains(new Vector2Int(xx, yy)) });
            }
        }

        int Turned(Tile tile)
        {
            var mask = tile.Mask;
            for (var i = 0; i < tile.Rot; i++)
            {
                var next = 0;
                if ((mask & 1) != 0) next |= 2;
                if ((mask & 2) != 0) next |= 4;
                if ((mask & 4) != 0) next |= 8;
                if ((mask & 8) != 0) next |= 1;
                mask = next;
            }
            return mask;
        }

        bool Solved()
        {
            var map = new Dictionary<string, Tile>();
            foreach (var tile in tiles) map[tile.X + "," + tile.Y] = tile;
            var seen = new HashSet<string>();
            var queue = new Queue<Tile>();
            Tile start = null;
            foreach (var tile in tiles) if (tile.Role == "start") start = tile;
            if (start == null) return false;
            queue.Enqueue(start);
            seen.Add(start.X + "," + start.Y);
            var dirs = new[] { new Vector2Int(0, -1), new Vector2Int(1, 0), new Vector2Int(0, 1), new Vector2Int(-1, 0) };
            var bits = new[] { 1, 2, 4, 8 };
            var opposite = new[] { 4, 8, 1, 2 };
            while (queue.Count > 0)
            {
                var current = queue.Dequeue();
                var mask = Turned(current);
                for (var i = 0; i < 4; i++)
                {
                    if ((mask & bits[i]) == 0) continue;
                    var nx = current.X + dirs[i].x;
                    var ny = current.Y + dirs[i].y;
                    Tile next;
                    if (!map.TryGetValue(nx + "," + ny, out next)) continue;
                    if ((Turned(next) & opposite[i]) == 0) continue;
                    var key = nx + "," + ny;
                    if (seen.Contains(key)) continue;
                    seen.Add(key);
                    queue.Enqueue(next);
                }
            }
            foreach (var tile in tiles)
            {
                if (tile.Role == "goal" && !seen.Contains(tile.X + "," + tile.Y)) return false;
                if (tile.Gem && !seen.Contains(tile.X + "," + tile.Y)) return false;
            }
            return true;
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, "Room " + (room + 1) + " / 12    score " + score, 18, GameTheme.Gold);
            var size = templates[room];
            var grid = UiKit.Node("Grid", content);
            var layout = grid.AddComponent<GridLayoutGroup>();
            layout.cellSize = new Vector2(64, 64);
            layout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            layout.constraintCount = size;
            grid.AddComponent<LayoutElement>().minHeight = 64 * size + 8;
            var lookup = new Dictionary<string, Tile>();
            foreach (var tile in tiles) lookup[tile.X + "," + tile.Y] = tile;
            for (var y = 0; y < size; y++)
            for (var x = 0; x < size; x++)
            {
                Tile tile;
                lookup.TryGetValue(x + "," + y, out tile);
                var label = tile == null ? "" : Glyph(Turned(tile)) + (tile.Gem ? "*" : "") + (tile.Role == "start" ? "S" : tile.Role == "goal" ? "G" : "");
                var px = x;
                var py = y;
                UiKit.Button(grid.transform, label, () =>
                {
                    Tile found;
                    if (!lookup.TryGetValue(px + "," + py, out found)) return;
                    found.Rot = (found.Rot + 1) % 4;
                    moves++;
                    if (Solved()) ClearRoom();
                    else Draw();
                }, tile == null ? new Color(0.05f, 0.06f, 0.1f) : GameTheme.Card);
            }
        }

        void ClearRoom()
        {
            var efficiency = Mathf.Max(0, 24 - moves) * 12;
            score += 280 + efficiency;
            solved++;
            moves = 0;
            if (solved >= 12)
            {
                score += 1000;
                if (live) session.Complete(new JObject { ["score"] = Mathf.Min(score, solved * 800 + 1200), ["lines"] = solved, ["level"] = solved, ["moves"] = moves, ["result"] = "completed" });
                return;
            }
            room++;
            BuildRoom();
            Draw();
        }

        static string Glyph(int mask)
        {
            var text = "";
            if ((mask & 1) != 0) text += "↑";
            if ((mask & 2) != 0) text += "→";
            if ((mask & 4) != 0) text += "↓";
            if ((mask & 8) != 0) text += "←";
            return text;
        }
    }
}
