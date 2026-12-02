using System.Collections.Generic;
using MultiGame.App;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class ArrowPath
    {
        public string Id;
        public List<Vector2Int> Points = new List<Vector2Int>();
        public bool Gone;
    }

    public class ArrowsView : MonoBehaviour
    {
        readonly List<ArrowPath> arrows = new List<ArrowPath>();
        int level = 1;
        int width = 24;
        int height = 30;
        int moves;
        int hearts = 3;
        int maxUnlocked = 1;
        SoloSession session;
        bool playing;

        void OnEnable()
        {
            LoadLevel(level);
        }

        void LoadLevel(int id)
        {
            level = Mathf.Clamp(id, 1, 500);
            arrows.Clear();
            hearts = 3;
            moves = 0;
            if (level == 1) AddStraight("1", 12, 20, 12, 14, 24, 30);
            else Generate(level);
            session = new SoloSession();
            session.Begin("arrows-puzzle-escape", null, () => playing = true);
            Draw();
        }

        void AddStraight(string id, int x1, int y1, int x2, int y2, int w, int h)
        {
            width = w;
            height = h;
            arrows.Add(new ArrowPath { Id = id, Points = new List<Vector2Int> { new Vector2Int(x1, y1), new Vector2Int(x2, y2) } });
        }

        void Generate(int id)
        {
            width = id < 40 ? 28 : 32;
            height = id < 40 ? 36 : 40;
            var count = Mathf.Min(5 + id / 3, 14);
            var seed = (uint)id * 2654435761u;
            for (var attempt = 0; attempt < 80; attempt++)
            {
                arrows.Clear();
                var occupied = new HashSet<string>();
                var failed = false;
                for (var i = 0; i < count; i++)
                {
                    var placed = false;
                    for (var tries = 0; tries < 50; tries++)
                    {
                        var horizontal = NextFloat(ref seed) > 0.5f;
                        var len = 2 + Mathf.FloorToInt(NextFloat(ref seed) * 4f);
                        var span = Mathf.Max(1, (horizontal ? width : height) - len - 2);
                        var x = 1 + Mathf.FloorToInt(NextFloat(ref seed) * Mathf.Max(1, width - len - 2));
                        var y = 1 + Mathf.FloorToInt(NextFloat(ref seed) * Mathf.Max(1, height - len - 2));
                        if (span < 1) continue;
                        var a = new Vector2Int(x, y);
                        var b = horizontal ? new Vector2Int(x + len, y) : new Vector2Int(x, y + len);
                        if (b.x >= width || b.y >= height) continue;
                        var cells = Cells(new List<Vector2Int> { a, b });
                        var clash = false;
                        foreach (var cell in cells) if (occupied.Contains(cell)) clash = true;
                        if (clash) continue;
                        foreach (var cell in cells) occupied.Add(cell);
                        arrows.Add(new ArrowPath { Id = (i + 1).ToString(), Points = new List<Vector2Int> { a, b } });
                        placed = true;
                        break;
                    }
                    if (!placed) { failed = true; break; }
                }
                if (failed || arrows.Count == 0) continue;
                if (RemovalOrderExists()) return;
            }
            arrows.Clear();
            AddStraight("1", 8, 10, 8, 4, width, height);
        }

        static float NextFloat(ref uint t)
        {
            t += 0x6D2B79F5u;
            var x = unchecked((int)t);
            var mixed = Imul(x ^ (int)((uint)x >> 15), 1 | x);
            mixed ^= mixed + Imul(mixed ^ (int)((uint)mixed >> 7), 61 | mixed);
            return (uint)(mixed ^ (int)((uint)mixed >> 14)) / 4294967296f;
        }

        static int Imul(int a, int b) => unchecked(a * b);

        bool RemovalOrderExists()
        {
            var found = SearchRemoval(0);
            foreach (var arrow in arrows) arrow.Gone = false;
            return found;
        }

        bool SearchRemoval(int removed)
        {
            if (removed == arrows.Count) return true;
            foreach (var arrow in arrows)
            {
                if (arrow.Gone) continue;
                if (!CanEscape(arrow, out _)) continue;
                arrow.Gone = true;
                if (SearchRemoval(removed + 1)) return true;
                arrow.Gone = false;
            }
            return false;
        }

        static HashSet<string> Cells(List<Vector2Int> points)
        {
            var set = new HashSet<string>();
            for (var i = 0; i < points.Count - 1; i++)
            {
                var a = points[i];
                var b = points[i + 1];
                if (a.x == b.x)
                    for (var y = Mathf.Min(a.y, b.y); y <= Mathf.Max(a.y, b.y); y++) set.Add(a.x + "," + y);
                else
                    for (var x = Mathf.Min(a.x, b.x); x <= Mathf.Max(a.x, b.x); x++) set.Add(x + "," + a.y);
            }
            return set;
        }

        bool CanEscape(ArrowPath arrow, out List<string> blockers)
        {
            blockers = new List<string>();
            if (arrow.Gone || arrow.Points.Count < 2) return false;
            var head = arrow.Points[arrow.Points.Count - 1];
            var prev = arrow.Points[arrow.Points.Count - 2];
            var dir = new Vector2Int(System.Math.Sign(head.x - prev.x), System.Math.Sign(head.y - prev.y));
            var ray = new HashSet<string>();
            var x = head.x + dir.x;
            var y = head.y + dir.y;
            while (x >= 0 && x < width && y >= 0 && y < height)
            {
                ray.Add(x + "," + y);
                x += dir.x;
                y += dir.y;
            }
            if (ray.Count == 0) return true;
            foreach (var other in arrows)
            {
                if (other.Id == arrow.Id || other.Gone) continue;
                foreach (var cell in Cells(other.Points))
                    if (ray.Contains(cell) && !blockers.Contains(other.Id)) blockers.Add(other.Id);
            }
            return blockers.Count == 0;
        }

        void Tap(ArrowPath arrow)
        {
            if (!playing) return;
            List<string> blockers;
            if (!CanEscape(arrow, out blockers))
            {
                hearts--;
                AppShell.Instance.Audio.Play("fail");
                if (hearts <= 0) playing = false;
                Draw();
                return;
            }
            arrow.Gone = true;
            moves++;
            var remaining = false;
            foreach (var item in arrows) if (!item.Gone) remaining = true;
            if (!remaining)
            {
                var stars = hearts == 3 ? 3 : hearts == 2 ? 2 : 1;
                var raw = level * 100 + 400 - moves * 8 + stars * 120 + hearts * 40;
                var score = Mathf.Max(100, raw);
                session.Complete(new JObject
                {
                    ["score"] = score,
                    ["lines"] = arrows.Count,
                    ["level"] = level,
                    ["moves"] = moves,
                    ["result"] = "completed"
                });
                maxUnlocked = Mathf.Max(maxUnlocked, Mathf.Min(500, level + 1));
                playing = false;
            }
            Draw();
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, "Level " + level + " / 500    hearts " + hearts + "    moves " + moves, 16, GameTheme.Gold);
            foreach (var arrow in arrows)
            {
                if (arrow.Gone) continue;
                var path = arrow;
                var head = path.Points[path.Points.Count - 1];
                var prev = path.Points[path.Points.Count - 2];
                var dir = head.x > prev.x ? "→" : head.x < prev.x ? "←" : head.y > prev.y ? "↓" : "↑";
                UiKit.Button(content, dir + "  " + path.Id + "  (" + head.x + "," + head.y + ")", () => Tap(path), GameTheme.Card);
            }
            if (hearts <= 0) UiKit.Button(content, "Retry", () => LoadLevel(level), GameTheme.Danger);
            if (!playing && hearts > 0) UiKit.Button(content, "Next level", () => LoadLevel(Mathf.Min(500, maxUnlocked)), GameTheme.Purple);
        }
    }
}
