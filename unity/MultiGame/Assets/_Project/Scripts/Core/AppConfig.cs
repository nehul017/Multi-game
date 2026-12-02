using System.Collections;
using System.IO;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace MultiGame.Core
{
    public class AppConfig
    {
        public string ApiBaseUrl = "http://localhost:5000/api";
        public string SocketUrl = "http://localhost:5000";
        public string Environment = "development";

        public static AppConfig Active { get; private set; }

        public static IEnumerator Load()
        {
            var config = new AppConfig();
            string body = null;
            string path = Path.Combine(Application.streamingAssetsPath, "config.json");
            if (path.Contains("://"))
            {
                using (var request = UnityWebRequest.Get(path))
                {
                    yield return request.SendWebRequest();
                    if (request.result == UnityWebRequest.Result.Success) body = request.downloadHandler.text;
                }
            }
            else if (File.Exists(path))
            {
                body = File.ReadAllText(path);
            }

            if (!string.IsNullOrEmpty(body))
            {
                var json = JObject.Parse(body);
                config.ApiBaseUrl = json.Value<string>("apiBaseUrl") ?? config.ApiBaseUrl;
                config.SocketUrl = json.Value<string>("socketUrl") ?? config.SocketUrl;
                config.Environment = json.Value<string>("environment") ?? config.Environment;
            }

            var apiOverride = PlayerPrefs.GetString("mg_api_override", "");
            var socketOverride = PlayerPrefs.GetString("mg_socket_override", "");
            if (!string.IsNullOrEmpty(apiOverride)) config.ApiBaseUrl = apiOverride;
            if (!string.IsNullOrEmpty(socketOverride)) config.SocketUrl = socketOverride;
            Active = config;
        }
    }
}
