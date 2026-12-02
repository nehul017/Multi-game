using System.Collections.Generic;
using MultiGame.Core;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace MultiGame.App
{
    public partial class AppShell
    {
        string legalKind = "privacy";
        string leaderboardGame = "tic-tac-toe";
        string leaderboardPeriod = "all_time";
        UiKit.Field loginEmail;
        UiKit.Field loginPassword;
        UiKit.Field regUser;
        UiKit.Field regEmail;
        UiKit.Field regPassword;
        UiKit.Field verifyToken;
        UiKit.Field forgotEmail;
        UiKit.Field resetToken;
        UiKit.Field resetPassword;
        UiKit.Field editName;
        UiKit.Field editBio;
        UiKit.Field avatarPath;
        UiKit.Field search;
        UiKit.Field chatPeer;
        UiKit.Field chatText;
        UiKit.Field serverField;
        string category = "all";
        string homeShelf = "popular";
        RectTransform gameList;
        RectTransform homeFeed;
        RectTransform socialFeed;
        RectTransform boardList;
        RectTransform historyList;
        RectTransform noteList;
        RectTransform chatLog;
        RectTransform walletBody;
        RectTransform detailsBody;
        RectTransform profileBody;

        void BuildSplash(Transform parent)
        {
            var art = UiKit.Artwork(parent, "chess", 280);
            var artRect = UiKit.Rect(art.gameObject);
            artRect.anchorMin = new Vector2(0.16f, 0.42f);
            artRect.anchorMax = new Vector2(0.84f, 0.86f);
            artRect.offsetMin = Vector2.zero;
            artRect.offsetMax = Vector2.zero;
            var label = UiKit.Text(parent, "MULTIGAME", 36, GameTheme.Text, FontStyles.Bold, TextAnchor.MiddleCenter);
            var labelRect = UiKit.Rect(label.gameObject);
            labelRect.anchorMin = new Vector2(0, 0.28f);
            labelRect.anchorMax = new Vector2(1, 0.38f);
            var sub = UiKit.Text(parent, "One account. Every table.", 16, GameTheme.Muted, FontStyles.Normal, TextAnchor.MiddleCenter);
            var rect = UiKit.Rect(sub.gameObject);
            rect.anchorMin = new Vector2(0.12f, 0.2f);
            rect.anchorMax = new Vector2(0.88f, 0.28f);
        }

        void BuildOnboarding(Transform parent)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, "Welcome to the arena", 32, GameTheme.Text, FontStyles.Bold);
            UiKit.Card(content, "Seventeen games", "Board, cards, puzzles, and arcade. The same rules as the website.");
            UiKit.Card(content, "Live multiplayer", "Matchmaking, private rooms, bots, and reconnect use the existing server.");
            UiKit.Card(content, "One wallet", "Coins, missions, ranks, and history stay on your account.");
            UiKit.Button(content, "Continue", () =>
            {
                PlayerPrefs.SetInt("mg_onboarded", 1);
                Show("login");
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
        }

        void BuildLogin(Transform parent)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, "Sign in", 32, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(content, "Email and password. Verification links are emailed. There is no SMS code.", 14, GameTheme.Muted);
            loginEmail = UiKit.FieldBox(content, "Email");
            FieldHeight(loginEmail);
            loginPassword = UiKit.FieldBox(content, "Password", true);
            FieldHeight(loginPassword);
            UiKit.Button(content, "Login", SubmitLogin, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
            UiKit.Button(content, "Create account", () => Show("register"), GameTheme.Blue).gameObject.AddComponent<LayoutElement>().minHeight = 48;
            UiKit.Button(content, "Forgot password", () => Show("forgot"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(content, "I have a verification link token", () => Show("verify"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
        }

        void SubmitLogin()
        {
            SetLoading(true);
            var body = new JObject { ["email"] = loginEmail.Text.Trim(), ["password"] = loginPassword.Text };
            Api.Request("POST", "/auth/login", body, json =>
            {
                SetLoading(false);
                Session.ApplyAuth(json["data"] as JObject);
                Audio.Play("win");
                EnterApp();
            }, (message, _) =>
            {
                SetLoading(false);
                Toast(message);
            }, false);
        }

        void BuildRegister(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Create account", "login");
            regUser = UiKit.FieldBox(content, "Username");
            FieldHeight(regUser);
            regEmail = UiKit.FieldBox(content, "Email");
            FieldHeight(regEmail);
            regPassword = UiKit.FieldBox(content, "Password", true);
            FieldHeight(regPassword);
            UiKit.Button(content, "Register", () =>
            {
                SetLoading(true);
                var body = new JObject
                {
                    ["username"] = regUser.Text.Trim(),
                    ["email"] = regEmail.Text.Trim(),
                    ["password"] = regPassword.Text
                };
                Api.Request("POST", "/auth/register", body, json =>
                {
                    SetLoading(false);
                    Session.ApplyAuth(json["data"] as JObject);
                    Toast("Account created. Verify your email from the link we sent.");
                    EnterApp();
                }, (message, _) =>
                {
                    SetLoading(false);
                    Toast(message);
                }, false);
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
        }

        void BuildVerify(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Verify email", "login");
            UiKit.Text(content, "Paste the token from the verification link.", 14, GameTheme.Muted);
            verifyToken = UiKit.FieldBox(content, "Verification token");
            FieldHeight(verifyToken);
            UiKit.Button(content, "Verify", () =>
            {
                Api.Request("GET", "/auth/verify-email/" + UnityEngine.Networking.UnityWebRequest.EscapeURL(verifyToken.Text.Trim()), null, _ =>
                {
                    Toast("Email verified.");
                    Show("login");
                }, (message, _) => Toast(message), false);
            }, GameTheme.Cyan).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        void BuildForgot(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Forgot password", "login");
            forgotEmail = UiKit.FieldBox(content, "Email");
            FieldHeight(forgotEmail);
            UiKit.Button(content, "Send reset email", () =>
            {
                Api.Request("POST", "/auth/forgot-password", new JObject { ["email"] = forgotEmail.Text.Trim() }, _ =>
                {
                    Toast("If the account exists, a reset token was emailed.");
                    Show("reset");
                }, (message, _) => Toast(message), false);
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        void BuildReset(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Reset password", "login");
            resetToken = UiKit.FieldBox(content, "Reset token");
            FieldHeight(resetToken);
            resetPassword = UiKit.FieldBox(content, "New password", true);
            FieldHeight(resetPassword);
            UiKit.Button(content, "Update password", () =>
            {
                var body = new JObject { ["token"] = resetToken.Text.Trim(), ["password"] = resetPassword.Text };
                Api.Request("POST", "/auth/reset-password", body, _ =>
                {
                    Toast("Password updated.");
                    Show("login");
                }, (message, _) => Toast(message), false);
            }, GameTheme.Gold).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        void BuildHome(Transform parent)
        {
            PageScroll(parent, out homeFeed);
            var page = parent.gameObject.AddComponent<PageRefresh>();
            page.Run = RefreshHome;
        }

        void RefreshHome()
        {
            if (homeFeed == null) return;
            Clear(homeFeed);
            var header = UiKit.Node("Header", homeFeed);
            var headerLayout = header.AddComponent<HorizontalLayoutGroup>();
            headerLayout.spacing = 10;
            headerLayout.childAlignment = TextAnchor.MiddleLeft;
            headerLayout.childControlWidth = true;
            headerLayout.childForceExpandWidth = false;
            headerLayout.childControlHeight = true;
            header.AddComponent<LayoutElement>().minHeight = 64;
            var avatar = UiKit.Panel(header.transform, "Avatar", GameTheme.Purple);
            avatar.sprite = null;
            avatar.gameObject.AddComponent<LayoutElement>().minWidth = 52;
            var initial = string.IsNullOrEmpty(Session.Username) ? "P" : Session.Username.Substring(0, 1).ToUpperInvariant();
            var mark = UiKit.Text(avatar.transform, initial, 22, GameTheme.Text, FontStyles.Bold, TextAnchor.MiddleCenter);
            UiKit.Stretch(mark.gameObject);
            var welcome = UiKit.Node("Welcome", header.transform);
            welcome.AddComponent<LayoutElement>().flexibleWidth = 1;
            var welcomeLayout = welcome.AddComponent<VerticalLayoutGroup>();
            welcomeLayout.childControlHeight = true;
            welcomeLayout.childForceExpandHeight = false;
            UiKit.Text(welcome.transform, "Welcome back", 12, GameTheme.Muted);
            UiKit.Text(welcome.transform, Session.Username, 22, GameTheme.Text, FontStyles.Bold);
            UiKit.Button(header.transform, Session.Coins + " coins", () => Show("wallet"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minWidth = 88;
            UiKit.Button(header.transform, "Alerts", () => Show("notifications"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minWidth = 64;
            UiKit.Button(header.transform, "Settings", () => Show("settings"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minWidth = 76;

            JObject featured = null;
            foreach (var game in Catalog()) { featured = game; break; }
            UiKit.Text(homeFeed, "Featured", 13, GameTheme.Gold, FontStyles.Bold);
            if (featured == null)
            {
                UiKit.Card(homeFeed, "Catalog offline", "Games appear when the API responds.");
            }
            else
            {
                var slug = featured.Value<string>("slug");
                UiKit.Artwork(homeFeed, slug, 210);
                UiKit.Text(homeFeed, featured.Value<string>("name") ?? slug, 26, GameTheme.Text, FontStyles.Bold);
                UiKit.Text(homeFeed, featured.Value<string>("description") ?? featured.Value<string>("category"), 14, GameTheme.Muted);
                UiKit.Button(homeFeed, "Play now", () =>
                {
                    selectedSlug = slug;
                    Show("play");
                }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
            }

            var shelves = UiKit.Node("Shelves", homeFeed);
            var shelfLayout = shelves.AddComponent<HorizontalLayoutGroup>();
            shelfLayout.spacing = 8;
            shelves.AddComponent<LayoutElement>().minHeight = 40;
            foreach (var name in new[] { "popular", "multiplayer", "puzzle", "board", "casino" })
            {
                var captured = name;
                UiKit.Button(shelves.transform, captured, () =>
                {
                    homeShelf = captured;
                    RefreshHome();
                }, homeShelf == captured ? GameTheme.Purple : GameTheme.BackgroundRaised);
            }
            UiKit.Button(shelves.transform, "recent", () => Show("history"), GameTheme.BackgroundRaised);
            UiKit.Text(homeFeed, "Games", 18, GameTheme.Text, FontStyles.Bold);
            var shown = 0;
            foreach (var game in Catalog())
            {
                if (!OnShelf(game, homeShelf)) continue;
                GameCard(homeFeed, game);
                shown++;
            }
            if (shown == 0) UiKit.Card(homeFeed, "No games in this shelf", "The catalog did not return a match for this group.");

            UiKit.Text(homeFeed, "Daily rewards", 18, GameTheme.Text, FontStyles.Bold);
            UiKit.Artwork(homeFeed, "reward", 140);
            UiKit.Card(homeFeed, Session.Coins + " coins on this account", "Claim today's reward from the wallet. The server decides the amount.");
            UiKit.Button(homeFeed, "Open daily rewards", () => Show("wallet"), GameTheme.Gold).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        static bool OnShelf(JObject game, string shelf)
        {
            var slug = game.Value<string>("slug") ?? "";
            var cat = (game.Value<string>("category") ?? "").ToLowerInvariant();
            var max = game.Value<int?>("maxPlayers") ?? 1;
            if (shelf == "multiplayer") return max > 1;
            if (shelf == "puzzle") return cat.Contains("puzzle") || slug == "block-master" || slug == "puzzle-world" || slug == "jigsaw-world" || slug == "arrows-puzzle-escape" || slug == "block-exit";
            if (shelf == "board") return slug == "tic-tac-toe" || slug == "connect-four" || slug == "chess" || slug == "ludo" || slug == "carrom" || slug == "quiz-battle";
            if (shelf == "casino") return slug == "poker" || slug == "classic-fruit-slots" || slug == "rummy" || slug == "mindi";
            return true;
        }

        void Quick(Transform parent, string title, string id)
        {
            UiKit.Button(parent, title, () => Show(id), GameTheme.BackgroundRaised);
        }

        void BuildGames(Transform parent)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, "All games", 28, GameTheme.Text, FontStyles.Bold);
            search = UiKit.FieldBox(content, "Search");
            FieldHeight(search);
            if (search.Tmp != null) search.Tmp.onValueChanged.AddListener(_ => RefreshGames());
            if (search.Legacy != null) search.Legacy.onValueChanged.AddListener(_ => RefreshGames());
            var cats = UiKit.Node("Cats", content);
            var layout = cats.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = 8;
            cats.AddComponent<LayoutElement>().minHeight = 42;
            foreach (var name in new[] { "all", "puzzle", "strategy", "arcade", "shooter" })
            {
                var captured = name;
                UiKit.Button(cats.transform, captured, () =>
                {
                    category = captured;
                    RefreshGames();
                }, GameTheme.BackgroundRaised);
            }
            var list = UiKit.Node("List", content);
            gameList = UiKit.Rect(list);
            var vertical = list.AddComponent<VerticalLayoutGroup>();
            vertical.spacing = 10;
            vertical.childControlHeight = true;
            vertical.childControlWidth = true;
            vertical.childForceExpandHeight = false;
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshGames;
        }

        void RefreshGames()
        {
            if (gameList == null) return;
            Clear(gameList);
            var query = search != null ? search.Text.Trim().ToLowerInvariant() : "";
            var count = 0;
            foreach (var game in Catalog())
            {
                var name = (game.Value<string>("name") ?? "").ToLowerInvariant();
                var cat = game.Value<string>("category") ?? "";
                if (!string.IsNullOrEmpty(query) && name.IndexOf(query) < 0) continue;
                if (category != "all" && cat != category) continue;
                GameCard(gameList, game);
                count++;
            }
            if (count == 0) UiKit.Card(gameList, "Nothing matches", "Try another category or search.");
        }

        void GameCard(Transform parent, JObject game)
        {
            var slug = game.Value<string>("slug");
            var title = game.Value<string>("name") ?? slug;
            var players = (game.Value<int?>("minPlayers") ?? 1) + "-" + (game.Value<int?>("maxPlayers") ?? 1);
            var shell = UiKit.Panel(parent, "GameCard", GameTheme.Card);
            UiKit.Round(shell);
            var layout = shell.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.padding = new RectOffset(10, 10, 10, 10);
            layout.spacing = 10;
            layout.childAlignment = TextAnchor.MiddleLeft;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = false;
            layout.childForceExpandHeight = true;
            shell.gameObject.AddComponent<LayoutElement>().minHeight = 116;
            shell.gameObject.AddComponent<Shadow>().effectColor = new Color(0, 0, 0, 0.4f);
            shell.gameObject.GetComponent<Shadow>().effectDistance = new Vector2(0, -5);
            var art = UiKit.Node("Art", shell.transform);
            art.AddComponent<LayoutElement>().minWidth = 96;
            var raw = art.AddComponent<RawImage>();
            raw.color = Color.white;
            art.AddComponent<ArtStage>().Build(slug);
            var copy = UiKit.Node("Copy", shell.transform);
            copy.AddComponent<LayoutElement>().flexibleWidth = 1;
            var copyLayout = copy.AddComponent<VerticalLayoutGroup>();
            copyLayout.childControlHeight = true;
            copyLayout.childForceExpandHeight = false;
            copyLayout.spacing = 2;
            UiKit.Text(copy.transform, title, 16, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(copy.transform, (game.Value<string>("category") ?? "Game") + "  ·  " + players + " players", 12, GameTheme.Muted);
            var open = UiKit.Button(copy.transform, "Details", () =>
            {
                selectedSlug = slug;
                Show("details");
            }, GameTheme.BackgroundRaised);
            open.gameObject.AddComponent<LayoutElement>().minHeight = 32;
            var play = UiKit.Button(shell.transform, "Play", () =>
            {
                selectedSlug = slug;
                Show("play");
            }, GameTheme.Purple);
            play.gameObject.AddComponent<LayoutElement>().minWidth = 72;
        }

        void BuildDetails(Transform parent)
        {
            PageScroll(parent, out detailsBody);
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshDetails;
        }

        void RefreshDetails()
        {
            Clear(detailsBody);
            Header(detailsBody, "Game", "games");
            var game = FindGame(selectedSlug);
            var name = game?.Value<string>("name") ?? selectedSlug;
            var description = game?.Value<string>("description") ?? "Native Unity client for the existing game.";
            UiKit.Artwork(detailsBody, selectedSlug, 230);
            UiKit.Text(detailsBody, name, 30, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(detailsBody, description, 15, GameTheme.Muted);
            UiKit.Card(detailsBody, game?.Value<string>("category") ?? "Game", (game?.Value<int?>("minPlayers") ?? 1) + " to " + (game?.Value<int?>("maxPlayers") ?? 1) + " players");
            UiKit.Card(detailsBody, "How to play", GameInfo.Instructions(selectedSlug));
            UiKit.Button(detailsBody, "Play now", () => Show("play"), GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 54;
            UiKit.Button(detailsBody, "Match history", () => Show("history"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
        }

        static void FieldHeight(UiKit.Field field)
        {
            var go = field.Tmp != null ? field.Tmp.gameObject : field.Legacy != null ? field.Legacy.gameObject : null;
            if (go != null) go.AddComponent<LayoutElement>().minHeight = 52;
        }

        static void Clear(Transform parent)
        {
            for (var i = parent.childCount - 1; i >= 0; i--) Destroy(parent.GetChild(i).gameObject);
        }
    }

    public static class GameInfo
    {
        static readonly Dictionary<string, string> copy = new Dictionary<string, string>
        {
            ["tic-tac-toe"] = "Get three in a row. Online, private room, or bot.",
            ["connect-four"] = "Drop a disc. Connect four. Gravity is decided by the server.",
            ["chess"] = "Ranked play is server-checked. Computer and local pass use the same piece rules.",
            ["snake-multiplayer"] = "Coil Rush. Steer your snake. Classic, Time Rush, or Battle. Up to 50 players.",
            ["ludo"] = "Roll, move a token, capture on the track, reach home.",
            ["quiz-battle"] = "Ten questions. Twenty seconds. Everyone answers in the same round.",
            ["block-master"] = "10×20 grid. Seven tetrominoes, hold, gravity, and line clears.",
            ["classic-fruit-slots"] = "5×3 reels and nine paylines. The server decides the spin and the balance.",
            ["poker"] = "Hold'em, Omaha, Omaha Hi-Lo, and 5 Card Draw. Cards and pots come from the server.",
            ["mindi"] = "Four players, partners, trump, and tens.",
            ["carrom"] = "Aim the striker. The server resolves pockets, the queen, and fouls.",
            ["rummy"] = "13-card Points, Pool, and Deals. Draw, discard, meld, and declare.",
            ["jigsaw-world"] = "Eight pictures at 12, 24, 40, and 60 pieces. Drag a piece onto its slot.",
            ["bottle-shooter-3d"] = "Eight ranges. Aim, shoot, and break moving or spinning bottles before ammo or time runs out.",
            ["puzzle-world"] = "Twelve rooms. Rotate tiles so the path joins the start, the gems, and the goal.",
            ["arrows-puzzle-escape"] = "Tap an arrow. It leaves only when the path ahead is clear. Three hearts.",
            ["block-exit"] = "Slide blocks on eighty levels. The red block must reach the right-hand exit."
        };

        public static string Instructions(string slug)
        {
            string value;
            return copy.TryGetValue(slug, out value) ? value : "Play with the same rules as the website.";
        }
    }
}
