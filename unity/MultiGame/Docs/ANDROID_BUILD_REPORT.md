# Android build report

Date: 2026-12-02.

No APK was produced. No AAB was produced. No device was installed or launched.

## Why the build did not run

The installed Unity 6000.6.11f1 playback engines are only:

- `MacStandaloneSupport`
- `WebGLSupport`

`AndroidPlayer` is not installed under `/Applications/Unity/Hub/Editor/6000.6.11f1/PlaybackEngines`. An Android SDK directory exists at `~/Library/Android/sdk`, and it cannot be used until the Unity Android module is installed.

The editor also has `unity/MultiGame` open, so a batch build could not start even for a standalone target.

## Settings that are in the project

| Item | Value | Status |
| --- | --- | --- |
| Application id | `com.multigame.mobile` | Set in `ProjectSettings` |
| Scripting backend | IL2CPP | Set |
| CPU | ARM64 | Set |
| Minimum SDK | 26 | Set |
| Internet permission | Present | `Assets/Plugins/Android/AndroidManifest.xml` |
| Cleartext HTTP | Allowed | Development only. Production must use HTTPS. `ProjectSetup` sets insecure HTTP to Development Only and has not been executed. |
| Token storage | `SharedPreferences` named `multigame_tokens`, `MODE_PRIVATE` | Implemented in `TokenVault.java`. Not encrypted with the Android keystore. Not tested on a device. |
| Orientation | Auto-rotation | Set |
| Safe area | Applied to the shell root | Not checked on a device |
| Icons and splash | Default Unity | Not replaced |
| Screen sizes | Canvas scaler 390x844, match 0.5 | Not checked on a phone or tablet |

Release configuration, signing, and a real-device install remain blocked on the Android module and a signing key.
