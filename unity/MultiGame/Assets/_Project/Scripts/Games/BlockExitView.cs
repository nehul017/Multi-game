using System.Collections;
using System.Collections.Generic;
using System.IO;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class ExitBlock
    {
        public string Id;
        public int Row;
        public int Col;
        public int Length;
        public string Orientation;
        public bool Target;
    }

    public class BlockExitView : MonoBehaviour
    {
        JObject pack;
        readonly List<ExitBlock> blocks = new List<ExitBlock>();
        int globalId = 1;
        int moves;
        string selected;
        SoloSession session;
        const int Size = 6;

        void OnEnable()
        {
            StartCoroutine(Load());
        }

        IEnumerator Load()
        {
            var path = Path.Combine(Application.streamingAssetsPath, "block-exit/levels-baked.json");
            string body = null;
            if (path.Contains("://"))
            {
                using (var request = UnityWebRequest.Get(path))
                {
                    yield return request.SendWebRequest();
                    if (request.result == UnityWebRequest.Result.Success) body = request.downloadHandler.text;
                }
            }
            else if (File.Exists(path)) body = File.ReadAllText(path);
            pack = string.IsNullOrEmpty(body) ? new JObject() : JObject.Parse(body);
            Open(globalId);
        }

        void Open(int id)
        {
            globalId = Mathf.Clamp(id, 1, 80);
            var names = new[] { "easy", "medium", "hard", "expert" };
            var difficulty = names[(globalId - 1) / 20];
            var index = (globalId - 1) % 20;
            blocks.Clear();
            moves = 0;
            selected = null;
            var levels = pack[difficulty] as JArray;
            var defs = levels != null && levels.Count > index ? levels[index] as JArray : null;
            if (defs != null)
            {
                foreach (var token in defs)
                {
                    blocks.Add(new ExitBlock
                    {
                        Id = token.Value<string>("id"),
                        Row = token.Value<int?>("row") ?? 0,
                        Col = token.Value<int?>("col") ?? 0,
                        Length = token.Value<int?>("length") ?? 2,
                        Orientation = token.Value<string>("orientation") ?? "h",
                        Target = token.Value<bool?>("isTarget") == true
                    });
                }
            }
            session = new SoloSession();
            session.Begin("block-exit", null, null);
            Draw();
        }

        ExitBlock Find(string id)
        {
            foreach (var block in blocks) if (block.Id == id) return block;
            return null;
        }

        bool Occupied(int row, int col, string ignore)
        {
            foreach (var block in blocks)
            {
                if (block.Id == ignore) continue;
                for (var i = 0; i < block.Length; i++)
                {
                    var r = block.Orientation == "h" ? block.Row : block.Row + i;
                    var c = block.Orientation == "h" ? block.Col + i : block.Col;
                    if (r == row && c == col) return true;
                }
            }
            return false;
        }

        bool CanSlide(ExitBlock block, int delta)
        {
            if (delta == 0) return false;
            var step = delta > 0 ? 1 : -1;
            var row = block.Row;
            var col = block.Col;
            for (var s = 0; s < Mathf.Abs(delta); s++)
            {
                if (block.Orientation == "h") col += step;
                else row += step;
                for (var i = 0; i < block.Length; i++)
                {
                    var r = block.Orientation == "h" ? row : row + i;
                    var c = block.Orientation == "h" ? col + i : col;
                    var exit = block.Target && block.Orientation == "h" && r == block.Row && c == Size;
                    var inside = r >= 0 && c >= 0 && r < Size && c < Size;
                    if (!inside && !exit) return false;
                    if (inside && Occupied(r, c, block.Id)) return false;
                }
            }
            return true;
        }

        void Nudge(int delta)
        {
            var block = Find(selected);
            if (block == null || !CanSlide(block, delta)) return;
            if (block.Orientation == "h") block.Col += delta;
            else block.Row += delta;
            moves++;
            if (Won())
            {
                var optimal = OptimalMoves();
                var elapsed = Mathf.RoundToInt((Time.time - session.Started) * 1000f);
                var stars = 1;
                if (optimal > 0)
                {
                    if (moves <= optimal) stars = 3;
                    else if (moves <= optimal + 3) stars = 2;
                    else if (elapsed < 120000 && moves <= optimal + 6) stars = 2;
                }
                var raw = globalId * 80 + 500 - moves * 6 + stars * 150 + blocks.Count * 5;
                session.Complete(new JObject
                {
                    ["score"] = Mathf.Max(120, raw),
                    ["lines"] = blocks.Count,
                    ["level"] = globalId,
                    ["moves"] = moves,
                    ["result"] = "completed"
                });
            }
            Draw();
        }

        bool Won()
        {
            foreach (var block in blocks)
                if (block.Target && block.Orientation == "h" && block.Col + block.Length > Size) return true;
            return false;
        }

        int OptimalMoves()
        {
            var queue = new Queue<List<ExitBlock>>();
            var depth = new Dictionary<string, int>();
            var start = Clone(blocks);
            queue.Enqueue(start);
            depth[Key(start)] = 0;
            var seen = 0;
            while (queue.Count > 0 && seen < 8000)
            {
                var state = queue.Dequeue();
                seen++;
                var here = depth[Key(state)];
                if (WonState(state)) return here;
                if (here >= 40) continue;
                foreach (var block in state)
                {
                    foreach (var delta in new[] { -1, 1 })
                    {
                        if (!CanSlideState(state, block, delta)) continue;
                        var next = Clone(state);
                        var moved = FindIn(next, block.Id);
                        if (moved == null) continue;
                        if (moved.Orientation == "h") moved.Col += delta;
                        else moved.Row += delta;
                        var nextKey = Key(next);
                        if (depth.ContainsKey(nextKey)) continue;
                        depth[nextKey] = here + 1;
                        queue.Enqueue(next);
                    }
                }
            }
            return -1;
        }

        static List<ExitBlock> Clone(List<ExitBlock> source)
        {
            var copy = new List<ExitBlock>();
            foreach (var block in source)
                copy.Add(new ExitBlock { Id = block.Id, Row = block.Row, Col = block.Col, Length = block.Length, Orientation = block.Orientation, Target = block.Target });
            return copy;
        }

        static ExitBlock FindIn(List<ExitBlock> source, string id)
        {
            foreach (var block in source) if (block.Id == id) return block;
            return null;
        }

        static string Key(List<ExitBlock> source)
        {
            var parts = new List<string>();
            foreach (var block in source) parts.Add(block.Id + ":" + block.Row + ":" + block.Col);
            parts.Sort();
            return string.Join("|", parts);
        }

        static bool WonState(List<ExitBlock> source)
        {
            foreach (var block in source)
                if (block.Target && block.Orientation == "h" && block.Col + block.Length > Size) return true;
            return false;
        }

        static bool CanSlideState(List<ExitBlock> source, ExitBlock block, int delta)
        {
            var step = delta > 0 ? 1 : -1;
            var row = block.Row;
            var col = block.Col;
            for (var s = 0; s < Mathf.Abs(delta); s++)
            {
                if (block.Orientation == "h") col += step;
                else row += step;
                for (var i = 0; i < block.Length; i++)
                {
                    var r = block.Orientation == "h" ? row : row + i;
                    var c = block.Orientation == "h" ? col + i : col;
                    var exit = block.Target && block.Orientation == "h" && c == Size;
                    var inside = r >= 0 && c >= 0 && r < Size && c < Size;
                    if (!inside && !exit) return false;
                    if (inside && OccupiedState(source, r, c, block.Id)) return false;
                }
            }
            return true;
        }

        static bool OccupiedState(List<ExitBlock> source, int row, int col, string ignore)
        {
            foreach (var block in source)
            {
                if (block.Id == ignore) continue;
                for (var i = 0; i < block.Length; i++)
                {
                    var r = block.Orientation == "h" ? block.Row : block.Row + i;
                    var c = block.Orientation == "h" ? block.Col + i : block.Col;
                    if (r == row && c == col) return true;
                }
            }
            return false;
        }

        void Draw()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, "Level " + globalId + " / 80    moves " + moves, 16, GameTheme.Gold);
            var grid = UiKit.Node("Grid", content);
            var layout = grid.AddComponent<GridLayoutGroup>();
            layout.cellSize = new Vector2(48, 48);
            layout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            layout.constraintCount = Size;
            grid.AddComponent<LayoutElement>().minHeight = 320;
            for (var r = 0; r < Size; r++)
            for (var c = 0; c < Size; c++)
            {
                ExitBlock owner = null;
                foreach (var block in blocks)
                for (var i = 0; i < block.Length; i++)
                {
                    var br = block.Orientation == "h" ? block.Row : block.Row + i;
                    var bc = block.Orientation == "h" ? block.Col + i : block.Col;
                    if (br == r && bc == c) owner = block;
                }
                var id = owner != null ? owner.Id : null;
                var color = owner == null ? new Color(0.08f, 0.1f, 0.16f) : owner.Target ? GameTheme.Danger : owner.Id == selected ? GameTheme.Gold : GameTheme.Purple;
                UiKit.Button(grid.transform, owner == null ? "" : owner.Target ? "R" : "■", () => { selected = id; Draw(); }, color);
            }
            var controls = UiKit.Node("Move", content);
            controls.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            controls.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(controls.transform, "−", () => Nudge(-1), GameTheme.Card);
            UiKit.Button(controls.transform, "+", () => Nudge(1), GameTheme.Card);
            if (Won()) UiKit.Button(content, "Next", () => Open(Mathf.Min(80, globalId + 1)), GameTheme.Cyan);
        }
    }
}
