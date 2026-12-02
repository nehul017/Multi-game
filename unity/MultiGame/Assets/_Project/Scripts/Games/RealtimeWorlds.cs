using System.Collections.Generic;
using MultiGame.App;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class BottleLevel
    {
        public string Name;
        public int Count;
        public int Ammo;
        public float Time;
        public int Heavy;
        public int Bonus;
        public int Gold;
        public bool Moving;
        public bool Spinning;
        public int Target;
    }

    public class BottleShooterView : MonoBehaviour
    {
        static readonly BottleLevel[] Levels =
        {
            new BottleLevel { Name = "Warmup Range", Count = 5, Ammo = 20, Time = 60, Target = 400 },
            new BottleLevel { Name = "Steady Hands", Count = 8, Ammo = 18, Time = 55, Heavy = 1, Bonus = 1, Target = 700 },
            new BottleLevel { Name = "Moving Glass", Count = 10, Ammo = 16, Time = 50, Heavy = 1, Bonus = 1, Moving = true, Target = 1100 },
            new BottleLevel { Name = "High Shelves", Count = 12, Ammo = 16, Time = 48, Heavy = 2, Bonus = 1, Moving = true, Spinning = true, Target = 1500 },
            new BottleLevel { Name = "Tight Ammo", Count = 12, Ammo = 14, Time = 44, Heavy = 2, Bonus = 2, Gold = 1, Moving = true, Spinning = true, Target = 2000 },
            new BottleLevel { Name = "Spin Line", Count = 14, Ammo = 14, Time = 42, Heavy = 3, Bonus = 2, Gold = 1, Moving = true, Spinning = true, Target = 2600 },
            new BottleLevel { Name = "Crowded Range", Count = 14, Ammo = 13, Time = 40, Heavy = 3, Bonus = 2, Gold = 1, Moving = true, Spinning = true, Target = 3200 },
            new BottleLevel { Name = "Marksman Trial", Count = 16, Ammo = 12, Time = 38, Heavy = 4, Bonus = 2, Gold = 1, Moving = true, Spinning = true, Target = 4000 }
        };

        Camera cam;
        readonly List<Transform> bottles = new List<Transform>();
        readonly List<int> scores = new List<int>();
        readonly List<float> phases = new List<float>();
        int level = 1;
        int ammo;
        int score;
        int broken;
        float left;
        bool over;
        SoloSession session;
        LabelRef hud;

        void OnEnable()
        {
            cam = new GameObject("ShooterCamera").AddComponent<Camera>();
            cam.transform.position = new Vector3(0, 1.5f, -7f);
            cam.transform.LookAt(new Vector3(0, 1.2f, 0));
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = GameTheme.Background;
            cam.depth = -1;
            session = new SoloSession();
            session.Begin("bottle-shooter-3d", null, null);
            BeginLevel();
        }

        void OnDisable()
        {
            if (cam != null) Destroy(cam.gameObject);
            foreach (var bottle in bottles) if (bottle != null) Destroy(bottle.gameObject);
            bottles.Clear();
        }

        void BeginLevel()
        {
            foreach (var bottle in bottles) if (bottle != null) Destroy(bottle.gameObject);
            bottles.Clear();
            scores.Clear();
            phases.Clear();
            var config = Levels[level - 1];
            ammo = config.Ammo;
            left = config.Time;
            over = false;
            var heavy = config.Heavy;
            var bonus = config.Bonus;
            var gold = config.Gold;
            for (var i = 0; i < config.Count; i++)
            {
                var kind = "normal";
                var points = 100;
                if (gold > 0) { kind = "gold"; points = 1000; gold--; }
                else if (bonus > 0) { kind = "bonus"; points = 350; bonus--; }
                else if (heavy > 0) { kind = "heavy"; points = 100; heavy--; }
                else if (config.Moving) { kind = "moving"; points = 250; }
                else if (config.Spinning) { kind = "spinning"; points = 250; }
                var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                go.name = kind;
                go.transform.localScale = new Vector3(0.28f, 0.55f, 0.28f);
                var column = i - config.Count / 2f;
                go.transform.position = new Vector3(column * 0.7f, 0.6f + (i % 3) * 0.15f, 2f);
                var renderer = go.GetComponent<Renderer>();
                renderer.material.color = kind == "gold" ? GameTheme.Gold : kind == "bonus" ? GameTheme.Purple : kind == "moving" ? GameTheme.Cyan : GameTheme.Success;
                bottles.Add(go.transform);
                scores.Add(points);
                phases.Add(i);
            }
            DrawHud();
        }

        void Update()
        {
            if (cam == null || over) return;
            left -= Time.deltaTime;
            var config = Levels[level - 1];
            for (var i = 0; i < bottles.Count; i++)
            {
                if (bottles[i] == null) continue;
                if (config.Moving) bottles[i].position += new Vector3(Mathf.Sin(Time.time + phases[i]) * Time.deltaTime * 0.8f, 0, 0);
                if (config.Spinning) bottles[i].Rotate(0, 90f * Time.deltaTime, 0);
            }
            var fired = Input.GetMouseButtonDown(0);
            if (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Began) fired = true;
            if (fired && ammo > 0)
            {
                ammo--;
                var ray = cam.ScreenPointToRay(Input.touchCount > 0 ? (Vector3)Input.GetTouch(0).position : Input.mousePosition);
                RaycastHit hit;
                if (Physics.Raycast(ray, out hit, 40f))
                {
                    var index = bottles.IndexOf(hit.transform);
                    if (index >= 0)
                    {
                        score += scores[index];
                        broken++;
                        Destroy(hit.transform.gameObject);
                        bottles[index] = null;
                        AppShell.Instance.Audio.Play("click");
                    }
                }
            }
            var any = false;
            foreach (var bottle in bottles) if (bottle != null) any = true;
            if (!any || ammo <= 0 || left <= 0)
            {
                over = true;
                if (!any && level < Levels.Length && score >= config.Target)
                {
                    level++;
                    over = false;
                    BeginLevel();
                    return;
                }
                session.Complete(new JObject
                {
                    ["score"] = score,
                    ["lines"] = broken,
                    ["level"] = level,
                    ["moves"] = config.Ammo - ammo,
                    ["result"] = "completed",
                    ["reason"] = left <= 0 ? "time" : "ammo"
                });
            }
            if (hud != null) hud.Text = config.Name + "  L" + level + "  score " + score + "  ammo " + ammo + "  " + Mathf.CeilToInt(left) + "s";
        }

        void DrawHud()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            hud = UiKit.Text(transform, "", 16, GameTheme.Text, TMPro.FontStyles.Bold, TextAnchor.UpperCenter);
            var rect = UiKit.Rect(hud.gameObject);
            rect.anchorMin = new Vector2(0, 1);
            rect.anchorMax = new Vector2(1, 1);
            rect.pivot = new Vector2(0.5f, 1);
            rect.sizeDelta = new Vector2(0, 36);
        }
    }

    public class CoilRushView : LiveMatch
    {
        Camera cam;
        readonly Dictionary<string, LineRenderer> lines = new Dictionary<string, LineRenderer>();
        string mode = "classic";
        Vector2 aim = Vector2.up;

        void Start()
        {
            slug = "snake-multiplayer";
            cam = new GameObject("CoilCamera").AddComponent<Camera>();
            cam.orthographic = true;
            cam.orthographicSize = 18f;
            cam.transform.position = new Vector3(0, 40, 0);
            cam.transform.rotation = Quaternion.Euler(90, 0, 0);
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.03f, 0.05f, 0.09f);
            cam.depth = -1;
            Render();
        }

        protected override void OnDisable()
        {
            base.OnDisable();
            if (cam != null) Destroy(cam.gameObject);
            foreach (var line in lines.Values) if (line != null) Destroy(line.gameObject);
            lines.Clear();
        }

        void Update()
        {
            if (cam == null || phase != "playing") return;
            var pointer = aim;
            if (Input.touchCount > 0) pointer = Input.GetTouch(0).position;
            else if (Input.GetMouseButton(0)) pointer = Input.mousePosition;
            var world = cam.ScreenToWorldPoint(new Vector3(pointer.x, pointer.y, 10f));
            var me = FindMine();
            if (me != null)
            {
                var head = Head(me);
                var delta = new Vector2(world.x - head.x, world.z - head.y);
                if (delta.sqrMagnitude > 0.01f)
                {
                    var angle = Mathf.Atan2(delta.y, delta.x);
                    Send("steer", new JObject { ["angle"] = angle, ["boost"] = Input.GetKey(KeyCode.Space) });
                }
                var follow = new Vector3(head.x, 40f, head.y);
                cam.transform.position = Vector3.Lerp(cam.transform.position, follow, Time.deltaTime * 6f);
            }
            Paint();
        }

        protected override void Render()
        {
            for (var i = transform.childCount - 1; i >= 0; i--)
            {
                var child = transform.GetChild(i);
                if (child.GetComponent<LineRenderer>() != null) continue;
                Destroy(child.gameObject);
            }
            var panel = UiKit.Panel(transform, "Hud", new Color(0, 0, 0, 0.35f));
            var rect = UiKit.Rect(panel.gameObject);
            rect.anchorMin = new Vector2(0, 1);
            rect.anchorMax = new Vector2(1, 1);
            rect.pivot = new Vector2(0.5f, 1);
            rect.sizeDelta = new Vector2(0, 120);
            var row = UiKit.Node("Modes", panel.transform);
            UiKit.Stretch(row);
            row.AddComponent<HorizontalLayoutGroup>();
            foreach (var name in new[] { "classic", "time-rush", "battle" })
            {
                var captured = name;
                UiKit.Button(row.transform, captured, () =>
                {
                    mode = captured;
                    Matchmake(new JObject { ["mode"] = captured });
                }, mode == captured ? GameTheme.Gold : GameTheme.Purple);
            }
            Paint();
        }

        void Paint()
        {
            var snakes = state["board"]?["snakes"] as JArray;
            if (snakes == null) return;
            var seen = new HashSet<string>();
            foreach (var snake in snakes)
            {
                var id = snake["playerId"]?.ToString() ?? "";
                seen.Add(id);
                var body = snake["body"] as JArray;
                if (body == null || body.Count == 0) continue;
                LineRenderer line;
                if (!lines.TryGetValue(id, out line) || line == null)
                {
                    var go = new GameObject("snake-" + id);
                    line = go.AddComponent<LineRenderer>();
                    line.material = new Material(Shader.Find("Sprites/Default"));
                    line.widthMultiplier = 0.45f;
                    line.numCapVertices = 4;
                    line.useWorldSpace = true;
                    lines[id] = line;
                }
                Color color;
                if (!ColorUtility.TryParseHtmlString(snake["color"]?.ToString() ?? "#7C5CFF", out color)) color = GameTheme.Purple;
                line.startColor = line.endColor = color;
                line.positionCount = body.Count;
                for (var i = 0; i < body.Count; i++)
                {
                    var point = body[i];
                    var target = new Vector3(point.Value<float?>("x") ?? 0f, 0.2f, point.Value<float?>("y") ?? 0f);
                    var current = line.GetPosition(i);
                    if (current == Vector3.zero) current = target;
                    var follow = 1f - Mathf.Exp(-10f * Time.deltaTime);
                    line.SetPosition(i, Vector3.Lerp(current, target, follow));
                }
            }
            var stale = new List<string>();
            foreach (var pair in lines) if (!seen.Contains(pair.Key)) stale.Add(pair.Key);
            foreach (var id in stale)
            {
                if (lines[id] != null) Destroy(lines[id].gameObject);
                lines.Remove(id);
            }
        }

        JToken FindMine()
        {
            var snakes = state["board"]?["snakes"] as JArray;
            if (snakes == null) return null;
            foreach (var snake in snakes)
                if (snake["playerId"]?.ToString() == MultiGame.Core.Session.UserId) return snake;
            return snakes.Count > 0 ? snakes[0] : null;
        }

        static Vector2 Head(JToken snake)
        {
            var body = snake["body"] as JArray;
            if (body == null || body.Count == 0) return Vector2.zero;
            return new Vector2(body[0].Value<float?>("x") ?? 0f, body[0].Value<float?>("y") ?? 0f);
        }
    }
}
