using Newtonsoft.Json.Linq;
using UnityEngine;

namespace MultiGame.Core
{
    public static class Session
    {
        public static JObject User;
        public static string UserId => User?["id"]?.ToString() ?? User?["_id"]?.ToString() ?? "";
        public static string Username => User?["username"]?.ToString() ?? "Player";
        public static int Coins => User?["coins"]?.Value<int>() ?? 0;
        public static int Elo => User?["elo"]?.Value<int>() ?? 1000;
        public static int Level => User?["level"]?.Value<int>() ?? 1;
        public static int Xp => User?["xp"]?.Value<int>() ?? 0;

        public static bool HasToken => !string.IsNullOrEmpty(TokenStore.Get("access"));

        public static void ApplyAuth(JObject data)
        {
            if (data == null) return;
            var tokens = data["tokens"] as JObject;
            if (tokens != null)
            {
                TokenStore.Set("access", tokens.Value<string>("accessToken") ?? "");
                TokenStore.Set("refresh", tokens.Value<string>("refreshToken") ?? "");
            }
            if (data["user"] is JObject user) User = user;
        }

        public static void ApplyUser(JObject user)
        {
            if (user != null) User = user;
        }

        public static void Clear()
        {
            User = null;
            TokenStore.Remove("access");
            TokenStore.Remove("refresh");
            PlayerPrefs.DeleteKey("mg_active_room");
            PlayerPrefs.DeleteKey("mg_active_game");
        }

        public static string RankName(int elo)
        {
            if (elo >= 2400) return "Grandmaster";
            if (elo >= 2200) return "Master";
            if (elo >= 2000) return "Diamond";
            if (elo >= 1800) return "Platinum";
            if (elo >= 1600) return "Gold";
            if (elo >= 1400) return "Silver";
            return "Bronze";
        }
    }
}
