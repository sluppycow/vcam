# Credits — VCAM

VCAM (working title CODE 211) — a first-person tactical bodycam shooter made for Aidyn Shippey (@sluppycow). Game code, level layout (Quik Stop gas station), procedural meshes (gondola shelves, cooler wall, counter, police cruiser, doors, balaclavas, gloved viewmodel hands), canvas textures (checkered linoleum, ceiling tiles, signage, product packaging, CCTV monitor) and the bodycam post-process shader are original to this project.

All third-party assets below were reused from the HELL PIPE (flooded-line) project on the same box, where they were sourced and verified.

## Code library
- [three.js](https://threejs.org) r170 — MIT License, © three.js authors (vendored in `lib/`, no CDN).

## Characters (CC0)
- Robbers, hostages and clerk: civilian survivor models (`survivor_worker_lo`, `survivor_commuter_lo`, `survivor_woman_lo`) — CC0 MakeHuman/MPFB bodies with **Universal Animation Library** clips by [Quaternius](https://quaternius.com) (CC0 1.0), assembled for HELL PIPE. Robbers are darkened and given a procedural knit balaclava in VCAM.
- Customize-screen operator: Quaternius Universal Animation Library skeleton + animations (`agent_rig`), CC0 1.0; body mesh since ld9 = Quaternius Universal Base Characters Superhero_Male (CC0 1.0), see below.
- Operator gear: `gear_helmet`, `gear_carrier` (CC0, assembled for HELL PIPE).

## Weapons (CC0)
- 9mm polymer pistol (`mc_pistol`, base mesh by locarem, OpenGameArt, CC0; reworked by MyChief), compact weapon light (`mc_light`), 12 ga pump shotgun (`mc_shotgun`) — MyChief pack, CC0 1.0.
- 5.56 carbine (`ar_carbine_base`): M4/AR-15 mesh from “[Various Small Arms](https://opengameart.org/content/various-small-arms-assault-rifles-sniper-pistol)” by **Tabasco** (CC-BY 3.0, later released CC0), modified.
- [Service Pistol](https://polyhaven.com/a/service_pistol) — Mateusz Sadek, Poly Haven, CC0 (robber sidearm).
- Player service pistol (`glock_service`): “[High Poly Glock 18 (No Textures)](https://opengameart.org/content/high-poly-glock-18-no-textures)” by **locarem**, OpenGameArt, CC0 — decimated to 8.5k tris, widened to real slide/grip width, split into slide + frame, untextured materials.

## Props (Poly Haven, CC0 1.0)
[Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01), [Power Box 01](https://polyhaven.com/a/power_box_01), [Metal Trash Can](https://polyhaven.com/a/metal_trash_can), [Wet Floor Sign 01](https://polyhaven.com/a/WetFloorSign_01) (Fran Calvente), [Plastic Crate 03](https://polyhaven.com/a/plastic_crate_03), [Korean Fire Extinguisher 01](https://polyhaven.com/a/korean_fire_extinguisher_01), [Fire Alarm](https://polyhaven.com/a/fire_alarm), [Metal Toolbox](https://polyhaven.com/a/metal_toolbox), [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01), [Plastic Gallon Bottle](https://polyhaven.com/a/plastic_bottle_gallon), [Plastic Monobloc Chair 01](https://polyhaven.com/a/plastic_monobloc_chair_01), [Trash Bag](https://polyhaven.com/a/trashbag), [Mounted Fluorescent Lights](https://polyhaven.com/a/mounted_fluorescent_lights) (Ulan Cabanilla; shipped, not currently placed).

## PBR textures (CC0 1.0)
Poly Haven: [worn_tile_floor](https://polyhaven.com/a/worn_tile_floor), [long_white_tiles](https://polyhaven.com/a/long_white_tiles), [concrete_wall_006](https://polyhaven.com/a/concrete_wall_006), [dirty_concrete](https://polyhaven.com/a/dirty_concrete), [painted_metal_shutter](https://polyhaven.com/a/painted_metal_shutter), [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate), [dark_brick_wall](https://polyhaven.com/a/dark_brick_wall), [rusty_painted_metal](https://polyhaven.com/a/rusty_painted_metal), [rough_concrete](https://polyhaven.com/a/rough_concrete), walnut (ph_walnut). `mc_floor_wet` (Poly Haven base, CC0, MyChief pack). `acg_cloth` from [ambientCG](https://ambientcg.com) (CC0).

## Sound (real recordings)
- 9mm pistol shots `mc_pistol01–03`: [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) (Walther PPQ) — CC0.
- Carbine `ffsl_ar1–3` (AR-15) and robber pistol `ffsl_bersa1–3` (Bersa .380): The Free Firearm Sound Library team (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney; uploaded by bart) — CC0.
- Reload `mc_magin2`, `mc_magout2`, `mc_slide2`: “[Handgun reload sound effect](https://opengameart.org/content/handgun-reload-sound-effect)” by zer0_sol — CC0.
- `mc_magin1`, `mc_magout1`, `mc_dry`: “[Shotgun shoot & reload](https://opengameart.org/content/shotgun-shoot-reload)” by Mike Koenig (soundbible.com), uploaded by qubodup — **CC-BY 3.0**.
- Brass `fs_brass1–3`: “Foley_Ammo_Bullet_Shell_Concrete_Drop_Sequence_Mono.wav” by Nox_Sound ([freesound #490309](https://freesound.org/people/Nox_Sound/sounds/490309/)) — CC0.
- Doors: `fd_creak` JarredGibb (#219499), `fd_break1` qubodup (#160213), `fd_break2` craigsmith (#483214), `fd_splinter1` craigsmith (#483354), `fd_barge1` FlatHill (#211450) — freesound, CC0.
- Voices/breath: `fd_whimper_f/m` Drkvixn91 (#318078/#318077), `fd_breath_m` casiba842 (#554307) — CC0.
- Footsteps: `steps_concrete` Fission9 (#521590), `fd_stepgravel1–4` PotatokingXII (#352870), `stomp` bolkmar (#529245) — CC0.
- Ambience: `buzz` Rvgerxini (#474312), `fs_pipe` tomwilkinson (#807910), `rumble` Sadiquecat (#737428), `radio_end` ReadeOnly (#47646) — CC0. `mc_static`, `mc_squelch`: “Radio static during a thunderstorm” by Couch-scratching-cats (Wikimedia Commons) — CC0.
- Cooler/compressor hum, highway ambience and the room reverb are synthesized with Web Audio. Spoken lines (dispatch, yells, suspect lines) use the device's built-in speech voice, with subtitles.


## v3 weapons (downloaded online)
- **M4A1 carbine** (`ol_m4a1`), **pump shotgun** (`ol_shotgun`), **PM 9mm pistol** (`ol_makarov`) and **AK-47** (`ol_ak47`, bundled but not equippable yet). Source: the *Free CC0 Guns & Explosives Pack* by **3DModelsCC0 (nisu)**, https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack. Also on OpenGameArt (https://opengameart.org/content/m4a1-assault-rifle). Downloaded from the GLB mirror at https://github.com/BoQsc/cc0-guns-explosives-pack-glb (release 0). License: **CC0 1.0**. The models ship with PBR albedo, normal and metallic-roughness maps. Textures were downscaled to 1024 px JPEG for the web; the geometry is unchanged.
- First-person arms, the look-down body and the seated BearCat teammates all use the rigged operator model (`agent_rig`, Quaternius Universal Animation Library, CC0), posed with inverse kinematics (IK) in code.

- Tactical gloves / gauntlet cuffs (src/glove.js): procedural, made for VCAM, no third-party asset. Skinned to the Quaternius Universal Animation Library rig (CC0).
- Pistol grip references: US Army FM 3-23.35 figures 2-1/2-2 (public domain), see notes/refs/SOURCES.md.

- First-person viewmodel arms (assets/models/fp_arms.glb, src/fpviewarms.js): 'fps arms (rigged only)' from OpenGameArt, https://opengameart.org/content/fps-arms-rigged-only (CC0; MakeHuman-based mesh by the OpenGameArt uploader, ~8k triangles, rigged hands and fingers). Converted FBX to GLB with FBX2glTF. Glove/sleeve textures (assets/tex/fparms_pack.jpg, fparms_nrm.jpg) were generated for VCAM from the model's UV layout. The code-built glove mesh from v3d was removed.

- Customize-preview combat uniform, knee pads and helmet chin strap (src/main.js uniformRig, kneePads, chinStrap): procedural, made for VCAM in code (vertex colours + an object-space twill/fibre shader, code-built geometry). No third-party texture or model.

- ld6 uniform detail (cargo/shoulder pockets, seams, creases), hard-shell knee pads and the 64 px fabric texture (src/main.js uniformDetail, kneePads, fabTex): procedural, generated in code. No third-party asset.

- ld7 stitched pocket textures, knee-pad polymer grain and the low-poly ears (src/main.js sewTex, pillow, kneePads, ears): procedural, generated in code. No third-party asset.

- ld8 ear shells, pocket wrinkle/sag geometry and the knee-strap leg cross-section (src/main.js earGeo, pocketG, legSection): procedural, generated in code. No third-party asset.
- ld9 soldier body (assets/models/agent_rig.glb meshes Body, Eyes, Brows, Hair): Quaternius "Universal Base Characters" (Standard/free version), Superhero_Male_FullBody + Hair_Buzzed + eyebrows, by @Quaternius, CC0 1.0 (License_Standard.txt in the pack: https://creativecommons.org/publicdomain/zero/1.0/). Pack: https://quaternius.com/packs/universalbasecharacters.html / https://quaternius.itch.io/universal-base-characters. Re-skinned in code (tools/build_agent_body.mjs) onto the existing Universal Animation Library skeleton and animations: per-bone warp onto the old joints, its own skin weights renamed to the old bones, toes smoothed into boots, underwear/abs softened under the uniform, textures cut to 1024/512 JPEG. Not required by CC0, credited anyway.
- ld10 kit (assets/models/agent_rig.glb meshes Boots, Belt, Cuff, Gloves; tools/build_agent_body.mjs): combat boots (lugged sole, welt, toe cap, eyelets, laces), riggers belt, bloused trouser cuffs, tactical glove shell with moulded knuckle guard / finger pads / back-of-hand pad and velcro wrist cuff - procedural, generated in code from the CC0 Quaternius body, no third-party asset. Face stubble/pores/grime, glove palm/seam/stitch/knit shading and first-person glove knuckle armour (src/main.js, src/fpviewarms.js): procedural shaders, no texture asset.
- ld11: agent_rig.glb Boots + Belt + Gloves merged into one 'Kit' mesh, glove shell smoothed with soft displaced armour and an integral raised velcro strap; boot lacing path fixed (8 eyelet pairs). gear_carrier.glb simplified with meshoptimizer (tools/simplify_glb.mjs, CC0 source unchanged in licence). All procedural / derived from the existing CC0 assets; no new third-party asset.
