using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace MultiGame.Core
{
    public static class TokenStore
    {
#if UNITY_IOS && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void MG_KeychainSet(string key, string value);
        [DllImport("__Internal")] static extern IntPtr MG_KeychainGet(string key);
        [DllImport("__Internal")] static extern void MG_KeychainFree(IntPtr value);
        [DllImport("__Internal")] static extern void MG_KeychainRemove(string key);
#endif

        public static void Set(string key, string value)
        {
#if UNITY_IOS && !UNITY_EDITOR
            MG_KeychainSet(key, value ?? "");
#elif UNITY_ANDROID && !UNITY_EDITOR
            Android("set", key, value ?? "");
#else
            PlayerPrefs.SetString("mg_" + key, value ?? "");
            PlayerPrefs.Save();
#endif
        }

        public static string Get(string key)
        {
#if UNITY_IOS && !UNITY_EDITOR
            IntPtr ptr = MG_KeychainGet(key);
            if (ptr == IntPtr.Zero) return "";
            string value = Marshal.PtrToStringAnsi(ptr) ?? "";
            MG_KeychainFree(ptr);
            return value;
#elif UNITY_ANDROID && !UNITY_EDITOR
            return Android("get", key, null);
#else
            return PlayerPrefs.GetString("mg_" + key, "");
#endif
        }

        public static void Remove(string key)
        {
#if UNITY_IOS && !UNITY_EDITOR
            MG_KeychainRemove(key);
#elif UNITY_ANDROID && !UNITY_EDITOR
            Android("remove", key, null);
#else
            PlayerPrefs.DeleteKey("mg_" + key);
            PlayerPrefs.Save();
#endif
        }

#if UNITY_ANDROID && !UNITY_EDITOR
        static string Android(string method, string key, string value)
        {
            try
            {
                using (var vault = new AndroidJavaClass("com.multigame.tokens.TokenVault"))
                {
                    if (method == "set") vault.CallStatic("set", key, value);
                    else if (method == "remove") vault.CallStatic("remove", key);
                    else return vault.CallStatic<string>("get", key) ?? "";
                }
            }
            catch (Exception ex)
            {
                AppLogger.Warn("Token store: " + ex.Message);
            }
            return "";
        }
#endif
    }
}
