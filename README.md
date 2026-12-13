# VCAM

First-person tactical bodycam shooter (no monsters — robbers and hostages) in a late-night gas station. Play: https://sluppycow.github.io/vcam/

PC: WASD, mouse, LMB fire, RMB ADS, Q/E lean, F peek/open/cuff, B breach, G yell, R reload, T light, 1/2 weapons, Shift sprint, Ctrl crouch, Esc pause. iPhone: on-screen touch controls (landscape).

See CREDITS.md.


## v2 — Operator update
- **Armored truck intro:** ride in the SF BearCat with two teammates, red dome light, strobes through the slit windows, diesel rumble and the dispatch call, then the rear doors open and you step out at the Quik Stop. SKIP [SPACE] or tap SKIP. Add ?nointro=1 to the URL to start on foot.
- **Gloved first-person hands:** built finger by finger, with knuckle guards, wrist straps and a watch. Sleeves take your Armor color and gloves take your Glove color. During a reload the left hand pulls the mag, grabs a fresh one (it misses the magwell when you're stressed), seats it, then racks the charging handle or slide. On the shotgun it loads shells and works the pump.
- **Better guns:** matte gunmetal finish, Picatinny rail and red dot on the carbine, weapon light, ejection port, and level hip/ADS placement.
- **Operator gear (default Matte Black):** look down to see your plate carrier with 3 mag pouches, radio, belt, pants, knee pads and boots. The helmet brim and NVG mount sit at the top edge of the view.
- **Robbers:** dark balaclavas over the face and dark worn plate carriers over dark clothes. Hostages are still unmasked civilians.
- All new v2 geometry (hands, rails, red dot, body gear, truck) is procedural three.js. The gear_helmet and gear_carrier models are the existing credited assets, reused.


## v3: real hands, guns found online, a proper truck ride
- **First-person arms:** the arms are the rigged operator model (the same one on the Customize screen). Its shoulders, upper arms, forearms, wrists and fingers are posed with 2-bone IK, so the hands hold the pistol grip and handguard. During reloads the left hand goes to the mag and back. Glove and sleeve colors follow Customize (tinted by skin weights), with a fabric micro-texture added in the shader.
- **Guns from online (CC0):** an M4A1, a pump shotgun and a PM pistol from the 3DModelsCC0 Guns pack, all with full PBR maps. Their magazine, charging handle, slide and pump forend are separate parts.
- **Look-down body:** the rigged operator with a fitted plate carrier. It switches between idle, walk and crouch animations.
- **BearCat ride:** the teammates sit on the bench with their hips on top, knees bent and boots flat on the floor (IK legs), leaning back a little, rifles across their laps. The windows are bigger and the camera sits at seated eye height.
