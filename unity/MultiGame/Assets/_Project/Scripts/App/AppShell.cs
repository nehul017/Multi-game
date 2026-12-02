using System;
using System.Collections;
using System.Collections.Generic;
using MultiGame.Core;
using MultiGame.Design;
using MultiGame.Net;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.App
{
    public partial class AppShell : MonoBehaviour
    {
        public static AppShell Instance { get; private set; }
        public ApiClient Api { get; private set; }
        public SocketIoClient Socket { get; private set; }
        public AudioBank Audio { get; private set; }

        Canvas canvas;
        RectTransform safe;
        RectTransform pageRoot;
        RectTransform navRoot;
        LabelRef toast;
        GameObject loading;
        GameObject statusRoot;
        LabelRef statusBanner;
        bool sessionEnded;
        readonly Dictionary<string, GameObject> pages = new Dictionary<string, GameObject>();
        string current = "";
        string confirmTitle = "";
        string confirmBody = "";
        Action confirmAction;
        JArray games = new JArray();
        string selectedSlug = "tic-tac-toe";
        float toastUntil;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (FindAnyObjectByType<AppShell>() != null) return;
            var go = new GameObject("MultiGame");
            DontDestroyOnLoad(go);
            go.AddComponent<AppShell>();
        }

        void Awake()
        {
            Instance = this;
            Api = gameObject.AddComponent<ApiClient>();
            Socket = gameObject.AddComponent<SocketIoClient>();
            Audio = gameObject.AddComponent<AudioBank>();
            ApiClient.SessionExpired += OnSessionExpired;
            Socket.Disconnected += OnSocketDown;
            Socket.Connected += OnSocketUp;
            UiKit.Prepare();
            UiKit.EnsureEventSystem();
            BuildChrome();
            StartCoroutine(StartFlow());
        }

        void Update()
        {
            if (toast != null && toast.gameObject.activeSelf && Time.unscaledTime > toastUntil)
                toast.gameObject.SetActive(false);
            if (safe != null) UiKit.ApplySafeArea(safe);
            var offline = Application.internetReachability == NetworkReachability.NotReachable;
            if (offline) SetStatus("Offline. Waiting for a network connection.");
            else if (statusRoot != null && statusRoot.activeSelf && statusBanner != null && statusBanner.Text.StartsWith("Offline"))
                statusRoot.SetActive(false);
        }

        void OnSessionExpired()
        {
            if (sessionEnded) return;
            sessionEnded = true;
            Session.Clear();
            Show("session-expired");
            SetStatus("");
        }

        void OnSocketDown(string reason)
        {
            if (reason == "closed" || sessionEnded) return;
            SetStatus("Reconnecting to the game server.");
        }

        void OnSocketUp()
        {
            if (statusBanner != null && statusBanner.Text.StartsWith("Reconnecting")) statusRoot.SetActive(false);
        }

        public void SetStatus(string message)
        {
            if (statusRoot == null) return;
            if (string.IsNullOrEmpty(message))
            {
                statusRoot.SetActive(false);
                return;
            }
            statusBanner.Text = message;
            statusRoot.SetActive(true);
        }

        public void Confirm(string title, string body, Action onYes)
        {
            SetStatus("");
            var page = "confirm";
            confirmTitle = title;
            confirmBody = body;
            confirmAction = onYes;
            if (pages.ContainsKey(page)) Destroy(pages[page]);
            pages.Remove(page);
            Show(page);
        }

        IEnumerator StartFlow()
        {
            yield return AppConfig.Load();
            Show("splash");
            yield return new WaitForSeconds(1.2f);
            if (!Session.HasToken)
            {
                Show(PlayerPrefs.GetInt("mg_onboarded", 0) == 1 ? "login" : "onboarding");
                yield break;
            }
            var done = false;
            Api.Request("GET", "/auth/me", null, json =>
            {
                Session.ApplyUser(json["data"] as JObject);
                done = true;
                EnterApp();
            }, (message, status) =>
            {
                done = true;
                if (status == 401) Show("login");
                else
                {
                    Show("login");
                    Toast(message);
                }
            });
            while (!done) yield return null;
        }

        public void EnterApp()
        {
            ConnectSocket();
            Api.Request("GET", "/games?limit=100", null, json =>
            {
                games = json["data"]?["data"] as JArray ?? json["data"] as JArray ?? new JArray();
                Show("home");
            }, (message, _) =>
            {
                Toast(message);
                Show("home");
            });
        }

        public void ConnectSocket()
        {
            var token = TokenStore.Get("access");
            if (string.IsNullOrEmpty(token)) return;
            Socket.Connect(AppConfig.Active.SocketUrl, token);
        }

        public void Toast(string message)
        {
            if (string.IsNullOrEmpty(message) || toast == null) return;
            toast.Text = message;
            toast.gameObject.SetActive(true);
            toastUntil = Time.unscaledTime + 3.2f;
        }

        public void SetLoading(bool on)
        {
            if (loading != null) loading.SetActive(on);
        }

        public void Show(string id)
        {
            if (!pages.ContainsKey(id)) pages[id] = BuildPage(id);
            foreach (var pair in pages) pair.Value.SetActive(pair.Key == id);
            current = id;
            var main = id == "home" || id == "games" || id == "leaderboard" || id == "social" || id == "profile";
            navRoot.gameObject.SetActive(main);
            var refresh = pages[id].GetComponent<PageRefresh>();
            if (refresh != null) refresh.Run();
        }

        public JObject FindGame(string slug)
        {
            foreach (var token in games)
            {
                var game = token as JObject;
                if (game != null && game.Value<string>("slug") == slug) return game;
            }
            return null;
        }

        public IEnumerable<JObject> Catalog()
        {
            foreach (var token in games)
            {
                if (token is JObject game) yield return game;
            }
        }

        void BuildChrome()
        {
            var canvasGo = new GameObject("Canvas", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            canvasGo.transform.SetParent(transform, false);
            canvas = canvasGo.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasGo.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(390, 844);
            scaler.matchWidthOrHeight = 0.5f;
            UiKit.Panel(canvas.transform, "Backdrop", GameTheme.Background);

            var safeGo = UiKit.Node("Safe", canvas.transform);
            safe = UiKit.Rect(safeGo);
            UiKit.ApplySafeArea(safe);

            var pagesGo = UiKit.Node("Pages", safe);
            pageRoot = UiKit.Rect(pagesGo);
            UiKit.Stretch(pagesGo);

            navRoot = UiKit.Rect(UiKit.Node("Nav", safe));
            navRoot.anchorMin = new Vector2(0, 0);
            navRoot.anchorMax = new Vector2(1, 0);
            navRoot.pivot = new Vector2(0.5f, 0);
            navRoot.sizeDelta = new Vector2(0, 72);
            var navBg = navRoot.gameObject.AddComponent<Image>();
            navBg.sprite = null;
            navBg.color = new Color(0.05f, 0.07f, 0.13f, 0.96f);
            var navLayout = navRoot.gameObject.AddComponent<HorizontalLayoutGroup>();
            navLayout.childControlWidth = true;
            navLayout.childForceExpandWidth = true;
            navLayout.childControlHeight = true;
            navLayout.childForceExpandHeight = true;
            NavButton("Home", "home");
            NavButton("Games", "games");
            NavButton("Ranks", "leaderboard");
            NavButton("Friends", "social");
            NavButton("Profile", "profile");
            navRoot.gameObject.SetActive(false);

            var toastGo = UiKit.Panel(safe, "Toast", new Color(0.08f, 0.1f, 0.16f, 0.94f)).gameObject;
            var toastRect = UiKit.Rect(toastGo);
            toastRect.anchorMin = new Vector2(0.08f, 0);
            toastRect.anchorMax = new Vector2(0.92f, 0);
            toastRect.pivot = new Vector2(0.5f, 0);
            toastRect.anchoredPosition = new Vector2(0, 88);
            toastRect.sizeDelta = new Vector2(0, 52);
            toast = UiKit.Text(toastGo.transform, "", 14, GameTheme.Text, TMPro.FontStyles.Normal, TextAnchor.MiddleCenter);
            UiKit.Stretch(toast.gameObject);
            toastGo.SetActive(false);

            loading = UiKit.Panel(safe, "Loading", new Color(0, 0, 0, 0.45f)).gameObject;
            var loadingLabel = UiKit.Text(loading.transform, "Loading", 20, GameTheme.Gold, TMPro.FontStyles.Bold, TextAnchor.MiddleCenter);
            UiKit.Stretch(loadingLabel.gameObject);
            loading.SetActive(false);

            statusRoot = UiKit.Panel(safe, "Status", new Color(0.12f, 0.08f, 0.05f, 0.96f)).gameObject;
            var statusRect = UiKit.Rect(statusRoot);
            statusRect.anchorMin = new Vector2(0.06f, 1);
            statusRect.anchorMax = new Vector2(0.94f, 1);
            statusRect.pivot = new Vector2(0.5f, 1);
            statusRect.anchoredPosition = new Vector2(0, -8);
            statusRect.sizeDelta = new Vector2(0, 48);
            statusBanner = UiKit.Text(statusRoot.transform, "", 14, GameTheme.Gold, TMPro.FontStyles.Bold, TextAnchor.MiddleCenter);
            UiKit.Stretch(statusBanner.gameObject);
            statusRoot.SetActive(false);
        }

        void NavButton(string title, string id)
        {
            var button = UiKit.Button(navRoot, title, () => Show(id), new Color(0, 0, 0, 0));
            button.GetComponent<Image>().color = new Color(0, 0, 0, 0);
        }

        GameObject BuildPage(string id)
        {
            var page = UiKit.Node(id, pageRoot);
            UiKit.Stretch(page);
            var bottom = id == "home" || id == "games" || id == "leaderboard" || id == "social" || id == "profile" ? 84 : 0;
            UiKit.Rect(page).offsetMin = new Vector2(0, bottom);
            switch (id)
            {
                case "splash": BuildSplash(page.transform); break;
                case "onboarding": BuildOnboarding(page.transform); break;
                case "login": BuildLogin(page.transform); break;
                case "register": BuildRegister(page.transform); break;
                case "verify": BuildVerify(page.transform); break;
                case "forgot": BuildForgot(page.transform); break;
                case "reset": BuildReset(page.transform); break;
                case "home": BuildHome(page.transform); break;
                case "games": BuildGames(page.transform); break;
                case "details": BuildDetails(page.transform); break;
                case "profile": BuildProfile(page.transform); break;
                case "edit-profile": BuildEditProfile(page.transform); break;
                case "wallet": BuildWallet(page.transform); break;
                case "leaderboard": BuildLeaderboard(page.transform); break;
                case "history": BuildHistory(page.transform); break;
                case "social": BuildSocial(page.transform); break;
                case "notifications": BuildNotifications(page.transform); break;
                case "chat": BuildChat(page.transform); break;
                case "settings": BuildSettings(page.transform); break;
                case "help": BuildHelp(page.transform); break;
                case "legal": BuildLegal(page.transform); break;
                case "play": BuildPlay(page.transform); break;
                case "offline": BuildNotice(page.transform, "Offline", "This device has no network connection. Open games stay on the server until the reconnect window ends.", "home"); break;
                case "session-expired": BuildNotice(page.transform, "Session expired", "Sign in again. The refresh token was rejected.", "login"); break;
                case "language": BuildLanguage(page.transform); break;
                case "confirm": BuildConfirm(page.transform); break;
                default: UiKit.Text(page.transform, id, 24, GameTheme.Text); break;
            }
            return page;
        }

        void Header(Transform parent, string title, string back)
        {
            var row = UiKit.Node("Header", parent);
            var layout = row.AddComponent<HorizontalLayoutGroup>();
            layout.padding = new RectOffset(8, 8, 8, 8);
            layout.childControlWidth = true;
            layout.childForceExpandWidth = true;
            layout.childControlHeight = true;
            var element = row.AddComponent<LayoutElement>();
            element.minHeight = 52;
            if (!string.IsNullOrEmpty(back))
            {
                var button = UiKit.Button(row.transform, "Back", () => Show(back), GameTheme.BackgroundRaised);
                button.gameObject.AddComponent<LayoutElement>().minWidth = 84;
            }
            UiKit.Text(row.transform, title, 22, GameTheme.Text, TMPro.FontStyles.Bold, TextAnchor.MiddleLeft);
        }

        ScrollRect PageScroll(Transform parent, out RectTransform content)
        {
            var scroll = UiKit.Scroll(parent, out content);
            UiKit.Stretch(scroll.gameObject);
            return scroll;
        }
    }

    public class PageRefresh : MonoBehaviour
    {
        public Action Run;
    }
}
