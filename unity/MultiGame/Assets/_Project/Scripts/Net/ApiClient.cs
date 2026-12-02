using System;
using System.Collections;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace MultiGame.Net
{
    public class ApiClient : MonoBehaviour
    {
        public static event Action SessionExpired;

        public void Request(string method, string path, JObject body, Action<JObject> ok, Action<string, int> fail, bool auth = true)
        {
            StartCoroutine(Send(method, path, body, ok, fail, auth));
        }

        IEnumerator Send(string method, string path, JObject body, Action<JObject> ok, Action<string, int> fail, bool auth)
        {
            var url = Core.AppConfig.Active.ApiBaseUrl.TrimEnd('/') + path;
            UnityWebRequest request;
            if (method == "GET") request = UnityWebRequest.Get(url);
            else
            {
                var payload = body == null ? "{}" : body.ToString(Newtonsoft.Json.Formatting.None);
                request = new UnityWebRequest(url, method);
                request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(payload));
                request.downloadHandler = new DownloadHandlerBuffer();
            }

            request.timeout = 20;
            request.SetRequestHeader("Content-Type", "application/json");
            request.SetRequestHeader("Accept", "application/json");
            if (auth)
            {
                var token = Core.TokenStore.Get("access");
                if (!string.IsNullOrEmpty(token)) request.SetRequestHeader("Authorization", "Bearer " + token);
            }

            yield return request.SendWebRequest();
            var status = (int)request.responseCode;
            var text = request.downloadHandler != null ? request.downloadHandler.text : "";

            if (status == 401 && auth && path != "/auth/refresh")
            {
                var refreshed = false;
                yield return Refresh(value => refreshed = value);
                if (refreshed)
                {
                    request.Dispose();
                    yield return Send(method, path, body, ok, fail, true);
                    yield break;
                }
            }

            if (request.result != UnityWebRequest.Result.Success)
            {
                var message = ExtractMessage(text) ?? request.error ?? "Request failed";
                Core.AppLogger.Warn(method + " " + path + " " + status + " " + message);
                fail?.Invoke(message, status);
                request.Dispose();
                yield break;
            }

            JObject json;
            try { json = string.IsNullOrEmpty(text) ? new JObject() : JObject.Parse(text); }
            catch
            {
                fail?.Invoke("The server returned an unreadable response.", status);
                request.Dispose();
                yield break;
            }

            if (json.Value<bool?>("success") == false)
            {
                fail?.Invoke(json.Value<string>("message") ?? "Request failed", status);
                request.Dispose();
                yield break;
            }

            ok?.Invoke(json);
            request.Dispose();
        }

        public void Upload(string path, byte[] bytes, string fileName, string mime, Action<JObject> ok, Action<string, int> fail)
        {
            StartCoroutine(SendFile(path, bytes, fileName, mime, ok, fail));
        }

        IEnumerator SendFile(string path, byte[] bytes, string fileName, string mime, Action<JObject> ok, Action<string, int> fail)
        {
            var url = Core.AppConfig.Active.ApiBaseUrl.TrimEnd('/') + path;
            var form = new WWWForm();
            form.AddBinaryData("avatar", bytes, fileName, mime);
            var request = UnityWebRequest.Post(url, form);
            request.timeout = 20;
            var token = Core.TokenStore.Get("access");
            if (!string.IsNullOrEmpty(token)) request.SetRequestHeader("Authorization", "Bearer " + token);
            yield return request.SendWebRequest();
            var status = (int)request.responseCode;
            var text = request.downloadHandler != null ? request.downloadHandler.text : "";
            if (request.result != UnityWebRequest.Result.Success)
            {
                fail?.Invoke(ExtractMessage(text) ?? request.error ?? "Upload failed", status);
                request.Dispose();
                yield break;
            }
            JObject json;
            try { json = string.IsNullOrEmpty(text) ? new JObject() : JObject.Parse(text); }
            catch
            {
                fail?.Invoke("The server returned an unreadable response.", status);
                request.Dispose();
                yield break;
            }
            ok?.Invoke(json);
            request.Dispose();
        }

        IEnumerator Refresh(Action<bool> done)
        {
            var refresh = Core.TokenStore.Get("refresh");
            if (string.IsNullOrEmpty(refresh))
            {
                done(false);
                yield break;
            }

            var body = new JObject { ["refreshToken"] = refresh };
            var finished = false;
            var success = false;
            yield return Send("POST", "/auth/refresh", body, json =>
            {
                var access = json["data"]?["accessToken"]?.ToString();
                if (!string.IsNullOrEmpty(access))
                {
                    Core.TokenStore.Set("access", access);
                    var next = json["data"]?["refreshToken"]?.ToString();
                    if (!string.IsNullOrEmpty(next)) Core.TokenStore.Set("refresh", next);
                    success = true;
                }
                finished = true;
            }, (_, __) => finished = true, false);

            while (!finished) yield return null;
            if (!success)
            {
                Core.TokenStore.Remove("access");
                Core.TokenStore.Remove("refresh");
                SessionExpired?.Invoke();
            }
            done(success);
        }

        static string ExtractMessage(string text)
        {
            if (string.IsNullOrEmpty(text)) return null;
            try { return JObject.Parse(text).Value<string>("message"); }
            catch { return null; }
        }
    }
}
