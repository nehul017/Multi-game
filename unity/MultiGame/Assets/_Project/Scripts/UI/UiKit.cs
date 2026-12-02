using System;
using MultiGame.Design;
using TMPro;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace MultiGame.UI
{
    public class LabelRef
    {
        public TMP_Text Tmp;
        public Text Legacy;
        public GameObject gameObject;
        public string Text
        {
            get => Tmp != null ? Tmp.text : Legacy != null ? Legacy.text : "";
            set
            {
                if (Tmp != null) Tmp.text = value;
                if (Legacy != null) Legacy.text = value;
            }
        }
    }

    public static class UiKit
    {
        static TMP_FontAsset font;
        static Sprite white;
        static Sprite rounded;

        public static void Prepare()
        {
            if (font == null) font = Resources.Load<TMP_FontAsset>("Fonts & Materials/LiberationSans SDF");
            if (white == null)
            {
                var tex = Texture2D.whiteTexture;
                white = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100);
            }
            if (rounded == null) rounded = MakeRounded(64, 18);
        }

        static Sprite MakeRounded(int size, int radius)
        {
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            var pixels = new Color[size * size];
            for (var y = 0; y < size; y++)
            for (var x = 0; x < size; x++)
            {
                var dx = 0f;
                var dy = 0f;
                if (x < radius) dx = radius - x;
                else if (x >= size - radius) dx = x - (size - radius - 1);
                if (y < radius) dy = radius - y;
                else if (y >= size - radius) dy = y - (size - radius - 1);
                var outside = dx * dx + dy * dy > radius * radius;
                pixels[y * size + x] = outside ? Color.clear : Color.white;
            }
            tex.SetPixels(pixels);
            tex.Apply();
            var border = new Vector4(radius, radius, radius, radius);
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100, 0, SpriteMeshType.FullRect, border);
        }

        public static RectTransform Rect(GameObject go)
        {
            var rect = go.GetComponent<RectTransform>();
            if (rect == null) rect = go.AddComponent<RectTransform>();
            return rect;
        }

        public static GameObject Node(string name, Transform parent)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            return go;
        }

        public static Image Panel(Transform parent, string name, Color color)
        {
            var go = Node(name, parent);
            var image = go.AddComponent<Image>();
            image.sprite = white;
            image.color = color;
            image.type = Image.Type.Simple;
            Stretch(go);
            return image;
        }

        public static void Stretch(GameObject go)
        {
            var rect = Rect(go);
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;
        }

        public static LabelRef Text(Transform parent, string value, int size, Color color, FontStyles style = FontStyles.Normal, TextAnchor anchor = TextAnchor.MiddleLeft)
        {
            var go = Node("Label", parent);
            var label = new LabelRef { gameObject = go };
            if (font != null)
            {
                var tmp = go.AddComponent<TextMeshProUGUI>();
                tmp.font = font;
                tmp.fontSize = size;
                tmp.color = color;
                tmp.fontStyle = style;
                tmp.alignment = ToTmp(anchor);
                tmp.text = value;
                tmp.raycastTarget = false;
                label.Tmp = tmp;
            }
            else
            {
                var legacy = go.AddComponent<Text>();
                legacy.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
                if (legacy.font == null) legacy.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
                legacy.fontSize = size;
                legacy.color = color;
                legacy.fontStyle = style == FontStyles.Bold ? FontStyle.Bold : FontStyle.Normal;
                legacy.alignment = anchor;
                legacy.text = value;
                legacy.raycastTarget = false;
                label.Legacy = legacy;
            }
            return label;
        }

        static TextAlignmentOptions ToTmp(TextAnchor anchor)
        {
            switch (anchor)
            {
                case TextAnchor.UpperLeft: return TextAlignmentOptions.TopLeft;
                case TextAnchor.UpperCenter: return TextAlignmentOptions.Top;
                case TextAnchor.UpperRight: return TextAlignmentOptions.TopRight;
                case TextAnchor.MiddleLeft: return TextAlignmentOptions.MidlineLeft;
                case TextAnchor.MiddleCenter: return TextAlignmentOptions.Center;
                case TextAnchor.MiddleRight: return TextAlignmentOptions.MidlineRight;
                case TextAnchor.LowerLeft: return TextAlignmentOptions.BottomLeft;
                case TextAnchor.LowerCenter: return TextAlignmentOptions.Bottom;
                default: return TextAlignmentOptions.BottomRight;
            }
        }

        public static Button Button(Transform parent, string title, UnityAction action, Color fill)
        {
            var image = Panel(parent, "Button", fill);
            image.sprite = rounded;
            image.type = Image.Type.Sliced;
            var shadow = image.gameObject.AddComponent<Shadow>();
            shadow.effectColor = new Color(0, 0, 0, 0.45f);
            shadow.effectDistance = new Vector2(0, -4);
            var button = image.gameObject.AddComponent<Button>();
            button.targetGraphic = image;
            var colors = button.colors;
            colors.highlightedColor = Color.Lerp(fill, Color.white, 0.12f);
            colors.pressedColor = Color.Lerp(fill, Color.black, 0.18f);
            colors.fadeDuration = 0.08f;
            button.colors = colors;
            button.onClick.AddListener(action);
            image.gameObject.AddComponent<PressScale>();
            var label = Text(image.transform, title, 16, GameTheme.Text, FontStyles.Bold, TextAnchor.MiddleCenter);
            Stretch(label.gameObject);
            Rect(label.gameObject).offsetMin = new Vector2(12, 6);
            Rect(label.gameObject).offsetMax = new Vector2(-12, -6);
            return button;
        }

        public static TMP_InputField Input(Transform parent, string placeholder, bool password = false)
        {
            var image = Panel(parent, "Input", GameTheme.Input);
            var outline = image.gameObject.AddComponent<Outline>();
            outline.effectColor = GameTheme.CardStroke;
            outline.effectDistance = new Vector2(1, -1);
            var field = image.gameObject.AddComponent<TMP_InputField>();
            if (font == null)
            {
                var legacy = image.gameObject.AddComponent<InputField>();
                var text = Text(image.transform, "", 18, GameTheme.Text);
                var hint = Text(image.transform, placeholder, 18, GameTheme.Muted);
                Stretch(text.gameObject);
                Stretch(hint.gameObject);
                var textRect = Rect(text.gameObject);
                textRect.offsetMin = new Vector2(16, 8);
                textRect.offsetMax = new Vector2(-16, -8);
                var hintRect = Rect(hint.gameObject);
                hintRect.offsetMin = new Vector2(16, 8);
                hintRect.offsetMax = new Vector2(-16, -8);
                legacy.textComponent = text.Legacy;
                legacy.placeholder = hint.Legacy;
                legacy.contentType = password ? InputField.ContentType.Password : InputField.ContentType.Standard;
                UnityEngine.Object.Destroy(field);
                return null;
            }

            var value = Text(image.transform, "", 18, GameTheme.Text);
            var ghost = Text(image.transform, placeholder, 18, GameTheme.Muted);
            Stretch(value.gameObject);
            Stretch(ghost.gameObject);
            Rect(value.gameObject).offsetMin = new Vector2(16, 8);
            Rect(value.gameObject).offsetMax = new Vector2(-16, -8);
            Rect(ghost.gameObject).offsetMin = new Vector2(16, 8);
            Rect(ghost.gameObject).offsetMax = new Vector2(-16, -8);
            field.textComponent = value.Tmp;
            field.placeholder = ghost.Tmp;
            field.textViewport = Rect(value.gameObject);
            if (password) field.contentType = TMP_InputField.ContentType.Password;
            return field;
        }

        public class Field
        {
            public TMP_InputField Tmp;
            public InputField Legacy;
            public string Text
            {
                get => Tmp != null ? Tmp.text : Legacy != null ? Legacy.text : "";
                set
                {
                    if (Tmp != null) Tmp.text = value;
                    if (Legacy != null) Legacy.text = value;
                }
            }
        }

        public static Field FieldBox(Transform parent, string placeholder, bool password = false)
        {
            var box = new Field();
            var image = Panel(parent, "Input", GameTheme.Input);
            image.sprite = rounded;
            image.type = Image.Type.Sliced;
            var value = Text(image.transform, "", 18, GameTheme.Text);
            var ghost = Text(image.transform, placeholder, 18, GameTheme.Muted);
            Stretch(value.gameObject);
            Stretch(ghost.gameObject);
            Rect(value.gameObject).offsetMin = new Vector2(16, 8);
            Rect(value.gameObject).offsetMax = new Vector2(-16, -8);
            Rect(ghost.gameObject).offsetMin = new Vector2(16, 8);
            Rect(ghost.gameObject).offsetMax = new Vector2(-16, -8);
            if (value.Tmp != null)
            {
                var field = image.gameObject.AddComponent<TMP_InputField>();
                field.textComponent = value.Tmp;
                field.placeholder = ghost.Tmp;
                field.textViewport = Rect(value.gameObject);
                if (password) field.contentType = TMP_InputField.ContentType.Password;
                box.Tmp = field;
            }
            else
            {
                var field = image.gameObject.AddComponent<InputField>();
                field.textComponent = value.Legacy;
                field.placeholder = ghost.Legacy;
                if (password) field.contentType = InputField.ContentType.Password;
                box.Legacy = field;
            }
            return box;
        }

        public static ScrollRect Scroll(Transform parent, out RectTransform content)
        {
            var root = Panel(parent, "Scroll", new Color(0, 0, 0, 0));
            var scroll = root.gameObject.AddComponent<ScrollRect>();
            scroll.horizontal = false;
            scroll.movementType = ScrollRect.MovementType.Clamped;
            var viewport = Node("Viewport", root.transform);
            Stretch(viewport);
            viewport.AddComponent<Image>().color = new Color(0, 0, 0, 0.01f);
            viewport.AddComponent<Mask>().showMaskGraphic = false;
            var contentGo = Node("Content", viewport.transform);
            content = Rect(contentGo);
            content.anchorMin = new Vector2(0, 1);
            content.anchorMax = new Vector2(1, 1);
            content.pivot = new Vector2(0.5f, 1);
            content.offsetMin = new Vector2(0, 0);
            content.offsetMax = new Vector2(0, 0);
            var layout = contentGo.AddComponent<VerticalLayoutGroup>();
            layout.padding = new RectOffset(20, 20, 16, 24);
            layout.spacing = 12;
            layout.childControlHeight = true;
            layout.childControlWidth = true;
            layout.childForceExpandHeight = false;
            layout.childForceExpandWidth = true;
            var fitter = contentGo.AddComponent<ContentSizeFitter>();
            fitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            scroll.viewport = Rect(viewport);
            scroll.content = content;
            return scroll;
        }

        public static void Round(Image image)
        {
            Prepare();
            image.sprite = rounded;
            image.type = Image.Type.Sliced;
        }

        public static RawImage Artwork(Transform parent, string slug, float height)
        {
            var go = Node("Artwork", parent);
            var raw = go.AddComponent<RawImage>();
            var element = go.AddComponent<LayoutElement>();
            element.minHeight = height;
            element.preferredHeight = height;
            go.AddComponent<ArtStage>().Build(slug);
            return raw;
        }

        public static void Card(Transform parent, string title, string body)
        {
            var image = Panel(parent, "Card", GameTheme.Card);
            image.sprite = rounded;
            image.type = Image.Type.Sliced;
            var shadow = image.gameObject.AddComponent<Shadow>();
            shadow.effectColor = new Color(0, 0, 0, 0.35f);
            shadow.effectDistance = new Vector2(0, -6);
            var layout = image.gameObject.AddComponent<VerticalLayoutGroup>();
            layout.padding = new RectOffset(16, 16, 14, 14);
            layout.spacing = 6;
            layout.childControlHeight = true;
            layout.childControlWidth = true;
            layout.childForceExpandHeight = false;
            var element = image.gameObject.AddComponent<LayoutElement>();
            element.minHeight = 72;
            Text(image.transform, title, 18, GameTheme.Text, FontStyles.Bold);
            if (!string.IsNullOrEmpty(body)) Text(image.transform, body, 14, GameTheme.Muted);
        }

        public static void ApplySafeArea(RectTransform root)
        {
            var safe = Screen.safeArea;
            var min = new Vector2(safe.xMin / Screen.width, safe.yMin / Screen.height);
            var max = new Vector2(safe.xMax / Screen.width, safe.yMax / Screen.height);
            root.anchorMin = min;
            root.anchorMax = max;
            root.offsetMin = Vector2.zero;
            root.offsetMax = Vector2.zero;
        }

        public static void EnsureEventSystem()
        {
            if (UnityEngine.Object.FindAnyObjectByType<EventSystem>() != null) return;
            var go = new GameObject("EventSystem");
            go.AddComponent<EventSystem>();
            go.AddComponent<StandaloneInputModule>();
        }
    }
}
