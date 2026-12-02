using MultiGame.App;
using MultiGame.Design;
using MultiGame.Games;
using MultiGame.UI;
using UnityEngine;

namespace MultiGame.App
{
    public partial class AppShell
    {
        GameHost playHost;

        void BuildPlay(Transform parent)
        {
            var top = UiKit.Node("Top", parent);
            var topRect = UiKit.Rect(top);
            topRect.anchorMin = new Vector2(0, 1);
            topRect.anchorMax = new Vector2(1, 1);
            topRect.pivot = new Vector2(0.5f, 1);
            topRect.sizeDelta = new Vector2(0, 56);
            UiKit.Button(top.transform, "Back", () => Show("details"), GameTheme.BackgroundRaised);
            var hostGo = UiKit.Node("Host", parent);
            var hostRect = UiKit.Rect(hostGo);
            hostRect.anchorMin = Vector2.zero;
            hostRect.anchorMax = Vector2.one;
            hostRect.offsetMin = Vector2.zero;
            hostRect.offsetMax = new Vector2(0, -56);
            playHost = hostGo.AddComponent<GameHost>();
            parent.gameObject.AddComponent<PageRefresh>().Run = () => playHost.Open(selectedSlug);
        }
    }
}
