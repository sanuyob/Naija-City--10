# Weather, quality profiles, save game and traffic behaviour

New modules: `weather-model.js` (pure simulation), `weather-system.js` (rain sleeves, road wetness, wind, thunder, lighting hooks), `quality-profiles.js` (Low/Medium/High, `?quality=`), `save-system.js` (versioned save, migration), `traffic-behaviour.js` (spacing, pedestrian/red/emergency yield), `vehicle-lights.js` (head, brake, reverse, indicator lenses, near the player only).

URL switches: `?weather=clear|cloudy|lightRain|heavyRain|thunderstorm|harmattan` (locks weather), `?quality=low|medium|high`, `?fresh=1` (ignore save). Debug: `window.__NAIJA_WEATHER__`, `__NAIJA_QUALITY__`, `__NAIJA_SAVE__`.

Not done yet: emergency vehicles and sirens, NPC rain shelter, shops and missions, vehicle door entry, new gadgets.

## Update 4: city life, emergency services, takeover, gadgets, missions, ambience
- `npc-figure.js` shared articulated figure; `city-life*.js` roles, hourly population, rain shelter, bus boarding/alighting, reactions (horn, close vehicles, player, gadget, weather).
- `emergency-*.js` event-driven ambulance/police response on the real GLBs (lights, siren, traffic yields, responders step out), breakdowns with hazards and roadworks with cones/slow zone. No fire engine: no fire-truck model exists in the asset set.
- `traffic-occupants.js` visible drivers, bus stops, NPC takeover; `vehicle-system.js` waits for the driver to climb out, then runs the existing door-approach/seat sequence.
- `gadget-suite.js` ID scanner, holo map, access key (loadout tray / radial; not in the four quick slots).
- `mission-*.js` six missions with givers, GPS waypoint, rewards via city economy, saved; suya vendor purchase.
- `ambience-model.js` + audio beds: district/time/weather ambience. Debug handles: `__NAIJA_CITY_LIFE__`, `__NAIJA_EMERGENCY__`, `__NAIJA_OCCUPANTS__`, `__NAIJA_GADGETS__`, `__NAIJA_MISSIONS__`.
