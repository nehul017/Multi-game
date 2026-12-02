using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace MultiGame.Net
{
    /// <summary>
    /// Socket.IO v4 client over Engine.IO v4 HTTP long-polling.
    /// Matches the existing server (socket.io 4.7, EIO=4) without a second protocol.
    /// </summary>
    public class SocketIoClient : MonoBehaviour
    {
        public bool IsConnected { get; private set; }
        public event Action Connected;
        public event Action<string> Disconnected;

        readonly Dictionary<string, List<Action<JToken>>> handlers = new Dictionary<string, List<Action<JToken>>>();
        readonly Queue<string> outbound = new Queue<string>();
        string sid;
        string root;
        string token;
        bool running;
        int pollFailures;

        public void On(string eventName, Action<JToken> handler)
        {
            if (!handlers.TryGetValue(eventName, out var list))
            {
                list = new List<Action<JToken>>();
                handlers[eventName] = list;
            }
            list.Add(handler);
        }

        public void Off(string eventName) => handlers.Remove(eventName);

        public void Emit(string eventName, JToken payload)
        {
            EmitNamespace("/", eventName, payload);
        }

        public void EmitNamespace(string ns, string eventName, JToken payload)
        {
            var array = new JArray { eventName };
            if (payload != null) array.Add(payload);
            var prefix = ns == "/" || string.IsNullOrEmpty(ns) ? "42" : "42" + ns + ",";
            lock (outbound) outbound.Enqueue(prefix + array.ToString(Newtonsoft.Json.Formatting.None));
        }

        public void Connect(string socketUrl, string accessToken)
        {
            StopAllCoroutines();
            sid = null;
            IsConnected = false;
            token = accessToken;
            root = socketUrl.TrimEnd('/');
            running = true;
            StartCoroutine(Loop());
        }

        public void DisconnectSocket()
        {
            running = false;
            IsConnected = false;
            sid = null;
            StopAllCoroutines();
            Disconnected?.Invoke("closed");
        }

        IEnumerator Loop()
        {
            while (running)
            {
                string openBody = null;
                string openError = null;
                yield return Http("GET", PollUrl(false), null, body => openBody = body, error => openError = error);
                if (!running) yield break;
                if (!string.IsNullOrEmpty(openError) || string.IsNullOrEmpty(openBody) || openBody[0] != '0')
                {
                    Disconnected?.Invoke(openError ?? "Socket handshake failed");
                    yield return new WaitForSeconds(1.5f);
                    continue;
                }

                sid = JObject.Parse(openBody.Substring(1)).Value<string>("sid");
                var auth = new JObject { ["token"] = token }.ToString(Newtonsoft.Json.Formatting.None);
                var hello = "40" + auth
                    + "\u001e40/game," + auth
                    + "\u001e40/chat," + auth
                    + "\u001e40/notifications," + auth
                    + "\u001e40/presence," + auth;
                string helloError = null;
                yield return Http("POST", PollUrl(true), hello, _ => { }, error => helloError = error);
                if (!running) yield break;
                if (helloError != null)
                {
                    Disconnected?.Invoke(helloError);
                    sid = null;
                    yield return new WaitForSeconds(1.5f);
                    continue;
                }

                pollFailures = 0;
                while (running)
                {
                    FlushOutbound();
                    string payload = null;
                    string error = null;
                    yield return Http("GET", PollUrl(true), null, body => payload = body, err => error = err, 25);
                    if (!running) yield break;
                    if (error != null)
                    {
                        pollFailures++;
                        IsConnected = false;
                        Core.AppLogger.Warn("Socket poll: " + error);
                        Disconnected?.Invoke("poll");
                        if (pollFailures >= 3)
                        {
                            sid = null;
                            break;
                        }
                        yield return new WaitForSeconds(1.5f);
                        continue;
                    }
                    pollFailures = 0;
                    if (!string.IsNullOrEmpty(payload)) HandlePayload(payload);
                }
            }
        }

        void FlushOutbound()
        {
            if (string.IsNullOrEmpty(sid)) return;
            var batch = new StringBuilder();
            lock (outbound)
            {
                while (outbound.Count > 0)
                {
                    if (batch.Length > 0) batch.Append('\u001e');
                    batch.Append(outbound.Dequeue());
                }
            }
            if (batch.Length == 0) return;
            StartCoroutine(Http("POST", PollUrl(true), batch.ToString(), _ => { }, error => Core.AppLogger.Warn("Socket send: " + error)));
        }

        void HandlePayload(string payload)
        {
            var packets = payload.Split('\u001e');
            var pongs = false;
            foreach (var raw in packets)
            {
                if (string.IsNullOrEmpty(raw)) continue;
                if (raw == "2")
                {
                    lock (outbound) outbound.Enqueue("3");
                    pongs = true;
                    continue;
                }
                if (raw.StartsWith("40"))
                {
                    if (!IsConnected)
                    {
                        IsConnected = true;
                        Connected?.Invoke();
                    }
                    continue;
                }
                if (raw.StartsWith("44"))
                {
                    Disconnected?.Invoke(raw);
                    continue;
                }
                if (!raw.StartsWith("42")) continue;
                var rest = raw.Substring(2);
                var ns = "/";
                if (rest.StartsWith("/"))
                {
                    var comma = rest.IndexOf(',');
                    if (comma < 0) continue;
                    ns = rest.Substring(0, comma);
                    rest = rest.Substring(comma + 1);
                }
                JArray array;
                try { array = JArray.Parse(rest); }
                catch { continue; }
                var name = array[0]?.ToString();
                if (string.IsNullOrEmpty(name)) continue;
                var data = array.Count > 1 ? array[1] : new JObject();
                Dispatch(name, data);
                if (ns != "/") Dispatch(ns + ":" + name, data);
            }
            if (pongs) FlushOutbound();
        }

        void Dispatch(string name, JToken data)
        {
            if (!handlers.TryGetValue(name, out var list)) return;
            foreach (var handler in list.ToArray())
            {
                try { handler(data); }
                catch (Exception ex) { Core.AppLogger.Error(name + " handler: " + ex.Message); }
            }
        }

        string PollUrl(bool withSid)
        {
            var url = root + "/socket.io/?EIO=4&transport=polling";
            if (withSid && !string.IsNullOrEmpty(sid)) url += "&sid=" + UnityWebRequest.EscapeURL(sid);
            return url;
        }

        static IEnumerator Http(string method, string url, string body, Action<string> ok, Action<string> fail, int timeout = 20)
        {
            UnityWebRequest request;
            if (method == "GET") request = UnityWebRequest.Get(url);
            else
            {
                request = new UnityWebRequest(url, "POST");
                request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(body ?? ""));
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Content-Type", "text/plain;charset=UTF-8");
            }
            request.timeout = timeout;
            yield return request.SendWebRequest();
            if (request.result != UnityWebRequest.Result.Success)
            {
                fail?.Invoke(request.error ?? "socket http failed");
            }
            else ok?.Invoke(request.downloadHandler.text);
            request.Dispose();
        }
    }
}
