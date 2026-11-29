# Naija City NPC voice acting pipeline

The live PlayCanvas app registers its `SoundManager`, `SoundComponentSystem`, `AudioListenerComponentSystem` and `AudioHandler`. Recorded MP3s are played as 3D positional sources at the speaking NPC's position, so the camera listener hears distance-based falloff and panning.

The current `manifest.json` includes two generated Nigerian-English starter greetings, spoken by the public stock voice **Makun** (no voice cloning): a market-vendor greeting and a smallholder-farmer greeting. The manifest maps each file to a stable `<job>.<line>` key. The current farmer greeting is wired into the Ekiti farmer conversation; the vendor greeting is mapped to NPCs with the `vendor` job. These are generated voice clips, not human studio recordings. Both assets were checked through the PlayCanvas positional-audio browser smoke test.

All other conversation lines, greetings and player-action reactions are routed through the same voice system. When no matching recorded MP3 exists, the game uses browser speech synthesis as a temporary fallback and prefers an `en-NG` system voice when available, then other English voices. This fallback is spoken text, not a prerecorded performance.

To add further recorded acting, add MP3 clips to this directory and register entries under keys such as `farmer.area`, `farmer.work`, `farmer.directions`, `farmer.goodbye`, `vendor.area`, and `vendor.work` in `manifest.json`. Each clip object uses `{ "file": "assets/npc-voices/<clip>.mp3", "volume": 0.95, "transcript": "..." }`. Voice-provider terms apply to the generated recordings.
