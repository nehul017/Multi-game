using System.Text;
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
        string walletTab = "balance";

        void BuildProfile(Transform parent)
        {
            PageScroll(parent, out profileBody);
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshProfile;
        }

        void RefreshProfile()
        {
            Clear(profileBody);
            UiKit.Text(profileBody, Session.Username, 30, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(profileBody, Session.User?["email"]?.ToString() ?? "", 14, GameTheme.Muted);
            UiKit.Card(profileBody, Session.RankName(Session.Elo), Session.Elo + " ELO  ·  Level " + Session.Level + "  ·  " + Session.Xp + " XP");
            UiKit.Card(profileBody, "Record", (Session.User?["wins"]?.ToString() ?? "0") + " wins  ·  " + (Session.User?["losses"]?.ToString() ?? "0") + " losses  ·  " + (Session.User?["draws"]?.ToString() ?? "0") + " draws");
            UiKit.Button(profileBody, "Edit profile", () => Show("edit-profile"), GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Button(profileBody, "Match history", () => Show("history"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Button(profileBody, "Settings", () => Show("settings"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            Api.Request("GET", "/achievements/mine", null, json =>
            {
                var data = json["data"];
                UiKit.Card(profileBody, "Achievements", data == null ? "None yet" : Summarize(data));
            }, (_, __) => { });
            Api.Request("GET", "/users/stats", null, json =>
            {
                UiKit.Card(profileBody, "Statistics", Summarize(json["data"]));
            }, (_, __) => { });
        }

        void BuildEditProfile(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Edit profile", "profile");
            editName = UiKit.FieldBox(content, "Username");
            FieldHeight(editName);
            editName.Text = Session.Username;
            editBio = UiKit.FieldBox(content, "Bio");
            FieldHeight(editBio);
            editBio.Text = Session.User?["bio"]?.ToString() ?? "";
            UiKit.Button(content, "Save", () =>
            {
                var body = new JObject { ["username"] = editName.Text.Trim(), ["bio"] = editBio.Text };
                Api.Request("PUT", "/users/update", body, json =>
                {
                    Session.ApplyUser(json["data"] as JObject ?? Session.User);
                    Toast("Profile saved.");
                    Show("profile");
                }, (message, _) => Toast(message));
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 48;
            avatarPath = UiKit.FieldBox(content, "PNG or JPEG path");
            FieldHeight(avatarPath);
            UiKit.Button(content, "Upload avatar", UploadAvatar, GameTheme.Blue).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Text(content, "Sends the file to POST /users/avatar. A gallery picker is not included in this build.", 13, GameTheme.Muted);
        }

        void BuildWallet(Transform parent)
        {
            PageScroll(parent, out walletBody);
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshWallet;
        }

        void RefreshWallet()
        {
            Clear(walletBody);
            Header(walletBody, "Wallet", "home");
            var tabs = UiKit.Node("Tabs", walletBody);
            tabs.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            tabs.AddComponent<LayoutElement>().minHeight = 40;
            foreach (var tab in new[] { "balance", "daily", "missions", "store", "inventory" })
            {
                var captured = tab;
                UiKit.Button(tabs.transform, captured, () =>
                {
                    walletTab = captured;
                    RefreshWallet();
                }, walletTab == captured ? GameTheme.Purple : GameTheme.BackgroundRaised);
            }
            UiKit.Text(walletBody, "Virtual coins only. App Store and Play billing are not connected.", 13, GameTheme.Gold);
            if (walletTab == "balance")
            {
                Api.Request("GET", "/economy/wallet", null, json => UiKit.Card(walletBody, "Balance", Summarize(json["data"])), (message, _) => Toast(message));
                Api.Request("GET", "/economy/transactions", null, json => UiKit.Card(walletBody, "Transactions", Summarize(json["data"])), (_, __) => { });
            }
            else if (walletTab == "daily")
            {
                Api.Request("GET", "/economy/daily-login", null, json =>
                {
                    UiKit.Card(walletBody, "Daily reward", Summarize(json["data"]));
                    UiKit.Button(walletBody, "Claim", () =>
                    {
                        Api.Request("POST", "/economy/daily-login/claim", new JObject(), claim =>
                        {
                            Toast(claim.Value<string>("message") ?? "Claimed");
                            RefreshWallet();
                        }, (message, _) => Toast(message));
                    }, GameTheme.Gold);
                }, (message, _) => Toast(message));
            }
            else if (walletTab == "missions")
            {
                Api.Request("GET", "/economy/missions", null, json => RenderActions(walletBody, json["data"], "/economy/missions/", "/claim"), (message, _) => Toast(message));
            }
            else if (walletTab == "store")
            {
                Api.Request("GET", "/economy/packs", null, json => RenderActions(walletBody, json["data"], "/economy/packs/", "/purchase"), (message, _) => Toast(message));
                Api.Request("GET", "/economy/store", null, json => RenderActions(walletBody, json["data"], "/economy/store/", "/purchase"), (_, __) => { });
            }
            else
            {
                Api.Request("GET", "/economy/inventory", null, json => UiKit.Card(walletBody, "Inventory", Summarize(json["data"])), (message, _) => Toast(message));
            }
        }

        void RenderActions(Transform parent, JToken data, string prefix, string suffix)
        {
            var items = data as JArray ?? data?["items"] as JArray ?? data?["packs"] as JArray ?? data?["missions"] as JArray;
            if (items == null)
            {
                UiKit.Card(parent, "List", Summarize(data));
                return;
            }
            foreach (var token in items)
            {
                var item = token as JObject;
                if (item == null) continue;
                var id = item.Value<string>("id") ?? item.Value<string>("_id") ?? item["mission"]?["id"]?.ToString();
                var title = item.Value<string>("name") ?? item.Value<string>("title") ?? item["mission"]?["title"]?.ToString() ?? "Item";
                UiKit.Button(parent, title, () =>
                {
                    if (string.IsNullOrEmpty(id)) return;
                    Api.Request("POST", prefix + id + suffix, new JObject(), response =>
                    {
                        Toast(response.Value<string>("message") ?? "Done");
                        RefreshWallet();
                    }, (message, _) => Toast(message));
                }, GameTheme.Card).gameObject.AddComponent<LayoutElement>().minHeight = 56;
            }
        }

        void BuildLeaderboard(Transform parent)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, "Leaderboard", 28, GameTheme.Text, FontStyles.Bold);
            var gamesRow = UiKit.Node("G", content);
            gamesRow.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            gamesRow.AddComponent<LayoutElement>().minHeight = 40;
            foreach (var slug in new[] { "tic-tac-toe", "chess", "block-master", "poker" })
            {
                var captured = slug;
                UiKit.Button(gamesRow.transform, captured, () =>
                {
                    leaderboardGame = captured;
                    RefreshBoard();
                }, GameTheme.BackgroundRaised);
            }
            var periods = UiKit.Node("P", content);
            periods.AddComponent<HorizontalLayoutGroup>().spacing = 6;
            periods.AddComponent<LayoutElement>().minHeight = 40;
            foreach (var period in new[] { "daily", "weekly", "monthly", "all_time" })
            {
                var captured = period;
                UiKit.Button(periods.transform, captured, () =>
                {
                    leaderboardPeriod = captured;
                    RefreshBoard();
                }, GameTheme.Blue);
            }
            var list = UiKit.Node("Rows", content);
            boardList = UiKit.Rect(list);
            var layout = list.AddComponent<VerticalLayoutGroup>();
            layout.spacing = 8;
            layout.childControlHeight = true;
            layout.childControlWidth = true;
            layout.childForceExpandHeight = false;
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshBoard;
        }

        void RefreshBoard()
        {
            if (boardList == null) return;
            Clear(boardList);
            Api.Request("GET", "/leaderboard/" + leaderboardGame + "?period=" + leaderboardPeriod + "&limit=20", null, json =>
            {
                Clear(boardList);
                var rows = Rows(json);
                if (rows == null || rows.Count == 0)
                {
                    UiKit.Card(boardList, "No rankings yet", leaderboardGame + " · " + leaderboardPeriod);
                    return;
                }
                var rank = 1;
                foreach (var token in rows)
                {
                    UiKit.Card(boardList, "#" + rank + "  " + (token["username"] ?? token["user"]?["username"] ?? "Player"), Summarize(token));
                    rank++;
                }
            }, (message, _) => UiKit.Card(boardList, "Could not load ranks", message), false);
        }

        void BuildHistory(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Match history", "profile");
            var list = UiKit.Node("Rows", content);
            historyList = UiKit.Rect(list);
            var layout = list.AddComponent<VerticalLayoutGroup>();
            layout.spacing = 8;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = true;
            layout.childForceExpandHeight = false;
            layout.childControlWidth = true;
            parent.gameObject.AddComponent<PageRefresh>().Run = () =>
            {
                Clear(historyList);
                Api.Request("GET", "/users/match-history", null, json =>
                {
                    var rows = Rows(json);
                    if (rows == null || rows.Count == 0) UiKit.Card(historyList, "No matches yet", "Finished games appear here.");
                    else foreach (var row in rows) UiKit.Card(historyList, row["gameType"]?.ToString() ?? row["gameSlug"]?.ToString() ?? "Match", Summarize(row));
                }, (message, _) => UiKit.Card(historyList, "History unavailable", message));
            };
        }

        void BuildSocial(Transform parent)
        {
            PageScroll(parent, out socialFeed);
            parent.gameObject.AddComponent<PageRefresh>().Run = RefreshSocial;
        }

        void RefreshSocial()
        {
            Clear(socialFeed);
            UiKit.Text(socialFeed, "Friends", 28, GameTheme.Text, FontStyles.Bold);
            var searchBox = UiKit.FieldBox(socialFeed, "Search username");
            FieldHeight(searchBox);
            UiKit.Button(socialFeed, "Search", () =>
            {
                Api.Request("GET", "/users/search?q=" + UnityEngine.Networking.UnityWebRequest.EscapeURL(searchBox.Text.Trim()), null, json =>
                {
                    var rows = Rows(json);
                    foreach (var row in rows)
                    {
                        var id = row["id"]?.ToString() ?? row["_id"]?.ToString();
                        UiKit.Button(socialFeed, "Add " + row["username"], () =>
                        {
                            Api.Request("POST", "/users/friend-request/" + id, new JObject(), _ => Toast("Request sent"), (message, _) => Toast(message));
                        }, GameTheme.Card);
                    }
                }, (message, _) => Toast(message));
            }, GameTheme.Cyan).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            Api.Request("GET", "/users/friends", null, json => UiKit.Card(socialFeed, "Friends", Summarize(json["data"])), (_, __) => { });
            Api.Request("GET", "/users/friend-requests/pending", null, json =>
            {
                var rows = Rows(json);
                if (rows == null) return;
                foreach (var row in rows)
                {
                    var id = row["id"]?.ToString() ?? row["_id"]?.ToString();
                    UiKit.Button(socialFeed, "Accept " + (row["from"]?["username"] ?? row["username"] ?? "request"), () =>
                    {
                        Api.Request("PUT", "/users/friend-request/" + id + "/accept", new JObject(), _ => RefreshSocial(), (message, _) => Toast(message));
                    }, GameTheme.Success);
                }
            }, (_, __) => { });
            UiKit.Button(socialFeed, "Chat", () => Show("chat"), GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Button(socialFeed, "Notifications", () => Show("notifications"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 46;
        }

        void BuildNotifications(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Notifications", "social");
            var list = UiKit.Node("Notes", content);
            noteList = UiKit.Rect(list);
            list.AddComponent<VerticalLayoutGroup>().childControlHeight = true;
            list.GetComponent<VerticalLayoutGroup>().childForceExpandHeight = false;
            list.GetComponent<VerticalLayoutGroup>().childControlWidth = true;
            parent.gameObject.AddComponent<PageRefresh>().Run = () =>
            {
                Clear(noteList);
                Api.Request("GET", "/notifications", null, json =>
                {
                    var rows = Rows(json);
                    if (rows == null || rows.Count == 0) UiKit.Card(noteList, "All caught up", "Invites and rewards show up here.");
                    else
                    {
                        foreach (var row in rows)
                        {
                            var id = row["id"]?.ToString() ?? row["_id"]?.ToString();
                            UiKit.Button(noteList, (row["title"]?.ToString() ?? "Notice") + "\n" + row["message"], () =>
                            {
                                if (!string.IsNullOrEmpty(id)) Api.Request("PUT", "/notifications/" + id + "/read", new JObject(), _ => { }, (_, __) => { });
                            }, GameTheme.Card);
                        }
                    }
                }, (message, _) => UiKit.Card(noteList, "Notifications unavailable", message));
                UiKit.Button(noteList, "Mark all read", () => Api.Request("PUT", "/notifications/read-all", new JObject(), _ => Toast("Marked read"), (message, _) => Toast(message)), GameTheme.Blue);
            };
        }

        void BuildChat(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Chat", "social");
            chatPeer = UiKit.FieldBox(content, "Friend user id");
            FieldHeight(chatPeer);
            chatText = UiKit.FieldBox(content, "Message");
            FieldHeight(chatText);
            var log = UiKit.Node("Log", content);
            chatLog = UiKit.Rect(log);
            var layout = log.AddComponent<VerticalLayoutGroup>();
            layout.childControlHeight = true;
            layout.childForceExpandHeight = false;
            layout.childControlWidth = true;
            UiKit.Button(content, "Send", () =>
            {
                var body = new JObject { ["content"] = chatText.Text, ["receiver"] = chatPeer.Text.Trim(), ["type"] = "text" };
                Api.Request("POST", "/chat/messages", body, _ =>
                {
                    Toast("Sent");
                    LoadChat();
                }, (message, _) => Toast(message));
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            parent.gameObject.AddComponent<PageRefresh>().Run = LoadChat;
        }

        void LoadChat()
        {
            if (chatLog == null || chatPeer == null || string.IsNullOrEmpty(chatPeer.Text)) return;
            Clear(chatLog);
            Api.Request("GET", "/chat/messages/" + chatPeer.Text.Trim(), null, json =>
            {
                var rows = Rows(json);
                if (rows.Count == 0) UiKit.Card(chatLog, "No messages", "Start the conversation.");
                foreach (var row in rows) UiKit.Card(chatLog, row["sender"]?["username"]?.ToString() ?? "Message", row["content"]?.ToString() ?? "");
            }, (_, __) => { });
        }

        void BuildSettings(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Settings", "profile");
            UiKit.Button(content, Audio.SoundOn ? "Sound on" : "Sound off", () =>
            {
                Audio.SetEnabled(!Audio.SoundOn);
                Show("settings");
            }, GameTheme.Card).gameObject.AddComponent<LayoutElement>().minHeight = 48;
            serverField = UiKit.FieldBox(content, "API base URL");
            FieldHeight(serverField);
            serverField.Text = AppConfig.Active.ApiBaseUrl;
            UiKit.Button(content, "Save server URL", () =>
            {
                PlayerPrefs.SetString("mg_api_override", serverField.Text.Trim());
                var socket = serverField.Text.Trim();
                if (socket.EndsWith("/api")) socket = socket.Substring(0, socket.Length - 4);
                PlayerPrefs.SetString("mg_socket_override", socket);
                PlayerPrefs.Save();
                Toast("Restart the app to use the new server.");
            }, GameTheme.Blue).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Button(content, "Language", () => Show("language"), GameTheme.Card).gameObject.AddComponent<LayoutElement>().minHeight = 46;
            UiKit.Button(content, "Connection status", () => Show(Application.internetReachability == NetworkReachability.NotReachable ? "offline" : "help"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(content, "Help and support", () => Show("help"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(content, "Privacy", () =>
            {
                legalKind = "privacy";
                Show("legal");
            }, GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(content, "Terms", () =>
            {
                legalKind = "terms";
                Show("legal");
            }, GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 44;
            UiKit.Button(content, "Log out", () =>
            {
                Confirm("Log out", "This device will forget the saved session.", () =>
                {
                    Api.Request("POST", "/auth/logout", new JObject(), _ => { }, (_, __) => { });
                    Socket.DisconnectSocket();
                    Session.Clear();
                    Show("login");
                });
            }, GameTheme.Danger).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        void BuildHelp(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Help", "settings");
            UiKit.Card(content, "Account", "Sign in with the same email as the website. Password reset uses the emailed token.");
            UiKit.Card(content, "Connection", "If a match drops, reopen the game within 30 seconds. The client rejoins the existing room.");
            UiKit.Card(content, "Coins", "Slots and poker change your balance only when the server says so.");
            UiKit.Card(content, "Support", "Write to the address shown in the website footer. This build stores a local log in the app data folder.");
        }

        void BuildLegal(Transform parent)
        {
            PageScroll(parent, out var content);
            parent.gameObject.AddComponent<PageRefresh>().Run = () =>
            {
                Clear(content);
                Header(content, legalKind == "privacy" ? "Privacy" : "Terms", "settings");
                var text = legalKind == "privacy"
                    ? "MultiGame stores your account on the existing server: email, username, password hash, game history, wallet ledger, and device session tokens. The mobile app keeps the access token in the iOS Keychain or Android private storage. It does not sell personal data. Gameplay events are sent to the same API the website uses."
                    : "MultiGame is a skill and entertainment client for the existing platform. Coins are virtual. This build does not sell real-money stakes through Apple or Google. Poker and slots use server results. You must follow the website rules, and you must not abuse matchmaking, bots, or the wallet.";
                UiKit.Text(content, text, 15, GameTheme.Text);
            };
        }

        void UploadAvatar()
        {
            var path = avatarPath != null ? avatarPath.Text.Trim() : "";
            if (string.IsNullOrEmpty(path) || !System.IO.File.Exists(path))
            {
                Toast("Choose a PNG or JPEG file path.");
                return;
            }
            var bytes = System.IO.File.ReadAllBytes(path);
            var name = System.IO.Path.GetFileName(path);
            var mime = name.EndsWith(".png") ? "image/png" : "image/jpeg";
            SetLoading(true);
            Api.Upload("/users/avatar", bytes, name, mime, json =>
            {
                SetLoading(false);
                var user = json["data"]?["user"] as JObject;
                if (user != null) Session.ApplyUser(user);
                Toast("Avatar uploaded.");
            }, (message, _) =>
            {
                SetLoading(false);
                Toast(message);
            });
        }

        void BuildNotice(Transform parent, string title, string body, string next)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, title, 32, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(content, body, 16, GameTheme.Muted);
            UiKit.Button(content, "Continue", () => Show(next), GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
        }

        void BuildLanguage(Transform parent)
        {
            PageScroll(parent, out var content);
            Header(content, "Language", "settings");
            var current = PlayerPrefs.GetString("mg_language", "en");
            UiKit.Text(content, "The platform sends English game text. This choice is stored on the device.", 14, GameTheme.Muted);
            UiKit.Button(content, current == "en" ? "English  ·  selected" : "English", () =>
            {
                PlayerPrefs.SetString("mg_language", "en");
                PlayerPrefs.Save();
                Show("language");
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 48;
        }

        void BuildConfirm(Transform parent)
        {
            PageScroll(parent, out var content);
            UiKit.Text(content, confirmTitle, 28, GameTheme.Text, FontStyles.Bold);
            UiKit.Text(content, confirmBody, 16, GameTheme.Muted);
            UiKit.Button(content, "Confirm", () =>
            {
                var action = confirmAction;
                confirmAction = null;
                action?.Invoke();
            }, GameTheme.Purple).gameObject.AddComponent<LayoutElement>().minHeight = 52;
            UiKit.Button(content, "Cancel", () => Show("settings"), GameTheme.BackgroundRaised).gameObject.AddComponent<LayoutElement>().minHeight = 46;
        }

        static JArray Rows(JObject json)
        {
            if (json?["data"] is JArray list) return list;
            if (json?["data"]?["data"] is JArray nested) return nested;
            return new JArray();
        }

        static string Summarize(JToken token)
        {
            if (token == null) return "—";
            if (token is JArray array)
            {
                var builder = new StringBuilder();
                var count = 0;
                foreach (var item in array)
                {
                    if (count++ >= 6) break;
                    builder.Append(item["username"] ?? item["name"] ?? item["title"] ?? item["type"] ?? item.ToString());
                    builder.Append('\n');
                }
                return builder.Length == 0 ? "Empty" : builder.ToString().Trim();
            }
            if (token is JObject obj)
            {
                var builder = new StringBuilder();
                foreach (var property in obj.Properties())
                {
                    if (property.Value is JArray || property.Value is JObject) continue;
                    builder.Append(property.Name).Append(": ").Append(property.Value).Append('\n');
                    if (builder.Length > 280) break;
                }
                return builder.Length == 0 ? obj.ToString() : builder.ToString().Trim();
            }
            return token.ToString();
        }
    }
}
