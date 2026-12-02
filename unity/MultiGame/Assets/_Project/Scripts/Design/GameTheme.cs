using UnityEngine;

namespace MultiGame.Design
{
    public static class GameTheme
    {
        public static readonly Color Background = Hex("#080B16");
        public static readonly Color BackgroundRaised = Hex("#10172A");
        public static readonly Color Card = new Color(0.08f, 0.11f, 0.2f, 0.92f);
        public static readonly Color CardStroke = new Color(1f, 1f, 1f, 0.08f);
        public static readonly Color Purple = Hex("#8B5CF6");
        public static readonly Color Blue = Hex("#3B82F6");
        public static readonly Color Cyan = Hex("#22D3EE");
        public static readonly Color Gold = Hex("#F5C451");
        public static readonly Color Text = Hex("#FFFFFF");
        public static readonly Color Muted = Hex("#9CA3AF");
        public static readonly Color Danger = Hex("#F43F5E");
        public static readonly Color Success = Hex("#34D399");
        public static readonly Color Input = Hex("#0C1222");

        public static Color Hex(string value)
        {
            Color color;
            if (ColorUtility.TryParseHtmlString(value, out color)) return color;
            return Color.white;
        }
    }
}
