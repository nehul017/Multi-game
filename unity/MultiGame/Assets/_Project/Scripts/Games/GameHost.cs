using MultiGame.App;
using MultiGame.Design;
using MultiGame.UI;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace MultiGame.Games
{
    public class GameHost : MonoBehaviour
    {
        string openSlug = "";

        public void Open(string slug)
        {
            if (openSlug == slug && transform.childCount > 0) return;
            openSlug = slug;
            for (var i = transform.childCount - 1; i >= 0; i--) Destroy(transform.GetChild(i).gameObject);
            var go = new GameObject(slug, typeof(RectTransform));
            go.transform.SetParent(transform, false);
            UiKit.Stretch(go);
            switch (slug)
            {
                case "tic-tac-toe": go.AddComponent<TicTacToeView>(); break;
                case "connect-four": go.AddComponent<ConnectFourView>(); break;
                case "chess": go.AddComponent<ChessView>(); break;
                case "ludo": go.AddComponent<LudoView>(); break;
                case "quiz-battle": go.AddComponent<QuizView>(); break;
                case "snake-multiplayer":
                case "coil-rush": go.AddComponent<CoilRushView>(); break;
                case "mindi": go.AddComponent<MindiView>(); break;
                case "rummy": go.AddComponent<RummyView>(); break;
                case "poker": go.AddComponent<PokerView>(); break;
                case "classic-fruit-slots": go.AddComponent<FruitSlotsView>(); break;
                case "carrom": go.AddComponent<CarromView>(); break;
                case "block-master": go.AddComponent<BlockMasterView>(); break;
                case "puzzle-world": go.AddComponent<PuzzleWorldView>(); break;
                case "jigsaw-world": go.AddComponent<JigsawView>(); break;
                case "arrows-puzzle-escape": go.AddComponent<ArrowsView>(); break;
                case "block-exit": go.AddComponent<BlockExitView>(); break;
                case "bottle-shooter-3d": go.AddComponent<BottleShooterView>(); break;
                default:
                    UiKit.Text(go.transform, "This catalog entry has no client.", 18, GameTheme.Text);
                    break;
            }
        }
    }
}
