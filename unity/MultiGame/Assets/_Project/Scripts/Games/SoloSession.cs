using System;
using MultiGame.App;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace MultiGame.Games
{
    public class SoloSession
    {
        public string MatchId;
        public float Started;

        public void Begin(string slug, JObject settings, Action ready)
        {
            Started = Time.time;
            var body = new JObject { ["gameType"] = slug, ["gameId"] = slug };
            if (settings != null) body["settings"] = settings;
            AppShell.Instance.Api.Request("POST", "/matches/session", body, json =>
            {
                MatchId = json["data"]?["matchId"]?.ToString() ?? json["data"]?["sessionId"]?.ToString();
                ready?.Invoke();
            }, (message, _) => App.AppShell.Instance.Toast(message));
        }

        public void Complete(JObject payload)
        {
            if (string.IsNullOrEmpty(MatchId)) return;
            var id = MatchId;
            MatchId = null;
            if (payload["durationMs"] == null) payload["durationMs"] = Mathf.RoundToInt((Time.time - Started) * 1000f);
            App.AppShell.Instance.Api.Request("POST", "/matches/" + id + "/complete", payload, _ =>
            {
            AppShell.Instance.Audio.Play("win");
            AppShell.Instance.Toast("Result saved");
            }, (message, _) => App.AppShell.Instance.Toast(message));
        }
    }
}
