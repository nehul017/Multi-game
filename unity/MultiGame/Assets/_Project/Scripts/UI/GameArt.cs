using System.Collections.Generic;
using MultiGame.Design;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace MultiGame.UI
{
    public class PressScale : MonoBehaviour, IPointerDownHandler, IPointerUpHandler
    {
        Vector3 baseScale = Vector3.one;

        void Awake() => baseScale = transform.localScale;

        public void OnPointerDown(PointerEventData eventData) => transform.localScale = baseScale * 0.97f;

        public void OnPointerUp(PointerEventData eventData) => transform.localScale = baseScale;
    }

    public class ArtStage : MonoBehaviour
    {
        static int serial;
        static readonly Dictionary<Color, Material> materials = new Dictionary<Color, Material>();
        GameObject world;
        RenderTexture texture;
        Transform spin;

        public void Build(string slug)
        {
            Clear();
            var raw = GetComponent<RawImage>();
            if (raw == null) raw = gameObject.AddComponent<RawImage>();
            raw.color = Color.white;
            var index = serial++;
            world = new GameObject("diorama-" + slug);
            world.transform.position = new Vector3(index * 240f, 0, 0);
            spin = new GameObject("spin").transform;
            spin.SetParent(world.transform, false);
            Compose(slug);
            var cameraObject = new GameObject("cam");
            cameraObject.transform.SetParent(world.transform, false);
            cameraObject.transform.localPosition = new Vector3(0.2f, 1.25f, -3.1f);
            cameraObject.transform.LookAt(world.transform.position + Vector3.up * 0.35f);
            var camera = cameraObject.AddComponent<Camera>();
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = new Color(0.05f, 0.06f, 0.11f, 1f);
            camera.fieldOfView = 28f;
            camera.nearClipPlane = 0.05f;
            camera.farClipPlane = 8f;
            camera.depth = -30;
            texture = new RenderTexture(160, 160, 16);
            camera.targetTexture = texture;
            raw.texture = texture;
        }

        void Update()
        {
            if (spin != null) spin.Rotate(0f, 18f * Time.unscaledDeltaTime, 0f, Space.Self);
        }

        void OnDestroy() => Clear();

        void Clear()
        {
            if (world != null) Destroy(world);
            if (texture != null)
            {
                texture.Release();
                Destroy(texture);
            }
            world = null;
            texture = null;
        }

        void Compose(string slug)
        {
            if (slug == "coil-rush") slug = "snake-multiplayer";
            switch (slug)
            {
                case "block-master":
                    Well();
                    Block(new Vector3(-0.35f, 0.2f, 0), new Vector3(0.7f, 0.28f, 0.28f), GameTheme.Cyan);
                    Block(new Vector3(0.15f, 0.48f, 0), new Vector3(0.28f, 0.28f, 0.28f), GameTheme.Gold);
                    Block(new Vector3(-0.05f, 0.76f, 0.1f), new Vector3(0.55f, 0.28f, 0.28f), GameTheme.Purple);
                    break;
                case "puzzle-world":
                    Block(new Vector3(0, 0.15f, 0), new Vector3(1.4f, 0.12f, 1.4f), GameTheme.BackgroundRaised);
                    Block(new Vector3(-0.35f, 0.4f, 0), new Vector3(0.7f, 0.22f, 0.22f), GameTheme.Cyan);
                    Block(new Vector3(0.15f, 0.4f, 0.35f), new Vector3(0.22f, 0.22f, 0.7f), GameTheme.Purple);
                    Sphere(new Vector3(0.45f, 0.45f, -0.2f), 0.16f, GameTheme.Gold);
                    break;
                case "jigsaw-world":
                    for (var i = 0; i < 4; i++)
                        Block(new Vector3(-0.45f + (i % 2) * 0.5f, 0.25f + (i / 2) * 0.42f, (i % 2) * 0.08f), new Vector3(0.42f, 0.08f, 0.42f), i % 2 == 0 ? GameTheme.Blue : GameTheme.Gold);
                    break;
                case "arrows-puzzle-escape":
                    Arrow(new Vector3(0, 0.45f, 0), 90f, GameTheme.Cyan);
                    Arrow(new Vector3(-0.45f, 0.45f, 0.2f), 0f, GameTheme.Purple);
                    Arrow(new Vector3(0.4f, 0.45f, -0.15f), 180f, GameTheme.Gold);
                    break;
                case "block-exit":
                    Block(new Vector3(0, 0.12f, 0), new Vector3(1.5f, 0.08f, 1.5f), GameTheme.BackgroundRaised);
                    Block(new Vector3(-0.2f, 0.32f, 0), new Vector3(0.7f, 0.28f, 0.28f), GameTheme.Danger);
                    Block(new Vector3(0.35f, 0.32f, 0.35f), new Vector3(0.28f, 0.28f, 0.7f), GameTheme.Blue);
                    break;
                case "bottle-shooter-3d":
                    Bottle(new Vector3(-0.4f, 0.45f, 0), GameTheme.Cyan);
                    Bottle(new Vector3(0.05f, 0.55f, 0.2f), GameTheme.Gold);
                    Bottle(new Vector3(0.45f, 0.4f, -0.1f), Color.white);
                    break;
                case "snake-multiplayer":
                    for (var i = 0; i < 7; i++)
                        Sphere(new Vector3(-0.7f + i * 0.22f, 0.28f + Mathf.Sin(i) * 0.08f, Mathf.Cos(i) * 0.12f), i == 6 ? 0.2f : 0.14f, i == 6 ? GameTheme.Gold : GameTheme.Purple);
                    break;
                case "tic-tac-toe":
                    Block(new Vector3(0, 0.35f, 0), new Vector3(0.9f, 0.12f, 0.12f), GameTheme.Cyan).Rotate(0, 0, 45f);
                    Block(new Vector3(0, 0.35f, 0), new Vector3(0.9f, 0.12f, 0.12f), GameTheme.Cyan).Rotate(0, 0, -45f);
                    Ring(new Vector3(0.15f, 0.7f, 0.2f), GameTheme.Gold);
                    break;
                case "connect-four":
                    for (var i = 0; i < 4; i++)
                        Disc(new Vector3(-0.45f + i * 0.3f, 0.22f + (i % 2) * 0.18f, 0), i % 2 == 0 ? GameTheme.Gold : GameTheme.Danger);
                    break;
                case "chess":
                    Piece(new Vector3(-0.25f, 0f, 0), GameTheme.Text);
                    Piece(new Vector3(0.28f, 0f, 0.1f), GameTheme.Purple);
                    break;
                case "ludo":
                    Block(new Vector3(0, 0.08f, 0), new Vector3(1.5f, 0.08f, 1.5f), GameTheme.BackgroundRaised);
                    Sphere(new Vector3(-0.4f, 0.28f, -0.4f), 0.14f, GameTheme.Danger);
                    Sphere(new Vector3(0.4f, 0.28f, -0.4f), 0.14f, GameTheme.Success);
                    Sphere(new Vector3(-0.4f, 0.28f, 0.4f), 0.14f, GameTheme.Blue);
                    Sphere(new Vector3(0.4f, 0.28f, 0.4f), 0.14f, GameTheme.Gold);
                    Block(new Vector3(0, 0.4f, 0), new Vector3(0.28f, 0.28f, 0.28f), Color.white);
                    break;
                case "quiz-battle":
                    Cylinder(new Vector3(0, 0.15f, 0), new Vector3(0.45f, 0.08f, 0.45f), GameTheme.Gold);
                    Cylinder(new Vector3(0, 0.45f, 0), new Vector3(0.16f, 0.28f, 0.16f), GameTheme.Gold);
                    Sphere(new Vector3(0, 0.9f, 0), 0.2f, GameTheme.Gold);
                    break;
                case "carrom":
                    Cylinder(new Vector3(0, 0.08f, 0), new Vector3(1.5f, 0.06f, 1.5f), new Color(0.55f, 0.32f, 0.16f));
                    Disc(new Vector3(-0.15f, 0.2f, 0.1f), Color.white);
                    Disc(new Vector3(0.2f, 0.2f, -0.05f), new Color(0.08f, 0.08f, 0.08f));
                    Disc(new Vector3(0.05f, 0.22f, 0.25f), GameTheme.Danger);
                    break;
                case "mindi":
                    Card(new Vector3(-0.2f, 0.45f, 0), -12f, GameTheme.Blue);
                    Card(new Vector3(0.05f, 0.48f, 0.05f), 4f, Color.white);
                    Card(new Vector3(0.28f, 0.42f, -0.02f), 16f, GameTheme.Purple);
                    break;
                case "rummy":
                    for (var i = 0; i < 5; i++)
                        Card(new Vector3(-0.5f + i * 0.22f, 0.4f, i * 0.02f), -18f + i * 9f, i == 2 ? GameTheme.Gold : Color.white);
                    break;
                case "poker":
                    Cylinder(new Vector3(-0.3f, 0.12f, 0), new Vector3(0.42f, 0.06f, 0.42f), GameTheme.Danger);
                    Cylinder(new Vector3(-0.3f, 0.26f, 0), new Vector3(0.42f, 0.06f, 0.42f), GameTheme.Blue);
                    Cylinder(new Vector3(-0.3f, 0.4f, 0), new Vector3(0.42f, 0.06f, 0.42f), GameTheme.Gold);
                    Card(new Vector3(0.25f, 0.4f, 0), 8f, Color.white);
                    break;
                case "classic-fruit-slots":
                    Block(new Vector3(0, 0.45f, 0), new Vector3(1.1f, 1.1f, 0.35f), GameTheme.BackgroundRaised);
                    Sphere(new Vector3(-0.28f, 0.55f, -0.2f), 0.14f, GameTheme.Danger);
                    Sphere(new Vector3(0f, 0.55f, -0.2f), 0.14f, GameTheme.Gold);
                    Sphere(new Vector3(0.28f, 0.55f, -0.2f), 0.14f, GameTheme.Success);
                    break;
                default:
                    Sphere(new Vector3(0, 0.45f, 0), 0.35f, GameTheme.Purple);
                    Ring(new Vector3(0, 0.45f, 0), GameTheme.Cyan);
                    break;
            }
        }

        void Well() => Block(new Vector3(0, 0.05f, 0), new Vector3(1.3f, 0.08f, 0.7f), GameTheme.BackgroundRaised);

        Transform Block(Vector3 position, Vector3 scale, Color color) => Primitive(PrimitiveType.Cube, position, scale, color);

        Transform Sphere(Vector3 position, float radius, Color color) => Primitive(PrimitiveType.Sphere, position, Vector3.one * radius * 2f, color);

        Transform Cylinder(Vector3 position, Vector3 scale, Color color) => Primitive(PrimitiveType.Cylinder, position, scale, color);

        Transform Disc(Vector3 position, Color color)
        {
            var piece = Cylinder(position, new Vector3(0.28f, 0.04f, 0.28f), color);
            piece.Rotate(90f, 0, 0);
            return piece;
        }

        void Bottle(Vector3 position, Color color)
        {
            Cylinder(position, new Vector3(0.22f, 0.28f, 0.22f), color);
            Cylinder(position + Vector3.up * 0.38f, new Vector3(0.08f, 0.16f, 0.08f), color);
        }

        void Arrow(Vector3 position, float yaw, Color color)
        {
            var shaft = Cylinder(position, new Vector3(0.08f, 0.28f, 0.08f), color);
            shaft.Rotate(0, yaw, 90f);
        }

        void Ring(Vector3 position, Color color)
        {
            var ring = Cylinder(position, new Vector3(0.38f, 0.05f, 0.38f), color);
            ring.Rotate(90f, 0, 0);
        }

        void Piece(Vector3 position, Color color)
        {
            Cylinder(position + Vector3.up * 0.12f, new Vector3(0.28f, 0.06f, 0.28f), color);
            Cylinder(position + Vector3.up * 0.38f, new Vector3(0.12f, 0.22f, 0.12f), color);
            Sphere(position + Vector3.up * 0.7f, 0.12f, color);
        }

        void Card(Vector3 position, float yaw, Color color)
        {
            var card = Block(position, new Vector3(0.34f, 0.48f, 0.03f), color);
            card.Rotate(0, yaw, 0);
        }

        Transform Primitive(PrimitiveType type, Vector3 position, Vector3 scale, Color color)
        {
            var piece = GameObject.CreatePrimitive(type);
            piece.transform.SetParent(spin, false);
            piece.transform.localPosition = position;
            piece.transform.localScale = scale;
            var collider = piece.GetComponent<Collider>();
            if (collider != null) Destroy(collider);
            piece.GetComponent<Renderer>().sharedMaterial = MaterialFor(color);
            return piece.transform;
        }

        static Material MaterialFor(Color color)
        {
            Material material;
            if (materials.TryGetValue(color, out material) && material != null) return material;
            var shader = Shader.Find("Unlit/Color");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            material = new Material(shader);
            material.color = color;
            materials[color] = material;
            return material;
        }
    }
}
