using System.Collections;
using System.Collections.Generic;
using System.IO;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace MultiGame.Games
{
    public class JigsawView : MonoBehaviour
    {
        static readonly string[] Pictures = { "night-owl", "poppy-mill", "cottage-glow", "harbor-light", "bloom-portrait", "alpine-mirror", "coral-garden", "amber-lane" };
        static readonly int[] Cols = { 4, 6, 8, 10 };
        static readonly int[] Rows = { 3, 4, 5, 6 };
        int picture;
        int difficulty = 1;
        Texture2D texture;
        int placed;
        int moves;
        float started;
        SoloSession session;

        void OnEnable()
        {
            session = new SoloSession();
            started = Time.time;
            session.Begin("jigsaw-world", null, null);
            StartCoroutine(LoadAndBuild());
        }

        IEnumerator LoadAndBuild()
        {
            var relative = "jigsaw/" + Pictures[picture] + ".jpg";
            var path = Path.Combine(Application.streamingAssetsPath, relative);
            byte[] bytes = null;
            if (path.Contains("://"))
            {
                using (var request = UnityWebRequest.Get(path))
                {
                    yield return request.SendWebRequest();
                    if (request.result == UnityWebRequest.Result.Success) bytes = request.downloadHandler.data;
                }
            }
            else if (File.Exists(path)) bytes = File.ReadAllBytes(path);
            texture = new Texture2D(2, 2);
            if (bytes != null) texture.LoadImage(bytes);
            Build();
        }

        void Build()
        {
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            placed = 0;
            var scroll = UiKit.Scroll(transform, out var content);
            UiKit.Stretch(scroll.gameObject);
            UiKit.Text(content, Pictures[picture] + "  ·  " + (Cols[difficulty] * Rows[difficulty]) + " pieces", 16, GameTheme.Gold);
            var row = UiKit.Node("Diff", content);
            row.AddComponent<HorizontalLayoutGroup>();
            row.AddComponent<LayoutElement>().minHeight = 40;
            for (var i = 0; i < 4; i++)
            {
                var index = i;
                UiKit.Button(row.transform, (Cols[i] * Rows[i]).ToString(), () => { difficulty = index; Build(); }, GameTheme.Card);
            }
            var cols = Cols[difficulty];
            var rows = Rows[difficulty];
            var board = UiKit.Node("Board", content);
            var boardLayout = board.AddComponent<GridLayoutGroup>();
            boardLayout.cellSize = new Vector2(52, 52);
            boardLayout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            boardLayout.constraintCount = cols;
            board.AddComponent<LayoutElement>().minHeight = 56 * rows;
            var slots = new RectTransform[cols * rows];
            for (var slot = 0; slot < cols * rows; slot++)
            {
                var cell = UiKit.Panel(board.transform, "slot", new Color(0.08f, 0.1f, 0.16f));
                slots[slot] = UiKit.Rect(cell.gameObject);
            }
            var tray = UiKit.Node("Tray", content);
            var trayLayout = tray.AddComponent<GridLayoutGroup>();
            trayLayout.cellSize = new Vector2(52, 52);
            trayLayout.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            trayLayout.constraintCount = cols;
            tray.AddComponent<LayoutElement>().minHeight = 56 * rows;
            var order = new List<int>();
            for (var i = 0; i < cols * rows; i++) order.Add(i);
            for (var i = order.Count - 1; i > 0; i--)
            {
                var j = Random.Range(0, i + 1);
                var swap = order[i];
                order[i] = order[j];
                order[j] = swap;
            }
            for (var slot = 0; slot < order.Count; slot++)
            {
                var piece = order[slot];
                var image = UiKit.Panel(tray.transform, "piece", Color.white);
                if (texture != null && texture.width > 4)
                {
                    var col = piece % cols;
                    var rowIndex = piece / cols;
                    image.sprite = Sprite.Create(texture, new Rect(
                        texture.width * col / (float)cols,
                        texture.height * (rows - 1 - rowIndex) / (float)rows,
                        texture.width / (float)cols,
                        texture.height / (float)rows), new Vector2(0.5f, 0.5f));
                }
                var drag = image.gameObject.AddComponent<JigsawDrag>();
                drag.Home = piece;
                drag.Slots = slots;
                drag.View = this;
            }
        }

        public void PiecePlaced()
        {
            placed++;
            var total = Cols[difficulty] * Rows[difficulty];
            if (placed < total) return;
            var level = difficulty + 1;
            var elapsedMs = Mathf.Max(0, Mathf.RoundToInt((Time.time - started) * 1000f));
            var seconds = elapsedMs / 1000;
            var timeBonus = Mathf.Max(0, total * 8 - seconds) * 4;
            session.Complete(new JObject
            {
                ["score"] = level * 400 + timeBonus + 200,
                ["lines"] = total,
                ["level"] = level,
                ["moves"] = moves,
                ["result"] = "completed",
                ["durationMs"] = elapsedMs
            });
        }

        public void CountMove() => moves++;
    }

    public class JigsawDrag : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler
    {
        public int Home;
        public RectTransform[] Slots;
        public JigsawView View;
        RectTransform rect;
        Transform origin;
        Canvas canvas;

        void Awake()
        {
            rect = GetComponent<RectTransform>();
            canvas = GetComponentInParent<Canvas>();
        }

        public void OnBeginDrag(PointerEventData eventData)
        {
            origin = rect.parent;
            rect.SetParent(canvas.transform, true);
        }

        public void OnDrag(PointerEventData eventData)
        {
            rect.position = eventData.position;
        }

        public void OnEndDrag(PointerEventData eventData)
        {
            RectTransform nearest = null;
            var best = 48f * 48f;
            foreach (var slot in Slots)
            {
                if (slot.childCount > 0) continue;
                var delta = (Vector2)slot.position - eventData.position;
                if (delta.sqrMagnitude < best)
                {
                    best = delta.sqrMagnitude;
                    nearest = slot;
                }
            }
            var homeSlot = Home >= 0 && Home < Slots.Length ? Slots[Home] : null;
            if (nearest != null && nearest == homeSlot)
            {
                rect.SetParent(nearest, false);
                rect.anchorMin = Vector2.zero;
                rect.anchorMax = Vector2.one;
                rect.offsetMin = Vector2.zero;
                rect.offsetMax = Vector2.zero;
                enabled = false;
                View.CountMove();
                View.PiecePlaced();
                return;
            }
            rect.SetParent(origin, false);
            View.CountMove();
        }
    }
}
