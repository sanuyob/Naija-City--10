# Naija City district traffic vehicle assets

The district traffic fleet uses locally hosted GLB models from Grab3D. Each selected model's original `LICENSE.txt` and `manifest.json` are preserved in this folder.

**Licence:** CC0 1.0 Universal (public-domain dedication). The source licence states that the models, textures and images are released under CC0; no attribution is required. The source manifest also identifies the assets as procedurally generated models with AI-assisted scripts, not generative-AI-produced geometry or textures.

**Source collection:**
- Cozy Retro Cars Kit: https://grab3d.com/kits/cozy-cars/
- Cozy Vehicles Kit: https://grab3d.com/kits/cozy-vehicles/
- Licence: https://grab3d.com/license/

**Models used by the game:**

| Model ID | Runtime GLB | Used as | Source page |
|---|---|---|---|
| `1980s-sedan` | `1980s-sedan.glb` | Executive sedan | https://grab3d.com/models/vehicles/1980s-sedan/ |
| `1990s-sedan` | `1990s-sedan.glb` | Saloon | https://grab3d.com/models/vehicles/1990s-sedan/ |
| `1990s-hatchback` | `1990s-hatchback.glb` | Hatchback | https://grab3d.com/models/vehicles/1990s-hatchback/ |
| `1990s-suv` | `1990s-suv.glb` | SUV | https://grab3d.com/models/vehicles/1990s-suv/ |
| `1990s-taxi` | `1990s-taxi.glb` | Taxi | https://grab3d.com/models/vehicles/1990s-taxi/ |
| `1990s-station-wagon` | `1990s-station-wagon.glb` | Station wagon | https://grab3d.com/models/vehicles/1990s-station-wagon/ |
| `1990s-police-car` | `1990s-police-car.glb` | Police patrol traffic car | https://grab3d.com/models/vehicles/1990s-police-car/ |
| `1990s-pickup-truck` | `1990s-pickup-truck.glb` | Pickup and light-truck traffic | https://grab3d.com/models/vehicles/1990s-pickup-truck/ |
| `1990s-delivery-van` | `1990s-delivery-van.glb` | Delivery and service vans | https://grab3d.com/models/vehicles/1990s-delivery-van/ |
| `1990s-minivan` | `1990s-minivan.glb` | Minibus / people carrier | https://grab3d.com/models/vehicles/1990s-minivan/ |
| `minibus` | `minibus.glb` | Danfo minibus | https://grab3d.com/models/vehicles/minibus/ |
| `city-bus` | `city-bus.glb` | Full-size city bus | https://grab3d.com/models/vehicles/city-bus/ |
| `ambulance` | `ambulance.glb` | Ambulance | https://grab3d.com/models/vehicles/ambulance/ |
| `tuk-tuk` | `tuk-tuk.glb` | Keke tricycle | https://grab3d.com/models/vehicles/tuk-tuk/ |
| `motorcycle` | `motorcycle.glb` | Okada motorcycle | https://grab3d.com/models/vehicles/motorcycle/ |
| `tractor` | `tractor.glb` | Ekiti tractor | https://grab3d.com/models/vehicles/tractor/ |

The runtime GLBs in `public/assets/vehicles/grab3d/` were resized to a maximum 1K texture edge and converted to embedded Basis Universal KTX2 ETC1S textures. Separate named wheel pivots were retained. The game loads one district's traffic models on demand and shares the loaded source asset across that district's traffic instances.
