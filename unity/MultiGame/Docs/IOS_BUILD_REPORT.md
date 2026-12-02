# iOS build report

Date: 2026-12-02.

No Xcode project was exported. No iPhone or iPad was used.

## Why the export did not run

Unity 6000.6.11f1 does not have `iOSSupport` installed in `PlaybackEngines`. Xcode 14.2 is installed (`Build version 14C18`). Xcode cannot receive a Unity iOS export until that module exists.

The Unity editor also has this project open, which blocks a batch export.

## Settings that are in the project

| Item | Value | Status |
| --- | --- | --- |
| Bundle id | `com.multigame.mobile` | Set in `ProjectSettings` |
| Scripting backend | IL2CPP | Set in `ProjectSetup`, not executed |
| Token storage | Keychain service `com.multigame.tokens`, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` | `TokenKeychain.mm` is present. Not run on a device. The editor uses PlayerPrefs. |
| HTTP | `InsecureHttpOption.DevelopmentOnly` in `ProjectSetup` | Not executed. Production HTTP is not enabled. |
| Safe area | `Screen.safeArea` applied on the shell | Not checked on a device |
| Orientation | Auto-rotation | Set |
| Icons and splash | Default Unity | Not replaced |
| Background and foreground | Socket poll loop continues only while the player is running | Not tested |

A device test is not claimed.
