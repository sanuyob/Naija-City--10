# Naija City — District Vehicle Roster

## Implementation

The seven streamed districts have a local vehicle traffic fleet. The expanded roster creates exactly 50 city-wide instances for each of the 18 existing vehicle types: 900 traffic records, distributed among the districts where each type originally appeared. Every instance receives one of 50 deterministic, distinct paint variants for its type. Only one nearby or remotely selected district is simulated at a time. For device performance, only a bounded subset of detailed GLB scene graphs is instantiated (10 on low-memory devices, 24 on stronger devices); every remaining clone is still visibly drawn as a lightweight two-part painted-body/glass-cabin proxy, so all 900 are represented without loading 900 full-detail mesh copies at once.

The original EkoMotion V1 AeroHalo player sedan remains available and is not overwritten. KORA A9 GT / KORA Mobility is an additional selectable player vehicle with its own GLB, four wheel pivots, rear/underbody thruster visuals, 700 km/h hyper-thruster mode, short flight, normal jump and barrel-roll move. The existing traffic roster still includes all original road-vehicle types.

Traffic uses the existing licensed Grab3D GLB assets, instantiated from shared district asset resources and tinted with 50 cached livery variants per vehicle type. The premium KORA player car is a separate ~21 MB model asset; it is loaded only when the player selects it.

## Current per-district roster

| District | Traffic records | Representative mix |
|---|---:|---|
| Yaba | 113 | Saloon, hatchback, taxi, Danfo, keke, Okada, SUV, pickup, delivery van, minibus |
| Ikeja | 113 | Saloon, SUV, hatchback, taxi, minibus, keke, Okada, pickup, delivery van, city bus |
| Alimosho | 122 | Saloon, hatchback, SUV, taxi, pickup, Danfo, minibus, keke, Okada, light truck |
| Lekki | 81 | Saloons, SUVs, executive car, hatchback, taxi, minibus, delivery van, keke |
| Victoria Island | 159 | Saloons, SUV, executive car, taxi, hatchback, police car, city bus, delivery van, ambulance |
| Eko Atlantic | 125 | Saloons, SUVs, executive car, hatchback, police car, service van, pickup |
| Ekiti Uplands | 187 | Saloon, station wagon, taxi, pickup, SUV, minibus, keke, Okada, tractor, light truck |
| **Total** | **900** | **50 instances for each of 18 vehicle types** |

The expanded design contains 400 car-class instances (44.4%) and 500 passenger, emergency, logistics or utility instances (55.6%). This is an equal-per-archetype clone rule, not a measured real-world traffic share. The counts differ by district because each added copy stays within districts where that type originally appeared.

## Evidence used to guide the mix

- **Lekki / the Lagos coastal corridor:** the Lagos Bus Reform Project report's Lekki–Epe classified counts list private car/SUV/pickup, minibus, taxi, HOV/Coaster, Danfo/light truck, tricycle, motorcycle and trucks. Its reported average was 75% private cars, 11% Danfo/light truck, 4% motorcycles, 3% trucks, 2% tricycles, 2% minibuses, and 1% each taxi and HOV/Coaster. The report itself is dated May 2017; the percentages are historical context, not a 2026 count. Source: https://www.lamata-ng.com/wp-content/uploads/2025/04/Final-LBR-Project-Report.pdf
- **Alimosho freight / market roads:** a 2025 Alimosho market-women study reports the most favoured small-freight modes as keke (40.3%) and commercial minibus/pickup truck (34.9%), then motorcycle (18.1%), private car (4.7%), and other means (1.3%). This is a survey of small-goods distribution by market traders, not general passenger traffic, so it guides the market-side mix rather than the entire district. Source: https://rsisinternational.org/journals/ijriss/articles/analysis-of-the-intra-urban-challenges-of-small-freight-distribution-among-market-women-in-alimosho-local-government-area-of-lagos-state-nigeria/
- **Ekiti:** Ekiti State's Digest of Transport Statistics (2020) records newly purchased vehicles as 49.39% saloon cars, 24.47% station wagons, 15.22% minibuses, 8.46% pickups, and 2.46% lorries. It separately records 3,192 newly registered motorcycles, 67.42% used commercially. A 2025 peri-urban Ado-Ekiti study describes informal reliance on motorcycle taxis, tricycles, and minibuses; its percentages are a small local survey and should not be treated as a statewide count. Sources: https://www.ekitistate.gov.ng/wp-content/uploads/TRANSPORT-STATISTICS-new-2020-1.pdf and https://www.onlinescientificsresearch.com/articles/development-at-the-urban-fringes-analysing-intraurban--mobility-in-periurban-communities-of-adoekiti-nigeria.pdf
- **Eko Atlantic:** a current area/transport guide describes light internal traffic, private cars and ride-hailing as the primary access modes, and no public bus/BRT service into the city. That supports a more private-car-heavy roster with service vehicles rather than Danfo routes inside the district. Source: https://cwlagos.com/area-guides/eko-atlantic

The seven-district roster is an authored visual/gameplay approximation. The 50-per-type cloning rule intentionally makes each authored vehicle archetype equally numerous; it is not a measured real-world mode share. Sources cover different geographies, years and populations; their percentages are not combined into a statistical model.

## Runtime and performance policy

- Vehicle roots are children of the matching district streaming root.
- A district fleet is advanced only when the player is nearby or its remote CCTV district is selected.
- All 900 traffic records keep independent route and paint identities, while only the closest selected district is advanced.
- Detailed GLB visuals are capped at 10 on low-memory devices and 24 on stronger devices per active district; the rest use visible low-detail painted silhouettes, not invisible records.
- Fifty paint materials are cached per vehicle type to reduce material duplication.
- Vehicles are dynamic and are kept out of static batching.
- This implementation does not yet have detailed road-junction yielding, traffic lights, collision physics between vehicles, boarding, or vehicle damage.

## Verification

- `npm run test:district-vehicles` checks all seven district rosters, 50 instances and 50 livery IDs for each of the 18 types, all licensed GLB pivots, and the KORA A9 GT player asset.
- `npm run test:stage-08m:runtime` checks that the live district fleet activates when remote CCTV streams a district and that its vehicles move.
- `npm run test:production` checks the production Vite build, district fleet API and expanded roster activation for Ekiti and Alimosho.
