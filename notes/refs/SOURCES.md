Reference photos used only to match the two-handed pistol grip (not shipped in the game).
All references are RIGHT-handed (right firing hand, left support hand wrapped over it, both thumbs forward on the gun's left side).
The earlier web photos (ref1 NRA / ref2 APB / ref3 TacticalHyve) were removed: handedness could not be confirmed.

- fm-fig2-1-one-hand-right.jpg: FM 3-23.35 "Combat Training with Pistols M9 and M11" (US Army, 2003), Figure 2-1 One-hand grip. Right firing hand seen from the gun's left side; thumb along the left side of the frame.
- fm-fig2-2-fist-grip-right.jpg: same manual, Figure 2-2 Fist grip. Left (nonfiring) hand closed over the right hand's fingers, nonfiring thumb alongside the firing thumb.
  Source: https://commons.wikimedia.org/wiki/File:FM-3-23.35-Combat-Training-with-Pistols-M9-and-M11.pdf (public domain, US Government work). The manual states its instructions are for a right-handed firer.

v5 references (all public domain US Government works via Wikimedia Commons; all RIGHT-handed: stock on the right shoulder, right hand on the pistol grip / stock wrist, left hand on the handguard / forend). *-hands.jpg are crops of the same photos.
- m4-marine-jordan-right.jpg: "Shooter-m4a1-desert1.JPG", U.S. Marine Corps photo by Sgt. Christopher Q. Stone (26th MEU, Jordan). https://commons.wikimedia.org/wiki/File:Shooter-m4a1-desert1.JPG
- m4-marine-26meu-right.jpg: "26th MEU Force Recon Advanced Marksmanship 130819-M-SO289-004.jpg", Sgt. Chris Stone, USMC. Left hand wrapped under the handguard, fingers over the right side. https://commons.wikimedia.org/wiki/File:26th_MEU_Force_Recon_Advanced_Marksmanship_130819-M-SO289-004.jpg
- shotgun-navy-m500-right.jpg: "180308-N-LI768-2658 - PO2 Teresa Lopez-Webster fires Mossberg 500 shotgun in San Diego, California.jpg", U.S. Navy photo by MC2 Devin M. Langer. https://commons.wikimedia.org/wiki/File:180308-N-LI768-2658_-_PO2_Teresa_Lopez-Webster_fires_Mossberg_500_shotgun_in_San_Diego,_California.jpg
- shotgun-army-m500-right.jpg: "2CR Soldiers qualify on the M500 shotgun (5593332).jpg", U.S. Army photo by Sgt. Timothy Hamlin. https://commons.wikimedia.org/wiki/File:2CR_Soldiers_qualify_on_the_M500_shotgun_(5593332).jpg
- Firing-hand text: TC 3-22.9 Rifle and Carbine (2016, public release): back strap high in the web of the hand, trigger finger indexed on the lower receiver outside the trigger guard, no gap between middle finger and trigger guard.

Round 7 service pistol model (shipped as assets/models/glock_service.glb):
- "High Poly Glock 18 (No Textures)" by locarem, OpenGameArt: https://opengameart.org/content/high-poly-glock-18-no-textures
  File: https://opengameart.org/sites/default/files/Glock_HighPoly.obj  License on the page: CC0 (checked 2026-12-13).
  Processing (trimesh): 30,648 -> 8,500 tris (quadric decimation), scaled to 202 mm overall length, width x1.45
  (source slide was ~21 mm; real Glock slide ~25.5 mm, frame/grip ~30 mm), split into glock_slide / glock_frame by height,
  flat untextured materials. Original kept in /workspace/vcam-assets/ (not in the repo).

## Customize preview uniform (ld5)
- No external texture used. Combat uniform = solid issue colours (ranger green sleeves/pants, tan combat-shirt torso under the armour, dark boots) with a procedural twill/fibre fabric shader; knee pads and chin strap are code-built geometry. Nothing to attribute.

## Customize preview uniform detail (ld6)
- Pockets, velcro fields, seams/creases, knee pad dome/rim/straps and the small twill texture are all code-generated. Nothing to attribute.

## Customize preview pockets/knee pads/ears (ld7)
- Pocket stitch/velcro/shadow textures, polymer grain and ear geometry are code-generated. Nothing to attribute.
## Soldier body (ld9)
- Quaternius, "Universal Base Characters" (Standard, free), CC0 1.0. Pages: https://quaternius.com/packs/universalbasecharacters.html and
  https://quaternius.itch.io/universal-base-characters (free "Universal Base Characters[Standard].zip", 122 MB, downloaded 2026-12-14;
  License_Standard.txt in the zip: "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication").
  Used: Base Characters/Godot - UE/Superhero_Male_FullBody.gltf (body 12,566 tris, eyes 768, eyebrows 984; 65-bone UE-style humanoid with
  fingers, T-pose, 1.81 m), Hairstyles/Rigged to Head Bone/Hair_Buzzed.gltf (830 tris), textures T_Superhero_Male_Dark (base colour),
  T_Superhero_Male_Normal, T_Eye_Brown, T_Hair_1_BaseColor.
  Processing (tools/build_agent_body.mjs, gltf-transform + three in node): every new bone mapped to the old Rigify DEF- bone; the mesh is
  warped by linear-blend skinning with per-bone affine maps (head-to-head translation, bone direction rotation, scale along the bone only)
  so its joints land on the old bind joints; weights renamed/merged to the old bones (top 4); feet Taubin-smoothed + inflated into
  boots with a flat sole; crotch, abs and muscle detail under the uniform softened, sleeves +5 mm / trousers +8 mm ease. Old mannequin
  mesh removed; skeleton, skin and all 25 animations untouched. Textures resized to 1024 (body colour, normal), 512 (hair), 128 (eyes).
  Original pack kept in /workspace/ld9-src/ (not in the repo).

## Round 10 kit (ld10)
- Boots, belt, bloused cuffs, glove shell + knuckle armour + velcro wrist cuff: generated in tools/build_agent_body.mjs from the CC0 body mesh (weights copied from the nearest body vertex; armour rigid on the hand / proximal phalanx bones). No external asset.
- Face realism (smaller eyes, thinner brows, buzz cut painted in the shader, stubble/pores/grime) and glove materials: procedural, in src/main.js and src/fpviewarms.js.
- Reference for proportions only (no assets copied): common issue tactical gloves (synthetic leather palm, stretch-knit back, TPR knuckle guard, hook-and-loop wrist strap) and lugged combat boots.

## Round 11 (ld11)
- No new assets. Kit merge, glove smoothing, carrier LOD (meshoptimizer simplify of the CC0 carrier), weapon-light near-field falloff on the operator's own body, shotgun wrap grip solved against the Fore_Stock mesh, pump rack in gun space.
- Reference only: weapon-light beam formation (hotspot thrown far, wide dim spill up close); pump-shotgun support hand (palm under the forend, fingers over the far side, thumb along the near side).
