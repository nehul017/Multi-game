using System.IO;
using UnityEngine;

namespace MultiGame.Core
{
    public static class AppLogger
    {
        public static void Info(string message) => Write("INFO", message);
        public static void Warn(string message) => Write("WARN", message);
        public static void Error(string message) => Write("ERROR", message);

        static void Write(string level, string message)
        {
            Debug.Log("[MultiGame] " + level + " " + message);
            try
            {
                var path = Path.Combine(Application.persistentDataPath, "multigame.log");
                File.AppendAllText(path, System.DateTime.UtcNow.ToString("o") + " " + level + " " + message + "\n");
            }
            catch
            {
                /* logging must not break gameplay */
            }
        }
    }
}
