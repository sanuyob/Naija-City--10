# Weather, quality profiles, save game and traffic behaviour

New modules: `weather-model.js` (pure simulation), `weather-system.js` (rain sleeves, road wetness, wind, thunder, lighting hooks), `quality-profiles.js` (Low/Medium/High profiles for render distance, pixel ratio, shadows, shadow resolution, rain layers and wet-road rendering; `?quality=`), `save-system.js` (versioned save, migration), `traffic-behaviour.js` (spacing, pedestrian/red/emergency yield), `vehicle-lights.js` (head, brake, reverse, indicator lenses, near the player only).

URL switches: `?weather=clear|cloudy|lightRain|heavyRain|thunderstorm|harmattan` (locks weather), `?quality=low|medium|high`, `?fresh=1` (ignore save). Debug: `window.__NAIJA_WEATHER__`, `__NAIJA_QUALITY__`, `__NAIJA_SAVE__`.

Not done yet: emergency vehicles and sirens, NPC rain shelter, shops and missions, vehicle door entry, new gadgets.
