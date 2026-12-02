package com.multigame.tokens;

import android.content.Context;
import android.content.SharedPreferences;
import com.unity3d.player.UnityPlayer;

/** App-private token storage. Sandboxed to this application. */
public class TokenVault {
    private static SharedPreferences prefs() {
        return UnityPlayer.currentActivity.getSharedPreferences("multigame_tokens", Context.MODE_PRIVATE);
    }

    public static void set(String key, String value) {
        prefs().edit().putString(key, value == null ? "" : value).apply();
    }

    public static String get(String key) {
        return prefs().getString(key, "");
    }

    public static void remove(String key) {
        prefs().edit().remove(key).apply();
    }
}
