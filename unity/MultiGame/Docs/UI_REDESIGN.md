# UI redesign

Date: 2026-12-02. The web app and the backend were not changed. Game rules, socket events, and API calls were left in place.

## Assessment

The previous shell was one runtime canvas of flat rectangles and default-sized text. There were no scenes, prefabs, fonts beyond the TMP fallback, materials, or 3D objects in the menu. Every screen was assembled by `UiKit`, so restyling that kit changes login, wallet, profile, leaderboards, chat, and the game lobbies together.

## What changed

- Palette set to the requested dark navy, purple, blue, cyan, and gold.
- Buttons and cards use a generated rounded sprite, a soft shadow, and a press scale.
- Each of the 17 games has its own primitive 3D diorama, rendered by a camera into a texture. The objects rotate. They are not flat stand-in pictures.
- Home shows the signed-in name, the real coin balance, alerts, settings, a featured catalog game, shelves, a card per matching game, and a daily-reward entry that opens the existing wallet.
- Catalog cards show that diorama, the API title, category, player counts, Details, and Play.
- Game details show the diorama, the API description, player range, instructions, Play, and history.
- Bottom navigation reads Home, Games, Ranks, Friends, Profile. Friends opens the existing social page.

## Not claimed

- No screenshots. The Unity editor still had the project open, so play mode was not captured.
- No Android or iOS layout pass on a device. Safe area is still applied to the shell.
- No downloaded or Blender models. The dioramas are built from Unity primitives with unlit colors. A licensed model pack is still missing for characters, a real chess set, bottles, cards, and a slot cabinet.
- Addressables groups were not created for these small runtime meshes.
- URP is still not assigned, so the dioramas use Unlit/Color instead of a lit PBR shader.
